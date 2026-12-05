> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Learned Invariants & Memory Flywheel Guardrails

Loaded before planning, edits, or verification gates. Full workflows: [learn](../skills/learn/SKILL.md) (`/learn`) and [continuous-agent-loop](../skills/continuous-agent-loop/SKILL.md).

## 1. 3-Tier Flywheel & Caps

| Tier | Store | Caps & Rules |
| :--- | :--- | :--- |
| **Tier 1** | `.harness/evals/` (`regressions.jsonl`, `exemplars.jsonl`, `orchestration-metrics.jsonl`) | Append-only ledgers (`verify run`, [skeptic.md](../agents/skeptic.md), `evaluate.py`, user corrections) with `scope_type` (`invariant\|domain`) and `attribution` (`verified\|isolated\|confounded`). |
| **Tier 2** | This file (§3 invariants, §4 exemplars, §5 staged) | Soft caps: `<= 20` invariants, `<= 8` exemplars, `12 KB` (`12,288 B`). Hard cap: `24 KB` (`24,000 B`) fail-closed. Promotion requires `cue >= 12` chars, `rule >= 20` chars, non-confounded attribution, `harmful <= helpful`, and `flywheel test` PASS (or `--force-manual --evidence`). |
| **Tier 3** | `.codex/skills/project-<domain>/SKILL.md` | Graduate at `>= 3` verified hits or near `12 KB`, then prune superseded bullets. Keep project items local to target repos; commit only universal invariants in `Skills`. |

CLI subcommands (`flywheel record|test|promote|feedback|digest|prune`, `memory brief --max-bytes 600`, `verify run --parallel`, `ab prepare|resolve`, `surface check`) live in [continuous-agent-loop](../skills/continuous-agent-loop/SKILL.md). Scope guards, receipt gates, and mechanical code/test checks are enforced automatically by `harness.mjs` and the 13-check `harness-code-gate.cjs`.

## 2. Core Baseline Invariants

- **[Harness-Skeptic]**: Pass only `.harness/context/<task_id>-brief.json` (Contract, raw `git diff`, Receipt) to [skeptic.md](../agents/skeptic.md); never include author prose or chat history (`baseline-cold-skeptic`).
- **[Harness-Tests]**: Never weaken assertions, delete failing tests, or game mocks/loops to force a green receipt (`baseline-anti-gaming`).
- **[Harness-Compaction]**: Log failed hypotheses and state in `.harness/PROGRESS.md` via `harness.mjs checkpoint` before compaction, escalation, or exit (`baseline-progress-ledger`).
- **[Security-Boundary]**: Reviewers, [security-auditor.md](../agents/security-auditor.md), and [skeptic.md](../agents/skeptic.md) remain strictly read-only during audits (`baseline-readonly-audit`).

## 3. Promoted Project Invariants

<!-- flywheel-promoted-rules-start -->
<!-- flywheel-promoted-rules-end -->

## 4. Promoted Positive Exemplars

<!-- flywheel-exemplars-start -->
<!-- flywheel-exemplars-end -->

## 5. Staged Candidates (Pending Promotion)

<!-- flywheel-staged-rules-start -->
<!-- flywheel-staged-rules-end -->
