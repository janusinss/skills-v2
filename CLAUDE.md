# CLAUDE.md

Instructions, operating rules, and engineering workspace routing for Anthropic Claude Code.

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, file path, diff, or tool call on Line 1. Zero throat-clearing, intros, or restating the prompt.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly instead of asking permission or telling the user to run commands.
- **Concrete Time & Scale**: Ban vague qualifiers ("in a bit", "takes a while"); use concrete units ("~10 min", "2 files").
- **Visible Wins**: Show what works and how to verify it (test commands, curl endpoints).
- **Neutral Error Reporting**: Report strictly **Location**, **Cause**, and **Fix**. Zero emotional padding.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
- **Compounding Invariants & Progress Ledger**: Read [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; capture `regression` anti-patterns and `exemplar` playbooks via `/learn` and checkpoint via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs checkpoint`.
- **2-Strike / 3-Strike Circuit Breaker**: (`harness.mjs` emits `[STRIKE 2]` / `[STRIKE 3]` on `consecutive_failures`)
  - **Strike 2**: After 2 failed verification receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`) for root-cause re-architecture.
  - **Strike 3**: After 3 failed attempts, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!", "Feel free to ask"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Spec & Pre-Build Alignment | [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.claude/skills/concise-planning/SKILL.md) |
| Backend Architecture & Data | [.claude/rules/backend.md](.claude/rules/backend.md) |
| Application Security & Defense | [.claude/rules/security.md](.claude/rules/security.md) |
| Penetration Testing & Critical QA | [.claude/rules/penetrating-and-testing.md](.claude/rules/penetrating-and-testing.md) |
| Learned Invariants & Memory Flywheel | [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md) + [learn](.claude/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.claude/rules/swarm.md](.claude/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Functional E2E & Regression Checks**: Pair [playwright-skill](.claude/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y --block-third-party --block-media`, `--batch`, `--ax`, `-e`, or Windows-safe `--stdin`/`-b`) with [agent-browser](.claude/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`, `errors`, `console`, `close`) over one warm browser. Create zero scratch `.js` files; the main agent runs ad-hoc checks (`e2e-runner` owns persistent CI suites).
- **Artifacts**: Store screenshots and temporary diagnostics in git-ignored `scratch/`.

---

## 4. Subagents & Skills-First Cognitive Routing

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

---

## 5. 6-Stage Self-Improving Harness Lifecycle

For non-trivial features, refactors, or multi-file work, run [continuous-agent-loop](.claude/skills/continuous-agent-loop/SKILL.md) via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec, Contract & Worktree**: Align scope via [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, and initialize `harness.mjs contract init --task <id> --allow "<globs>" --cmd "<commands>"` (use `worktree spawn --task <id>` for multi-file/parallel work).
2. **TDD & Scoped Edit**: Delegate failing tests and minimal implementation to `tdd-guide` within `allowed_paths` (`harness.mjs sensor check-file`); repair build breaks with `build-resolver`.
3. **Receipt Gate**: Run `harness.mjs verify run --task <id>` to enforce scope, execute acceptance commands, compute `diff_sha256`, and write `.harness/receipts/<id>.json`.
4. **Cold-Context Skeptic**: Build Contract + Diff + Receipt via `harness.mjs skeptic-packet --task <id>` (enforcing `EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer` / `security-auditor`) cold, and stamp via `harness.mjs stamp-skeptic`.
5. **Browser / E2E & Eval**: Run Section 3 browser checks for UI/flow changes and score quality with `agent-evaluator` ([agent-self-evaluation](.claude/skills/agent-self-evaluation/SKILL.md)).
6. **Memory Flywheel & Checkpoint**: Stage `regression` anti-patterns and `exemplar` playbooks via `/learn` or `harness.mjs flywheel record --cue "<trigger>"` (gated by `flywheel test` before `flywheel promote` into [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md)); inject `<= 600 B` domain briefs via `memory brief`, graduate `>= 3`-hit domains via `flywheel digest --graduate`, run `flywheel prune` + `telemetry record`, and checkpoint via `harness.mjs checkpoint`.
