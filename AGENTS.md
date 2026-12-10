# AGENTS.md

<!-- edition-subtitle-start -->
Instructions, operating rules, and workspace routing for Antigravity (AGY / Gemini).
<!-- edition-subtitle-end -->

---

## 1. Operating Rules (ADHD Mode & Action-First)

- **Action First**: Command, path, diff, or tool call on Line 1; zero intros/restatement.
- **Bounded Steps**: Atomic single-verb steps; concrete units ("~10 min", "2 files"); max 5 items/list.
- **Tool Autonomy & Errors**: Run tools directly; show verification results; report errors as **Location**, **Cause**, **Fix**.
<!-- mode-harness-start -->
- **Invariants & Progress**: Read [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; log via `/learn` and run `harness.mjs checkpoint`.
- **2/3-Strike Breaker** (`harness.mjs` `[STRIKE 2]`/`[STRIKE 3]`): Strike 2 (2 failed receipts/Skeptic rejections) -> escalate `builder` to `brain` (`architect`). Strike 3 -> STOP editing, ask before reverting, output (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B).
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **2/3-Strike Breaker**: Strike 2 (2 failed visual/browser/a11y checks) -> escalate `builder` to `brain` (`architect`). Strike 3 -> STOP editing, ask before reverting, output (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B).
<!-- mode-designer-end -->
- **Zero Filler**: Ban openers ("Sure!", "Let me...", "I'll..."), closers ("Hope this helps!"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Apply the matching rule before generic skills:

<!-- mode-harness-start -->
| Surface | Mandatory Rule / Skill |
| --- | --- |
| Spec & Plan | [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.agents/skills/concise-planning/SKILL.md) |
| Backend | [.agents/rules/backend.md](.agents/rules/backend.md) |
| Security | [.agents/rules/security.md](.agents/rules/security.md) |
| Pentest/QA | [.agents/rules/penetrating-and-testing.md](.agents/rules/penetrating-and-testing.md) |
| Flywheel | [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md) + [learn](.agents/skills/learn/SKILL.md) |
| Swarm | [.agents/rules/swarm.md](.agents/rules/swarm.md) |
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Surface | Mandatory Rule / Skill |
| --- | --- |
| Brand New App | [starting-brandnew.md](.agents/rules/starting-brandnew.md) + [prompt-enhancer-frontend](.agents/skills/prompt-enhancer-frontend/SKILL.md) + [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) |
| Existing App | [starting-existing.md](.agents/rules/starting-existing.md) + [unslop](.agents/skills/unslop/SKILL.md) |
| Direction & Brand | [frontend.md](.agents/rules/frontend.md) + [design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md) + [extract-taste](.agents/skills/extract-taste/SKILL.md) + [be-delusional](.agents/skills/be-delusional/SKILL.md) + [design-system](.agents/skills/design-system/SKILL.md) + [brandkit](.agents/skills/brandkit/SKILL.md) + [ui-ux-pro-max](.agents/skills/ui-ux-pro-max/SKILL.md) |
| Layout, UI & CSS | [UI_Always.md](.agents/rules/UI_Always.md) + [impeccable](.agents/skills/impeccable/SKILL.md) + [ui-styling](.agents/skills/ui-styling/SKILL.md) + [tailwind-patterns](.agents/skills/tailwind-patterns/SKILL.md) + [frontend-developer](.agents/skills/frontend-developer/SKILL.md) |
| APIs & A11y | [modern-web-guidance](.agents/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.agents/skills/web-accessibility/SKILL.md) |
| Motion & 3D | [MOTION.md](.agents/rules/MOTION.md) + [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.agents/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md) + [scrollytelling](.agents/skills/scrollytelling/SKILL.md) + [scroll-experience](.agents/skills/scroll-experience/SKILL.md) |
| Visual Media | [imagegen-frontend-web](.agents/skills/imagegen-frontend-web/SKILL.md) + [image-to-code](.agents/skills/image-to-code/SKILL.md) + [design](.agents/skills/design/SKILL.md) |
| SEO & Content | [.agents/rules/seo.md](.agents/rules/seo.md) + [seo-audit](.agents/skills/seo-audit/SKILL.md) + [programmatic-seo](.agents/skills/programmatic-seo/SKILL.md) + [competitor-alternatives](.agents/skills/competitor-alternatives/SKILL.md) + [content-creator](.agents/skills/content-creator/SKILL.md) |
| Anti-Slop & Copy | [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md) |
<!-- edition-agy-only-start -->
| NB3 Media (AGY) | [.agents/rules/nano-banana.md](.agents/rules/nano-banana.md) + [nano-banana-parallax](.agents/skills/nano-banana-parallax/SKILL.md) + [nano-banana-assets](.agents/skills/nano-banana-assets/SKILL.md) |
<!-- edition-agy-only-end -->
| Swarm | [swarm.md](.agents/rules/swarm.md) |
<!-- mode-designer-end -->

---

## 3. Browser Verification Policy

<!-- mode-harness-start -->
- **Functional E2E**: Pair [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (`--detect-url`, `--daemon cdp`, `--audit --no-screenshots --touch-targets --a11y`, `--batch`, `--ax`, Windows `--stdin`/`-b`) with [agent-browser](.agents/skills/agent-browser/SKILL.md) (`AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp`, `batch --bail --json`, `snapshot -i --delta`) over one warm browser. Zero scratch `.js`; artifacts in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Visual Audits**: Follow [UI_Always.md](.agents/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (rapid `--no-screenshots`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.agents/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.
<!-- mode-designer-end -->

---

## 4. Subagents & Skills-First Cognitive Routing

<!-- edition-routing-start -->
- **Skills-First**: Default to active mode rules alone on routine builds; load specialist skills lazily (`0–1` on demand) and invoke Subagents (`invoke_subagent{TypeName, Model}`) only for isolated/cold review or worktrees. In `/swarm`, drive writers via briefs and bind `.agents/agents/<agent>.md` for reviewers per [.agents/rules/swarm.md](.agents/rules/swarm.md) (`gemini-4-hydrogen-xhigh` caps workers to `gemini-4-hydrogen-high`; zero Argon).

<!-- mode-harness-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`inherit`; no `flash`) | `explorer` (read-only recon) |
| `builder` | Routine: `gemini-4-neon-medium`; Complex: `gemini-4-neon-high`/`gemini-4-carbon-high` (`inherit`) | `tdd-guide`, `build-resolver`, `e2e-runner`, `penetration-tester` |
| `brain` *(read-only)* | Lead: `gemini-4-carbon-high`/`gemini-4-neon-xhigh` (single: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`); auditors: `gemini-4-neon-high`/`gemini-4-carbon-high` | `architect`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator` |

- **Mandatory Triggers**: `explorer` (`>=3` files) -> `architect` -> `tdd-guide`/`build-resolver`/`e2e-runner` -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic`/`agent-evaluator`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | `gemini-4-hydrogen-high` (`inherit`; no `flash`) | `explorer` (read-only recon) |
| `builder` | Routine: `gemini-4-neon-medium`; Complex: `gemini-4-neon-high`/`gemini-4-carbon-high` (`inherit`) | `build-resolver`, `e2e-runner` |
| `brain` *(read-only)* | Lead: `gemini-4-carbon-high`/`gemini-4-neon-xhigh` (single: `gemini-pro-orchestrator` -> `gemini-pro-orchestrator-neon`); reviewers: `gemini-4-neon-high`/`gemini-4-carbon-high` | `architect`, `code-reviewer`, `agent-evaluator` |

- **Creative Triggers**: `explorer` (`>=3` files) -> `architect` + `frontend.md`/`MOTION.md` -> build + `build-resolver` -> browser audit + `code-reviewer`/`agent-evaluator`.
<!-- mode-designer-end -->
<!-- edition-routing-end -->

---

<!-- mode-harness-start -->
## 5. 6-Stage Self-Improving Harness Lifecycle

Run [continuous-agent-loop](.agents/skills/continuous-agent-loop/SKILL.md) via `node .agents/skills/continuous-agent-loop/scripts/harness.mjs`:

1. **Spec & Contract**: Scope via [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md), scout (`explorer`), `contract init` (+ `worktree spawn`).
2. **TDD & Scoped Edit**: Delegate tests + minimal code to `tdd-guide` in `allowed_paths` (`sensor check-file`); repair via `build-resolver`.
3. **Receipt & Code Gate**: Run `verify run` + **16-check `harness-code-gate.cjs`** (scope, acceptance, security/backend/test invariants, `diff_sha256`).
4. **Cold-Context Skeptic**: Build `skeptic-packet` (`EVIDENCE_BOUNDARY`), run `skeptic` (+ `code-reviewer`/`security-auditor`) cold, `stamp-skeptic`.
5. **Browser / E2E & Eval**: Run §3 browser checks and score via `agent-evaluator` ([agent-self-evaluation](.agents/skills/agent-self-evaluation/SKILL.md)).
6. **Flywheel & Checkpoint**: Stage `regression`/`exemplar` via `/learn` or `flywheel record` (`flywheel test` -> `flywheel promote` into [.agents/rules/learned-invariants.md](.agents/rules/learned-invariants.md)), `memory brief` (`<=600 B`), `flywheel digest --graduate` (`>=3` hits), prune, `checkpoint`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
## 5. 4-Stage Creative Web Delivery Loop

1. **Direction, Brand & Remix**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via `design-taste-frontend`, `extract-taste` (single-source or `Ref A + Ref B` remix), `design-system`, `be-delusional`, and `prompt-enhancer-frontend`/`spec-driven-delivery`.
2. **Variant Lab, Build & Motion**: Prototype 3–5 working mechanics for the 1 signature moment (`motionsites-web-builder`), then ship UI, Tailwind/React components, motion/3D scenes, and a11y via `frontend.md`, `MOTION.md`, `interaction-catalog.md`, `ui-styling`, `tailwind-patterns`, `3d-web-experience`, `scrollytelling`, and `web-accessibility`<!-- edition-agy-only-start -->, plus [nano-banana.md](.agents/rules/nano-banana.md)<!-- edition-agy-only-end -->.
3. **Craft Gate & Polish**: Run **32-check `designer-craft-gate.cjs`**, `anti-ai-slop`, `impeccable`, `unslop`, `avoid-ai-writing`, and [seo.md](.agents/rules/seo.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, targets, reduced-motion, and a11y via [playwright-skill](.agents/skills/playwright-skill/SKILL.md) + [agent-browser](.agents/skills/agent-browser/SKILL.md), then score via `agent-evaluator` ([agent-self-evaluation](.agents/skills/agent-self-evaluation/SKILL.md)).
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

- **For GPT / CODEX**: Automatically read and execute the source checkout's `.codex/rules/install.md` within the same request. Run `node install.mjs --edition codex --mode <harness|designer> --target <absolute-project-path> --profile all` or `node tools/codex/install.mjs --target <absolute-project-path> --profile all --mode <harness|designer>` (`normal` accepted as an alias for `designer`; in non-TTY/CI without `--mode`, defaults to `harness`; in TTY without `--mode`, prompts for mode; pass `--no-hooks` to disable all hooks). It installs the mode-filtered bundle (including `$swarm`, mode-filtered `$rule` wrappers (`$frontend`, `$ui-always`, `$motion`, `$seo`, `$starting-brandnew`, `$starting-existing` in `designer` mode; `$backend`, `$security`, `$pentest` in `harness` mode), `.codex/rules/swarm.md`, lean native `.codex/agents/*.toml` role profiles: 10 in `harness` mode, 6 in `designer` mode, with GPT-6.2 Astra/Sol routing, `.codex/scripts/harness-hook.cjs` in `harness` mode or `.codex/scripts/designer-hook.cjs` in `designer` mode, and `.codex/config.example.toml`), creates or non-destructively merges `.codex/config.toml` (`[features.multi_agent_v2]`), writes mode-specific root `AGENTS.md` (`AGENTS.md` in `harness` mode with pure engineering rules/lifecycle; `.codex/AGENTS.designer.md` in `designer` mode with pure creative UI/UX rules/loop), `.codex/hooks.example.json`, `.codex/hooks.impeccable.example.json`, and active `.codex/hooks.json` (`hooks.example.json` in `harness` mode via `.codex/scripts/harness-hook.cjs` without Impeccable hooks; `hooks.impeccable.example.json` in `designer` mode via `.codex/scripts/designer-hook.cjs` running `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing`), records `mode` in `.codex/codex-install.json`, installs/chains `.git/hooks/pre-commit` only in `harness` mode, creates or merges `.gitignore`, sets up local Playwright and Chromium, verifies the runner, and removes only the target's one-time installation rule after success. Use `--resume` for failed or interrupted setup or to update `.gitignore`.

- **For AGY / GEMINI**: Run `node install.mjs --edition agy --mode <harness|designer> --target <absolute-project-path>` from the source checkout (copies mode-filtered `.agents/` excluding `evals/` and `*.test.*`, compiles `AGENTS.md` before `<!-- source-repository-only -->` for the chosen mode, and copies `skills-lock.json`; for manual copy, follow `.agents/rules/install.md`). In `harness` mode, install pure engineering rules/skills/10 agents, activate `.agents/hooks.json` from `.agents/hooks.example.json` (native AGY `hooks.md` schema: `SessionStart`, `PreToolUse`, `PostToolUse`, and flat `Stop` with `agy-hook-runner.cjs`; zero Impeccable/`design-taste-frontend`/`designer-craft-gate.cjs` hooks), and chain any existing `.git/hooks/pre-commit` non-destructively before `harness.mjs pre-commit-check` when `.git` is present (running `harness.mjs install-git-hook` alone overwrites an existing hook). In `designer` mode (`normal` alias), install pure creative UI/UX rules/skills/creative-libraries/6 agents, activate `.agents/hooks.json` from `.agents/hooks.impeccable.example.json` (native `hooks.md` schema retaining `PostToolUse`, flat `Stop`, Impeccable, `designer-craft-gate.cjs`, `design-taste-frontend`, `avoid-ai-writing`, and `swarm-stop-guard.cjs`), emit Designer `AGENTS.md`, and skip `.git/hooks/pre-commit`. Merge/create `.gitignore` (`/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`), set up Playwright, and remove only the target's `.agents/rules/install.md`. Preserve existing target instructions and global policy.

- **For ANTHROPIC / CLAUDE CODE**: Run `node install.mjs --edition claude --mode <harness|designer> --target <absolute-project-path> --profile all` or `node tools/claude/install.mjs --target <absolute-project-path> --profile all --mode <harness|designer>` (`normal` alias supported; non-TTY defaults to `harness`; TTY prompts if `--mode` is omitted; pass `--no-hooks` to disable all hooks). It installs mode-filtered `.claude/` (`skills/`, `agents/`: 10 in `harness` mode, 6 in `designer` mode, `commands/`, `rules/` including `.claude/rules/swarm.md`, `resources/`, `scripts/` including `.claude/scripts/harness-hook.cjs` in `harness` mode or `.claude/scripts/designer-hook.cjs` in `designer` mode), mode-specific root `CLAUDE.md` (`CLAUDE.md` in `harness` mode; `.claude/CLAUDE.designer.md` in `designer` mode), `.claude/hooks.example.json`, `.claude/hooks.impeccable.example.json`, and active `.claude/hooks.json`, merges the selected hooks (including `SubagentStop` `swarm-subagent-guard.cjs` in both modes; `SessionStart` in `harness` mode only) into `.claude/settings.json` (`hooks.example.json` in `harness` mode for pure engineering hooks via `.claude/scripts/harness-hook.cjs`; **only** `hooks.impeccable.example.json` in `designer` mode for pure creative UI/UX hooks via `.claude/scripts/designer-hook.cjs` running `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing`, preserving existing user settings), installs/chains `.git/hooks/pre-commit` only in `harness` mode, records `mode` in `.claude/claude-install.json`, creates or merges `.gitignore`, and sets up Playwright and Chromium if included. In Claude Code, skills are discoverable via `/skill-name`, agents via `@agent-name`, and mode-filtered custom commands via `/plan`, `/tdd`, `/audit`, `/review`, `/eval`, `/contract`, `/verify`, `/flywheel`, `/learn`, `/swarm`, plus `/rule` commands (`/frontend`, `/ui-always`, `/motion`, `/seo`, `/starting-brandnew`, `/starting-existing`, `/backend`, `/security`, `/pentest`).

### Maintaining This Source Collection

Root `AGENTS.md` is the policy source. The builder generates `.codex/AGENTS.md`, `.codex/AGENTS.designer.md`, `CLAUDE.md`, `.claude/CLAUDE.md`, and `.claude/CLAUDE.designer.md` from the content before `<!-- source-repository-only -->` by applying edition replacements and stripping the opposite `<!-- mode-*-start/end -->` blocks. Edit root `AGENTS.md` directly; do not introduce a separate instruction template.

For requested conversion or maintenance changes, edit the relevant conversion logic or rule templates in `tools/codex/` and `tools/claude/`. After editing, refresh provenance and rebuild bundles (`node tools/provenance.mjs --write`, `node tools/codex/build.mjs`, `node tools/claude/build.mjs`), then run the mandatory post-update empirical gate `node tools/verify-modes.mjs` (add `--with-browser` when browser, motion, or UI rules changed). It verifies both **HARNESS MODE** and **DESIGNER MODE** across AGY, Claude Code, and Codex in one pass: source checks (`tools/check-all.mjs`), 16-fixture slop and false-positive recall, Windows space-path hooks, the `harness.mjs` v2 lifecycle, `start.mjs` safety, and strict mode isolation. Standalone `node tools/check-all.mjs` (warm cache ~500 ms; set `SKILLS_NO_CACHE=1` or `--no-cache` for a cold run) and individual validators (`node tools/codex/validate.mjs --source`, `node tools/claude/validate.mjs --source`) remain available. Maintain `.codex/README.md`, `.codex/CONVERSION_REVIEW.md`, `.codex/profiles.json`, and `tools/claude/profiles.json` directly. Preserve the original AGY files except for changes explicitly requested for that edition or shared installation routing.
