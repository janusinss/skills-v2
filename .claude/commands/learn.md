---
description: Record a bidirectional positive exemplar or negative anti-pattern into the Memory Flywheel
---
Follow [.claude/skills/learn/SKILL.md](.claude/skills/learn/SKILL.md) to capture a reusable insight for: $ARGUMENTS.
1. Classify the insight as a positive **exemplar** (verified technique, pattern, or workflow to repeat) or negative **regression** (bug root cause, user correction, or guardrail to prevent).
2. Stage first via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel record --kind <regression|exemplar> --source user --domain <domain> --scope-type <invariant|domain> --attribution <verified|isolated|confounded> --cue "<trigger>" --cause "<context>" --repro "<cmd>" --rule "<concrete_rule>"` (or stage directly under Section 5 of `.claude/rules/learned-invariants.md` when running without the harness script).
3. Replay and gate promotion: run `flywheel test --id <id>` before `flywheel promote --id <id>` (when no repro script applies, pass `--force-manual --evidence "<citation>"`; never use unverified `--promote`).
4. Maintain memory hygiene: vote outcomes via `flywheel feedback --id <id> --vote <helpful|harmful>`, graduate `>= 3`-hit domains via `flywheel digest --graduate <domain> --edition claude`, run `flywheel prune`, and validate with `surface check --edition claude`.
