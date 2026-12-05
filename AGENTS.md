# AGENTS.md

<!-- edition-subtitle-start -->
Instructions, operating rules, and workspace routing for Antigravity (AGY / Gemini).
<!-- edition-subtitle-end -->

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, file path, diff, or tool call on Line 1. Zero throat-clearing, intros, or restating the prompt.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly instead of asking permission or telling the user to run commands.
- **Concrete Time & Scale**: Ban vague qualifiers ("in a bit", "takes a while"); use concrete units ("~10 min", "2 files").
- **Visible Wins**: Show what works and how to verify it (test commands, curl endpoints).
- **Neutral Error Reporting**: Report strictly **Location**, **Cause**, and **Fix**. Zero emotional padding.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
<!-- mode-harness-start -->
- **Compounding Invariants & Progress Ledger**: Read [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; capture `regression` anti-patterns and `exemplar` playbooks via `/learn` and checkpoint via `node .agents/skills/continuous-agent-loop/scripts/harness.mjs checkpoint`.
- **2-Strike / 3-Strike Circuit Breaker**: (`harness.mjs` emits `[STRIKE 2]` / `[STRIKE 3]` on `consecutive_failures`)
  - **Strike 2**: After 2 failed verification receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`) for root-cause re-architecture.
  - **Strike 3**: After 3 failed attempts, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **2-Strike / 3-Strike Circuit Breaker**:
  - **Strike 2**: After 2 failed visual, browser, or layout/a11y checks on the same issue, escalate `builder` -> `brain` (`architect`) for root-cause redesign.
  - **Strike 3**: After 3 failed attempts, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
<!-- mode-designer-end -->
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!", "Feel free to ask"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

<!-- mode-harness-start -->
| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Spec & Pre-Build Alignment | [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.agents/skills/concise-planning/SKILL.md) |
| Backend Architecture & Data | [.agents/rules/backend.md](.agents/rules/backend.md) |
| Application Security & Defense | [.agents/rules/security.md](.agents/rules/security.md) |
| Penetration Testing & Critical QA | [.agents/rules/penetrating-and-testing.md](.agents/rules/penetrating-and-testing.md) |
| Learned Invariants & Memory Flywheel | [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) + [learn](.agents/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.agents/rules/swarm.md](.agents/rules/swarm.md) |
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Brand New Creative Web App | [.agents/rules/starting-brandnew.md](.agents/rules/starting-brandnew.md) |
| Existing App / Redesign / Polish | [.agents/rules/starting-existing.md](.agents/rules/starting-existing.md) |
| Active UI & Visual Direction | [.agents/rules/frontend.md](.agents/rules/frontend.md) ([design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md) visual/typography/palette + [impeccable](.agents/skills/impeccable/SKILL.md) layout/craft-floor) |
| Layout, Responsive & CSS Hygiene | [.agents/rules/UI_Always.md](.agents/rules/UI_Always.md) |
| Native Web APIs & Accessibility | [modern-web-guidance](.agents/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.agents/skills/web-accessibility/SKILL.md) |
| Motion, Physics, Scroll & 3D | [.agents/rules/MOTION.md](.agents/rules/MOTION.md) + [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md) + [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md) + [scrollytelling](.agents/skills/scrollytelling/SKILL.md) |
| Anti-AI-Slop & Editorial Copy | [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md) + [unslop](.agents/skills/unslop/SKILL.md) + [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.agents/rules/swarm.md](.agents/rules/swarm.md) |
<!-- mode-designer-end -->

---

## 3. Browser Verification Policy

<!-- mode-harness-start -->
- **Functional E2E & Regression Checks**: Pair [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y --block-third-party --block-media`, `--batch`, `--ax`, `-e`, or Windows-safe `--stdin`/`-b`) with [agent-browser](.agents/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`, `errors`, `console`, `close`) over one warm browser. Create zero scratch `.js` files; the main agent runs ad-hoc checks (`e2e-runner` owns persistent CI suites).
- **Artifacts**: Store screenshots and temporary diagnostics in git-ignored `scratch/`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Visual, Responsive & Interactive Audits**: Follow [UI_Always.md](.agents/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (turbo loop: `--audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media`; final visual pass: `--audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.agents/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--daemon cdp` -> `--cdp`, `batch --bail --json`, `snapshot -i --delta`, `--batch`, `--ax`, `errors`, `console`). Zero scratch `.js` files; store screenshots in git-ignored `scratch/`.
<!-- mode-designer-end -->

---

## 4. Subagents & Skills-First Cognitive Routing

<!-- edition-routing-start -->
- **Skills-First Principle**: Default to Skills for domain checklists and workflows; invoke lean role Subagents for isolated context, read-only boundaries, cold-context review, or parallel worktrees.
- **Invocation**: `invoke_subagent{TypeName: "<agent>", Model: "<tier>"}` (in `/swarm`, drive implementation workers via direct coordinator briefs and bind `.agents/agents/<agent>.md` selectively for specialist review/audit workers per [.agents/rules/swarm.md](.agents/rules/swarm.md)).

<!-- mode-harness-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`invoke_subagent`: `inherit`, never `flash`/`flash_lite`) | `explorer` (fast read-only recon; never plans or edits) |
| `builder` | Routine: `gemini-4-neon-medium` (`gemini-4-hydrogen-high` trivial lint); Complex: `gemini-4-neon-high` / `gemini-4-carbon-high` (Hydrogen mode: `gemini-4-hydrogen-high` only; `invoke_subagent`: `inherit`) | `tdd-guide`, `build-resolver`, `e2e-runner`, `penetration-tester` |
| `brain` *(read-only)* | `/swarm` coordinator & architects: `gemini-4-carbon-high` or `gemini-4-neon-xhigh` (user-chosen `gemini-4-hydrogen-xhigh` caps ALL workers to `gemini-4-hydrogen-high` only; single-session: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`; zero Argon); auditors/reviewers: `gemini-4-neon-high` / `gemini-4-carbon-high` (`invoke_subagent`: `pro` or `inherit`) | `architect`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator` |

- **Mandatory Triggers**: `explorer` (`>= 3` files) -> `architect` (non-trivial design/plan) -> `tdd-guide` / `build-resolver` / `e2e-runner` (TDD, build repair, CI E2E) -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic` / `agent-evaluator` (cold verification before delivery).
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`invoke_subagent`: `inherit`, never `flash`/`flash_lite`) | `explorer` (fast read-only recon; never plans or edits) |
| `builder` | Routine: `gemini-4-neon-medium`; Complex: `gemini-4-neon-high` / `gemini-4-carbon-high` (Hydrogen mode: `gemini-4-hydrogen-high` only; `invoke_subagent`: `inherit`) | `build-resolver`, `e2e-runner` |
| `brain` *(read-only)* | `/swarm` coordinator & architects: `gemini-4-carbon-high` or `gemini-4-neon-xhigh` (user-chosen `gemini-4-hydrogen-xhigh` caps ALL workers to `gemini-4-hydrogen-high` only; single-session: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`; zero Argon); reviewers: `gemini-4-neon-high` / `gemini-4-carbon-high` (`invoke_subagent`: `pro` or `inherit`) | `architect`, `code-reviewer`, `agent-evaluator` |

- **Creative Triggers**: `explorer` (`>= 3` files) -> `architect` + `frontend.md` / `MOTION.md` (direction & layout architecture) -> build + `build-resolver` -> visual/a11y browser audit + `code-reviewer` / `agent-evaluator` (before delivery).
<!-- mode-designer-end -->
<!-- edition-routing-end -->

---

<!-- mode-harness-start -->
## 5. 6-Stage Self-Improving Harness Lifecycle

For non-trivial features, refactors, or multi-file work, run [continuous-agent-loop](.agents/skills/continuous-agent-loop/SKILL.md) via `node .agents/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec, Contract & Worktree**: Align scope via [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, and initialize `harness.mjs contract init --task <id> --allow "<globs>" --cmd "<commands>"` (use `worktree spawn --task <id>` for multi-file/parallel work).
2. **TDD & Scoped Edit**: Delegate failing tests and minimal implementation to `tdd-guide` within `allowed_paths` (`harness.mjs sensor check-file`); repair build breaks with `build-resolver`.
3. **Receipt Gate**: Run `harness.mjs verify run --task <id>` to enforce scope, execute acceptance commands, compute `diff_sha256`, and write `.harness/receipts/<id>.json`.
4. **Cold-Context Skeptic**: Build Contract + Diff + Receipt via `harness.mjs skeptic-packet --task <id>` (enforcing `EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer` / `security-auditor`) cold, and stamp via `harness.mjs stamp-skeptic`.
5. **Browser / E2E & Eval**: Run Section 3 browser checks for UI/flow changes and score quality with `agent-evaluator` ([agent-self-evaluation](.agents/skills/agent-self-evaluation/SKILL.md)).
6. **Memory Flywheel & Checkpoint**: Stage `regression` anti-patterns and `exemplar` playbooks via `/learn` or `harness.mjs flywheel record --cue "<trigger>"` (gated by `flywheel test` before `flywheel promote` into [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md)); inject `<= 600 B` domain briefs via `memory brief`, graduate `>= 3`-hit domains via `flywheel digest --graduate`, run `flywheel prune` + `telemetry record`, and checkpoint via `harness.mjs checkpoint`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
## 5. 4-Stage Creative Web Delivery Loop

For creative web apps, landing pages, redesigns, and interactive experiences:

1. **Direction & Brand System**: Choose Track A/B/C, identity, typography, and `DESIGN.md` tokens via [design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md), [awesome-design-md](.agents/skills/awesome-design-md/SKILL.md), and [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`).
2. **Tokenized Build, Motion & 3D**: Build UI, motion, and accessibility via [.agents/rules/frontend.md](.agents/rules/frontend.md), [.agents/rules/MOTION.md](.agents/rules/MOTION.md), [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md), [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md), and [web-accessibility](.agents/skills/web-accessibility/SKILL.md).
3. **Anti-Slop, Impeccable & Prose Polish**: Run [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md), [impeccable](.agents/skills/impeccable/SKILL.md), [unslop](.agents/skills/unslop/SKILL.md), and [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md) to eliminate generic layouts, visual flaws, and AI-sounding copy.
4. **Multi-Viewport Visual & Interactive Audit**: Verify `320/375/768/1280/1440px` layouts, touch targets, reduced-motion, and a11y via [playwright-skill](.agents/skills/playwright-skill/SKILL.md) + [agent-browser](.agents/skills/agent-browser/SKILL.md), and score craft with `agent-evaluator`.
<!-- mode-designer-end -->

<!-- source-repository-only -->

---

## Source Repository Instructions

This section applies only to this collection's source checkout and is excluded from installed `AGENTS.md` and `CLAUDE.md` files (GPT / CODEX, AGY / GEMINI, and ANTHROPIC / CLAUDE CODE).

### Skills & Installation

For Antigravity, use skills and rules under `.agents/`. For Codex, use converted skills, rules, and resources under `.codex/`. For Claude Code, use converted skills, agents, commands, rules, and resources under `.claude/`. Read a matching skill's `SKILL.md` before using it and load only the supporting files needed for the task. Prefer converted manifests when both edition catalogs contain the same name. A skill does not authorize external actions or configure its external providers.

For requests such as "INSTALL THIS SKILLS REPO HERE", read the source checkout's `INSTALL.md` and ask two sequential questions in order (skipping either only if the user already specified it):

1. **Question 1: Select edition**:
   > Which edition would you like to install: **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?
   Wait for the answer.
2. **Question 2: Select hook mode**:
   > Which hook mode would you like to install: **HARNESS MODE** (pure engineering harness: Harness hooks via `harness-hook.cjs` / `agy-hook-runner.cjs`, `.git/hooks/pre-commit` receipt gate, engineering rules/skills, 10 lean agents, and Harness `AGENTS.md`/`CLAUDE.md`; no Impeccable/`design-taste-frontend`/`designer-craft-gate.cjs` hooks) or **DESIGNER MODE** (pure creative UI/UX design: Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, and `avoid-ai-writing` hooks via `designer-hook.cjs` / `agy-hook-runner.cjs`, plus `swarm-stop-guard.cjs` on AGY and `SubagentStop` `swarm-subagent-guard.cjs` on Claude, Designer rules/skills/creative-libraries, 6 lean agents, and Designer `AGENTS.md`/`CLAUDE.md`; zero Harness/backend/pentest hooks or `.git/hooks/pre-commit`)?
   Wait for the answer.

Record the absolute target before changing directories. The selected edition and mode determine the payload and hooks, including when an AGY assistant installs the Codex or Claude Code edition. Or invoke the unified interactive installer directly from a TTY with `node install.mjs`.

Once the user selects their edition and mode, the target workspace `AGENTS.md` or `CLAUDE.md` must remove this unnecessary source-only section (`<!-- source-repository-only -->` onward) and strip the opposite mode's `<!-- mode-*-start/end -->` blocks (`AGENTS.md`/`CLAUDE.md` in `HARNESS MODE`; `.codex/AGENTS.designer.md`/`.claude/CLAUDE.designer.md` in `DESIGNER MODE`):

- **For GPT / CODEX**: Automatically read and execute the source checkout's `.codex/rules/install.md` within the same request. Run `node install.mjs --edition codex --mode <harness|designer> --target <absolute-project-path> --profile all` or `node tools/codex/install.mjs --target <absolute-project-path> --profile all --mode <harness|designer>` (`normal` accepted as an alias for `designer`; in non-TTY/CI without `--mode`, defaults to `harness`; in TTY without `--mode`, prompts for mode; pass `--no-hooks` to disable all hooks). It installs the mode-filtered bundle (including `$swarm`, `.codex/rules/swarm.md`, lean native `.codex/agents/*.toml` role profiles: 10 in `harness` mode, 6 in `designer` mode, with GPT-6.2 Astra/Sol routing, `.codex/scripts/harness-hook.cjs` in `harness` mode or `.codex/scripts/designer-hook.cjs` in `designer` mode, and `.codex/config.example.toml`), creates or non-destructively merges `.codex/config.toml` (`[features.multi_agent_v2]`), writes mode-specific root `AGENTS.md` (`AGENTS.md` in `harness` mode with pure engineering rules/lifecycle; `.codex/AGENTS.designer.md` in `designer` mode with pure creative UI/UX rules/loop), `.codex/hooks.example.json`, `.codex/hooks.impeccable.example.json`, and active `.codex/hooks.json` (`hooks.example.json` in `harness` mode via `.codex/scripts/harness-hook.cjs` without Impeccable hooks; `hooks.impeccable.example.json` in `designer` mode via `.codex/scripts/designer-hook.cjs` running `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing`), records `mode` in `.codex/codex-install.json`, installs/chains `.git/hooks/pre-commit` only in `harness` mode, creates or merges `.gitignore`, sets up local Playwright and Chromium, verifies the runner, and removes only the target's one-time installation rule after success. Use `--resume` for failed or interrupted setup or to update `.gitignore`.

- **For AGY / GEMINI**: Run `node install.mjs --edition agy --mode <harness|designer> --target <absolute-project-path>` from the source checkout (copies mode-filtered `.agents/` excluding `evals/` and `*.test.*`, compiles `AGENTS.md` before `<!-- source-repository-only -->` for the chosen mode, and copies `skills-lock.json`; for manual copy, follow `.agents/rules/install.md`). In `harness` mode, install pure engineering rules/skills/10 agents, activate `.agents/hooks.json` from `.agents/hooks.example.json` (native AGY `hooks.md` schema: `SessionStart`, `PreToolUse`, `PostToolUse`, and flat `Stop` with `agy-hook-runner.cjs`; zero Impeccable/`design-taste-frontend`/`designer-craft-gate.cjs` hooks), and chain any existing `.git/hooks/pre-commit` non-destructively before `harness.mjs pre-commit-check` when `.git` is present (running `harness.mjs install-git-hook` alone overwrites an existing hook). In `designer` mode (`normal` alias), install pure creative UI/UX rules/skills/creative-libraries/6 agents, activate `.agents/hooks.json` from `.agents/hooks.impeccable.example.json` (native `hooks.md` schema retaining `PostToolUse`, flat `Stop`, Impeccable, `designer-craft-gate.cjs`, `design-taste-frontend`, `avoid-ai-writing`, and `swarm-stop-guard.cjs`), emit Designer `AGENTS.md`, and skip `.git/hooks/pre-commit`. Merge/create `.gitignore` (`/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`), set up Playwright, and remove only the target's `.agents/rules/install.md`. Preserve existing target instructions and global policy.

- **For ANTHROPIC / CLAUDE CODE**: Run `node install.mjs --edition claude --mode <harness|designer> --target <absolute-project-path> --profile all` or `node tools/claude/install.mjs --target <absolute-project-path> --profile all --mode <harness|designer>` (`normal` alias supported; non-TTY defaults to `harness`; TTY prompts if `--mode` is omitted; pass `--no-hooks` to disable all hooks). It installs mode-filtered `.claude/` (`skills/`, `agents/`: 10 in `harness` mode, 6 in `designer` mode, `commands/`, `rules/` including `.claude/rules/swarm.md`, `resources/`, `scripts/` including `.claude/scripts/harness-hook.cjs` in `harness` mode or `.claude/scripts/designer-hook.cjs` in `designer` mode), mode-specific root `CLAUDE.md` (`CLAUDE.md` in `harness` mode; `.claude/CLAUDE.designer.md` in `designer` mode), `.claude/hooks.example.json`, `.claude/hooks.impeccable.example.json`, and active `.claude/hooks.json`, merges the selected hooks (including `SubagentStop` `swarm-subagent-guard.cjs` in both modes; `SessionStart` in `harness` mode only) into `.claude/settings.json` (`hooks.example.json` in `harness` mode for pure engineering hooks via `.claude/scripts/harness-hook.cjs`; **only** `hooks.impeccable.example.json` in `designer` mode for pure creative UI/UX hooks via `.claude/scripts/designer-hook.cjs` running `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing`, preserving existing user settings), installs/chains `.git/hooks/pre-commit` only in `harness` mode, records `mode` in `.claude/claude-install.json`, creates or merges `.gitignore`, and sets up Playwright and Chromium if included. In Claude Code, skills are discoverable via `/skill-name`, agents via `@agent-name`, and custom commands via `/plan`, `/tdd`, `/audit`, `/review`, `/eval`, `/contract`, `/verify`, `/flywheel`, `/learn`, `/swarm` (mode-filtered).

### Maintaining This Source Collection

Root `AGENTS.md` is the policy source. The builder generates `.codex/AGENTS.md`, `.codex/AGENTS.designer.md`, `CLAUDE.md`, `.claude/CLAUDE.md`, and `.claude/CLAUDE.designer.md` from the content before `<!-- source-repository-only -->` by applying edition replacements and stripping the opposite `<!-- mode-*-start/end -->` blocks. Edit root `AGENTS.md` directly; do not introduce a separate instruction template.

For requested conversion or maintenance changes, edit the relevant conversion logic or rule templates in `tools/codex/` and `tools/claude/`. After editing, refresh provenance and rebuild bundles (`node tools/provenance.mjs --write`, `node tools/codex/build.mjs`, `node tools/claude/build.mjs`), then run the mandatory post-update empirical gate `node tools/verify-modes.mjs` (add `--with-browser` when browser, motion, or UI rules changed). It verifies both **HARNESS MODE** and **DESIGNER MODE** across AGY, Claude Code, and Codex in one pass: source checks (`tools/check-all.mjs`), 16-fixture slop and false-positive recall, Windows space-path hooks, the `harness.mjs` v2 lifecycle, `start.mjs` safety, and strict mode isolation. Standalone `node tools/check-all.mjs` (warm cache ~500 ms; set `SKILLS_NO_CACHE=1` or `--no-cache` for a cold run) and individual validators (`node tools/codex/validate.mjs --source`, `node tools/claude/validate.mjs --source`) remain available. Maintain `.codex/README.md`, `.codex/CONVERSION_REVIEW.md`, `.codex/profiles.json`, and `tools/claude/profiles.json` directly. Preserve the original AGY files except for changes explicitly requested for that edition or shared installation routing.
