---
description: Initialize a pre-flight task contract and adaptive worktree using harness.mjs
---
Initialize a scoped task contract before editing files for: $ARGUMENTS.
1. Use @explorer (fast reconnaissance) and @architect to identify exact allowed file globs and acceptance commands.
2. Execute `node .claude/skills/continuous-agent-loop/scripts/harness.mjs contract init --task <id> --allow "<globs>" --cmd "<commands>" [--mode <adaptive|worktree|in-tree>]`.
3. For multi-file or parallel work, spawn an isolated worktree via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs worktree spawn --task <id>`.
