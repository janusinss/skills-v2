---
description: Run deterministic receipt verification and cold-context @skeptic evaluation
---
Execute deterministic receipt verification and cold-context Skeptic review for: $ARGUMENTS.
1. Run `node .claude/skills/continuous-agent-loop/scripts/harness.mjs verify run --task <id> [--parallel]` and verify harness integrity via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs surface check --edition claude`.
2. Generate the sanitized brief via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs skeptic-packet --task <id> [--strict-boundary]`.
3. Invoke @skeptic on `.harness/context/<id>-brief.json` (Contract + Raw Diff + Receipt only, zero author commentary) and pipe its JSON verdict into `node .claude/skills/continuous-agent-loop/scripts/harness.mjs stamp-skeptic --task <id> --from-json -`.
4. When comparing candidate variants, run blinded baseline-inclusive selection via `harness.mjs ab prepare --task <id> --include-base` and unblind the winner with `harness.mjs ab resolve --task <id> --choice <slot>`.
