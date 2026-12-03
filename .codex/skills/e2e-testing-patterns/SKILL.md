---
name: "e2e-testing-patterns"
description: "Design deterministic Playwright and Cypress E2E test suites with page objects and network control. Use when writing E2E user-journey tests or fixing flake."
metadata:
  upstream-risk: "safe"
  upstream-source: "community"
  upstream-date_added: "2026-02-27"
---

# E2E Testing Patterns

Build reliable, fast, and maintainable end-to-end test suites that provide confidence to ship code quickly and catch regressions before users do.

## Use this skill when

- Implementing end-to-end test automation
- Debugging flaky or unreliable tests
- Testing critical user workflows
- Setting up CI/CD test pipelines
- Testing across multiple browsers
- Validating accessibility requirements
- Testing responsive designs
- Establishing E2E testing standards

## Do not use this skill when

- You only need unit or integration tests
- The environment cannot support stable UI automation
- You cannot provision safe test accounts or data

## Instructions

1. Identify critical user journeys and success criteria.
2. Build stable role/label locators and isolated worker-scoped test data (`request.post` API auth -> `.auth/worker-${workerIndex}.json` `storageState`; avoid per-test UI logins).
3. Implement deterministic tests with web-first assertions (`expect(locator).toBeVisible()`, never `waitForTimeout`, `networkidle`, or `waitForSelector`), `animations: 'disabled'`, `page.clock`, and `page.routeFromHAR(..., { notFound: 'fallback' })`. Diagnose retries instead of treating a retry pass as healthy.
4. Run PR CI fast (`< 60 s` target): `fullyParallel: true`, `workers: process.env.CI ? '50%' : undefined`, Chromium `headless-shell`, `--only-changed=origin/main`, `--shard=x/y`, and `blob` reporter + `merge-reports`. Run the full Firefox/WebKit/Mobile matrix nightly.

## Fast E2E Defaults (10x-100x Acceleration)

- **Parallel Workers & Lightweight Headless:** Enable `fullyParallel: true`, scale CI `workers` to `'50%'` (or `'75%'` on dedicated runners — never serialize with `workers: 1`), run Playwright's `chromium-headless-shell` (`headless: true`), and restrict `trace` and `video` to `'on-first-retry'`.
- **Worker-Scoped API `storageState`:** Authenticate once per parallel worker via `request.post('/api/auth/login')` into `.auth/worker-${workerIndex}.json`, eliminating `2-5 s` of UI login per test.
- **Deterministic Network & Motion Control:** Replay stable backend fixtures with `page.routeFromHAR(..., { notFound: 'fallback' })`, stub third-party analytics with `route.fulfill({ status: 200, body: '' })` (avoids unhandled rejection console errors caused by `route.abort()`), freeze motion via `animations: 'disabled'` / `reducedMotion: 'reduce'`, and control timers with `page.clock`. **Never** block fonts, stylesheets, or images during Visual Regression Testing (VRT) or Designer visual audits.
- **PR vs Nightly CI Split:** Gate PRs on Chromium (`headless-shell`) + `--only-changed=origin/main` + `--shard=x/y` + `reporter: [['blob'], ['github']]` + `npx playwright merge-reports` (`< 60 s` feedback). Schedule cross-browser Firefox/WebKit/Mobile suites nightly.

## Safety

- Avoid running destructive tests against production.
- Use dedicated test data and scrub sensitive output.

## Resources

- `resources/implementation-playbook.md` for detailed E2E patterns and templates.

## Worked example

Input: invalid login sometimes appears successful because the test reads the error before rendering finishes. Use a dedicated fixture account and assert `await expect(page.getByRole('alert')).toContainText('Invalid credentials')`. Run the test without retries and confirm the dashboard remains inaccessible. Expected: the failure state is observed reliably; a delayed error cannot silently pass.

## Inputs and prerequisites

An authorized test URL, isolated accounts/data, the installed browser runner and known success/failure states. The playbook uses project-specific routes and adapters; install only the dependencies your existing suite needs.

## Limitations

- A mocked backend or payment provider proves only the mocked boundary; retain separate real integration checks.
- Automated accessibility scans miss interaction and assistive-technology problems.
- Retries, larger timeouts and updated snapshots can hide regressions; preserve first-failure evidence.
- Browser tooling cannot validate a locked or unavailable interactive environment. Report that gap and continue independent tests.
