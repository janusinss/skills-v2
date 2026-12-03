# E2E Testing Patterns Implementation Playbook

Integration sketches for an existing test project. Application routes, test-data adapters and installed framework versions must match your repository; examples do not provision accounts or prove a production flow.

## Core Concepts

### 1. E2E Testing Fundamentals

**What to Test with E2E:**
- Critical user journeys (login, checkout, signup)
- Complex interactions (drag-and-drop, multi-step forms)
- Cross-browser compatibility
- Real API integration
- Authentication flows

**What NOT to Test with E2E:**
- Unit-level logic (use unit tests)
- API contracts (use integration tests)
- Pure algorithm edge cases (use unit tests); retain critical failure/recovery paths in E2E
- Internal implementation details

### 2. Test Philosophy

**The Testing Pyramid:**
```
        /\
       /E2E\         ← Few, focused on critical paths
      /─────\
     /Integr\        ← More, test component interactions
    /────────\
   /Unit Tests\      ← Many, fast, isolated
  /────────────\
```

**Best Practices:**
- Test user behavior, not implementation
- Keep tests independent
- Make tests deterministic
- Optimize for speed
- Prefer role/label locators; use explicit test IDs when semantic locators are insufficient

## Playwright Patterns

### Setup and Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    timeout: 30000,
    expect: {
        timeout: 5000,
        toHaveScreenshot: {
            animations: 'disabled',
        },
    },
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // Scale parallel workers on CI ('75%' on dedicated runners); never serialize with 1
    workers: process.env.CI ? '50%' : undefined,
    reporter: process.env.CI ? [['blob'], ['github']] : 'html',
    use: {
        baseURL: 'http://localhost:3000',
        headless: true,               // Uses Playwright's lightweight chromium-headless-shell
        reducedMotion: 'reduce',      // Suppresses CSS/JS motion stalls
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'on-first-retry',      // Avoids CPU video encoding on passing tests
    },
    // Gate PRs on Chromium (`--project=chromium`); run full cross-browser matrix nightly
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        { name: 'mobile', use: { ...devices['iPhone 13'] } },
    ],
});
```

### Pattern 1: Page Object Model

```typescript
// pages/LoginPage.ts
import { Page, Locator } from '@playwright/test';

export class LoginPage {
    readonly page: Page;
    readonly emailInput: Locator;
    readonly passwordInput: Locator;
    readonly loginButton: Locator;
    readonly errorMessage: Locator;

    constructor(page: Page) {
        this.page = page;
        this.emailInput = page.getByLabel('Email');
        this.passwordInput = page.getByLabel('Password');
        this.loginButton = page.getByRole('button', { name: 'Login' });
        this.errorMessage = page.getByRole('alert');
    }

    async goto() {
        await this.page.goto('/login');
    }

    async login(email: string, password: string) {
        await this.emailInput.fill(email);
        await this.passwordInput.fill(password);
        await this.loginButton.click();
    }

    async getErrorMessage(): Promise<string> {
        return await this.errorMessage.textContent() ?? '';
    }
}

// Test using Page Object
import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';

test('successful login', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('user@example.com', 'password123');

    await expect(page).toHaveURL('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' }))
        .toBeVisible();
});

test('failed login shows error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('invalid@example.com', 'wrong');

    await expect(loginPage.errorMessage).toContainText('Invalid credentials');
});
```

### Pattern 2: Worker-Scoped API `storageState` & Test Data Fixtures

Authenticate once per parallel worker through the backend API instead of driving `/login` in every test (eliminates `2-5 s` of UI login per test while keeping workers isolated):

```typescript
// fixtures/auth.ts
import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, request } from '@playwright/test';

type TestData = {
    testUser: {
        email: string;
        password: string;
        name: string;
    };
};

type WorkerFixtures = {
    workerStorageState: string;
};

