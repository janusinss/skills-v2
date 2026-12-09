---
trigger: model_decision
description: Application security standards, attack surface minimization, and exploit defense. Activate when implementing or auditing auth, sessions, API endpoints, input handling, file uploads, cryptography, server configs, or security headers.
---

# Application Security & Exploit Defense Standards

Apply to routing, auth, APIs, uploads, headers, and server configs. Dynamic pentesting/Strix: [penetrating-and-testing.md](./penetrating-and-testing.md). Mechanical checks (SQLi/XSS/SSRF redirects, date rollover, cookies, headers, stack-leak/`x-powered-by`, `timingSafeEqual`, test-gaming) run via **16-check `harness-code-gate.cjs`**. Agents: `AGENTS.md` §4.

**Skills — Lazy-On-Demand Rule** (default to active domain rules alone on routine builds; open `0–1` specialist skill **only** when its specific capability is explicitly required): [security-audit](../skills/security-audit/SKILL.md) · [appsec-testing](../skills/application-security-testing/SKILL.md) · [ethical-hacking](../skills/ethical-hacking-methodology/SKILL.md) · [api-security](../skills/api-security-best-practices/SKILL.md) · [top-web-vulns](../skills/top-web-vulnerabilities/SKILL.md) · [auth-patterns](../skills/auth-implementation-patterns/SKILL.md) · [frontend-sec](../skills/frontend-security-coder/SKILL.md) · [modern-web](../skills/modern-web-guidance/SKILL.md)

## Phase 0: Attack Surface & Recon Defense
- **Routing & Exposure**: Serve static assets from dedicated public folders; disable directory listing (`Options -Indexes`/`autoindex off`) and block `.git/`, `.env*`, `.htaccess`, lockfiles, `*.sql`/`*.sqlite`/`*.db`, logs, backups, and configs. Strip server banners (`ServerTokens Prod`, `expose_php = Off`, `poweredByHeader: false`).
- **Enumeration**: Return uniform status codes and generic auth errors ("Invalid credentials") without account-existence timing or message leaks.

## Phase 1: Input Boundary & Parsing
- Validate query, path, header, and body via strict schemas (Zod, Pydantic, Joi, Valibot) rejecting unknown keys (`strict()`/`extra: forbid`) and duplicate params (HPP).
- Map dynamic SQL table/column/`ORDER BY` identifiers via server allowlists. Use native SDKs or `shell: false` arg vectors; disable XXE/DTDs (`defusedxml`), ban SSTI, and parse YAML via `yaml.safe_load()`.

## Phase 2: Auth, Sessions & Anti-Automation
- **Rate Limits & Passwords**: Tier per-IP/account rate limits with progressive backoff by risk (strict on auth/recovery/MFA). Hash with Argon2id (OWASP params) or bcrypt (cost `>=12`); compare secrets/HMACs in constant time (`timingSafeEqual`/`compare_digest`/`hash_equals`).
- **Sessions, CSRF & Passkeys**: Issue CSPRNG tokens (`>=128` bits), rotate IDs on login/privilege change/logout, and enforce anti-CSRF tokens or `Origin`/Fetch-Metadata checks on cookie-auth mutations. Check `modern-web-guidance` for Passkey (WebAuthn) Baseline support.

## Phase 3: Authorization (BOLA / IDOR / RBAC)
- Scope every read/write/delete to the server-verified principal/tenant (`WHERE id = :id AND organization_id = :auth_org_id`); return `404` on cross-tenant lookups. Never trust client-supplied `user_id`, `org_id`, or `role`.
- Prefer opaque IDs (UUIDv7/UUIDv4/NanoID) externally as defense-in-depth alongside server-side RBAC per route/resolver.

## Phase 4: File Intake & Upload Defense
- Verify binary magic bytes (`file-type`, `python-magic`, `finfo`), enforce MIME/extension allowlist + size cap, and save under randomized server filenames.
- Store outside webroot or in separate-origin object storage (S3/GCS/R2); if local, block script execution (`php`/`phtml`/`phar` -> `403`) and serve downloads with `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.

## Phase 5: Transport, CORS & SSRF
- **SSRF**: Block loopback, RFC 1918, cloud metadata (`169.254.169.254`, `fe80::/10`), single-label internal hosts, and non-HTTP(S) schemes; pre-resolve DNS and re-validate IPs on manual redirects.
- **TLS & CORS**: Enforce TLS 1.2+ with HTTP->HTTPS `301` in prod; use explicit CORS allowlists (never pair wildcard/reflected origins with credentials).

## Phase 6: Browser Hardening (CSP, HSTS & XSS)
- **CSP**: Use per-request nonces/hashes + `'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` over `'unsafe-inline'` (relax only for dev HMR).
- **HSTS Guard**: Emit `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` only on verified prod HTTPS with full subdomain HTTPS (omit on HTTP dev and omit `preload` until confirmed).
- **XSS**: Rely on framework auto-escaping; sanitize unavoidable raw DOM sinks via DOMPurify allowlist or native HTML Sanitizer API.

## Phase 7: Verification & Pentest Handoff
- **Dependencies**: Run `npm audit`/`pip-audit`/`composer audit`/`cargo audit`/`govulncheck`; High/Critical block release unless accepted.
- **Negative Tests**: Assert `401` unauth, `404`/`403` cross-tenant IDs, `400` unknown keys/injection/invalid dates, `413` body-size overflow (drain via `req.pause()`/`req.resume()`, never `req.destroy()`), security headers, and `429` auth bursts.
- **Pentest Handoff**: Route Strix scans and [fix-security-vulnerabilities-with-strix](../skills/fix-security-vulnerabilities-with-strix/SKILL.md) to [penetrating-and-testing.md](./penetrating-and-testing.md).
