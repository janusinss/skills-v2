# CLAUDE.md

Instructions, operating rules, and engineering workspace routing for Anthropic Claude Code.

## 1. Rules
- **Action First**: Tool call, path, or diff on Line 1; zero intros/recaps/hedges. Max 5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Risk Gate**: **Fast Path** (1 file, `<20` lines, low risk) uses `PostToolUse`/`Stop` CPU hooks, zero subagents. **Full 6-Stage** (`>=3` modules, auth/sec/DB migration, or Strike-1 fail) runs contract -> receipt -> cold `skeptic`.
- **State/Breaker**: Read [learned-invariants.md](.claude/rules/learned-invariants.md) + `.harness/PROGRESS.md` on Full Path; log via `/learn` + `checkpoint`. Strike 2 -> `brain` (`architect`). Strike 3 -> STOP, ask before revert, give **Invalid Assumption** + **Diagnostic Check**.

## 2. Routing
- **Plan**: [spec](.claude/skills/spec-driven-delivery/SKILL.md) · [plan](.claude/skills/concise-planning/SKILL.md) · [research](.claude/skills/deep-research/SKILL.md)
- **Domain**: [backend](.claude/rules/backend.md) · [security](.claude/rules/security.md) · [pentest](.claude/skills/penetrating-and-testing/SKILL.md) · [invariants](.claude/rules/learned-invariants.md) · [learn](.claude/skills/learn/SKILL.md) · [swarm](.claude/rules/swarm.md)

## 3. Browser & CLI
- **Warm CDP**: [pw](.claude/skills/playwright-skill/SKILL.md) (`--daemon cdp --audit --no-screenshots`) + [ab](.claude/skills/agent-browser/SKILL.md) (`--cdp`). No scratch `.js`; artifacts in `scratch/`; `e2e-runner` owns CI.
- **CLI**: `agy-fast-mcp --cli` (`outline --skeleton`, `batch_search`, `run_checks` fail-fast).

## 4. `/swarm` & Model Routing
- **Skills-First & Advisor-First Routing**: Default to Skills for domain checklists; delegate specialized lifecycle work to [.claude/agents/](.claude/agents/) via `@<agent>` or slash commands (`/swarm`, `/learn`, `/plan`, `/tdd`, `/audit`, `/review`, `/eval`, `/contract`, `/verify`, `/flywheel`), or coordinate parallel `Agent` subagents (`isolation: "worktree"` for writers) via `/swarm` per [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator (UI Lead)**: Run `/swarm` on `sonnet` (preserving user UI effort; omit command `model:` frontmatter to protect prompt cache) with user-global `"advisorModel": "opus"` in `~/.claude/settings.json`. Zero `model: opus` frontmatter; reserve `Agent(model: "opus")` strictly for Strike-2 escalations after Opus advisor fails twice.

| Rung | Claude Code Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **Rung 1** *(Architects)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `architect` |
| **Rung 2** *(Review, Security & Complex)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `code-reviewer`, `agent-evaluator`, `security-auditor`, `skeptic`, `tdd-guide`, `penetration-tester` |
| **Rung 3** *(Routine Builders)* | `model: sonnet`, `effort: medium` (+ Opus advisor) | `build-resolver`, `e2e-runner` |
| **Rung 4** *(Recon)* | `model: haiku`, `effort: high` | `explorer` (fast read-only recon; never plans or edits) |

- **Closure Guard**: Native `SubagentStop` hook (`node .claude/scripts/swarm-subagent-guard.cjs`) verifies every subagent reports modified files or verified findings before closing.
- **Mandatory Triggers**: `@explorer` (`>= 3` files) -> `@architect` (non-trivial design/plan) -> `@tdd-guide` / `@build-resolver` / `@e2e-runner` (TDD, build repair, CI E2E) -> `@code-reviewer` + `@security-auditor` (+ `@penetration-tester` on auth/API/input) -> `@skeptic` / `@agent-evaluator` (cold verification before delivery).

## 5. 6-Stage Harness
Via [continuous-agent-loop](.claude/skills/continuous-agent-loop/SKILL.md) (`harness.mjs`):
1. `contract init` (+ `worktree spawn`).
2. Edit/TDD (`sensor check-file`).
3. `verify run` + 16-check `harness-code-gate.cjs` (`diff_sha256`).
4. Cold `skeptic-packet` -> `skeptic` -> `stamp-skeptic`.
5. §3 E2E + [eval](.claude/skills/agent-self-evaluation/SKILL.md).
6. `/learn`, `digest`, `checkpoint`.
