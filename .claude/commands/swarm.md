---
description: Coordinate parallel Agent subagents with disjoint file ownership, worktree isolation, and Sonnet-First lean roster routing
---
Follow [.claude/rules/swarm.md](.claude/rules/swarm.md) to orchestrate parallel `Agent` subagents for: $ARGUMENTS.
1. Run the coordinator on `sonnet` (preserving the user's UI effort; zero `model:` frontmatter).
2. Decompose the task into disjoint file-ownership slices and launch parallel writers with `isolation: "worktree"` (read-only scouts, reviewers, and evaluators run without worktree isolation).
3. Route specialists by Sonnet-First frontmatter defaults (`Rung 1–2: sonnet high`, `Rung 3: sonnet medium`, `Rung 4: haiku high`), reserving per-invocation `Agent(model: "opus")` strictly for Strike-2 escalations after two failed attempts at the same problem.
4. Rely on the native `SubagentStop` hook (`node .claude/scripts/swarm-subagent-guard.cjs`) for completion reporting, integrate completed worktree changes, and run verification before finishing.