export const test = base.extend<TestData, WorkerFixtures>({
    // Authenticate 1x per worker via API into git-ignored .auth/worker-<N>.json
    workerStorageState: [async ({}, use, workerInfo) => {
        const authDir = path.resolve('.auth');
        fs.mkdirSync(authDir, { recursive: true });
        const fileName = path.join(authDir, `worker-${workerInfo.workerIndex}.json`);

        const api = await request.newContext({ baseURL: 'http://localhost:3000' });
        const email = `worker-${workerInfo.workerIndex}@example.com`;
        const password = process.env.E2E_USER_PASSWORD || 'Test123!@#';
        await ensureWorkerUser({ email, password, name: `Worker ${workerInfo.workerIndex}` });

        const res = await api.post('/api/auth/login', { data: { email, password } });
        expect(res.ok()).toBeTruthy();
        await api.storageState({ path: fileName });
        await api.dispose();

        await use(fileName);
    }, { scope: 'worker' }],

    storageState: ({ workerStorageState }, use) => use(workerStorageState),

    testUser: async ({}, use) => {
        const user = {
            email: `test-${crypto.randomUUID()}@example.com`,
            password: 'Test123!@#',
            name: 'Test User',
        };
        await createTestUser(user);
        try {
            await use(user);
        } finally {
            await deleteTestUser(user.email);
        }
    },
});

export { expect };

// Usage in tests: page starts authenticated with zero UI login roundtrip
import { test, expect } from './fixtures/auth';

test('user can update profile', async ({ page }) => {
    await page.goto('/profile');
    await page.getByLabel('Name').fill('Updated Name');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByText('Profile updated')).toBeVisible();
});
```

### Pattern 3: Web-First Waiting, Motion Freeze, and `page.clock`

```typescript
// ❌ Bad: Fixed timeouts or legacy waitForSelector
await page.waitForTimeout(3000);                          // Flaky and slow
await page.waitForSelector('[data-testid="user-profile"]'); // Legacy non-retrying API

// ✅ Good: Auto-waiting web-first locator assertions
await expect(page).toHaveURL('/dashboard');
await expect(page.getByTestId('user-profile')).toBeVisible();
await expect(page.getByText('Welcome')).toBeVisible();
await expect(page.getByRole('button', { name: 'Submit' })).toBeEnabled();

// Wait for API response
const responsePromise = page.waitForResponse(
    response => response.url().includes('/api/users') && response.status() === 200
);
await page.getByRole('button', { name: 'Load Users' }).click();
const response = await responsePromise;
const data = await response.json();
expect(data.users).toHaveLength(10);

// Deterministic timers & instant transitions (zero waitForTimeout)
await page.clock.install({ time: new Date('2026-01-01T09:00:00Z') });
await page.goto('/session-banner');
await page.clock.fastForward('05:00');
await expect(page.getByRole('alert')).toContainText('Session expiring');
```

### Pattern 4: Network Acceleration (`routeFromHAR`), Stubbing, and Interception

```typescript
// 1. Offline deterministic API replay via HAR (record once with update: true)
test('dashboard renders from recorded HAR', async ({ page }) => {
    await page.routeFromHAR('./e2e/hars/dashboard.har', {
        url: '**/api/**',
        notFound: 'fallback',
    });

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

// 2. Stub third-party analytics/telemetry cleanly
// Prefer fulfill({ status: 200, body: '' }) over abort() to avoid unhandled rejection console noise.
// NEVER block fonts, stylesheets, or images during Visual Regression (VRT) or Designer visual audits.
const ANALYTICS_PATTERN = /(google-analytics|googletagmanager|segment|mixpanel|hotjar|sentry)\./i;

test.beforeEach(async ({ page }) => {
    await page.route(ANALYTICS_PATTERN, route =>
        route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
    );
});

// 3. Mock error states and inspect/modify requests
test('displays error when API fails', async ({ page }) => {
    await page.route('**/api/users', route => {
        route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Internal Server Error' }),
        });
    });

    await page.goto('/users');
    await expect(page.getByText('Failed to load users')).toBeVisible();
});

test('can modify API request', async ({ page }) => {
    await page.route('**/api/users', async route => {
        const request = route.request();
        const postData = JSON.parse(request.postData() || '{}');
        postData.role = 'admin';
        await route.continue({ postData: JSON.stringify(postData) });
    });
});

