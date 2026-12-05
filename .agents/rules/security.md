---
trigger: model_decision
description: Application security standards, attack surface minimization, and exploit defense. Activate when implementing or auditing auth, sessions, API endpoints, input handling, file uploads, cryptography, server configs, or security headers.
---

# Application Security & Exploit Defense Standards

Apply when building or auditing routing, server configs, auth, APIs, data boundaries, uploads, or headers. Dynamic pentesting/Strix: [penetrating-and-testing.md](./penetrating-and-testing.md). Mechanical sink/header/cookie/SSRF-redirect/date-rollover checks are enforced automatically by the 13-check `harness-code-gate.cjs`.

**Skills & Agents** (read only 1-2 matching via `read_file`):
- **Audit / AppSec**: [security-audit](../skills/security-audit/SKILL.md) · [application-security-testing](../skills/application-security-testing/SKILL.md) · [ethical-hacking-methodology](../skills/ethical-hacking-methodology/SKILL.md) · [api-security-best-practices](../skills/api-security-best-practices/SKILL.md) · [top-web-vulnerabilities](../skills/top-web-vulnerabilities/SKILL.md)
- **Auth / Browser / Agents**: [auth-implementation-patterns](../skills/auth-implementation-patterns/SKILL.md) · [frontend-security-coder](../skills/frontend-security-coder/SKILL.md) · [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) · [security-auditor](../agents/security-auditor.md) · [penetration-tester](../agents/penetration-tester.md) · [code-reviewer](../agents/code-reviewer.md) · [skeptic](../agents/skeptic.md)

## Phase 0: Attack Surface & Recon Defense
1. **Routing & Exposure**: Use clean paths (no raw script extensions); serve static assets from dedicated public folders. Disable directory listing (`Options -Indexes` / `autoindex off`) and block web access to `.git/`, `.env*`, `.htaccess`, lockfiles/manifests, `*.sql`/`*.sqlite`/`*.db`, logs, backups, and configs.
2. **Fingerprint Suppression**: Strip server banners (`ServerTokens Prod` + `ServerSignature Off`, `expose_php = Off`, `app.disable('x-powered-by')`, `poweredByHeader: false`, `X-AspNet-Version`/`X-Runtime`).
3. **Errors & Enumeration**: Suppress raw SQL errors, stack traces, and internal paths in prod. Return uniform status codes and generic auth errors ("Invalid credentials") without account-existence timing or message leaks.

## Phase 1: Input Boundary & Injection Defense
1. **Schema & Date Validation**: Validate query, path, header, and body inputs with strict schemas (Zod, Pydantic, Joi, Valibot); forbid unknown keys (`strict()`/`extra: forbid`), reject/normalize duplicate params (HPP), and validate calendar dates strictly (`YYYY-MM-DD` round-trip, never raw V8 `Date.parse` rollover).
2. **SQL, Shell & Parsing**: Parameterize 100% of DB queries and map dynamic table/column/`ORDER BY` identifiers via server allowlists. Use native SDKs or `shell: false` arg vectors. Disable XML external entities/DTDs (`defusedxml`, keep PHP 8+ libxml defaults), ban SSTI, and parse untrusted payloads via JSON or `yaml.safe_load()`.

## Phase 2: Auth, Sessions & Anti-Automation
1. **Rate Limits**: Tier per-IP/account rate limits and progressive backoff by risk (strict on auth, recovery, MFA; bounded quotas on public mutations/search).
2. **Passwords & Timing**: Hash with Argon2id (OWASP params) or bcrypt (cost >= 12). Compare keys/tokens/HMACs in constant time (`crypto.timingSafeEqual()`, `hmac.compare_digest()`, `hash_equals()`).
3. **Sessions & CSRF**: Issue CSPRNG tokens (>=128 bits), rotate IDs on login/privilege change/logout, and set `Secure; HttpOnly; SameSite=Lax; Path=/` (`SameSite=Strict` for admin; omit `Secure` only on plain HTTP localhost). Enforce anti-CSRF tokens or `Origin`/Fetch-Metadata checks on cookie-auth mutations.
4. **Passkeys (WebAuthn)**: Query `modern-web-guidance` (`search`->`retrieve`) for Baseline support and fallbacks.

## Phase 3: Authorization (BOLA / IDOR / RBAC)
1. **Object-Level Authz**: Scope every read/write/delete to the server-verified principal/tenant (`WHERE id = :item_id AND organization_id = :auth_org_id`); return `404` on cross-tenant lookups to prevent existence enumeration. Never trust client-supplied `user_id`, `org_id`, or `role`.
2. **Opaque IDs & RBAC**: Prefer UUIDv7 (B-tree locality), UUIDv4, or NanoID on external URLs as defense-in-depth, never replacing server-side RBAC per route/resolver.

## Phase 4: File Intake & Upload Defense
1. **Validation & Naming**: Verify binary magic bytes (`file-type`, `python-magic`, `finfo`), enforce per-feature MIME/extension allowlist + size cap, and save under randomized server filenames.
2. **Isolation & Non-Execution**: Store outside webroot or in separate-origin object storage (S3/GCS/R2). If local, block script execution (`location ~* \.(php|phtml|phar)$ { return 403; }` / `<FilesMatch>` `Require all denied`) and serve downloads with `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.

## Phase 5: Transport, CORS & SSRF
1. **SSRF Defense**: Block loopback (`127.0.0.0/8`, `::1`), RFC 1918, cloud metadata (`169.254.169.254`, `fe80::/10`), single-label internal hosts, and non-HTTP(S) schemes; **pre-resolve DNS by default** and **re-validate IPs on manual redirects** (`redirect: 'manual'`).
2. **TLS & CORS**: Enforce TLS 1.2+ with HTTP->HTTPS `301` in prod. Use explicit CORS allowlists; never pair wildcard/reflected origins with credentials.

## Phase 6: Browser Hardening & Headers
1. **Security Headers**: Emit `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and framing defense (`frame-ancestors 'none'` + `X-Frame-Options: DENY`).
   - **CSP**: Use per-request nonces/hashes + `'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'` over `'unsafe-inline'`; relax `script-src`/`connect-src` only for dev HMR.
   - **HSTS Guard**: Emit `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` only on verified prod HTTPS with full subdomain HTTPS; omit on HTTP local dev and omit `preload` until confirmed.
2. **XSS Defense**: Use framework auto-escaping; sanitize any unavoidable raw DOM sink via DOMPurify allowlist or native HTML Sanitizer API (`modern-web-guidance`).

## Phase 7: Verification & Pentest Handoff
1. **Dependency Audits**: Run available audits (`npm audit`, `pip-audit`, `composer audit`, `cargo audit`, `govulncheck`); High/Critical findings block release unless accepted (report missing tools and inspect lockfiles).
2. **Negative Tests**: Assert `401` unauth, `404`/`403` cross-tenant IDs, `400` on unknown keys/injection payloads/invalid dates, `413` body-size overflow (draining via `req.pause()`/`req.resume()`, never `req.destroy()`), security headers, and `429` auth bursts.
3. **Pentest Handoff**: Hand off dynamic Strix scans and [fix-security-vulnerabilities-with-strix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md) patching to [penetrating-and-testing.md](./penetrating-and-testing.md).
