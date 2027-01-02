---
trigger: model_decision
description: Backend architecture, data layer, and persistence standards. Activate for schemas, ORM queries, API routes, pooling, transactions, or data access.
---

# Backend Architecture & Data Layer

Apply to server code, data access, APIs, and Harness builds. Mesh: [learned-invariants.md](./learned-invariants.md), [security.md](./security.md), [penetrating-and-testing](../skills/penetrating-and-testing/SKILL.md). Mechanical checks (`SELECT *`, empty `catch`, mass assignment, SQLi, XSS, cmd injection, build suppressions): **16-check `harness-code-gate.cjs`**. Agents: `AGENTS.md` §4.

**Skills (`0-1` on demand):**
- **Arch**: [research](../skills/deep-research/SKILL.md), [move-37](../skills/move-37/SKILL.md), [ambitious](../skills/be-ambitious/SKILL.md), [prompt](../skills/prompt-enhancer/SKILL.md), [prompt-be](../skills/prompt-enhancer-backend/SKILL.md), [api](../skills/api-patterns/SKILL.md), [be](../skills/backend-dev-guidelines/SKILL.md), [arch](../skills/architecture-patterns/SKILL.md), [untangle](../skills/untangle-codebase/SKILL.md), [archify](../skills/archify/SKILL.md), [ADR](../skills/architecture-decision-records/SKILL.md)
- **Data**: [db](../skills/database-design/SKILL.md), [pg](../skills/postgres-best-practices/SKILL.md), [node](../skills/nodejs-best-practices/SKILL.md), [ts](../skills/typescript-expert/SKILL.md), [fastapi](../skills/fastapi-templates/SKILL.md), [django](../skills/django-pro/SKILL.md), [py](../skills/python-patterns/SKILL.md), [async-py](../skills/async-python-patterns/SKILL.md), [go-c](../skills/go-concurrency-patterns/SKILL.md)
- **Web/QA**: [r-perf](../skills/react-best-practices/SKILL.md), [react](../skills/react-patterns/SKILL.md), [next](../skills/nextjs-best-practices/SKILL.md), [next-app](../skills/nextjs-app-router-patterns/SKILL.md), [ext](../skills/chrome-extensions/SKILL.md), [mcp](../skills/mcp-builder/SKILL.md), [firecrawl-local](../skills/firecrawl-local/SKILL.md), [docker](../skills/docker-expert/SKILL.md), [obs](../skills/observability-engineer/SKILL.md), [perf](../skills/performance-profiling/SKILL.md), [tdd](../skills/test-driven-development/SKILL.md), [pytest](../skills/python-testing-patterns/SKILL.md), [dbg](../skills/systematic-debugging/SKILL.md), [lint](../skills/lint-and-validate/SKILL.md), [rev](../skills/code-review-checklist/SKILL.md), [git](../skills/git-pushing/SKILL.md)

## 1. Layering, Pooling & Caching
- **Contracts & Migrations**: Define API contracts/schemas first (`archify` for repo-evidenced diagrams; `untangle-codebase` before refactoring tangled modules); list non-secret keys in `.env.example`; use sequential migrations (no ad-hoc DDL).
- **Layering**: Split transport handlers, domain services, and persistence repositories.
- **Pooling (TCP Only)**: Shared pool with acquire/idle timeouts + scope-exit release (Postgres/MySQL/MSSQL/Redis; zero per-request TCP). Exempt: SQLite, HTTP/serverless SDKs (Neon/Turso HTTP, DynamoDB, Firestore).
<!-- why: Per-request TCP connections exhaust DB max_connections under burst traffic | repro: load test concurrent requests | expires: never -->
- **Caching**: Cache read-heavy routes (Redis/LRU/`Cache-Control`/`ETag`) with strict tenant/user isolation.

## 2. Schema, Transactions & Concurrency
- **Schema**: Declare nullability, unique keys, FKs with explicit `ON DELETE` (`RESTRICT`/`CASCADE`; no untyped polymorphic FKs); index `WHERE`/`JOIN`/`ORDER BY` without over-indexing writes (verify hotspots with `EXPLAIN (ANALYZE, BUFFERS)`).
- **Tx & Concurrency**: Wrap multi-step writes in `BEGIN`/`COMMIT`/`ROLLBACK` or atomic batches. Guard against lost updates via `SELECT ... FOR UPDATE`, per-entity mutexes on all mutators, or version/ETag checks; re-read state after `await` before mutating.
<!-- why: Check-then-act across await boundaries causes silent lost updates under concurrency | repro: parallel PATCH integration test | expires: never -->

## 3. Observability & Checks
- **Logs & Health**: Structured JSON logs (request ID, query latency, slow-query flags). `/health` returns `200` on passing store probe (`SELECT 1`/ping), `503` on failure/timeout.
- **Rollback**: Force a mid-tx error in tests; assert zero partial writes persist.