test('payment flow with mocked Stripe', async ({ page }) => {
    await page.route('**/api/stripe/**', route => {
        route.fulfill({
            status: 200,
            body: JSON.stringify({ id: 'mock_payment_id', status: 'succeeded' }),
        });
    });
});
```

## Cypress Patterns

### Setup and Configuration

```typescript
// cypress.config.ts
import { defineConfig } from 'cypress';

export default defineConfig({
    e2e: {
        baseUrl: 'http://localhost:3000',
        viewportWidth: 1280,
        viewportHeight: 720,
        video: false,
        screenshotOnRunFailure: true,
        defaultCommandTimeout: 10000,
        requestTimeout: 10000,
        setupNodeEvents(on, config) {
            // Implement node event listeners
        },
    },
});
```

### Pattern 1: Custom Commands

```typescript
// cypress/support/commands.ts
declare global {
    namespace Cypress {
        interface Chainable {
            login(email: string, password: string): Chainable<void>;
            createUser(userData: UserData): Chainable<User>;
            dataCy(value: string): Chainable<JQuery<HTMLElement>>;
        }
    }
}

Cypress.Commands.add('login', (email: string, password: string) => {
    cy.visit('/login');
    cy.get('[data-testid="email"]').type(email);
    cy.get('[data-testid="password"]').type(password);
    cy.get('[data-testid="login-button"]').click();
    cy.url().should('include', '/dashboard');
});

Cypress.Commands.add('createUser', (userData: UserData) => {
    return cy.request('POST', '/api/users', userData)
        .its('body');
});

Cypress.Commands.add('dataCy', (value: string) => {
    return cy.get(`[data-cy="${value}"]`);
});

// Usage
cy.login('user@example.com', 'password');
cy.dataCy('submit-button').click();
```

### Pattern 2: Cypress Intercept

```typescript
// Mock API calls
cy.intercept('GET', '/api/users', {
    statusCode: 200,
    body: [
        { id: 1, name: 'John' },
        { id: 2, name: 'Jane' },
    ],
}).as('getUsers');

cy.visit('/users');
cy.wait('@getUsers');
cy.get('[data-testid="user-list"]').children().should('have.length', 2);

// Modify responses
cy.intercept('GET', '/api/users', (req) => {
    req.reply((res) => {
        // Modify response
        res.body.users = res.body.users.slice(0, 5);
        res.send();
    });
});

// Simulate slow network
cy.intercept('GET', '/api/data', (req) => {
    req.reply((res) => {
        res.delay(3000);  // 3 second delay
        res.send();
    });
});
```

## Advanced Patterns

### Pattern 1: Visual Regression Testing

Keep fonts, stylesheets, and images unblocked during VRT and wait for `document.fonts.ready` with `animations: 'disabled'`:

```typescript
// With Playwright
import { test, expect } from '@playwright/test';

test('homepage looks correct', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('homepage.png', {
        fullPage: true,
        animations: 'disabled',
        maxDiffPixels: 100,
    });
});

test('button in all states', async ({ page }) => {
    await page.goto('/components');

    const button = page.getByRole('button', { name: 'Submit' });

    // Default state
    await expect(button).toHaveScreenshot('button-default.png', { animations: 'disabled' });

    // Hover state
    await button.hover();
    await expect(button).toHaveScreenshot('button-hover.png', { animations: 'disabled' });

    // Disabled state
    await button.evaluate(el => el.setAttribute('disabled', 'true'));
    await expect(button).toHaveScreenshot('button-disabled.png', { animations: 'disabled' });
});
```

### Pattern 2: PR vs Nightly CI Split, Sharding, and Blob Merge

Target `< 60 s` PR feedback by running only changed tests on Chromium (`headless-shell`) across shards, then run the full browser matrix nightly:

```bash
# PR CI jobs (4 parallel shards; reporter: [['blob'], ['github']] in playwright.config.ts)
npx playwright test --project=chromium --only-changed=origin/main --shard=1/4
npx playwright test --project=chromium --only-changed=origin/main --shard=2/4
npx playwright test --project=chromium --only-changed=origin/main --shard=3/4
npx playwright test --project=chromium --only-changed=origin/main --shard=4/4

