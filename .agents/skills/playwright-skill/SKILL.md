---
name: playwright-skill
description: "Automate browser checks with Playwright and Agent Browser CLI: warm-daemon layout audits, responsive screenshots, in-page a11y, CDP batch flows, and console monitoring. Use when verifying live web pages in a browser."
license: MIT
compatibility: Requires Node.js 20+, npm, and network access on first setup to install Playwright and Chromium.
metadata:
  author: lackeyjb
  version: "6.0.0"
allowed-tools: Bash(node:*) Bash(npm:*) Read Write
---

# Playwright Browser Automation

Write and execute focused Playwright checks with a warm headless-Chromium daemon,
5-slot pooled page fan-out, direct CDP accessibility trees, and single-roundtrip batch flows.

## Runner Path

Run the skill directly from the workspace path:

```bash
node .agents/skills/playwright-skill/run.js --audit
```

If installed in a different directory, substitute that path for `.agents/skills/playwright-skill`.

## Turbo Warm Daemon (`--daemon`)

`--audit`, `--batch`, `--ax`, and inline `-e`/`--stdin`/`-b` automatically reuse a persistent
idle-timed headless Chromium daemon (`127.0.0.1` token-authenticated TCP RPC + 5-slot page pool,
auto-exits after `PW_DAEMON_IDLE_MS`, default `120000` ms):

```bash
node .agents/skills/playwright-skill/run.js --daemon start   # pre-warm daemon + 5-page pool
node .agents/skills/playwright-skill/run.js --daemon status  # inspect pid, poolSize, cdpUrl
node .agents/skills/playwright-skill/run.js --daemon cdp     # print http://127.0.0.1:<port> for agent-browser
node .agents/skills/playwright-skill/run.js --daemon stop    # clean shutdown (0 lingering processes)
```

- Pass `--no-daemon` (or `PW_NO_DAEMON=1`) to run isolated one-shot checks in-process without the daemon.
- Share the warm Chromium browser directly with `agent-browser`:
  ```bash
  CDP=$(node .agents/skills/playwright-skill/run.js --daemon cdp)
  agent-browser --cdp "$CDP" open http://localhost:3000
  ```

## Workflow

1. **Responsive Layout, Network & In-Page A11y Audit (`--audit`)**:
   ```bash
   # Fast 5-viewport logic/overflow/touch/a11y check (single load, zero screenshots)
   node .agents/skills/playwright-skill/run.js --audit http://localhost:3000 --viewports 5 --no-screenshots --touch-targets --a11y

   # Full 5-viewport parallel lossless PNG visual audit (320, 375, 768, 1280, 1440px)
   node .agents/skills/playwright-skill/run.js --audit http://localhost:3000 --viewports 5 --screenshots scratch --format png-fast --touch-targets --a11y

   # Authenticated route via active agent-browser session (reuses tab, restores viewport)
   node .agents/skills/playwright-skill/run.js --audit --session "$SID" --touch-targets --a11y
   ```
   Always checks horizontal overflow (`scrollWidth > innerWidth`), `pageerror`, `console.error`, and HTTP `>=400` / `requestfailed` network failures, exiting non-zero on failure. Optional flags:
   - `--viewports <spec>`: `3` (`375,768,1280`, default), `5` (`320,375,768,1280,1440`), or explicit `320,375,1440` / `WxH,...`.
   - `--no-screenshots`: skips capture and uses single-load instant resize + single-pass `page.evaluate`.
   - `--screenshots <dir>` / `--screenshot-dir <dir>`: captures per-viewport full-page screenshots in parallel across the warm pool.
   - `--format <png-fast|jpeg|png>`: default `png-fast` (CDP lossless fast PNG); `jpeg` (quality 82); `png` (Playwright default).
   - `--wait-until <domcontentloaded|load|networkidle>`: default `domcontentloaded` (+ bounded `document.fonts.ready` when capturing screenshots); `--full-load` sets `load`.
   - `--block-third-party` / `--block-media`: blocks analytics/ads or video/audio via CDP `Network.setBlockedURLs` (never blocks fonts/images by default).
   - `--animations-disabled`: freezes CSS transitions/animations for deterministic screenshots.
   - `--a11y`: runs thorough in-page WCAG checks (and local `axe-core` if installed) on the active page with zero second Chrome spawn (`--a11y-cli` opts into legacy external `agent-browser a11y`).
   - `--touch-targets`: flags mobile interactive targets `< 44x44px` (with WCAG 2.5.8 inline prose-link exemption).
   - `--session <sid>` / `--cdp <url>` / `--storage-state <file>`: reuse authenticated browser sessions or storage state.
   - `--no-network-errors` / `--json`: ignore network failures or emit structured JSON output.

2. **Multi-Step Interactive Flows in One Roundtrip (`--batch`)**:
   Execute login, form submission, `@eN` accessibility-tree interactions, assertions, and audits in one warm-daemon call (`@file`, inline JSON, or stdin):
   ```bash
   node .agents/skills/playwright-skill/run.js --batch '[
     {"action":"goto","url":"http://localhost:3000/login"},
     {"action":"snapshot"},
     {"action":"fill","target":"@e1","value":"user@example.com"},
     {"action":"fill","target":"@e2","value":"secret"},
     {"action":"click","target":"@e3"},
     {"action":"wait","url":"**/dashboard"},
     {"action":"audit","viewports":"3","a11y":true},
     {"action":"errors","failOnErrors":true}
   ]'
   ```
   Supported actions: `goto`, `snapshot`, `fill`, `click`, `press`, `wait`, `eval`, `audit`, `errors`, `console`, `screenshot`, `state-save`, `state-load`, `block`.

