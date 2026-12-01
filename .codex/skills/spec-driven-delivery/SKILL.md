---
name: "spec-driven-delivery"
description: "Run spec-driven delivery with clarify, read-only analyze, post-build converge, and brownfield spec extraction. Use when writing, auditing, verifying, or extracting behavioral specs before or after implementation."
license: "MIT"
---

# Spec-Driven Delivery

Run specification workflows without external tooling. This skill combines four zero-dependency phases adapted from `github/spec-kit` (MIT) and brownfield spec extraction:

1. **`clarify`**: Resolve spec ambiguities in at most 5 targeted questions and write answers back into the spec.
2. **`analyze`**: Run a read-only cross-artifact drift audit across `spec.md`, `plan.md`, and `tasks.md` before coding.
3. **`converge`**: Run a post-build gap check against real diffs and tests, appending unbuilt spec items back into `tasks.md`.
4. **Brownfield extraction**: Mine flat behavioral specs (`openspec/specs/<capability>/spec.md`) directly from existing code.

## Context Isolation Rule (Claude Code `#3185`)

Do **not** configure `context: fork` on verbose audit, convergence, or spec-mining skills. Under Claude Code issue `#3185`, forked sub-contexts can drop or truncate large multi-artifact reasoning outputs when returning to the parent turn, silently omitting drift findings or incomplete spec blocks.

- Run `clarify`, `analyze`, `converge`, and brownfield extraction inline in the main context.
- If delegating read-only codebase scouting to a helper, have the helper write its structured findings to a file or return compact line-anchored citations rather than a long prose summary.

---

## Phase 1: `clarify` (Max-5 Targeted Ambiguity Pass)

Eliminate silent assumptions before planning or coding.

### Procedure
1. Read the draft spec in full and check five ambiguity axes:
   - **Actors and permissions**: Who can invoke each behavior, and what fails on unauthorized access?
   - **Domain and state boundaries**: Valid transitions, idempotency, concurrency, empty or boundary inputs.
   - **Error and failure behavior**: Exact status codes, error identifiers, retry or rollback expectations.
   - **Non-functional budgets**: Latency, payload limits, retention, rate limits, accessibility targets.
   - **External boundaries**: Third-party contracts, webhook verification, feature flags, fallback behavior.
2. Skip any question already answered by existing code, repository rules, or industry defaults.
3. Select **at most 5** highest-impact ambiguities. Present them together with concrete A/B or multiple-choice options and mark a recommended default for each.
4. Once answered (or confirmed with defaults), **write every decision directly back into the spec**:
   - Update the affected `### Requirement:` or `### Invariant:` block inline.
   - Append a dated `## Clarifications` record so decisions never remain buried in chat history:

```markdown
## Clarifications

### YYYY-MM-DD
- **Q:** How should duplicate webhook deliveries be handled?
  **A:** Deduplicate by `event_id` within a 24h window and return `200 OK` without re-running side effects.
```

---

## Phase 2: `analyze` (Read-Only Cross-Artifact Drift Audit)

Audit alignment across `spec.md`, `plan.md`, and `tasks.md` before editing source code.

### Guardrails
- **Strictly read-only**: Write zero files during `analyze`.
- Read all three artifacts (and referenced codebase interfaces, if brownfield) before scoring.

### Six Drift Checks
1. **Coverage gaps**: Every `### Requirement:` and `#### Scenario:` in `spec.md` maps to at least one design section in `plan.md` and at least one concrete task in `tasks.md`.
2. **Orphan scope**: Flag tasks or architectural additions in `plan.md`/`tasks.md` that trace to no requirement or invariant in `spec.md`.
3. **Contract and terminology drift**: Entity names, enum values, routes, error codes, and file paths match verbatim across all three artifacts.
4. **Contradictions**: Flag conflicting constraints (for example, `spec.md` requires atomic rollback while `plan.md` queues async writes with no compensation).
5. **Underspecification**: Flag requirements missing measurable `WHEN`/`THEN` outcomes or testable thresholds.
6. **Unverified invariants**: Every `### Invariant:` has an explicit test, assertion, or database constraint planned in `tasks.md`.

### Output Format
```markdown
## Cross-Artifact Analysis

| Severity | Category | Artifacts | Finding | Fix |
| :--- | :--- | :--- | :--- | :--- |
| CRITICAL | Coverage gap | spec.md -> tasks.md | `Requirement: Rate Limit Reset` has no task | Add task + test before coding |
| HIGH | Contract drift | spec.md vs plan.md | Error code `ERR_EXPIRED` vs `TOKEN_EXPIRED` | Standardize on `TOKEN_EXPIRED` |

**Gate:** HOLD (1 CRITICAL, 1 HIGH) | GO (0 CRITICAL, 0 HIGH)
```

---

## Phase 3: `converge` (Post-Build Gap Check)

Verify that built code actually satisfies the spec instead of trusting commit summaries.

### Procedure
1. Read `spec.md`, the current `git diff` (or modified capability files), and the executed test files.
2. Map each `### Requirement:`, `#### Scenario:`, and `### Invariant:` to:
   - Enforcement location (`FileName.methodName()`).
   - Automated test anchor (`TestSuite.testCase()`).
3. Classify every spec item:
   - **`VERIFIED`**: Enforcement code and passing automated test exist and match the `WHEN`/`THEN` contract.
   - **`PARTIAL`**: Core path works, but an edge scenario, error path, or test anchor is missing.
   - **`UNBUILT`**: Spec item has no implementation in the workspace.
   - **`DRIFTED`**: Implementation contradicts the spec (state, error code, or side effect differs).
