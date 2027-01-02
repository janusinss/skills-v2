# Swarm Orchestration & Opus + Haiku Model Routing (Claude Code)

Apply when running `/swarm`, orchestrating parallel `Agent` subagents, or assigning specialist models in Claude Code (VS Code Extension or Desktop App).

## 1. Execution Engine (Non-CLI)

- **Parallel `Agent` Subagents**: Launch independent workers via Claude Code's built-in `Agent` tool (works in VS Code and Desktop with zero tmux or CLI flags).
- **Worktree Isolation**: Pass `isolation: "worktree"` for parallel writers editing files or running builds; read-only scouts, reviewers, and evaluators omit worktree isolation.
- **Disjoint File Ownership**: Give each parallel writer a non-overlapping file list; never let two writers edit the same file.
- **Integration**: Review diffs, merge/apply worktree edits into the coordinator workspace, verify, and remove temp worktrees before finishing.
- **Avoid Experimental Agent Teams**: Prefer worktree `Agent` subagents over `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` on Windows, VS Code, and Desktop (no tmux panes; in-process fallback loses teammates on `/resume` and `/rewind`).

## 2. Coordinator Policy (UI Lead)

- **Inherit User Opus Effort**: `/swarm` coordinator inherits the user's selected Opus reasoning effort; never hardcode or override coordinator effort.
- **Protect Prompt Cache**: Omit `model:` from `/swarm` frontmatter (prevents double prompt-cache invalidation and turn-2 revert).
- **Coordinator Scope**: Decompose tasks, assign exclusive file ownership, synthesize findings, resolve Strike-2 failures, and deliver the final report.

## 3. Opus + Haiku Subagent Model Routing

Default to Skills for stack checklists; lean specialist agents under [.claude/agents/](../agents) pin `model:` and `effort:` frontmatter to this table (Opus + Haiku only; workers, reviewers, and monitors use `low` or `medium` reasoning effort only, never `high` or `max`):

| Rung | Model & Effort | Agents |
| :--- | :--- | :--- |
| **Rung 1 (Architecture & Complex Tasks)** | `model: opus`, `effort: medium` | `architect` |
| **Rung 2 (Workers & Reviewers)** | `model: opus`, `effort: low` | `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner` |
| **Rung 3 (Non-Coding Quick Lookup & Triage)** | `model: haiku`, `effort: low` | `explorer` |

- **Opus Effort Cap**: Coding, implementation, verification workers, monitors, and reviewers run on `opus` at `low` (standard default) or `medium` (complex multi-file, architecture, security, adversarial, or Strike-2); never pin `high` or `max` effort.
- **Quick Non-Coding Tasks**: Route README edits, simple doc lookups, and lightweight research/triage to `haiku`.
- **Precedence (Claude Code v2.1.251+)**: `Agent` tool `model:` > frontmatter `model:` > `CLAUDE_CODE_SUBAGENT_MODEL` > parent model. Never set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`.

## 4. Closure Guard (`SubagentStop` Hook)

- **Native Hook (No Polling Worker)**: `SubagentStop` runs `node .claude/scripts/swarm-subagent-guard.cjs` ([swarm-subagent-guard.cjs](../scripts/swarm-subagent-guard.cjs)); never spawn a polling monitor worker.
- **Completion Contract**: Every subagent must end with a non-empty summary of edits or findings; empty `last_assistant_message` exits `2` with a stderr prompt requiring a report.

## 5. Designer Scope Lock & Pointer Refs

- **6 Designer Roles Only**: Inside `/swarm`, spawn only the Designer roles the task needs, from these 6 (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via native `Agent` (`isolation: "worktree"` for writers) with zero untracked spawns.
- **Pointer-Only Reports**: Write long notes to `scratch/<topic>.md` and flag visuals as `Screenshot: <abs-path> | <10 words>`.
