> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Learned Invariants & Memory Flywheel Guardrails

Loaded before planning, edits, or verification gates. Full workflows: [learn](../skills/learn/SKILL.md) (`/learn`) and [continuous-agent-loop](../skills/continuous-agent-loop/SKILL.md).

## 1. 3-Tier Flywheel, Caps & CLI

| Tier | Store | Caps & Rules |
| :--- | :--- | :--- |
| **Tier 1** | `.harness/evals/` (`regressions.jsonl`, `exemplars.jsonl`, `orchestration-metrics.jsonl`) | Append-only ledgers (`verify run`, [skeptic.md](../agents/skeptic.md), `evaluate.py`, user corrections) with `scope_type` (`invariant\|domain`) and `attribution` (`verified\|isolated\|confounded`). |
| **Tier 2** | This file (§3 invariants, §4 exemplars, §5 staged) | Soft caps: `<= 20` invariants, `<= 8` exemplars, `12 KB` (`12,288 B`). Hard cap: `24 KB` (`24,000 B`) fail-closed. Promotion requires `cue >= 12` chars, `rule >= 20` chars, non-confounded attribution, `harmful <= helpful`, and `flywheel test` PASS (or `--force-manual --evidence`). |
| **Tier 3** | `.codex/skills/project-<domain>/SKILL.md` | Graduate at `>= 3` verified hits or near `12 KB`, then prune superseded bullets. Keep project items local to target repos; commit only universal invariants in `Skills`. |

**`harness.mjs` Commands** (`node .codex/skills/continuous-agent-loop/scripts/harness.mjs ...`):
- `flywheel record [--kind <regression|exemplar>] --source <skeptic|verify|evaluator|user|swarm> --domain <d> --cue "<trigger>" --cause "<cause>" --rule "<rule>" --scope-type <invariant|domain> --attribution <verified|isolated|confounded> [--repro "<cmd>"]`
- `flywheel test --domain <d>` -> `flywheel promote --id <id>`; `flywheel feedback --id <id> --vote harmful` (auto-demotes when `harmful > helpful`).
- `memory brief --max-bytes 600` (relevance-gated `SessionStart` injection); `flywheel digest --graduate <domain>` (validates Tier-3 frontmatter); `flywheel prune` (expires stale 1-hit staged items); `surface check`.
- `verify run --task <id> --parallel` (concurrent acceptance commands); `ab prepare --task <id> --candidates "<label=path,...>" [--include-base]` & `ab resolve --task <id> --choice <A|B> --why "<text>"`.

## 2. Core Baseline Invariants

- **[Harness-Scope]**: Never edit outside active `allowed_paths` in `.harness/contracts/<task_id>.json` or mutate `.harness/receipts/**` and `.git/hooks/**` directly (`baseline-contract-gate`).
- **[Harness-Verification]**: Never claim completion, pass a gate, or commit without `.harness/receipts/<task_id>.json` having `status === "PASS"` and all `acceptance_commands` exiting `0` (`baseline-receipt-gate`).
- **[Harness-Skeptic]**: Never pass author prose or chat history to [skeptic.md](../agents/skeptic.md); evaluate only `.harness/context/<task_id>-brief.json` (Contract, raw `git diff`, Receipt) (`baseline-cold-skeptic`).
- **[Harness-Tests]**: Never weaken assertions, delete failing tests, or add `.skip`/`.todo` to force a green receipt (`baseline-anti-gaming`).
- **[Harness-Compaction]**: Log failed hypotheses and state in `.harness/PROGRESS.md` via `harness.mjs checkpoint` before compaction, escalation, or exit (`baseline-progress-ledger`).
- **[Security-Boundary]**: Reviewers, [security-auditor.md](../agents/security-auditor.md), and [skeptic.md](../agents/skeptic.md) stay strictly read-only during audits (`baseline-readonly-audit`).

## 3. Promoted Project Invariants

<!-- flywheel-promoted-rules-start -->
<!-- flywheel-promoted-rules-end -->

## 4. Promoted Positive Exemplars

<!-- flywheel-exemplars-start -->
<!-- flywheel-exemplars-end -->

## 5. Staged Candidates (Pending Promotion)

<!-- flywheel-staged-rules-start -->
<!-- flywheel-staged-rules-end -->
