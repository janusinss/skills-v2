> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Application Security & Exploit Defense

Apply to auth, routing, APIs, uploads, headers, configs. Mesh: [backend.md](backend.md), [learned-invariants.md](learned-invariants.md), [penetrating-and-testing.md](penetrating-and-testing.md). Mechanical checks: **16-check `harness-code-gate.cjs`**; agents: `AGENTS.md` §4.

**Skills (`0-1` on demand):** [audit](../skills/security-audit/SKILL.md), [api-sec](../skills/api-security-best-practices/SKILL.md), [vulns](../skills/top-web-vulnerabilities/SKILL.md), [auth](../skills/auth-implementation-patterns/SKILL.md), [fe-sec](../skills/frontend-security-coder/SKILL.md), [web-api](../skills/modern-web-guidance/SKILL.md), [research](../skills/deep-research/SKILL.md) (CVE/advisory/OWASP verification)

## 1. Surface, Parsing & Injection
- **Static Root & Banners**: Serve static files from dedicated public roots; disable listing (`Options -Indexes`/`autoindex off`); block `.git/`, `.env*`, `.htaccess`, lockfiles, `*.sql`/`*.sqlite`/`*.db`, logs, backups, configs. Strip banners (`ServerTokens Prod`, `expose_php = Off`, `poweredByHeader: false`).
- **Enumeration**: Uniform statuses and generic auth errors ("Invalid credentials") without account-existence timing/message leaks.
- **Input & Injection**: Validate query/path/header/body via strict schemas (`strict()`/`extra: forbid`) rejecting unknown keys and duplicate params (HPP). Allowlist dynamic SQL identifiers (table/column/`ORDER BY`). Use native SDKs or `shell: false` arg vectors; disable XXE/DTDs (`defusedxml`), ban SSTI, use `yaml.safe_load()`.

## 2. Auth, Sessions & IDOR / RBAC
- **Limits & Crypto**: Tier per-IP/account rate limits + backoff (strict on auth/recovery/MFA). Hash via Argon2id (OWASP params) or bcrypt (`cost >= 12`); constant-time secret/HMAC checks.
- **Sessions, CSRF & Passkeys**: CSPRNG tokens (`>=128` bits), rotate IDs on login/privilege change/logout, enforce anti-CSRF or `Origin`/Fetch-Metadata on cookie mutations. Check `modern-web-guidance` (v1.0.5) for Passkeys (WebAuthn), `client-side-encryption`, and `digital-signatures`.
- **IDOR / RBAC**: Scope every read/write/delete to the verified principal/tenant (`WHERE id = :id AND organization_id = :auth_org_id`); return `404` on cross-tenant lookups. Never trust client `user_id`/`org_id`/`role`; pair opaque IDs (UUIDv7/v4/NanoID) with per-route RBAC.

## 3. Uploads, SSRF & Browser Hardening
- **Uploads**: Verify magic bytes (`file-type`/`python-magic`/`finfo`), MIME/ext allowlist + size cap, randomize filenames, store outside webroot or separate-origin object storage (block local `php`/`phtml`/`phar` -> `403`; serve `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`).
- **SSRF, TLS & CORS**: Block loopback, RFC 1918, metadata (`169.254.169.254`, `fe80::/10`), single-label hosts, non-HTTP(S); pre-resolve DNS and re-validate IPs on manual redirects. Enforce TLS 1.2+ (`301` prod) and explicit CORS allowlists (never wildcard/reflected origin + credentials).
- **CSP, HSTS & XSS**: Per-request CSP nonces/hashes + `'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` (relax only for dev HMR). Emit HSTS (`max-age=31536000; includeSubDomains; preload`) only on verified prod HTTPS covering all subdomains (omit on HTTP dev; omit `preload` until confirmed). Auto-escape; sanitize raw DOM sinks via DOMPurify, HTML Sanitizer API, or `modern-web-guidance` `sanitize-untrusted-html`.

## 4. Verification & Handoff
- **Deps**: `npm`/`pip`/`composer`/`cargo` audit or `govulncheck`; High/Critical block unless accepted.
- **Negative Tests**: Assert `401` unauth, `404`/`403` cross-tenant, `400` unknown keys/injection/invalid dates, `413` overflow (drain via `req.pause()`/`req.resume()`, never `req.destroy()`), headers, `429` bursts.
- **Static Audit Router (`security-audit`)**: Quick lookup/plan via `node .codex/skills/security-audit/advise.cjs --repo <checkout>`; route PR diffs -> [DIFF-REVIEW.md](../skills/security-audit/DIFF-REVIEW.md), module/full audits -> [UNIT-REVIEW.md](../skills/security-audit/UNIT-REVIEW.md), pre-build design -> [THREAT-MODEL.md](../skills/security-audit/THREAT-MODEL.md) + [FRAMEWORK-DEFAULTS.md](../skills/security-audit/FRAMEWORK-DEFAULTS.md).
- **Pentest**: Route Strix + [strix-fix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md) to [penetrating-and-testing.md](penetrating-and-testing.md).
