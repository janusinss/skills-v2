# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

## 1. Rules
- **Action First**: Tool call, path, or diff on Line 1; zero intros/recaps/hedges. Max 5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Risk Gate**: **Fast Path** (1 file, `<20` lines, low risk) uses `PostToolUse`/`Stop` CPU hooks, zero subagents. **Full 6-Stage** (`>=3` modules, auth/sec/DB migration, or Strike-1 fail) runs contract -> receipt -> cold `skeptic`.
- **State/Breaker**: Read [learned-invariants.md](.codex/rules/learned-invariants.md) + `.harness/PROGRESS.md` on Full Path; log via `$learn` + `checkpoint`. Strike 2 -> `brain` (`architect`). Strike 3 -> STOP, ask before revert, give **Invalid Assumption** + **Diagnostic Check**.

## 2. Routing
- **Plan**: [spec](.codex/skills/spec-driven-delivery/SKILL.md) · [plan](.codex/skills/concise-planning/SKILL.md) · [research](.codex/skills/deep-research/SKILL.md)
- **Domain**: [backend](.codex/rules/backend.md) · [security](.codex/rules/security.md) · [pentest](.codex/skills/penetrating-and-testing/SKILL.md) · [invariants](.codex/rules/learned-invariants.md) · [learn](.codex/skills/learn/SKILL.md) · [swarm](.codex/rules/swarm.md)

## 3. Browser & CLI
- **Warm CDP**: [pw](.codex/skills/playwright-skill/SKILL.md) (`--daemon cdp --audit --no-screenshots`) + [ab](.codex/skills/agent-browser/SKILL.md) (`--cdp`). No scratch `.js`; artifacts in `scratch/`; `e2e-runner` owns CI.
- **CLI**: `agy-fast-mcp --cli` (`outline --skeleton`, `batch_search`, `run_checks` fail-fast).

## 4. `/swarm` & Model Routing
- **Skills-First & Multi-Agent V2 (`$swarm`, `$learn`)**: Default to Skills for domain checklists; spawn lean specialists from `.codex/agents/<role>.toml` (`[features.multi_agent_v2]` in `.codex/config.toml`) with `fork_turns: "none"` and native parent `wait` (`default_wait_timeout_ms = 30000`). Follow [.codex/rules/swarm.md](.codex/rules/swarm.md) and `$swarm` for parallel waves, and `$learn` for bidirectional invariants.
- **Coordinator**: Preserve user-selected `gpt-6.2-astra` (`xhigh`/`max`) or `gpt-6.2-sol` (`xhigh`/`max`) in UI/config; never auto-escalate.

| Rung / Tier | GPT / Codex Routing | Agents ([.codex/agents/](.codex/agents)) |
| :--- | :--- | :--- |
| **Rung 1** (`brain` architect) | `gpt-6.2-sol` (`high`; `xhigh` for complex multi-module architecture), `read-only` (`model_tier: reasoning`) | `architect` |
| **Rung 2** (`brain` reviewers/security + complex `builder`) | `gpt-6.2-sol` (`high`): `read-only` (`model_tier: reasoning`) / `workspace-write` (`model_tier: codex`) | Read-only: `code-reviewer`, `agent-evaluator`, `security-auditor`, `skeptic`; Writable: `tdd-guide`, `penetration-tester` |
| **Rung 3** (routine `builder`) | `gpt-6.2-sol` (`medium`), `workspace-write` (`model_tier: codex`) | `build-resolver`, `e2e-runner` |
| **Rung 4** (`reflex` recon) | `gpt-6.2-sol` (`medium`), `read-only` (`model_tier: mini`) | `explorer` (fast read-only recon; never plans or edits) |

- **Mandatory Triggers**: `explorer` (`>= 3` files) -> `architect` (non-trivial design/plan) -> `tdd-guide` / `build-resolver` / `e2e-runner` (TDD, build repair, CI E2E) -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic` / `agent-evaluator` (cold verification before delivery).

## 5. 6-Stage Harness
Via [continuous-agent-loop](.codex/skills/continuous-agent-loop/SKILL.md) (`harness.mjs`):
1. `contract init` (+ `worktree spawn`).
2. Edit/TDD (`sensor check-file`).
3. `verify run` + 16-check `harness-code-gate.cjs` (`diff_sha256`).
4. Cold `skeptic-packet` -> `skeptic` -> `stamp-skeptic`.
5. §3 E2E + [eval](.codex/skills/agent-self-evaluation/SKILL.md).
6. `$learn`, `digest`, `checkpoint`.