3. **Direct CDP Accessibility Tree (`--ax`)**:
   Extract a compact `@e1..@eN` interactive accessibility tree via CDP `Accessibility.getFullAXTree`:
   ```bash
   node .agents/skills/playwright-skill/run.js --ax http://localhost:3000
   node .agents/skills/playwright-skill/run.js --ax --session "$SID" --json
   ```

4. **Inline Execution (`-e`, `--stdin`, `-b` / `--base64`)**:
   Run custom DOM/network assertions in-memory without writing scratch `.js` files. Pre-injects `chromium`, `firefox`, `webkit`, `devices`, and `helpers` with top-level `await` (automatically reuses the warm Chromium daemon unless `--no-daemon` is set):
   ```bash
   node .agents/skills/playwright-skill/run.js -e "const b = await chromium.launch({ headless: true }); try { const p = await b.newPage(); await p.goto('http://localhost:3000'); console.log(await p.title()); } finally { await b.close(); }"

   # Multi-line or PowerShell-safe execution via --stdin
   @'
   const browser = await chromium.launch({ headless: true });
   try {
     const page = await browser.newPage();
     await page.goto(await helpers.resolveTargetUrl());
     console.log(await page.title());
   } finally {
     await browser.close();
   }
   '@ | node .agents/skills/playwright-skill/run.js --stdin
   ```
   Pass base64-encoded JS via `-b <base64>` or `--base64 <base64>` when shell quoting is awkward.

5. **Parallel TCP Target Detection (`--detect-url`)**:
   Probes `127.0.0.1` / `::1` ports in parallel (`150ms` TCP timeout) then sends HTTP `HEAD` (`200ms`) only to open ports without loading Playwright:
   ```bash
   node .agents/skills/playwright-skill/run.js --detect-url
   ```

6. **Artifacts Policy**: Save screenshots strictly to `./scratch/*.png` (or `.jpg`) or the artifacts directory. Never write temporary `.js` scripts.

## Setup

Run once:

```bash
cd .agents/skills/playwright-skill && npm run setup
```

This installs Playwright and Chromium. Run `cd .agents/skills/playwright-skill && npm run install-all-browsers` when Firefox or WebKit is required.

## Current Playwright Patterns

Prefer user-visible locators in this order:
1. `page.getByRole()` with an accessible name
2. `page.getByLabel()` for form controls
3. `page.getByText()` for visible content
4. `page.getByTestId()` when a test contract exists

Actions auto-wait for actionability. Use web-first assertions or locator `waitFor()` instead of fixed sleeps.

```javascript
await page.getByLabel('Email').fill(process.env.TEST_EMAIL);
await page.getByLabel('Password').fill(process.env.TEST_PASSWORD);
await page.getByRole('button', { name: /sign in|log in/i }).click();
await page.waitForURL('**/dashboard');
await page.getByRole('heading', { name: /dashboard/i }).waitFor();
```

## Helpers

```javascript
const helpers = require(`${process.env.PW_SKILL_DIR}/lib/helpers`);

const url = await helpers.resolveTargetUrl();
const report = await helpers.auditLayout({
  url,
  viewports: '5',
  screenshotDir: 'scratch',
  format: 'png-fast',
  checkTouchTargets: true,
  a11y: true, // checkA11y: true also accepted as alias
});

const warmBrowser = await helpers.connectWarmBrowser({ autoStart: true });
const ax = await helpers.inspectAXTree(url);
const flow = await helpers.executeBatch([
  { action: 'goto', url },
  { action: 'snapshot' },
]);
```

Available helpers: `auditLayout`, `executeBatch`, `inspectAXTree`, `getCompactAXTree`,
`runInPageA11yAudit`, `captureScreenshotFast`, `connectWarmBrowser`, `parseViewportsSpec`,
`applyBlockingViaCdp`, `disableAnimations`, `agentBrowser`, `hasAgentBrowser`,
`resolveAgentBrowserBinary`, `detectDevServers`, `resolveTargetUrl`,
`getExtraHeadersFromEnv`, `launchBrowser`, `createContext`, `handleCookieBanner`,
and `takeScreenshot`.

- `auditLayout(options)`: resolves `url` (querying `--session` URL before port scanning), runs across `viewports` (`3`, `5`, or custom array/spec), checks horizontal overflow, `console.error`, `pageerror`, HTTP `>=400`/`requestfailed`, mobile touch targets (`checkTouchTargets: true`), in-page accessibility (`a11y: true` / `checkA11y: true`), and fast CDP screenshots (`screenshotDir`, `format: 'png-fast'|'jpeg'|'png'`).
- `agentBrowser(args, options)`: invokes native `agent-browser` synchronously with `AGENT_BROWSER_NO_VERSION_CHECK=1`, bypassing `.cmd` shims on Windows and auto-scoping `--session` unless `options.session` is provided or `false`.

## Configuration

- `PW_DAEMON_IDLE_MS`: idle shutdown timeout in ms for the warm Chromium daemon (default `120000`).
- `PW_NO_DAEMON`: set to `1` to disable warm daemon reuse globally.
- `PW_CDP_URL` / `PW_DAEMON_PORT`: automatically injected into `<script.js>` runs when the warm daemon is active.
- `PW_BROWSER`, `PW_CHANNEL`, `PW_EXECUTABLE_PATH`, `PW_HEADLESS`, `SLOW_MO`: browser launch overrides.
- `PW_HEADER_NAME` / `PW_HEADER_VALUE` / `PW_EXTRA_HEADERS`: extra HTTP headers.
- `PW_ARTIFACT_DIR`: default directory for `takeScreenshot()`.

See [API_REFERENCE.md](API_REFERENCE.md) for network interception, API mocking,
authentication state, video, visual checks, device emulation, and CI patterns.
