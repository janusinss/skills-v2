---
name: prompt-enhancer-backend
description: "Expand a backend concept into an API and data-layer spec: schemas, auth, queues, and master prompt. Use for backend-only specs; for full-stack use prompt-enhancer."
---

# Prompt Enhancer: Backend & Data

Turns a backend concept into a Harness-Mode `./PRODUCT.md` spec (APIs, schemas, auth, concurrency, jobs, verification) and copy-ready Master Prompt.

## Core Directives

1. **Zero Fluff**: Lead with the system spec and build contract. Use `->` or `→` for flows (never LaTeX).
2. **Modern Typed Backend Stack Default**: Unless locked, default to Node.js/TypeScript (Route Handlers / Hono / Fastify + Prisma/Drizzle + Zod), FastAPI (Python 3.12+ + SQLAlchemy 2.0 + Pydantic v2), or Go (1.22+ + sqlc/pgx) + PostgreSQL. Preserve the existing stack when refactoring.
3. **Full Surface Coverage (P0-P3)**: Enumerate every endpoint, table, migration, job, webhook, and middleware without "etc." truncation. Build P0 first; keep clean service and schema boundaries for P1-P3.
4. **Disambiguation**: Skip questions after [spec-driven-delivery](../spec-driven-delivery/SKILL.md) `clarify`, codebase recon, or a clear brief. Standalone on an ambiguous prompt (e.g., *"notifications"* -> push vs. email drip vs. in-app feed), ask at most 1 `ask_question` (<=5 options).
5. **Harness Rule Mesh & Routing** (load 0-1 specialist on demand):
   - **Full-Stack Specs**: Delegate UI + API systems to [prompt-enhancer](../prompt-enhancer/SKILL.md).
   - **Systems Vocabulary**: Load [references/systems-correctness-vocabulary.md](references/systems-correctness-vocabulary.md) for exact concurrency, consistency, determinism, verification, and backpressure invariants.
   - **Core Rules & Loop**: [backend.md](../../rules/backend.md), [security.md](../../rules/security.md), [penetrating-and-testing.md](../../rules/penetrating-and-testing.md), [learned-invariants.md](../../rules/learned-invariants.md), [spec-driven-delivery](../spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`), [continuous-agent-loop](../continuous-agent-loop/SKILL.md) (`harness.mjs contract init`, `verify run`, **16-check `harness-code-gate.cjs`**).
   - **Specialists**: [api-patterns](../api-patterns/SKILL.md), [architecture-patterns](../architecture-patterns/SKILL.md), [backend-dev-guidelines](../backend-dev-guidelines/SKILL.md), [database-design](../database-design/SKILL.md), [postgres-best-practices](../postgres-best-practices/SKILL.md), [auth-implementation-patterns](../auth-implementation-patterns/SKILL.md), [api-security-best-practices](../api-security-best-practices/SKILL.md), [observability-engineer](../observability-engineer/SKILL.md), [test-driven-development](../test-driven-development/SKILL.md), [fix-security-vulnerabilities-with-strix](../fix-security-vulnerabilities-with-strix/SKILL.md).

## 5-Phase Backend Pipeline

1. **Domain & Layering ([backend.md](../../rules/backend.md) §1)**: Pick architecture (modular monolith, microservices, serverless, event-driven), actors, and transport/service/repository boundaries. Flow: `Ingest -> Edge Validate -> Authorize -> Transaction -> Persist -> Respond`.
2. **API & Capability Catalog (P0-P3)**: P0 Core Schemas, Migrations & Auth (build first); P1 State Transitions, Allowlisted Search/Sort & Pagination; P2 Admin, RBAC, Audit & Exports; P3 Queues, Crons, Webhooks, Integrations & Tenant Caching.
3. **Schema & Concurrency ([backend.md](../../rules/backend.md) §2)**: UUIDv7/v4/NanoID PKs, tenant FKs (`organization_id`/`user_id`, explicit `ON DELETE RESTRICT`/`CASCADE`; ban untyped polymorphic FKs), targeted `WHERE`/`JOIN`/`ORDER BY` indexes, sequential migrations (no ad-hoc DDL; `.env` git-ignored + `.env.example`). Wrap multi-step writes in `BEGIN`/`COMMIT`/`ROLLBACK` with `SELECT ... FOR UPDATE`, per-entity mutexes (including `PATCH`), or version/ETag locks (re-read after `await`).
4. **Security, Pooling & Gates**:
   - **Security ([security.md](../../rules/security.md))**: Delegate static roots/banners, uniform `"Invalid credentials"`, `extra: forbid`/HPP validation, parameterized queries + allowlisted identifiers, `shell: false`, Argon2id/bcrypt, tiered rate limits, rotated CSPRNG sessions + CSRF + Passkeys, tenant-scoped BOLA/IDOR (`404` cross-tenant) + per-route RBAC, magic-byte uploads outside webroot, SSRF CIDR/metadata DNS blocking, TLS 1.2+, CORS allowlists, and CSP/HSTS.
   - **Pooling & Observability ([backend.md](../../rules/backend.md) §1, §3)**: Shared TCP pool with exit release and `503` fallback (exempt: SQLite and HTTP/serverless SDKs); structured JSON logs with request IDs; `/health` (`200`/`503`); zero prod stack traces.
   - **Verification ([continuous-agent-loop](../continuous-agent-loop/SKILL.md), [penetrating-and-testing.md](../../rules/penetrating-and-testing.md))**: `harness.mjs contract init`, `verify run` + **16-check `harness-code-gate.cjs`**, mid-tx rollback check, dependency audit, negative probes (`401/403/404/400/413/429`), and authorized Strix runs (`run.json` fail-closed) patched via [fix-security-vulnerabilities-with-strix](../fix-security-vulnerabilities-with-strix/SKILL.md).
5. **Synthesize**: Write Sections 1-4 to `./PRODUCT.md` and emit Section 5 as the standalone Master Prompt.

## Output Layout

````markdown
# Backend Architecture & Data Spec: [Product]

## 1. Domain, Stack & Services
- **Pattern & Stack**: [Modular Monolith | Microservices | Serverless | Event-Driven] | [Node/TS | FastAPI | Go + PostgreSQL]
- **Actors & Flow**: [Users, Org Admins, Service Accounts, Webhooks] | `Ingest -> Validate -> Authorize -> Transaction -> Persist -> Respond`

## 2. API & Capability Matrix (P0-P3)
| Tier | Domain | Semantic Endpoints & Jobs | Contract & Rate Limit |
|---|---|---|---|
| **P0** | [Auth & CRUD] | `POST /api/v1/auth/login`, `GET/POST /api/v1/resource` | `extra: forbid` + tiered limit |
| **P1-P3** | [Workflows / Admin / Async] | `PATCH .../:id/status`, `/admin/audit-log`, `/webhooks/:p` | Guards, RBAC, idempotency |

## 3. Schema & State Machines
| Entity | Key Columns (UUID PK) | FKs, Cascade & Indexes | States |
|---|---|---|---|
| [Entity 1] | `id UUID PK`, `organization_id UUID FK`, `status` | 1:N (`ON DELETE RESTRICT`), `idx_org_status` | `Draft -> Active -> Archived` |

## 4. Auth, Infra & Jobs
- **Auth & Infra**: [JWT | Session | OAuth2 | API Key] per `security.md`; TCP pool (`503` fallback; exempt SQLite/HTTP SDKs), `/health`, JSON logs, `{ "error": { "code", "message", "requestId" } }`.
- **Async & Integrations**: Idempotent jobs/DLQ; external `https://` allowlist + SSRF DNS pre-check.

---

## 5. AI-Feedable Backend Master Prompt

```markdown
Build a production-ready backend for [Product Name / Type].

### Vision, Stack & Roadmap
- **Objective**: [System goal, data flows, outcome]
- **Stack**: [Typed Node/TS | FastAPI | Go + PostgreSQL] split into transport/service/repository layers (`backend.md`)
- **Build P0 First (Preserve Boundaries for P1-P3)**:
  - **P0**: [Schemas, migrations, auth, core CRUD] | **P1**: [Transitions, allowlisted search/sort] | **P2**: [Admin RBAC, audit, exports] | **P3**: [Queues, webhooks, integrations, cache]

### Data, Security & Verification Contract
- **Data & Concurrency (`backend.md`)**: UUID PKs, tenant FKs (`ON DELETE RESTRICT`/`CASCADE`), targeted indexes, sequential migrations, `.env.example`, TCP pool (`503` fallback; exempt SQLite/HTTP SDKs), `BEGIN`/`COMMIT`/`ROLLBACK` + `SELECT ... FOR UPDATE` / mutex / version locks (re-read after `await`), `/health`, JSON logs, zero prod stack traces.
- **Security (`security.md`)**: Stripped banners, blocked dotfiles, uniform `"Invalid credentials"`, `extra: forbid` + HPP defense, 100% parameterized queries (allowlisted identifiers), `shell: false`, Argon2id/bcrypt + constant-time checks, tiered rate limits, rotated CSPRNG sessions + CSRF, tenant-scoped BOLA/IDOR (`404` cross-tenant) + per-route RBAC, magic-byte uploads outside webroot, SSRF CIDR/metadata DNS blocking, TLS 1.2+, explicit CORS allowlists, CSP/HSTS.
- **Gates (`continuous-agent-loop`, `penetrating-and-testing.md`)**: `harness.mjs contract init`, `verify run` + `16-check harness-code-gate.cjs`, mid-tx rollback check, dependency audit, negative tests (`401/403/404/400/413/429`), and authorized Strix runs (`run.json` fail-closed) patched via `fix-security-vulnerabilities-with-strix`.
- **Business Rules & Edge Cases**: [Validation rules, locking, cascade/idempotency edge cases]
```
````
