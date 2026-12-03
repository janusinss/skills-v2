---
description: Record a regression guardrail or positive exemplar into the Calibrated Dual-Store Memory Flywheel and checkpoint progress
---
Record a failure root cause, positive exemplar, or invariant and checkpoint task progress for: $ARGUMENTS (or use `/learn` for quick bidirectional insight capture).
1. Stage first via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel record --task <id> --kind <regression|exemplar> --source <skeptic|verify|evaluator|user|swarm> --domain <domain> --scope-type <invariant|domain> --attribution <verified|isolated|confounded> --cue "<trigger>" --cause "<root_cause_or_context>" --repro "<cmd>" --rule "<concrete_rule>"`.
2. Replay and gate promotion: run `node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel test --id <id>` before `node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel promote --id <id>` (when no repro script applies, pass `--force-manual --evidence "<citation>"` instead of unverified `--promote`).
3. Maintain signal hygiene: vote outcomes via `flywheel feedback --id <id> --vote <helpful|harmful>`, graduate `>= 3`-hit domains via `flywheel digest --graduate <domain> --edition claude`, prune stale items via `flywheel prune`, and validate via `surface check --edition claude`.
4. Update `.harness/PROGRESS.md` via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs checkpoint --task <id> --step "<completed_step>"`.
