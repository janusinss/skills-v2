# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, path, diff, or tool call on Line 1. Zero intros or prompt restatement.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly; never ask permission or tell the user to run commands.
- **Concrete Time & Scale**: Use concrete units ("~10 min", "2 files"); ban vague qualifiers.
- **Visible Wins & Neutral Errors**: Show verification commands/results; report errors strictly as **Location**, **Cause**, and **Fix**.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
- **Compounding Invariants & Progress**: Read [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; record `regression`/`exemplar` lessons via `$learn` and run `harness.mjs checkpoint`.
- **2-Strike / 3-Strike Breaker** (`harness.mjs` `[STRIKE 2]`/`[STRIKE 3]`):
  - **Strike 2**: After 2 failed receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`).
  - **Strike 3**: After 3 failures, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Spec & Pre-Build Alignment | [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.codex/skills/concise-planning/SKILL.md) |
| Backend Architecture & Data | [.codex/rules/backend.md](.codex/rules/backend.md) |
| Application Security & Defense | [.codex/rules/security.md](.codex/rules/security.md) |
| Penetration Testing & Critical QA | [.codex/rules/penetrating-and-testing.md](.codex/rules/penetrating-and-testing.md) |
| Learned Invariants & Flywheel | [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md) + [learn](.codex/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.codex/rules/swarm.md](.codex/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Functional E2E & Regression**: Pair [playwright-skill](.codex/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y`, `--batch`, `--ax`, Windows `--stdin`/`-b`) with [agent-browser](.codex/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`) over one warm browser. Zero scratch `.js`; artifacts in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI suites.

---

## 4. Subagents & Skills-First Cognitive Routing

- **Skills-First & Multi-Agent V2 (`$swarm`, `$learn`)**: Default to Skills for domain checklists; spawn lean specialists from `.codex/agents/<role>.toml` (`[features.multi_agent_v2]` in `.codex/config.toml`) with `fork_turns: "none"` and native parent `wait` (`default_wait_timeout_ms = 30000`). Follow [.codex/rules/swarm.md](.codex/rules/swarm.md) and `$swarm` for parallel waves, and `$learn` for bidirectional invariants.
- **Coordinator**: Preserve user-selected `gpt-6.2-astra` (`xhigh`/`max`) or `gpt-6.2-sol` (`xhigh`/`max`) in UI/config; never auto-escalate.

| Rung / Tier | GPT / Codex Routing | Agents ([.codex/agents/](.codex/agents)) |
| :--- | :--- | :--- |
| **Rung 1** (`brain` architect) | `gpt-6.2-sol` (`high`; `xhigh` for complex multi-module architecture), `read-only` (`model_tier: reasoning`) | `architect` |
| **Rung 2** (`brain` reviewers/security + complex `builder`) | `gpt-6.2-sol` (`high`): `read-only` (`model_tier: reasoning`) / `workspace-write` (`model_tier: codex`) | Read-only: `code-reviewer`, `agent-evaluator`, `security-auditor`, `skeptic`; Writable: `tdd-guide`, `penetration-tester` |
| **Rung 3** (routine `builder`) | `gpt-6.2-sol` (`medium`), `workspace-write` (`model_tier: codex`) | `build-resolver`, `e2e-runner` |
| **Rung 4** (`reflex` recon) | `gpt-6.2-sol` (`medium`), `read-only` (`model_tier: mini`) | `explorer` (fast read-only recon; never plans or edits) |

- **Mandatory Triggers**: `explorer` (`>= 3` files) -> `architect` (non-trivial design/plan) -> `tdd-guide` / `build-resolver` / `e2e-runner` (TDD, build repair, CI E2E) -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic` / `agent-evaluator` (cold verification before delivery).

---

## 5. 6-Stage Self-Improving Harness Lifecycle

For non-trivial features or multi-file work, run [continuous-agent-loop](.codex/skills/continuous-agent-loop/SKILL.md) via `node .codex/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec & Contract**: Scope via [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, run `contract init` (plus `worktree spawn` for parallel work).
2. **TDD & Scoped Edit**: Delegate tests + minimal code to `tdd-guide` inside `allowed_paths` (`sensor check-file`); repair builds via `build-resolver`.
3. **Receipt & Code Gate**: Run `verify run` and the 13-check `harness-code-gate.cjs` to enforce scope, acceptance commands, security/backend/test invariants, and `diff_sha256` receipt.
4. **Cold-Context Skeptic**: Build `skeptic-packet` (`EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer`/`security-auditor`) cold, and `stamp-skeptic`.
5. **Browser / E2E & Eval**: Run §3 browser checks for UI/flows and score with `agent-evaluator` ([agent-self-evaluation](.codex/skills/agent-self-evaluation/SKILL.md)).
6. **Flywheel & Checkpoint**: Stage `regression`/`exemplar` lessons via `$learn` or `flywheel record` (`flywheel test` before `flywheel promote` into [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md)), inject `memory brief` (`<= 600 B`), `flywheel digest --graduate` (`>= 3` hits), prune, and `checkpoint`.
