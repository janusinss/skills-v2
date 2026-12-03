---
trigger: model_decision
description: Authorized security penetration testing, Strix vulnerability scans, and pre-release security plus critical-journey QA. Activate for dynamic pentesting, exploit validation, Strix runs, or pre-release security audits.
---

# Penetrating and Testing: Security Validation & Pre-Release QA

Apply for authorized pentesting, Strix runs, exploit validation, or pre-release security + critical-journey QA. Defensive coding lives in [security.md](./security.md).

> [!CAUTION]
> **Authorization & Safety**: Test only owned or written-authorized targets in local dev or isolated staging with synthetic accounts (`tenant-a@example.com`, `tenant-b@example.com`). Exclude destructive endpoints (`/billing/*`, `/payments/*`, bulk delete).

## 1. Role Ownership & Runtime Gate

- **[penetration-tester](../agents/penetration-tester.md)**: dynamic exploit validation, Strix runs, automated security test suites.
- **Main agent**: ad-hoc browser checks ([playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md)); never delegate ad-hoc browser QA to subagents (`AGENTS.md` §3).
- **[e2e-runner](../agents/e2e-runner.md)**: committed CI E2E suites. **[security-auditor](../agents/security-auditor.md)**: read-only static security review.

Read only the 1-2 needed skills via `read_file`:
- **Security**: [penetration-testing-with-strix](../skills/penetration-testing-with-strix/SKILL.md) · [application-security-testing](../skills/application-security-testing/SKILL.md) · [ethical-hacking-methodology](../skills/ethical-hacking-methodology/SKILL.md) · [security-audit](../skills/security-audit/SKILL.md) · [fix-security-vulnerabilities-with-strix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md) · [ci-security-scanning-with-strix](../skills/ci-security-scanning-with-strix/SKILL.md)
- **Browser / E2E**: [playwright-skill](../skills/playwright-skill/SKILL.md) · [agent-browser](../skills/agent-browser/SKILL.md) · [e2e-testing-patterns](../skills/e2e-testing-patterns/SKILL.md)

**Strix Gate**: check `strix --version` + `docker info` (OSS CLI) or `strix cloud` auth (Cloud). If `strix` or `docker` is absent, report the gap and run static review (`security-audit`), live `curl`/`Invoke-WebRequest` probes per [security.md](./security.md) Phase 7, and repo security tests; never claim Strix ran.

## 2. Area 1: Security & Penetration Testing

1. **Attack Surfaces**: Probe auth/lockout, BOLA/IDOR/RBAC, sessions/CSRF, injection (SQLi/NoSQLi/CMDi/SSTI), mass assignment/rate limits, uploads, SSRF, leaks, and headers per [security.md](./security.md).
2. **Strix Execution (PowerShell-Safe)**: Always pass `-n` and `--max-budget <USD>` on OSS CLI runs.
   ```powershell
   # OSS CLI
   strix -n -t ./ -t https://staging.example.com --scan-mode standard --max-budget 15 --instruction "Tenant A: userA@test.com. Tenant B: userB@test.com. Focus on IDOR/auth bypass. Exclude /billing."
   strix -n -t ./openapi.yaml -t https://api.staging.example.com --max-budget 20
   # Managed Cloud (no local Docker)
   strix cloud login
   strix cloud domains add --domain staging.example.com --asset-type web_app
   strix cloud domains verify <domain-id>
   strix cloud scans start --engagement-type live_test --domain-ids <domain-id> --wait
   strix cloud scans start --source .
   ```
3. **Fail-Closed Verification & Evidence**:
   - **Never trust exit `0` alone**: inspect `strix_runs/<run>/run.json` for `status === "completed"` AND check `llm_usage.cost` vs `--max-budget` + report coverage; mark truncated runs unverified.
   - **Tier 1 (Confirmed)**: reproducible PoC (`curl`/script/HTTP trace). **Tier 2 (Suspected)**: static risk without live proof.
