---
trigger: model_decision
description: Authorized pentesting, Strix scans, and pre-release critical-journey QA. Activate for dynamic pentesting, exploit validation, Strix runs, or pre-release audits.
---

# Penetrating & Pre-Release QA

Apply for authorized pentesting, Strix runs, exploit validation, or pre-release critical-journey QA. Mesh: [security.md](./security.md), [backend.md](./backend.md), [learned-invariants.md](./learned-invariants.md).

> [!CAUTION]
> **Auth & Safety**: Test only owned/written-authorized local dev or isolated staging targets with synthetic accounts (`tenant-a@example.com`, `tenant-b@example.com`). Exclude destructive routes (`/billing/*`, `/payments/*`, bulk delete).

## 1. Ownership, Skills & Strix Gate
- **[penetration-tester](../agents/penetration-tester.md)**: dynamic exploits, Strix runs, security suites. **Main agent**: ad-hoc warm CDP QA (`AGENTS.md` §3). **[e2e-runner](../agents/e2e-runner.md)**: CI E2E. **[security-auditor](../agents/security-auditor.md)**: read-only static review.
- **Skills (`1-2` on demand)**: [strix](../skills/penetration-testing-with-strix/SKILL.md), [audit](../skills/security-audit/SKILL.md), [fix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md), [ci](../skills/ci-security-scanning-with-strix/SKILL.md), [pw](../skills/playwright-skill/SKILL.md), [ab](../skills/agent-browser/SKILL.md), [e2e](../skills/e2e-testing-patterns/SKILL.md).
- **Strix Gate**: Check `strix --version` + `docker info` (OSS) or `strix cloud` auth. If absent, report gap and fall back to `security-audit`, `curl`/`Invoke-WebRequest` probes, and repo security tests; never claim Strix ran.

## 2. Dynamic Security & Strix Execution
1. **Guardrails**: Probe auth/lockout, IDOR/RBAC, sessions/CSRF, injection, rate limits, uploads, SSRF, leaks, headers. Pass `-n` and `--max-budget <USD>` on OSS runs.
2. **Fail-Closed Check**: Inspect `strix_runs/<run>/run.json` (`status === "completed"` + `llm_usage.cost` vs `--max-budget` + coverage; truncated = unverified). **Tier 1 (Confirmed)**: reproducible PoC. **Tier 2 (Suspected)**: static risk only.
<!-- why: Exit code 0 can hide truncated or budget-exhausted Strix scans | repro: inspect strix_runs/<run>/run.json | expires: never -->
3. **Remediation & CI Gate**: Patch via `fix-security-vulnerabilities-with-strix`. Resolve `$diffBase` via `git symbolic-ref --quiet --short refs/remotes/origin/HEAD` (never hardcode `origin/main`) before `--scope-mode diff --diff-base $diffBase --max-budget 5`. Mark **Resolved** only when original PoC and re-scan both fail; wire `ci-security-scanning-with-strix` as a PR-diff SARIF gate.

## 3. Pre-Release Critical-Journey QA & Evidence
- **Journeys**: Verify auth/redirects, `403` gates, mutations, empty/error states, and `320/375/768/1280/1440px` (`0` overflow, `0` console/HTTP>=400, `>=44x44px` mobile targets, clean `--a11y`). Warm CDP per `AGENTS.md` §3; CI Playwright suites go to `e2e-runner`.
- **Evidence**: Target URL/env/exclusions, `run.json` receipt (or fallback note), Tier 1 PoCs + Tier 2 suspected items, and persona pass/fail matrix.
