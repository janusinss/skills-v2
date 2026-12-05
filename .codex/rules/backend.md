> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Backend Architecture & Data Layer Standards

Apply to server architecture, data access, DB connections, APIs, and full-stack Harness builds. Defer to [security.md](security.md) for `.env`/secrets, input validation, auth/authz, and stack-trace suppression.

## Skill Dispatch Matrix
Read only the 1-2 skills matching the active task using the file-reading tool:

| Domain | Skills / Agents |
| :--- | :--- |
| **Problem Reframing & Deepening** | [move-37](../skills/move-37/SKILL.md) · [be-delusional](../skills/be-delusional/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) *(orthogonal reframing, 10x-100x leap scoping, and prompt deepening before `architect` / `spec-driven-delivery`)* |
| **API & Architecture** | [prompt-enhancer](../skills/prompt-enhancer/SKILL.md) · [prompt-enhancer-backend](../skills/prompt-enhancer-backend/SKILL.md) · [api-patterns](../skills/api-patterns/SKILL.md) · [backend-dev-guidelines](../skills/backend-dev-guidelines/SKILL.md) · [architecture-patterns](../skills/architecture-patterns/SKILL.md) · [untangle-codebase](../skills/untangle-codebase/SKILL.md) · [archify](../skills/archify/SKILL.md) *(diagrams on request)* |
| **Data & SQL** | [database-design](../skills/database-design/SKILL.md) · [postgres-best-practices](../skills/postgres-best-practices/SKILL.md) *(Postgres/SQL)* |
| **Backend Runtimes** | [nodejs-best-practices](../skills/nodejs-best-practices/SKILL.md) · [typescript-expert](../skills/typescript-expert/SKILL.md) · [javascript-pro](../skills/javascript-pro/SKILL.md) · [fastapi-templates](../skills/fastapi-templates/SKILL.md) · [django-pro](../skills/django-pro/SKILL.md) · [python-patterns](../skills/python-patterns/SKILL.md) · [async-python-patterns](../skills/async-python-patterns/SKILL.md) · [golang-pro](../skills/golang-pro/SKILL.md) · [go-concurrency-patterns](../skills/go-concurrency-patterns/SKILL.md) |
| **Web App & Extensions** | [frontend-developer](../skills/frontend-developer/SKILL.md) · [react-best-practices](../skills/react-best-practices/SKILL.md) · [react-patterns](../skills/react-patterns/SKILL.md) · [nextjs-best-practices](../skills/nextjs-best-practices/SKILL.md) · [nextjs-app-router-patterns](../skills/nextjs-app-router-patterns/SKILL.md) · [chrome-extensions](../skills/chrome-extensions/SKILL.md) |
| **Infra, QA & Delivery** | [mcp-builder](../skills/mcp-builder/SKILL.md) · [docker-expert](../skills/docker-expert/SKILL.md) · [architecture-decision-records](../skills/architecture-decision-records/SKILL.md) · [observability-engineer](../skills/observability-engineer/SKILL.md) · [test-driven-development](../skills/test-driven-development/SKILL.md) · [python-testing-patterns](../skills/python-testing-patterns/SKILL.md) · [test-fixing](../skills/test-fixing/SKILL.md) · [systematic-debugging](../skills/systematic-debugging/SKILL.md) · [lint-and-validate](../skills/lint-and-validate/SKILL.md) · [code-review-checklist](../skills/code-review-checklist/SKILL.md) · [git-pushing](../skills/git-pushing/SKILL.md) |
| **Subagents (`AGENTS.md` §4)** | [architect](../agents/architect.md) · [tdd-guide](../agents/tdd-guide.md) · [build-resolver](../agents/build-resolver.md) · [code-reviewer](../agents/code-reviewer.md) · [security-auditor](../agents/security-auditor.md) · [skeptic](../agents/skeptic.md) *(pair with [performance-profiling](../skills/performance-profiling/SKILL.md))* |

## Phase 0: Scope, Config & Migrations
1. **Scoping**: Define API contracts, schemas, and service boundaries before non-trivial builds. Render HTML `architecture`/`erd` diagrams via `archify` only on explicit request.
2. **Config & Migrations**: Keep non-sensitive keys in `.env.example`. Version schema changes in sequential migrations, never ad-hoc DDL.

## Pipeline Stages

### Stage 1: Boundaries, Connections & Caching
1. **Layering**: Separate transport handlers, domain services, and persistence repositories.
2. **Pooling (Relational/TCP Only)**: Use a shared pool with acquire/idle timeouts and scope-exit release for networked SQL/TCP stores (PostgreSQL, MySQL, MSSQL, Redis); never open per-request TCP connections. **Exempt**: SQLite, serverless HTTP DBs (Neon/Turso HTTP), and HTTP-API stores (DynamoDB, Firestore) reuse SDK/HTTP clients.
3. **Caching**: Cache read-heavy routes (Redis, LRU, `Cache-Control`/`ETag`) with tenant/user key isolation.

### Stage 2: Schema Integrity & Indexing
1. **Relational SQL**: Declare nullability, unique keys, and FKs with explicit `ON DELETE` (`RESTRICT`/`CASCADE`); avoid untyped polymorphic FKs. Validate non-relational schemas at the service boundary.
2. **Indexes**: Index frequent `WHERE`, `JOIN`, and `ORDER BY` predicates (or NoSQL access keys); avoid over-indexing write-heavy tables.

### Stage 3: Transactions & Concurrency
1. **Transactions**: Wrap multi-step writes in explicit transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) or atomic store batches.
2. **Concurrency**: Prevent lost updates via row locks (`SELECT ... FOR UPDATE`) or optimistic concurrency (version columns, ETags, conditional writes).

### Stage 4: Observability, Verification & Assertions
1. **Telemetry**: Emit structured JSON logs with request IDs and query latencies; flag slow queries and suppress production stack traces.
2. **Turbo Verification**: Run `harness.mjs verify run --task <id> --parallel` for concurrent acceptance commands; use `harness.mjs ab prepare` / `ab resolve` for blinded architectural comparisons.
3. **Runnable Assertions**:
   - **Rollback**: Force a mid-transaction error and assert zero partial writes persist.
   - **Health Probe**: Assert `/health` returns `200 OK` on passing store probe (`SELECT 1` or store ping/metadata) and `503 Service Unavailable` when unreachable/timed out.
