---
trigger: model_decision
description: Application security standards and source-code hardening. Activate when implementing or auditing auth, sessions, APIs, input parsing, uploads, SSRF, crypto, or headers.
---

# Application Security & Source-Code Hardening

Apply to auth, routing, APIs, uploads, headers, configs. Mesh: [backend.md](./backend.md), [learned-invariants.md](./learned-invariants.md), [penetrating-and-testing](../skills/penetrating-and-testing/SKILL.md). Mechanical checks (SQLi, XSS, cmd injection, deserialization, CORS wildcard+credentials, secrets/weak crypto, cookies/headers, SSRF fetch, timing-unsafe compare, stack leaks, `req.destroy()` on data, uncaught URL parse): **16-check `harness-code-gate.cjs`**. Agents: `AGENTS.md` §4.

**Skills (`0-1` on demand):** [audit](../skills/security-audit/SKILL.md), [api-sec](../skills/api-security-best-practices/SKILL.md), [vulns](../skills/top-web-vulnerabilities/SKILL.md), [auth](../skills/auth-implementation-patterns/SKILL.md), [web-api](../skills/modern-web-guidance/SKILL.md), [research](../skills/deep-research/SKILL.md) (CVE/advisory/OWASP verification)

> [!CAUTION]
> **Auth & Safety**: Test only owned/written-authorized local dev or isolated staging targets with synthetic accounts (`tenant-a@example.com`, `tenant-b@example.com`). Exclude destructive routes (`/billing/*`, `/payments/*`, bulk delete).

## 1. Surface & Parsing
- **Static Root & Enumeration**: Serve static files from dedicated public roots; disable dir listing; block `.git/`, `.env*`, `.htaccess`, lockfiles, `*.sql`/`*.sqlite`/`*.db`, logs, backups, configs. Return uniform statuses and generic auth errors ("Invalid credentials") without account-existence timing/message leaks.
- **Strict Validation**: Validate query/path/header/body via strict schemas (`strict()`/`extra: forbid`) rejecting unknown keys and duplicate params (HPP). Allowlist dynamic SQL identifiers (table/column/`ORDER BY`). Disable XXE/DTDs (`defusedxml`), ban SSTI, use `yaml.safe_load()`.

## 2. Auth, Sessions & IDOR / RBAC
- **Limits & Sessions**: Tier per-IP/account rate limits + backoff. Hash passwords with Argon2id (OWASP params) or bcrypt (`cost >= 12`). Use CSPRNG tokens (`>=128` bits), rotate IDs on login/privilege change/logout, enforce anti-CSRF or `Origin`/Fetch-Metadata on cookie mutations. Check `modern-web-guidance` for Passkeys (WebAuthn).
- **IDOR / RBAC**: Scope every read/write/delete to the verified principal/tenant (`WHERE id = :id AND organization_id = :auth_org_id`); return `404` on cross-tenant lookups. Never trust client `user_id`/`org_id`/`role`; pair opaque IDs (UUIDv7/v4/NanoID) with per-route RBAC.
<!-- why: Missing tenant predicate lets authenticated users read/mutate other orgs by guessing IDs | repro: negative cross-tenant 404 test | expires: never -->

## 3. Uploads, SSRF & Browser Hardening
- **Uploads**: Verify magic bytes (`file-type`/`python-magic`/`finfo`), MIME/ext allowlist + size cap, randomize filenames, store outside webroot or separate-origin object storage (block local `php`/`phtml`/`phar` -> `403`; serve `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`).
- **SSRF & CSP**: Block loopback, RFC 1918, metadata (`169.254.169.254`, `fe80::/10`), single-label hosts, non-HTTP(S); pre-resolve DNS and re-validate IPs on manual redirects. Emit per-request CSP nonces/hashes (`object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`). Emit HSTS only on verified prod HTTPS covering all subdomains.
<!-- why: DNS rebinding and 302 redirects bypass naive hostname-only SSRF blocklists | repro: redirect-to-metadata negative test | expires: never -->

## 4. Verification & Handoff
- **Deps & Negative Tests**: Run `npm`/`pip`/`composer`/`cargo` audit or `govulncheck` (High/Critical block unless accepted). Test `401` unauth, `404`/`403` cross-tenant, `400` unknown keys/injection/invalid dates, `413` overflow, headers, `429` bursts.
- **Static Audit Router (`security-audit`)**: Run `node .agents/skills/security-audit/advise.cjs --repo <checkout>`; route PR diffs -> [DIFF-REVIEW.md](../skills/security-audit/DIFF-REVIEW.md), module audits -> [UNIT-REVIEW.md](../skills/security-audit/UNIT-REVIEW.md), pre-build -> [THREAT-MODEL.md](../skills/security-audit/THREAT-MODEL.md) + [FRAMEWORK-DEFAULTS.md](../skills/security-audit/FRAMEWORK-DEFAULTS.md).
- **Dynamic Security Verification**: Route Strix + [strix-fix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md) to [penetrating-and-testing](../skills/penetrating-and-testing/SKILL.md).