4. **Remediation & Diff-Scoped Re-Test**:
   - Patch `strix_runs/<run>/vulnerabilities.json` (or `strix cloud vulns list`) via [fix-security-vulnerabilities-with-strix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md).
   - Detect the default branch (never hardcode `origin/main`):
     ```powershell
     $diffBase = (git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>$null)
     if (-not $diffBase) { throw "Set $diffBase to the base branch or re-test via --instruction." }
     strix -n -t ./ --scan-mode quick --scope-mode diff --diff-base $diffBase --max-budget 5
     ```
   - Mark **Resolved** only when both original PoC and re-scan confirm the exploit fails.

## 3. Area 2: Pre-Release Critical-Journey QA (Main Agent Only)

1. **Bounded Scope**: Test critical journeys (auth/redirects, role/`403` gates, primary mutations, empty/error recovery), not every page link.
2. **States & Viewport Floor**:
   - Verify baseline (`Default`, `Hover`, `Focus-Visible`, `Active`, `Disabled`) and async/form (`Loading`, `Error` with `aria-invalid`, `Success`) states with accessible labels and visible `:focus-visible` rings.
   - Audit `375x667`, `768x1024`, `1280x800` via `playwright-skill`: `--audit --no-screenshots --touch-targets --a11y --block-third-party --block-media` during loops; `--audit --screenshots scratch --format png-fast --touch-targets --a11y` for final evidence (zero overflow, zero console/HTTP>=400 errors, `>=44x44px` mobile targets, clean `--a11y`; screenshots in git-ignored `scratch/` only; zero scratch `.js` files).
3. **Warm-Browser CDP Handoff & Auth Reuse**:
   Detect URL (`--detect-url`), share one warm `chrome-headless-shell` (`--daemon cdp`), skip version checks (`AGENT_BROWSER_NO_VERSION_CHECK=1`), batch (`batch --bail --json`), delta-read (`snapshot -i --delta`), reuse auth (`state save` / `--state scratch/auth.json`), and `close`:
   ```powershell
   $env:AGENT_BROWSER_NO_VERSION_CHECK = "1"
   $url = (node .agents/skills/playwright-skill/run.js --detect-url).Trim()
   $cdp = (node .agents/skills/playwright-skill/run.js --daemon cdp).Trim()
   agent-browser --cdp $cdp --pin-tab --state scratch/auth.json batch --bail --json "open $url" "snapshot -i"
   agent-browser --cdp $cdp --pin-tab batch --bail --json "fill @e1 value" "click @e2" "snapshot -i --delta" "errors" "console"
   node .agents/skills/playwright-skill/run.js --audit --cdp $cdp --screenshots scratch --format png-fast --touch-targets --a11y
   agent-browser --cdp $cdp close
   ```
   For high-frequency DOM checks, run `playwright-skill --batch` against the warm daemon.
4. **Fast CI E2E Gate (`e2e-runner`)**:
   Committed Playwright suites (`e2e-testing-patterns`) require `fullyParallel: true`, `workers: process.env.CI ? '50%' : undefined`, `chromium-headless-shell`, worker-scoped API `storageState`, `routeFromHAR`, `animations: 'disabled'`, and PR runs scoped via `--project=chromium --only-changed="$diffBase" --shard=x/y` with `blob` reporting (`< 60 s` target; full matrix nightly).

## 4. Audit Report Template

Check boxes only after recording evidence; list blocked/unverified paths explicitly:

```markdown
# Penetrating & Pre-Release QA Report
- **Target / Env**: [URL/Path] ([Local/Staging]) | **Tooling**: [Strix OSS / Cloud / Manual curl / Playwright+agent-browser]
- **Strix Run Check**: [run.json status + cost vs --max-budget, or N/A] | **Excluded / Blocked**: [Paths]
| Journey / Route | Persona | Auth/403 & States | Audit (375-1280px, --a11y) | Status |
| :--- | :--- | :---: | :---: | :--- |
| `/login` -> core flow | Anon/User/Admin | PASS/FAIL | PASS/FAIL | PASS/FAIL |
- **[CONFIRMED] VULN-01 (Sev, CWE)**: `<endpoint>` | PoC: `<curl>` | Fix: `<root cause>` | Re-test: `<PASS/FAIL>`
- [ ] High/Critical findings patched per `security.md` and re-tested (`run.json` completed; PoC fails).
- [ ] Critical journeys clean: zero console/HTTP>=400 errors and clean 375-1280px + `--a11y` audit.
- [ ] Blocked or unverified routes documented above.
```