# Merge shard blob reports into one HTML report
npx playwright merge-reports --reporter=html ./all-blob-reports

# Nightly CI job: full cross-browser & mobile matrix
npx playwright test --shard=1/4
```

### Pattern 3: Accessibility Testing

```typescript
// Install: npm install @axe-core/playwright
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('page should not have accessibility violations', async ({ page }) => {
    await page.goto('/');

    const accessibilityScanResults = await new AxeBuilder({ page })
        .analyze();

    expect(accessibilityScanResults.violations).toEqual([]);
});

test('form is accessible', async ({ page }) => {
    await page.goto('/signup');

    const results = await new AxeBuilder({ page })
        .include('form')
        .analyze();

    expect(results.violations).toEqual([]);
});
```

## Best Practices

1. **Use Semantic Locators**: Role/label first; test IDs for otherwise ambiguous controls
2. **Avoid Brittle Selectors**: Don't rely on CSS classes or DOM structure
3. **Test User Behavior**: Click, type, see - not implementation details
4. **Keep Tests Independent**: Each test should run in isolation
5. **Clean Up Test Data**: Create and destroy test data in each test
6. **Use Page Objects**: Encapsulate page logic
7. **Meaningful Assertions**: Check actual user-visible behavior
8. **Optimize for Speed**: Mock when possible, parallel execution

```typescript
// ❌ Bad selectors
cy.get('.btn.btn-primary.submit-button').click();
cy.get('div > form > div:nth-child(2) > input').type('text');

// ✅ Good selectors
// With @testing-library/cypress configured:
cy.findByRole('button', { name: 'Submit' }).click();
cy.findByLabelText('Email address').type('user@example.com');
cy.get('[data-testid="email-input"]').type('user@example.com');
```

## Common Pitfalls

- **Flaky Tests**: Use proper waits, not fixed timeouts
- **Slow Tests**: Mock external APIs, use parallel execution
- **Over-Testing**: Don't test every edge case with E2E
- **Coupled Tests**: Tests should not depend on each other
- **Poor Selectors**: Avoid CSS classes and nth-child
- **No Cleanup**: Clean up test data after each test
- **Testing Implementation**: Test user behavior, not internals

## Debugging Failing Tests

```typescript
// Playwright debugging
// 1. Run in headed mode
npx playwright test --headed

// 2. Run in debug mode
npx playwright test --debug

// 3. Use trace viewer
await page.screenshot({ path: 'screenshot.png' });
await page.video()?.saveAs('video.webm');

// 4. Add test.step for better reporting
test('checkout flow', async ({ page }) => {
    await test.step('Add item to cart', async () => {
        await page.goto('/products');
        await page.getByRole('button', { name: 'Add to Cart' }).click();
    });

    await test.step('Proceed to checkout', async () => {
        await page.goto('/cart');
        await page.getByRole('button', { name: 'Checkout' }).click();
    });
});

// 5. Inspect page state
await page.pause();  // Pauses execution, opens inspector
```

## Verification and limits

Run the targeted flow first with retries disabled, then under the intended CI/browser configuration. A retry pass is still a flake to investigate. Use web-first assertions for visible state; `networkidle` is not proof that the UI is ready. Mocked payment responses verify the UI branch, not Stripe fulfillment. Axe results cover automated rules on the scanned state, not full accessibility; add keyboard, focus and responsive checks. Review traces/screenshots for test credentials before sharing.

See the official [Playwright waiting API](https://playwright.dev/docs/api/class-page#page-wait-for-load-state), [sharding guide](https://playwright.dev/docs/test-sharding), and [Cypress Testing Library commands](https://testing-library.com/docs/cypress-testing-library/intro/). No other reference files or analyzer scripts are bundled with this skill.
