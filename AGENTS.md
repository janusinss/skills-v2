# AGENTS.md

<!-- edition-subtitle-start -->
Instructions, operating rules, and workspace routing for Antigravity (AGY / Gemini).
<!-- edition-subtitle-end -->

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, path, diff, or tool call on Line 1. Zero intros or prompt restatement.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly; never ask permission or tell the user to run commands.
- **Concrete Time & Scale**: Use concrete units ("~10 min", "2 files"); ban vague qualifiers.
- **Visible Wins & Neutral Errors**: Show verification commands/results; report errors strictly as **Location**, **Cause**, and **Fix**.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
<!-- mode-harness-start -->
- **Compounding Invariants & Progress**: Read [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; record `regression`/`exemplar` lessons via `/learn` and run `harness.mjs checkpoint`.
- **2-Strike / 3-Strike Breaker** (`harness.mjs` `[STRIKE 2]`/`[STRIKE 3]`):
  - **Strike 2**: After 2 failed receipts or Skeptic rejections on the same issue, escalate `builder` -> `brain` (`architect`).
  - **Strike 3**: After 3 failures, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **2-Strike / 3-Strike Breaker**:
  - **Strike 2**: After 2 failed visual, browser, or layout/a11y checks on the same issue, escalate `builder` -> `brain` (`architect`).
  - **Strike 3**: After 3 failures, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
<!-- mode-designer-end -->
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!"), diff recaps, and hedges ("perhaps", "might").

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
| Learned Invariants & Flywheel | [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) + [learn](.agents/skills/learn/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.agents/rules/swarm.md](.agents/rules/swarm.md) |
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Brand New Creative Web App | [.agents/rules/starting-brandnew.md](.agents/rules/starting-brandnew.md) |
| Existing App / Redesign / Polish | [.agents/rules/starting-existing.md](.agents/rules/starting-existing.md)<!-- edition-agy-only-start --> + [nano-banana-assets](.agents/skills/nano-banana-assets/SKILL.md)<!-- edition-agy-only-end --> |
| Active UI & Visual Direction | [.agents/rules/frontend.md](.agents/rules/frontend.md) ([design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md) + [impeccable](.agents/skills/impeccable/SKILL.md)) |
| Layout, Responsive & CSS Hygiene | [.agents/rules/UI_Always.md](.agents/rules/UI_Always.md) |
| Native Web APIs & Accessibility | [modern-web-guidance](.agents/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.agents/skills/web-accessibility/SKILL.md) |
| Motion, Physics, Scroll & 3D | [.agents/rules/MOTION.md](.agents/rules/MOTION.md) + [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md) + [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md) + [scrollytelling](.agents/skills/scrollytelling/SKILL.md)<!-- edition-agy-only-start --> + [nano-banana-parallax](.agents/skills/nano-banana-parallax/SKILL.md)<!-- edition-agy-only-end --> |
| Anti-AI-Slop & Editorial Copy | [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md) + [unslop](.agents/skills/unslop/SKILL.md) + [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.agents/rules/swarm.md](.agents/rules/swarm.md) |
<!-- mode-designer-end -->

---

## 3. Browser Verification Policy

<!-- mode-harness-start -->
- **Functional E2E & Regression**: Pair [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y`, `--batch`, `--ax`, Windows `--stdin`/`-b`) with [agent-browser](.agents/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`) over one warm browser. Zero scratch `.js`; artifacts in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI suites.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Visual, Responsive & Interactive Audits**: Follow [UI_Always.md](.agents/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (turbo `--audit --no-screenshots --viewports 5`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.agents/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.
<!-- mode-designer-end -->

---

## 4. Subagents & Skills-First Cognitive Routing

<!-- edition-routing-start -->
- **Skills-First**: Default to Skills for domain checklists; invoke lean Subagents (`invoke_subagent{TypeName, Model}`) for isolated/read-only/cold-context review or parallel worktrees. In `/swarm`, drive writers via coordinator briefs and bind `.agents/agents/<agent>.md` for specialist reviewers per [.agents/rules/swarm.md](.agents/rules/swarm.md) (user-chosen `gemini-4-hydrogen-xhigh` caps all workers to `gemini-4-hydrogen-high`; zero Argon).

<!-- mode-harness-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`inherit`; never `flash`/`flash_lite`) | `explorer` (read-only recon; never plans/edits) |
| `builder` | Routine: `gemini-4-neon-medium`; Complex: `gemini-4-neon-high`/`gemini-4-carbon-high` (`inherit`) | `tdd-guide`, `build-resolver`, `e2e-runner`, `penetration-tester` |
| `brain` *(read-only)* | Coordinator/architect: `gemini-4-carbon-high` or `gemini-4-neon-xhigh` (single-session: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`); auditors: `gemini-4-neon-high`/`gemini-4-carbon-high` (`pro`/`inherit`) | `architect`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator` |

- **Mandatory Triggers**: `explorer` (`>= 3` files) -> `architect` -> `tdd-guide` / `build-resolver` / `e2e-runner` -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic` / `agent-evaluator`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`inherit`; never `flash`/`flash_lite`) | `explorer` (read-only recon; never plans/edits) |
| `builder` | Routine: `gemini-4-neon-medium`; Complex: `gemini-4-neon-high`/`gemini-4-carbon-high` (`inherit`) | `build-resolver`, `e2e-runner` |
| `brain` *(read-only)* | Coordinator/architect: `gemini-4-carbon-high` or `gemini-4-neon-xhigh` (single-session: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`); reviewers: `gemini-4-neon-high`/`gemini-4-carbon-high` (`pro`/`inherit`) | `architect`, `code-reviewer`, `agent-evaluator` |

- **Creative Triggers**: `explorer` (`>= 3` files) -> `architect` + `frontend.md`/`MOTION.md` -> build + `build-resolver` -> visual/a11y browser audit + `code-reviewer`/`agent-evaluator`.
<!-- mode-designer-end -->
<!-- edition-routing-end -->

---

<!-- mode-harness-start -->
## 5. 6-Stage Self-Improving Harness Lifecycle

For non-trivial features or multi-file work, run [continuous-agent-loop](.agents/skills/continuous-agent-loop/SKILL.md) via `node .agents/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec & Contract**: Scope via [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`), scout with `explorer`, run `contract init` (plus `worktree spawn` for parallel work).
2. **TDD & Scoped Edit**: Delegate tests + minimal code to `tdd-guide` inside `allowed_paths` (`sensor check-file`); repair builds via `build-resolver`.
3. **Receipt & Code Gate**: Run `verify run` and the 13-check `harness-code-gate.cjs` to enforce scope, acceptance commands, security/backend/test invariants, and `diff_sha256` receipt.
4. **Cold-Context Skeptic**: Build `skeptic-packet` (`EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer`/`security-auditor`) cold, and `stamp-skeptic`.
5. **Browser / E2E & Eval**: Run §3 browser checks for UI/flows and score with `agent-evaluator` ([agent-self-evaluation](.agents/skills/agent-self-evaluation/SKILL.md)).
6. **Flywheel & Checkpoint**: Stage `regression`/`exemplar` lessons via `/learn` or `flywheel record` (`flywheel test` before `flywheel promote` into [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md)), inject `memory brief` (`<= 600 B`), `flywheel digest --graduate` (`>= 3` hits), prune, and `checkpoint`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
## 5. 4-Stage Creative Web Delivery Loop

For creative web apps, landing pages, redesigns, and interactive experiences:

1. **Direction & Brand**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via [design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md), [awesome-design-md](.agents/skills/awesome-design-md/SKILL.md), and [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md).
2. **Tokenized Build & Motion**: Build UI, motion, and a11y via [.agents/rules/frontend.md](.agents/rules/frontend.md), [.agents/rules/MOTION.md](.agents/rules/MOTION.md), [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md), [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md),<!-- edition-agy-only-start --> [nano-banana-parallax](.agents/skills/nano-banana-parallax/SKILL.md), [nano-banana-assets](.agents/skills/nano-banana-assets/SKILL.md),<!-- edition-agy-only-end --> and [web-accessibility](.agents/skills/web-accessibility/SKILL.md).
3. **Craft Gate & Polish**: Run the 24-check `designer-craft-gate.cjs`, [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md), [impeccable](.agents/skills/impeccable/SKILL.md), [unslop](.agents/skills/unslop/SKILL.md), and [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, touch targets, reduced-motion, and a11y via [playwright-skill](.agents/skills/playwright-skill/SKILL.md) + [agent-browser](.agents/skills/agent-browser/SKILL.md), then score with `agent-evaluator`.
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
