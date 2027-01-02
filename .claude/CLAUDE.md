# CLAUDE.md

Instructions, operating rules, and engineering workspace routing for Anthropic Claude Code.

## 1. Rules
- **Action First**: Tool/path/diff Line 1; no intros/recaps/hedges. <=5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Batching**: Batch independent reads, searches, and checks in 1 parallel tool turn; use outlines + bounded line ranges over full files.
- **Risk Gate**: **Fast** (1 file, `<20` lines, low risk): `PostToolUse`/`Stop` CPU hooks, 0 subagents. **Full 6-Stage** (`>=3` modules, auth/sec/DB migration, Strike-1 fail): contract->receipt->cold `skeptic`.
- **State/Breaker**: Read [learned-invariants.md](.claude/rules/learned-invariants.md)+`.harness/PROGRESS.md` on Full Path; `/learn`+`checkpoint`. Strike 2->`brain` (`architect`). Strike 3->STOP, ask before revert, give **Invalid Assumption**+**Diagnostic Check**.

## 2. Routing
- **Plan**: [spec](.claude/skills/spec-driven-delivery/SKILL.md) · [plan](.claude/skills/concise-planning/SKILL.md) · [research](.claude/skills/deep-research/SKILL.md)
- **Domain**: [backend](.claude/rules/backend.md) · [security](.claude/rules/security.md) · [sec-verify](.claude/skills/penetrating-and-testing/SKILL.md) · [invariants](.claude/rules/learned-invariants.md) · [learn](.claude/skills/learn/SKILL.md) · [swarm](.claude/rules/swarm.md)

## 3. Browser
- **Warm CDP**: [pw](.claude/skills/playwright-skill/SKILL.md) (`--daemon cdp --audit --no-screenshots`) + [ab](.claude/skills/agent-browser/SKILL.md) (`--cdp`). No scratch `.js`; artifacts in `scratch/`; `e2e-runner` owns CI.

## 4. `/swarm` & Model Routing
- **Routing**: Skills for checklists; [.claude/agents/](.claude/agents/) via `@<agent>` or `/swarm`, `/learn`, `/plan`, `/tdd`, `/audit`, `/review`, `/eval`, `/contract`, `/verify`, `/flywheel`; parallel `Agent` (`isolation: "worktree"` for writers) per [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator (Opus + Haiku Only)**: `/swarm` inherits the user's selected Opus effort (omit `model:` and effort overrides). Workers, reviewers, and monitors use `opus` at `low` (default) or `medium` (complex/arch/sec/Strike-2), never `high` or `max`; quick non-coding tasks use `haiku`.

| Rung | Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **1** | `opus`, `medium` | `architect`, `security-auditor`, `skeptic`, `penetration-tester` |
| **2** | `opus`, `low` | `code-reviewer`, `agent-evaluator`, `tdd-guide`, `build-resolver`, `e2e-runner` |
| **3** | `haiku`, `low` (read-only) | `explorer` |

- **Guard**: `SubagentStop` (`node .claude/scripts/swarm-subagent-guard.cjs`) verifies reported files/findings.
- **Triggers**: Handle small searches/edits directly; delegate sizeable or independent work (`@explorer`/`@architect`/`@tdd-guide`/`@build-resolver`/`@e2e-runner`); Full path finishes with `@code-reviewer`+`@security-auditor` (+`@penetration-tester` auth/API/input) -> `@skeptic`/`@agent-evaluator`.
- **Test Cadence**: Run tests for changed files once and the full suite once at the end; skip extra benchmarks or re-running passing tests unless asked.
- **Independent Judgment**: Do independent thinking in multi-agent reviews; verify claims directly rather than blindly deferring to another agent's objection.

## 5. 6-Stage Harness
Via [continuous-agent-loop](.claude/skills/continuous-agent-loop/SKILL.md) (`harness.mjs`):
1. `contract init` (+ `worktree spawn`).
2. Edit/TDD (`sensor check-file`).
3. `verify run` + 16-check `harness-code-gate.cjs` (`diff_sha256`).
4. Cold `skeptic-packet` -> `skeptic` -> `stamp-skeptic`.
5. §3 E2E + [eval](.claude/skills/agent-self-evaluation/SKILL.md).
6. `/learn`, `digest`, `checkpoint`.
