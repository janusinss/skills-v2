---
name: "spec-driven-delivery"
description: "Run spec-driven delivery with clarify, read-only analyze, post-build converge, and brownfield spec extraction. Use when writing, auditing, verifying, or extracting behavioral specs before or after implementation."
license: "MIT"
---

# Spec-Driven Delivery

Zero-dependency specification workflow adapted from `github/spec-kit` (MIT) plus brownfield extraction:
1. **`clarify`**: Resolve ambiguities in `<= 5` targeted questions and write answers into `spec.md`.
2. **`analyze`**: Read-only cross-artifact drift audit across `spec.md`, `plan.md`, and `tasks.md`.
3. **`converge`**: Post-build gap check against diffs and tests, appending gaps to `tasks.md`.
4. **Brownfield extraction**: Mine flat behavioral specs (`openspec/specs/<capability>/spec.md`) from existing code.

**Workspace Handoff:** **Harness Mode** passes finalized specs into `harness.mjs contract init` (`allowed_paths` + acceptance criteria); **Designer Mode** aligns UI specs with `PRODUCT.md` and `DESIGN.md` tokens before Variant Lab and build.

## Context Isolation Rule
Run all four phases inline in the main context—never with `context: fork`. Forked sub-contexts can drop or truncate large multi-artifact reasoning outputs when returning to the parent turn, silently omitting drift findings or spec blocks. When delegating read-only scouting to a helper, have it write findings to a file or return compact line-anchored citations.

## Phase 1: `clarify` (Max-5 Ambiguity Pass)
1. Audit the draft spec across five axes:
   - **Actors & permissions**: Who invokes each behavior; unauthorized failure behavior.
   - **Domain & state boundaries**: Valid transitions, idempotency, concurrency, empty/edge inputs.
   - **Error behavior**: Exact status codes, error IDs, retry/rollback expectations.
   - **Non-functional budgets**: Latency, payload limits, retention, rate limits, accessibility targets.
   - **External boundaries**: Third-party contracts, webhook verification, feature flags, fallbacks (run [deep-research](../deep-research/SKILL.md) for unfamiliar external APIs, protocols, or competitor contracts before locking specs).
2. Skip questions already answered by code, repo rules, or defaults. Ask **at most 5** highest-impact ambiguities with A/B or multiple-choice options and a recommended default.
3. Write confirmed answers inline into affected `### Requirement:` / `### Invariant:` blocks and append a dated `## Clarifications` record:
```markdown
## Clarifications
### YYYY-MM-DD
- **Q:** How should duplicate webhooks be handled?
  **A:** Deduplicate by `event_id` within 24h and return `200 OK` without side effects.
```

## Phase 2: `analyze` (Read-Only Drift Audit)
Write **zero files**. Read `spec.md`, `plan.md`, `tasks.md` (plus referenced interfaces if brownfield), and check:
1. **Coverage gaps**: Every `### Requirement:` / `#### Scenario:` maps to `plan.md` and `tasks.md`.
2. **Orphan scope**: `plan.md`/`tasks.md` items tracing to no requirement or invariant.
3. **Contract drift**: Entity names, enums, routes, error codes, and paths match verbatim across all three artifacts.
4. **Contradictions**: Conflicting constraints (e.g., atomic rollback in `spec.md` vs uncompensated async writes in `plan.md`).
5. **Underspecification**: Requirements lacking measurable `WHEN`/`THEN` outcomes or thresholds.
6. **Unverified invariants**: Every `### Invariant:` lacks a planned test, assertion, or DB constraint.

```markdown
## Cross-Artifact Analysis
| Severity | Category | Artifacts | Finding | Fix |
| :--- | :--- | :--- | :--- | :--- |
| CRITICAL | Coverage gap | spec.md -> tasks.md | `Requirement: Rate Limit Reset` has no task | Add task + test before coding |
| HIGH | Contract drift | spec.md vs plan.md | `ERR_EXPIRED` vs `TOKEN_EXPIRED` | Standardize on `TOKEN_EXPIRED` |

**Gate:** HOLD (1 CRITICAL, 1 HIGH) | GO (0 CRITICAL, 0 HIGH)
```

