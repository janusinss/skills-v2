# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, file path, diff, or tool call on Line 1. Zero throat-clearing, intros, or restating the prompt.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly instead of asking permission or telling the user to run commands.
- **Concrete Time & Scale**: Ban vague qualifiers ("in a bit", "takes a while"); use concrete units ("~10 min", "2 files").
- **Visible Wins**: Show what works and how to verify it (test commands, curl endpoints).
- **Neutral Error Reporting**: Report strictly **Location**, **Cause**, and **Fix**. Zero emotional padding.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
- **Compounding Invariants & Progress Ledger**: Read [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; capture `regression` anti-patterns and `exemplar` playbooks via `$learn` and checkpoint via `node .codex/skills/continuous-agent-loop/scripts/harness.mjs checkpoint`.
- **2-Strike / 3-Strike Circuit Breaker**: (`harness.mjs` emits `[STRIKE 2]` / `[STRIKE 3]` on `consecutive_failures`)
  - **Strike 2**: After 2 failed verification receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`) for root-cause re-architecture.
  - **Strike 3**: After 3 failed attempts, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!", "Feel free to ask"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Spec & Pre-Build Alignment | [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.codex/skills/concise-planning/SKILL.md) |
| Backend Architecture & Data | [.codex/rules/backend.md](.codex/rules/backend.md) |
| Application Security & Defense | [.codex/rules/security.md](.codex/rules/security.md) |
| Penetration Testing & Critical QA | [.codex/rules/penetrating-and-testing.md](.codex/rules/penetrating-and-testing.md) |
| Learned Invariants & Memory Flywheel | [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md) + [learn](.codex/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.codex/rules/swarm.md](.codex/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Functional E2E & Regression Checks**: Pair [playwright-skill](.codex/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y --block-third-party --block-media`, `--batch`, `--ax`, `-e`, or Windows-safe `--stdin`/`-b`) with [agent-browser](.codex/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`, `errors`, `console`, `close`) over one warm browser. Create zero scratch `.js` files; the main agent runs ad-hoc checks (`e2e-runner` owns persistent CI suites).
- **Artifacts**: Store screenshots and temporary diagnostics in git-ignored `scratch/`.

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

For non-trivial features, refactors, or multi-file work, run [continuous-agent-loop](.codex/skills/continuous-agent-loop/SKILL.md) via `node .codex/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec, Contract & Worktree**: Align scope via [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, and initialize `harness.mjs contract init --task <id> --allow "<globs>" --cmd "<commands>"` (use `worktree spawn --task <id>` for multi-file/parallel work).
2. **TDD & Scoped Edit**: Delegate failing tests and minimal implementation to `tdd-guide` within `allowed_paths` (`harness.mjs sensor check-file`); repair build breaks with `build-resolver`.
3. **Receipt Gate**: Run `harness.mjs verify run --task <id>` to enforce scope, execute acceptance commands, compute `diff_sha256`, and write `.harness/receipts/<id>.json`.
4. **Cold-Context Skeptic**: Build Contract + Diff + Receipt via `harness.mjs skeptic-packet --task <id>` (enforcing `EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer` / `security-auditor`) cold, and stamp via `harness.mjs stamp-skeptic`.
5. **Browser / E2E & Eval**: Run Section 3 browser checks for UI/flow changes and score quality with `agent-evaluator` ([agent-self-evaluation](.codex/skills/agent-self-evaluation/SKILL.md)).
6. **Memory Flywheel & Checkpoint**: Stage `regression` anti-patterns and `exemplar` playbooks via `$learn` or `harness.mjs flywheel record --cue "<trigger>"` (gated by `flywheel test` before `flywheel promote` into [.codex/rules/learned-invariants.md](.codex/rules/learned-invariants.md)); inject `<= 600 B` domain briefs via `memory brief`, graduate `>= 3`-hit domains via `flywheel digest --graduate`, run `flywheel prune` + `telemetry record`, and checkpoint via `harness.mjs checkpoint`.
