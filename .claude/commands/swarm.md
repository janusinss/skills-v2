---
description: Coordinate parallel Agent subagents with disjoint file ownership, worktree isolation, and Opus + Haiku lean roster routing
---
Follow [.claude/rules/swarm.md](.claude/rules/swarm.md) to orchestrate parallel `Agent` subagents for: $ARGUMENTS.
1. Run the coordinator inheriting the user's selected Opus reasoning effort (omit `model:` frontmatter and never override coordinator effort).
2. Decompose the task into disjoint file-ownership slices and launch parallel writers with `isolation: "worktree"` (read-only scouts, reviewers, and evaluators run without worktree isolation).
3. Route specialists by Opus + Haiku frontmatter defaults (`Rung 1: opus medium`, `Rung 2: opus low`, `Rung 3: haiku low`); workers, reviewers, and monitors use `low` or `medium` reasoning effort only (never `high` or `max`). Use `haiku` for quick non-coding tasks (README edits, doc lookups, lightweight triage).
4. Rely on the native `SubagentStop` hook (`node .claude/scripts/swarm-subagent-guard.cjs`) for completion reporting, integrate completed worktree changes, and run verification before finishing.
