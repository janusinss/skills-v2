---
name: prompt-enhancer
description: "Expand a raw product idea into a full-stack specification with data models, P0-P3 priorities, and master prompt. Use for full-stack specs; see -frontend/-backend for single-tier."
---

# Prompt Enhancer (Full-Stack Product & Systems Spec)

Turns any product concept (web app, CLI, SDK, mobile app, data pipeline, or platform) into a `./PRODUCT.md` spec and copy-ready Master Prompt.

## Core Directives

1. **Zero Fluff**: Lead with the objective and build contract; omit persona openers. Use `->` or `→` for flows (never LaTeX).
2. **Modern Stack Default**: Unless locked, default to Next.js App Router (React 19 + TS + Tailwind + shadcn/ui + Motion / `@bsmnt/scrollytelling` + GSAP) or Vite + React + TS + Tailwind for UI, plus Node/TS (Route Handlers / Hono / Fastify + Prisma/Drizzle + Zod), FastAPI (Python 3.12+ + SQLAlchemy 2.0 + Pydantic v2), or Go (1.22+ + sqlc/pgx) + PostgreSQL. Never default to vanilla HTML/CSS/JS unless requested.
3. **Priority Tiers & Data Grounding**: Catalog full scope across P0-P3 (build P0 end-to-end first; keep clean boundaries for P1-P3). Define UUIDv7/v4/NanoID PKs, tenant FKs (`ON DELETE RESTRICT`/`CASCADE`; no untyped polymorphic FKs), targeted indexes, and deterministic state machines.
4. **Disambiguation**: Skip questions after discovery/audit or when the brief is clear. Standalone on an ambiguous prompt (2+ distinct models), ask at most 1 `ask_question` (<=5 options).
5. **Mode-Safe Routing** (zero hardcoded links to mode-only files in this shared skill; load 0-1 specialist on demand):
   - **Shared Links**: [spec-driven-delivery](../spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`), [playwright-skill](../playwright-skill/SKILL.md), [agent-browser](../agent-browser/SKILL.md).
   - **Designer Mode (plain backticks)**: `starting-brandnew.md`, `starting-existing.md`, `frontend.md` (Track A/B/C, `start.mjs deal`, Variant Lab, `extract-taste` Remix, anti-50/50 heroes), `UI_Always.md` (`320/375/768/1280/1440px` + `1366x768`, `<80px` header, concentric radii, 8 states), `MOTION.md` (3-Track router, `@bsmnt/scrollytelling` + GSAP, surgical reduced-motion), `seo.md`, `prompt-enhancer-frontend` (`prompt-enhancer-frontend/references/product-ux-vocabulary.md`), `design-taste-frontend`, `extract-taste`, `be-delusional`, `motionsites-web-builder`, `scrollytelling`, `3d-web-experience`, `anti-ai-slop` (32-check `designer-craft-gate.cjs`), `impeccable`, `unslop`, `avoid-ai-writing`, `web-accessibility`.
<!-- edition-agy-only-start -->
   - **Designer Mode AGY Media**: `nano-banana.md`, `nano-banana-parallax`, `nano-banana-assets` (art-directed NB3 visuals & parallax plates per `frontend.md` conflict table).
<!-- edition-agy-only-end -->
   - **Harness Mode (plain backticks)**: `backend.md`, `security.md`, `penetrating-and-testing.md`, `learned-invariants.md`, `prompt-enhancer-backend` (`prompt-enhancer-backend/references/systems-correctness-vocabulary.md`), `continuous-agent-loop` (`harness.mjs`, 16-check `harness-code-gate.cjs`), `api-patterns`, `architecture-patterns`, `database-design`, `postgres-best-practices`, `auth-implementation-patterns`, `api-security-best-practices`, `observability-engineer`, `fix-security-vulnerabilities-with-strix`.

## 5-Phase Pipeline

1. **Scope & Direction**: Classify product type, actors, and core loop (`Trigger -> Action -> Mutation -> Value`). When Web UI exists (Designer Mode), select Track (`A`|`B`|`C`), `impeccable` Mode (`Persuade`|`Operate`|`Read`|`Experience`), `./DESIGN.md` source (`start.mjs deal` / `extract-taste` Remix), anti-50/50 hero archetype, and 3-5 Variant Lab mechanics (`motionsites-web-builder`).
2. **Feature Matrix (P0-P3)**: P0 Atomic MVP (build first), P1 Core Workflows, P2 Admin/RBAC/Audit, P3 Queues/Webhooks/Scale.
3. **Entities & State Machines**: UUID PKs, `organization_id`/`user_id` FKs, targeted indexes, valid transitions guarded by `BEGIN`/`COMMIT`/`ROLLBACK` and `SELECT ... FOR UPDATE` or version/ETag locks.
4. **Journeys & Mode Delegation**: Cover primary, exception, and admin flows across 5 states (`Success`, `Failure`, `Empty`, `Loading`, `403`).
   - **Designer Mode**: Delegate layout/5-viewport QA (`320/375/768/1280/1440px` + `1366x768`) to `UI_Always.md` + `frontend.md`; motion to `MOTION.md`; copy/anti-slop to `anti-ai-slop` + `avoid-ai-writing`; indexed routes to `seo.md`. Media: real Unsplash/Pexels/CDN photography (`photos.mjs`) with contrast scrims (`>=4.5:1`/`>=3.0:1`; Track A textless un-scrimmed) or `imagegen-frontend-web`; ban unverified placeholder/slop URLs.
<!-- edition-agy-only-start -->
   - **AGY Media Option**: Art-directed NB3 plates/relighting/morphs route through `nano-banana.md` per `frontend.md` conflict table.
<!-- edition-agy-only-end -->
   - **Harness Mode**: Delegate layering/TCP pooling/tx/`/health` to `backend.md`; edge validation/SQL/auth/BOLA-IDOR/uploads/SSRF/headers to `security.md`; Strix/negative tests/`harness.mjs` to `penetrating-and-testing.md` + `continuous-agent-loop`.
5. **Synthesize**: Write Sections 1-4 to `./PRODUCT.md` and emit Section 5 as the standalone Master Prompt.

## Output Layout

````markdown
# Product Specification: [Product]

## 1. Domain, Stack & Direction
- **Type & Stack**: [Type] | [Modern UI stack] + [Typed Node/TS | FastAPI | Go + PostgreSQL]
- **Actors & Loop**: [Personas] | [Trigger -> Action -> Mutation -> Value]
- **UI Direction (if Web UI)**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, `./DESIGN.md`, Hero `[anti-50/50]`, Variant Lab `[signature mechanic]`

## 2. Feature Matrix (P0-P3)
| Tier | Module | Capabilities | Acceptance |
|---|---|---|---|
| **P0** | [Core] | ... | Atomic MVP (build first) |
| **P1-P3** | [Workflows / Admin / Scale] | ... | Search, RBAC/audit, jobs/integrations |

## 3. Data Entities & State Machines
| Entity | Key Columns (UUID PK) | Tenant FK, Cascade & Indexes | States |
|---|---|---|---|
| [Entity 1] | `id UUID PK`, `organization_id UUID FK`, `status` | 1:N (`ON DELETE RESTRICT`), `idx_org_status` | `Draft -> Active -> Archived` |

## 4. Journeys & Verification Gates
- **Flows**: Primary, Exception, Admin across `Success`, `Failure`, `Empty`, `Loading`, `403`.
- **Gates**: Designer (`32-check designer-craft-gate.cjs`, warm CDP `320/375/768/1280/1440px` + `1366x768`); Harness (`harness.mjs`, `16-check harness-code-gate.cjs`, rollback & negative security tests `401/403/404/400/413/429`).

---

## 5. AI-Feedable Master Prompt

```markdown
Build a production-ready [Product Name / Type].

### Vision, Stack & Roadmap
- **Objective**: [Problem, actors, outcome]
- **Stack (Never Vanilla HTML/CSS/JS)**: [Next.js App Router + React 19 + TS + Tailwind + shadcn/ui + Motion / `@bsmnt/scrollytelling` + GSAP | Vite + React] + [Typed Node/TS | FastAPI | Go + PostgreSQL]
- **UI Direction (if UI)**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, `./DESIGN.md` in `:root`, anti-50/50 hero, Variant Lab signature mechanic
- **Build P0 End-to-End First (Preserve Boundaries for P1-P3)**:
  - **P0**: [All MVP capabilities] | **P1**: [Secondary flows] | **P2**: [Admin/RBAC/Audit] | **P3**: [Jobs/Webhooks/Integrations]

### Data, Journeys & Rules
- **Schema & Flows**: [Entity -> UUID PK, `organization_id` FK + `ON DELETE`, indexes, state machine]; Primary, Exception, Admin flows across `Success`, `Failure`, `Empty`, `Loading`, `403`.
- **UI Contract (if UI)**: Enforce `frontend.md`, `UI_Always.md`, `MOTION.md`, `seo.md`, `anti-ai-slop`, `impeccable`, `avoid-ai-writing` (real Unsplash/Pexels/CDN media with contrast scrims, no placeholder URLs, `<80px` header, concentric radii, 8 states, GPU-only motion + surgical reduced-motion, Arabic numerals, zero Tier 1A buzzwords). Gate: `32-check designer-craft-gate.cjs` + warm CDP `320/375/768/1280/1440px` + `1366x768`.
- **Backend/Security Contract (if API/Data)**: Enforce `backend.md`, `security.md`, `penetrating-and-testing.md` (layered transport/service/repo, sequential migrations, TCP pool `503` fallback, `BEGIN`/`COMMIT`/`ROLLBACK` + `SELECT ... FOR UPDATE`, `extra: forbid`, parameterized queries, Argon2id/bcrypt, rate limits, tenant BOLA/IDOR, CSRF/CSP/HSTS, upload/SSRF guards, `/health`, JSON logs). Gate: `harness.mjs` + `16-check harness-code-gate.cjs` + negative tests (`401/403/404/400/413/429`).
- **Business Rules & Edge Cases**: [Rules, formulas, concurrency/timeout handling]
```
````
