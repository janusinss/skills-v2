> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Penetrating & Pre-Release QA

Apply for authorized pentesting, Strix runs, exploit validation, or pre-release critical-journey QA. Mesh: [security.md](security.md), [backend.md](backend.md), [learned-invariants.md](learned-invariants.md).

> [!CAUTION]
> **Auth & Safety**: Test only owned/written-authorized local dev or isolated staging targets with synthetic accounts (`tenant-a@example.com`, `tenant-b@example.com`). Exclude destructive routes (`/billing/*`, `/payments/*`, bulk delete).

## 1. Ownership, Skills & Strix Gate
- **[penetration-tester](../agents/penetration-tester.md)**: dynamic exploits, Strix runs, security suites.
- **Main agent**: ad-hoc warm CDP QA (`playwright-skill` + `agent-browser`; never delegate ad-hoc browser checks, `AGENTS.md` §3).
- **[e2e-runner](../agents/e2e-runner.md)**: CI E2E suites. **[security-auditor](../agents/security-auditor.md)**: read-only static review.

Load `1-2` skills on demand:
- **Security**: [strix](../skills/penetration-testing-with-strix/SKILL.md), [audit](../skills/security-audit/SKILL.md), [fix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md), [ci](../skills/ci-security-scanning-with-strix/SKILL.md)
- **Browser/E2E**: [pw](../skills/playwright-skill/SKILL.md), [ab](../skills/agent-browser/SKILL.md), [e2e](../skills/e2e-testing-patterns/SKILL.md)

**Strix Gate**: Check `strix --version` + `docker info` (OSS) or `strix cloud` auth. If absent, report gap and fall back to `security-audit` (`advise.cjs` plan + `DIFF-REVIEW.md` / `UNIT-REVIEW.md`), `curl`/`Invoke-WebRequest` probes (`security.md` §4), and repo security tests; never claim Strix ran.

## 2. Dynamic Security & Strix Execution
1. **Guardrails**: Probe auth/lockout, IDOR/RBAC, sessions/CSRF, injection, mass assignment/rate limits, uploads, SSRF, leaks, headers. Always pass `-n` and `--max-budget <USD>` on OSS CLI runs (full OSS/Cloud syntax in `penetration-testing-with-strix`).
2. **Fail-Closed Check**: Never trust exit `0` alone; inspect `strix_runs/<run>/run.json` (`status === "completed"` + `llm_usage.cost` vs `--max-budget` + coverage; truncated = unverified). **Tier 1 (Confirmed)**: reproducible PoC (`curl`/HTTP trace). **Tier 2 (Suspected)**: static risk without live proof.
3. **Remediation, Diff Re-Test & CI Gate**: Patch via `fix-security-vulnerabilities-with-strix`. Resolve `$diffBase` via `git symbolic-ref --quiet --short refs/remotes/origin/HEAD` (never hardcode `origin/main`; abort or use `--instruction` if unset) before `--scope-mode diff --diff-base $diffBase --max-budget 5`. Mark **Resolved** only when original PoC and re-scan both confirm failure; then wire `ci-security-scanning-with-strix` as a PR-diff SARIF CI gate.

## 3. Pre-Release Critical-Journey QA (Main Agent Only)
- **Scope**: Verify critical journeys (auth/redirects, `403` gates, mutations, empty/error states), async states, and `320/375/768/1280/1440px` (`0` overflow, `0` console/HTTP>=400, `>=44x44px` mobile targets, clean `--a11y`).
- **Handoff**: Warm CDP per `AGENTS.md` §3 (zero scratch `.js`; screenshots in `scratch/`). Delegate CI Playwright suites (`fullyParallel`, worker `storageState`, `routeFromHAR`, `--only-changed`, `< 60 s` PR gate) to `e2e-runner`.

## 4. Required Audit Evidence
- **Scope & Gaps**: Target URL/path, env, tooling, excluded routes, blocked/unverified paths.
- **Strix Receipt**: `run.json` `status === "completed"` + `llm_usage.cost` vs `--max-budget` (or fallback note).
- **Findings**: Tier 1 PoC (sev, CWE, endpoint, PoC, fix, re-test) + Tier 2 suspected items.
- **Journeys**: Persona pass/fail (`auth/403`, async states, `0` console/HTTP>=400, `320/375/768/1280/1440px` + `--a11y`).