4. For every `PARTIAL`, `UNBUILT`, or `DRIFTED` item, append concrete follow-up items to `tasks.md` under `## Convergence Follow-Up`:

```markdown
## Convergence Follow-Up (YYYY-MM-DD)

- [ ] [UNBUILT] `Requirement: Revoke Session on Password Change` -> implement token invalidation in `AuthService.changePassword()` and add scenario test.
- [ ] [PARTIAL] `Scenario: Expired invite link` -> add `410 Gone` branch and test in `tests/invites.spec.ts`.
```

5. Do not mark delivery complete until `converge` reports zero `UNBUILT` and zero `DRIFTED` items (or the user explicitly defers them in writing).

---

## Phase 4: Brownfield Spec Extraction

When onboarding an existing codebase with no specs, extract baseline behavioral truth into `openspec/specs/<capability>/spec.md`.

**Core rule**: A spec is a flat list of behavioral assertions. Every behavior is either a `### Requirement:` (triggered `WHEN` -> `THEN`) or a `### Invariant:` (always true). Never group behaviors into type chapters such as `## API Contracts` or `## Business Rules`.

### Step 1: Scope Discovery
1. Scan package manifests (`package.json`, `go.mod`, `pyproject.toml`, `pom.xml`), framework configs, and top-level layout (ignore `node_modules`, `vendor`, `.git`, `dist`, `build`).
2. Identify entry points (`main.*`, `index.*`, `app.*`, `server.*`, `cmd/`, `src/main/`).
3. Group entry points that share first-level service dependencies into kebab-case capabilities (`orders`, `payments`, `user-auth`, `inventory`).
4. Present the capability list and confirm which capability to mine first. Never mine an entire large repository in one pass.

### Step 2: Sample-and-Expand Traversal
Control context usage on large modules with a bounded traversal:
1. **Sample**: Read entry files first (routers, controllers, service facades, public API surfaces).
2. **Expand**: Trace one level down each behavior's synchronous call chain to verify enforcement. Stop expanding when:
   - The call chain hits an external boundary (database query, HTTP client, message queue).
   - Three consecutive expanded files yield zero new behavioral assertions.
   - You have read 15 files for the capability.
3. **Defer**: Record remaining unread files in a bottom comment: `<!-- deferred: file1.ts, file2.ts -->`.

Mine assertions from public signatures, service guard clauses, status transitions, domain validations, pure calculations, auth/ownership checks, database constraints and asserts, event emissions, and rollback/compensation logic. Cross-validate docstrings against what callers actually rely on.

### Step 3: Flat Spec Format & Metadata Rules
Write only to `openspec/specs/<capability>/spec.md` during extraction. Keep each file at or below 500 lines; split broad capabilities into smaller specs.

```markdown
# Spec: [capability-name]

> Source: [key files analyzed]
> Last verified: YYYY-MM-DD (commit abc1234)

---

### Requirement: [behavior name]
<!-- id: FileName.methodName -->
<!-- entities: EntityA, EntityB -->
<!-- depends_on: [optional: prerequisite Requirement in same spec] -->
<!-- triggers: [optional: downstream Requirement in same spec] -->
<!-- enforced: FileName.methodName() -->

[Concise behavior statement using SHALL/MUST.]

#### Scenario: [scenario name]
<!-- test: [optional: TestClass.testMethod()] -->
- **WHEN** [precise condition: inputs, entity state, context]
- **THEN** [observable outcome: return value, state change, side effect, error]

---

### Invariant: [invariant name]
<!-- entities: EntityA -->
<!-- enforced: FileName.methodName() -->
<!-- verified_by: [optional: TestClass.testMethod()] -->

[Condition that SHALL hold at all times, regardless of triggers.]

> Last verified: YYYY-MM-DD (commit abc1234)
```

### Metadata & Extraction Guardrails
- **Two block types only**: Use `###` exclusively for `### Requirement:` and `### Invariant:`.
- **Scenario depth**: Always use four hashtags (`#### Scenario:`). Every Requirement needs at least one Scenario; Invariants have no Scenarios.
- **Stable anchor (`id`)**: Derive `<!-- id: FileName.methodName -->` from the most upstream `enforced` location so future delta specs (`## ADDED/MODIFIED/REMOVED Requirements`) match reliably even if prose titles change. Omit `id` if `enforced` is unknown.
- **Synchronous local links only**: Record `depends_on` and `triggers` only for directly traceable synchronous calls within the same capability spec. Never guess async or cross-module edges.
- **Flag, do not invent or refactor**: Record ambiguous or inconsistent code in `<!-- uncertainty: <reason> -->` at the bottom of the spec instead of guessing contracts or editing application code during mining.
- **Freshness anchor**: Record the current git commit SHA in `> Last verified: YYYY-MM-DD (commit <sha>)`.

---

## Anti-Patterns
- Leaving `clarify` answers in chat instead of writing them into `spec.md`.
- Editing application files during read-only `analyze` or brownfield extraction.
- Creating type-classification chapters (`## API Contracts`, `## Business Rules`) instead of flat Requirement/Invariant blocks.
- Skipping `converge` and assuming all scenarios were implemented because unit tests pass.
- Setting `context: fork` on verbose spec audits or convergence passes (violates `#3185` isolation rule).

## References
- [concise-planning](../concise-planning/SKILL.md)
- [test-driven-development](../test-driven-development/SKILL.md)
- [untangle-codebase](../untangle-codebase/SKILL.md)