## Phase 3: `converge` (Post-Build Gap Check)
1. Inspect `spec.md`, `git diff` (or modified capability files), and executed tests.
2. Map each `### Requirement:`, `#### Scenario:`, and `### Invariant:` to enforcement (`FileName.methodName()`) and test anchor (`TestSuite.testCase()`).
3. Classify each item: **`VERIFIED`** (code + passing test match `WHEN`/`THEN`), **`PARTIAL`** (missing edge/error branch or test), **`UNBUILT`** (absent), or **`DRIFTED`** (contradicts spec).
4. Append every non-`VERIFIED` item to `tasks.md` under `## Convergence Follow-Up (YYYY-MM-DD)`:
   ```markdown
   - [ ] [UNBUILT] `Requirement: Revoke Session on Password Change` -> invalidate tokens in `AuthService.changePassword()` + test.
   - [ ] [PARTIAL] `Scenario: Expired invite link` -> add `410 Gone` branch + test in `tests/invites.spec.ts`.
   ```
5. Block completion until `UNBUILT == 0` and `DRIFTED == 0` (or explicitly deferred in writing).

## Phase 4: Brownfield Spec Extraction
Mine baseline truth into `openspec/specs/<capability>/spec.md` (`<= 500` lines/file; split broad capabilities). **Core rule:** flat list of `### Requirement:` (`WHEN` -> `THEN`) and `### Invariant:` (always true)—never type chapters (`## API Contracts`, `## Business Rules`).

### 1. Scope Discovery & Bounded Traversal
1. Scan manifests (`package.json`, `go.mod`, `pyproject.toml`, `pom.xml`) and entry points (`main.*`, `index.*`, `app.*`, `server.*`, `cmd/`, `src/main/`), skipping build/vendor dirs. Group by shared first-level dependencies into kebab-case capabilities and confirm which capability to mine first.
2. **Sample-and-Expand**: Read entry points first, then trace one level down synchronous call chains for guards, transitions, validations, calculations, auth/ownership checks, DB constraints, events, and rollbacks. Stop at external boundaries (DB/HTTP/queue), after 3 consecutive empty files, or at 15 files; record unread files in `<!-- deferred: file1.ts, file2.ts -->`.

### 2. Flat Spec Template & Metadata Rules
Write only to `openspec/specs/<capability>/spec.md`:

```markdown
# Spec: [capability-name]
> Source: [key files analyzed]
> Last verified: YYYY-MM-DD (commit abc1234)

### Requirement: [behavior name]
<!-- id: FileName.methodName -->
<!-- entities: EntityA, EntityB -->
<!-- depends_on: [optional: same-spec Requirement] -->
<!-- triggers: [optional: same-spec Requirement] -->
<!-- enforced: FileName.methodName() -->

[Concise SHALL/MUST statement.]

#### Scenario: [scenario name]
<!-- test: [optional: TestClass.testMethod()] -->
- **WHEN** [precise inputs, state, context]
- **THEN** [observable return, state change, side effect, error]

### Invariant: [invariant name]
<!-- entities: EntityA -->
<!-- enforced: FileName.methodName() -->
<!-- verified_by: [optional: TestClass.testMethod()] -->

[Condition that SHALL always hold.]
```
- **Structure & anchors**: `###` only for `Requirement:`/`Invariant:`; `#### Scenario:` required on Requirements, omitted on Invariants. Derive `id` from upstream `enforced` location (omit if unknown); record `depends_on`/`triggers` for direct synchronous same-spec calls only; flag ambiguities in `<!-- uncertainty: <reason> -->` instead of guessing or refactoring; stamp commit SHA in `Last verified`.

## Anti-Patterns
- Leaving `clarify` answers in chat; editing app files during `analyze` or extraction; using type chapters instead of flat blocks; skipping `converge`; setting `context: fork` on verbose spec audits.

## References
- Shared: [concise-planning](../concise-planning/SKILL.md), [deep-research](../deep-research/SKILL.md)
- Harness Mode: `test-driven-development`, `continuous-agent-loop` (`harness.mjs contract init`)
- Designer Mode: `prompt-enhancer-frontend`, `frontend.md` (`PRODUCT.md` / `DESIGN.md`)
