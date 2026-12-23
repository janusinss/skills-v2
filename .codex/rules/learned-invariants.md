> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Learned Invariants & Memory Flywheel

Read before planning, edits, or gates. Mesh: [backend.md](backend.md), [security.md](security.md), [penetrating-and-testing](../skills/penetrating-and-testing/SKILL.md). Workflows: [learn](../skills/learn/SKILL.md) (`/learn`), [continuous-agent-loop](../skills/continuous-agent-loop/SKILL.md).

## 1. 3-Tier Flywheel & Caps

| Tier | Store | Caps & Rules |
| :--- | :--- | :--- |
| **Tier 1** | `.harness/evals/` (`regressions`, `exemplars`, `orchestration-metrics` `.jsonl`) | Append-only ledgers (`verify run`, [skeptic.md](../agents/skeptic.md), `evaluate.py`, corrections) with `scope_type` (`invariant\|domain`) and `attribution` (`verified\|isolated\|confounded`). |
| **Tier 2** | This file (§3-§5) | Soft: `<= 20` invariants, `<= 8` exemplars, `12 KB` (`12,288 B`). Hard: `24 KB` (`24,000 B`) fail-closed. Promotion needs `cue >= 12`, `rule >= 20`, non-confounded attribution, `harmful <= helpful`, and `flywheel test` PASS (or `--force-manual --evidence`). |
| **Tier 3** | `.codex/skills/project-<domain>/SKILL.md` | Graduate at `>= 3` hits or near `12 KB`; prune superseded rules. Keep project items local to target repos; commit only universal invariants here. |

CLI (`flywheel record|test|promote|feedback|digest|prune`, `probe --task <id> --candidates 2 --model gemini-helium-high`, `memory brief --max-bytes 600`, `verify run [--serial]`, `ab prepare|resolve`, `surface check`) lives in `continuous-agent-loop`; gates run via `harness.mjs` + 16-check `harness-code-gate.cjs`. Shift-Left: `1.` deterministic check -> `2.` on-demand skill -> `3.` `<1`-line invariant (`<!-- why | repro | expires -->`). Keep §§3-5 clean in base H0.

## 2. Core Baseline Invariants
- **[Harness-Skeptic]**: Pass only `.harness/context/<task_id>-brief.json` (Contract, raw `git diff`, Receipt) to `skeptic.md`; zero prose/chat (`baseline-cold-skeptic`).
- **[Harness-Tests]**: Never weaken assertions, delete failing tests, or game mocks/loops (`baseline-anti-gaming`).
- **[Harness-Compaction]**: Log failed hypotheses/state in `.harness/PROGRESS.md` via `harness.mjs checkpoint` before compaction/escalation/exit (`baseline-progress-ledger`).
- **[Security-Boundary]**: Reviewers, [security-auditor.md](../agents/security-auditor.md), and `skeptic.md` stay read-only during audits (`baseline-readonly-audit`).

## 3. Promoted Project Invariants

<!-- flywheel-promoted-rules-start -->
<!-- flywheel-promoted-rules-end -->

## 4. Promoted Positive Exemplars

<!-- flywheel-exemplars-start -->
<!-- flywheel-exemplars-end -->

## 5. Staged Candidates (Pending Promotion)

<!-- flywheel-staged-rules-start -->
<!-- flywheel-staged-rules-end -->
