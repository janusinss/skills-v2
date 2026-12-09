> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Backend Architecture & Data Layer Standards

Apply to server architecture, data access, APIs, and Harness builds. Security/auth: [security.md](security.md). Mechanical checks (SQLi, error-swallowing, mass-assignment, stack-leak/`x-powered-by`, `timingSafeEqual`, test-gaming) run via **15-check `harness-code-gate.cjs`**. Agents: `AGENTS.md` §4.

**Skills — Lazy-On-Demand Rule** (default to active domain rules alone on routine builds; open `0–1` specialist skill **only** when its specific capability is explicitly required):
- **Arch**: [move-37](../skills/move-37/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · [prompt-enhancer](../skills/prompt-enhancer/SKILL.md) · [prompt-enhancer-backend](../skills/prompt-enhancer-backend/SKILL.md) · [api-patterns](../skills/api-patterns/SKILL.md) · [backend-dev-guidelines](../skills/backend-dev-guidelines/SKILL.md) · [architecture-patterns](../skills/architecture-patterns/SKILL.md) · [untangle-codebase](../skills/untangle-codebase/SKILL.md) · [archify](../skills/archify/SKILL.md) · [ADRs](../skills/architecture-decision-records/SKILL.md)
- **Data**: [database-design](../skills/database-design/SKILL.md) · [postgres](../skills/postgres-best-practices/SKILL.md) · [node](../skills/nodejs-best-practices/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [js](../skills/javascript-pro/SKILL.md) · [fastapi](../skills/fastapi-templates/SKILL.md) · [django](../skills/django-pro/SKILL.md) · [py](../skills/python-patterns/SKILL.md) · [async-py](../skills/async-python-patterns/SKILL.md) · [go](../skills/golang-pro/SKILL.md) · [go-conc](../skills/go-concurrency-patterns/SKILL.md)
- **Web/Infra/QA**: [fe](../skills/frontend-developer/SKILL.md) · [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [chrome-ext](../skills/chrome-extensions/SKILL.md) · [mcp](../skills/mcp-builder/SKILL.md) · [docker](../skills/docker-expert/SKILL.md) · [obs](../skills/observability-engineer/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md) · [tdd](../skills/test-driven-development/SKILL.md) · [pytest](../skills/python-testing-patterns/SKILL.md) · [test-fix](../skills/test-fixing/SKILL.md) · [debug](../skills/systematic-debugging/SKILL.md) · [lint](../skills/lint-and-validate/SKILL.md) · [review](../skills/code-review-checklist/SKILL.md) · [git](../skills/git-pushing/SKILL.md)

## Stage 0: Scope, Config & Migrations
- Define API contracts, schemas, and boundaries before non-trivial builds (`archify` HTML only when asked). Keep non-sensitive keys in `.env.example`; version schemas via sequential migrations, never ad-hoc DDL.

## Stage 1: Boundaries, Pooling & Caching
- **Layering:** Separate transport handlers, domain services, and persistence repositories.
- **Pooling (Networked SQL/TCP Only):** Shared pool with acquire/idle timeouts and scope-exit release (Postgres, MySQL, MSSQL, Redis); zero per-request TCP connections. Exempt: SQLite and HTTP/serverless SDK stores (Neon/Turso HTTP, DynamoDB, Firestore).
- **Caching:** Cache read-heavy routes (Redis, LRU, `Cache-Control`/`ETag`) with strict tenant/user key isolation.

## Stage 2: Schema Integrity & Indexing
- Declare nullability, unique keys, and FKs with explicit `ON DELETE` (`RESTRICT`/`CASCADE`; no untyped polymorphic FKs); validate non-relational schemas at service boundaries. Index frequent `WHERE`/`JOIN`/`ORDER BY` predicates without over-indexing writes.

## Stage 3: Transactions & Concurrency
- Wrap multi-step writes in explicit transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) or atomic batches.
- Prevent lost updates via `SELECT ... FOR UPDATE`, per-entity mutexes across all mutating handlers (including `PATCH`/state transitions), or optimistic version/ETag checks; re-read state after `await` before mutating.

## Stage 4: Observability & Runnable Assertions
- Emit structured JSON logs with request IDs and query latencies; flag slow queries.
- **Rollback:** Force a mid-transaction error and assert zero partial writes persist.
- **Health Probe:** Assert `/health` returns `200` on passing store probe (`SELECT 1`/ping) and `503` on failure/timeout.
