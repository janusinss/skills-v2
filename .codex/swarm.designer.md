# Codex Swarm Policy (Desktop App & VS Code Extension)

Apply when running `$swarm` or spawning Multi-Agent V2 subagents in Codex Desktop or VS Code.

## 1. Execution Engine & Configuration

- **Multi-Agent V2**: Enable `[features]` (`multi_agent = true`) and `[features.multi_agent_v2]` in `.codex/config.toml` ([config.example.toml](../config.example.toml)).
- **Native Role Profiles**: Spawn from `.codex/agents/<role>.toml` for pinned `model`, `model_reasoning_effort`, `sandbox_mode`, and `developer_instructions`.
- **No Parent Effort Inheritance**: Pass `fork_turns: "none"` on every `spawn_agent` call so children use their `.toml` profile instead of parent `xhigh`/`max` effort.
- **Native Parent Wait**: Use parent `wait` (`default_wait_timeout_ms = 30000`); never spawn a polling monitor worker.

## 2. Coordinator & 4-Rung Model Routing

No separate capped mode. Preserve user-selected coordinator model and effort in UI/`.codex/config.toml`; never auto-escalate.

| Role / Rung | Model & Effort | Sandbox | Agents (`.codex/agents/<role>.toml`) |
| :--- | :--- | :--- | :--- |
| **Coordinator** (UI / `config.toml`) | `gpt-6.2-astra` (`xhigh`/`max`) OR `gpt-6.2-sol` (`xhigh`/`max`; preserve choice) | Workspace | Parent session |
| **Rung 1 (Architect)** | `gpt-6.2-sol` (`high`; `xhigh` for complex multi-module architecture) | `read-only` | `architect` |
| **Rung 2 (Reviewers & Evaluators)** | `gpt-6.2-sol` (`high`) | `read-only` | `code-reviewer`, `agent-evaluator` |
| **Rung 3 (Routine Builders)** | `gpt-6.2-sol` (`medium`) | `workspace-write` | `build-resolver`, `e2e-runner` |
| **Rung 4 (Explorer / Recon)** | `gpt-6.2-sol` (`medium`) | `read-only` | `explorer` |

## 3. File Ownership & Concurrency Rules

1. **Disjoint Write Scopes**: Assign non-overlapping file lists; never let two `workspace-write` workers edit the same file in parallel.
2. **Read-Only First**: Run Rung 4 (`explorer`) and Rung 1 (`architect`) before parallel builders on `>= 3`-file tasks.
3. **Direct Briefs**: Send concrete paths, acceptance checks, and stop conditions via `spawn_agent` or `send_input`.
4. **Rung 2 Gate**: Collect builders via `wait`, then run Rung 2 read-only reviewers (`code-reviewer` or `agent-evaluator`) before reporting done.
5. **Strike-2 Escalation**: After 2 failed verification passes on the same issue, route redesign to Rung 1 (`architect` at `xhigh`) or resolve in the coordinator.

## 4. Designer Scope Lock & Pointer Refs

6. **6 Designer Roles Only**: Inside `$swarm`, spawn all roles (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via `spawn_agent` (`fork_turns: "none"`); zero untracked spawns.
7. **Pointer-Only Reports**: Write long notes to `scratch/<topic>.md` and flag visuals as `Screenshot: <abs-path> | <10 words>`.
