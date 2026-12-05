# CLAUDE.md

Instructions, operating rules, and engineering workspace routing for Anthropic Claude Code.

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, path, diff, or tool call on Line 1. Zero intros or prompt restatement.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly; never ask permission or tell the user to run commands.
- **Concrete Time & Scale**: Use concrete units ("~10 min", "2 files"); ban vague qualifiers.
- **Visible Wins & Neutral Errors**: Show verification commands/results; report errors strictly as **Location**, **Cause**, and **Fix**.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
- **Compounding Invariants & Progress**: Read [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; record `regression`/`exemplar` lessons via `/learn` and run `harness.mjs checkpoint`.
- **2-Strike / 3-Strike Breaker** (`harness.mjs` `[STRIKE 2]`/`[STRIKE 3]`):
  - **Strike 2**: After 2 failed receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`).
  - **Strike 3**: After 3 failures, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Spec & Pre-Build Alignment | [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.claude/skills/concise-planning/SKILL.md) |
| Backend Architecture & Data | [.claude/rules/backend.md](.claude/rules/backend.md) |
| Application Security & Defense | [.claude/rules/security.md](.claude/rules/security.md) |
| Penetration Testing & Critical QA | [.claude/rules/penetrating-and-testing.md](.claude/rules/penetrating-and-testing.md) |
| Learned Invariants & Flywheel | [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md) + [learn](.claude/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.claude/rules/swarm.md](.claude/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Functional E2E & Regression**: Pair [playwright-skill](.claude/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y`, `--batch`, `--ax`, Windows `--stdin`/`-b`) with [agent-browser](.claude/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`) over one warm browser. Zero scratch `.js`; artifacts in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI suites.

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

For non-trivial features or multi-file work, run [continuous-agent-loop](.claude/skills/continuous-agent-loop/SKILL.md) via `node .claude/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec & Contract**: Scope via [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, run `contract init` (plus `worktree spawn` for parallel work).
2. **TDD & Scoped Edit**: Delegate tests + minimal code to `tdd-guide` inside `allowed_paths` (`sensor check-file`); repair builds via `build-resolver`.
3. **Receipt & Code Gate**: Run `verify run` and the 13-check `harness-code-gate.cjs` to enforce scope, acceptance commands, security/backend/test invariants, and `diff_sha256` receipt.
4. **Cold-Context Skeptic**: Build `skeptic-packet` (`EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer`/`security-auditor`) cold, and `stamp-skeptic`.
5. **Browser / E2E & Eval**: Run §3 browser checks for UI/flows and score with `agent-evaluator` ([agent-self-evaluation](.claude/skills/agent-self-evaluation/SKILL.md)).
6. **Flywheel & Checkpoint**: Stage `regression`/`exemplar` lessons via `/learn` or `flywheel record` (`flywheel test` before `flywheel promote` into [.claude/rules/learned-invariants.md](.claude/rules/learned-invariants.md)), inject `memory brief` (`<= 600 B`), `flywheel digest --graduate` (`>= 3` hits), prune, and `checkpoint`.
