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
- **Invariants & Progress**: Read [learned-invariants.md](.agents/rules/learned-invariants.md) and `.harness/PROGRESS.md` before editing; log via `/learn` and run `harness.mjs checkpoint`.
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
| Spec & Plan | [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) (`clarify`/`analyze`/`converge`) + [concise-planning](.agents/skills/concise-planning/SKILL.md) + [deep-research](.agents/skills/deep-research/SKILL.md) |
| Backend | [backend.md](.agents/rules/backend.md) |
| Security | [security.md](.agents/rules/security.md) |
| Pentest/QA | [penetrating-and-testing.md](.agents/rules/penetrating-and-testing.md) |
| Flywheel | [learned-invariants.md](.agents/rules/learned-invariants.md) + [learn](.agents/skills/learn/SKILL.md) |
| Swarm | [swarm.md](.agents/rules/swarm.md) |
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Surface | Mandatory Rule / Skill |
| --- | --- |
| Brand New App | [starting-brandnew.md](.agents/rules/starting-brandnew.md) + [prompt-enhancer-frontend](.agents/skills/prompt-enhancer-frontend/SKILL.md) + [spec-driven-delivery](.agents/skills/spec-driven-delivery/SKILL.md) |
| Existing App | [starting-existing.md](.agents/rules/starting-existing.md) + [unslop](.agents/skills/unslop/SKILL.md) |
| Direction & Brand | [frontend.md](.agents/rules/frontend.md) + [design-taste-frontend](.agents/skills/design-taste-frontend/SKILL.md) + [extract-taste](.agents/skills/extract-taste/SKILL.md) + [be-delusional](.agents/skills/be-delusional/SKILL.md) + [brandkit](.agents/skills/brandkit/SKILL.md) |
| Layout, UI & CSS | [UI_Always.md](.agents/rules/UI_Always.md) + [impeccable](.agents/skills/impeccable/SKILL.md) + [ui-styling](.agents/skills/ui-styling/SKILL.md) + [tailwind-patterns](.agents/skills/tailwind-patterns/SKILL.md) |
| APIs & A11y | [modern-web-guidance](.agents/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.agents/skills/web-accessibility/SKILL.md) |
| Motion & 3D | [MOTION.md](.agents/rules/MOTION.md) + [interaction-catalog.md](.agents/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.agents/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.agents/skills/3d-web-experience/SKILL.md) + [scrollytelling](.agents/skills/scrollytelling/SKILL.md) |
| Visual Media | [imagegen-frontend-web](.agents/skills/imagegen-frontend-web/SKILL.md) + [image-to-code](.agents/skills/image-to-code/SKILL.md) |
| SEO & Content | [seo.md](.agents/rules/seo.md) + [seo-audit](.agents/skills/seo-audit/SKILL.md) + [programmatic-seo](.agents/skills/programmatic-seo/SKILL.md) + [competitor-alternatives](.agents/skills/competitor-alternatives/SKILL.md) + [content-creator](.agents/skills/content-creator/SKILL.md) + [deep-research](.agents/skills/deep-research/SKILL.md) |
| Anti-Slop & Copy | [anti-ai-slop](.agents/skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](.agents/skills/avoid-ai-writing/SKILL.md) |
<!-- edition-agy-only-start -->
| NB3 Media (AGY) | [nano-banana.md](.agents/rules/nano-banana.md) + [nano-banana-parallax](.agents/skills/nano-banana-parallax/SKILL.md) + [nano-banana-assets](.agents/skills/nano-banana-assets/SKILL.md) |
<!-- edition-agy-only-end -->
| Swarm | [swarm.md](.agents/rules/swarm.md) |
<!-- mode-designer-end -->

---

## 3. Browser Verification Policy

<!-- mode-harness-start -->
- **Functional E2E**: Pair [playwright-skill](.agents/skills/playwright-skill/SKILL.md) (`--daemon cdp`, `--audit --no-screenshots`, `--batch`) with [agent-browser](.agents/skills/agent-browser/SKILL.md) (`--cdp`) over one warm CDP browser. Zero scratch `.js`; artifacts in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Visual Audits**: Follow [UI_Always.md](.agents/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.agents/skills/playwright-skill/SKILL.md) and [agent-browser](.agents/skills/agent-browser/SKILL.md) over one warm CDP browser (`320/375/768/1280/1440px` final pass). Zero scratch `.js`; screenshots in `scratch/`. Main agent runs ad-hoc checks; `e2e-runner` owns CI.
<!-- mode-designer-end -->

---

## 4. Subagents & Skills-First Cognitive Routing

<!-- edition-routing-start -->
- **Skills-First**: Default to active mode rules alone on routine builds; load specialist skills lazily (`0–1` on demand) and invoke Subagents (`invoke_subagent{TypeName, Model}`) only for isolated/cold review or worktrees. In `/swarm`, drive writers via briefs and bind `.agents/agents/<agent>.md` for reviewers per [swarm.md](.agents/rules/swarm.md) (`gemini-helium-xhigh` caps workers to `gemini-helium-high`/`medium`; zero Carbon/Hydrogen).

<!-- mode-harness-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | R4: `gemini-helium-high`; R5 (read-only/research/monitor): `gemini-helium-medium` (`inherit`; no `flash`) | `explorer` (read-only recon) |
| `builder` | R3 (routine/UI): `gemini-helium-xhigh`; R4 (E2E/fast): `gemini-helium-high`; R2 (high-risk): `gemini-4-neon-high` (`inherit`) | `tdd-guide`, `build-resolver`, `e2e-runner`, `penetration-tester` |
| `brain` *(read-only)* | Lead: `gemini-4-neon-xhigh` (single: `gemini-pro-orchestrator-neon` + Helium executor); auditors: `gemini-4-neon-high` | `architect`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator` |

- **Mandatory Triggers**: `explorer` (`>=3` files) -> `architect` -> `tdd-guide`/`build-resolver`/`e2e-runner` -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic`/`agent-evaluator`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Tier | AGY / Gemini Routing | Agents ([.agents/agents/](.agents/agents/)) |
| --- | --- | --- |
| `reflex` | R4: `gemini-helium-high`; R5 (read-only/research/monitor): `gemini-helium-medium` (`inherit`; no `flash`) | `explorer` (read-only recon) |
| `builder` | R3 (routine/UI): `gemini-helium-xhigh`; R4 (E2E/fast): `gemini-helium-high`; R2 (high-risk): `gemini-4-neon-high` (`inherit`) | `build-resolver`, `e2e-runner` |
| `brain` *(read-only)* | Lead: `gemini-4-neon-xhigh` (single: `gemini-pro-orchestrator-neon` + Helium executor); reviewers: `gemini-4-neon-high` | `architect`, `code-reviewer`, `agent-evaluator` |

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
6. **Flywheel & Checkpoint**: Stage `regression`/`exemplar` via `/learn` or `flywheel record` (`flywheel test` -> `flywheel promote` into [learned-invariants.md](.agents/rules/learned-invariants.md)), `memory brief` (`<=600 B`), `flywheel digest --graduate` (`>=3` hits), prune, `checkpoint`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
## 5. 4-Stage Creative Web Delivery Loop

1. **Direction, Brand & Remix**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via `design-taste-frontend`, `extract-taste` (single-source or `Ref A + Ref B` remix), `be-delusional`, and `prompt-enhancer-frontend`/`spec-driven-delivery`.
2. **Variant Lab, Build & Motion**: Prototype 3–5 working mechanics for the 1 signature moment (`motionsites-web-builder`), then ship UI, Tailwind/React components, motion/3D scenes, and a11y via `frontend.md`, `MOTION.md`, `interaction-catalog.md`, `ui-styling`, `tailwind-patterns`, `3d-web-experience`, `scrollytelling`, and `web-accessibility`<!-- edition-agy-only-start -->, plus [nano-banana.md](.agents/rules/nano-banana.md)<!-- edition-agy-only-end -->.
3. **Craft Gate & Polish**: Run **32-check `designer-craft-gate.cjs`**, `anti-ai-slop`, `impeccable`, `unslop`, `avoid-ai-writing`, and [seo.md](.agents/rules/seo.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, targets, reduced-motion, and a11y via [playwright-skill](.agents/skills/playwright-skill/SKILL.md) + [agent-browser](.agents/skills/agent-browser/SKILL.md), then score via `agent-evaluator` ([agent-self-evaluation](.agents/skills/agent-self-evaluation/SKILL.md)).
<!-- mode-designer-end -->

<!-- source-repository-only -->

---

## Source Repository Instructions

Source-only; stripped from installed `AGENTS.md`/`CLAUDE.md`. Use `.agents/` (AGY), `.codex/` (Codex), or `.claude/` (Claude Code); read the matching `SKILL.md` first.

### Installation

For "INSTALL THIS SKILLS REPO HERE", read [INSTALL.md](INSTALL.md) and ask in order (skip if specified):

1. **Question 1: Select edition**:
   > Which edition would you like to install: **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?
   Wait for the answer.
2. **Question 2: Select hook mode**:
   > Which hook mode would you like to install: **HARNESS MODE** (engineering harness: Harness hooks, `.git/hooks/pre-commit`, 10 agents, Harness policy) or **DESIGNER MODE** (creative UI/UX: `impeccable`/`designer-craft-gate.cjs`/`design-taste-frontend`/`avoid-ai-writing` hooks, 6 agents, Designer policy; no Harness hooks/`pre-commit`)?
   Wait for the answer.

Record `<abs-path>` first, or run `node install.mjs` in a TTY. Flags: `--mode <harness|designer>` (`normal` -> `designer`; non-TTY defaults to `harness`), `--profile all` (Codex/Claude), `--no-hooks`, `--resume`. Installs strip source-only/opposite-mode blocks, chain `pre-commit` in Harness only, update `.gitignore`, and verify Playwright:

- **AGY**: `node install.mjs --edition agy --mode <harness|designer> --target <abs-path>`: mode `.agents/` (10/6 agents; AGY-only NB3 in Designer), `agy-hook-runner.cjs` + `swarm-stop-guard.cjs`, 9 `.gitignore` entries (`/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`, `/taste/*/source.*`). Manual: [.agents/rules/install.md](.agents/rules/install.md).
- **Codex**: `node install.mjs --edition codex --mode <harness|designer> --target <abs-path> --profile all`: mode `.codex/` (10/6 `.toml` agents, `$swarm` + `$rule` wrappers, `harness-hook.cjs`/`designer-hook.cjs`), `.codex/config.toml` (`[features.multi_agent_v2]`). Manual: [.codex/rules/install.md](.codex/rules/install.md).
- **Claude**: `node install.mjs --edition claude --mode <harness|designer> --target <abs-path> --profile all`: mode `.claude/` (10/6 `@agent`, `/skill`, custom + `/rule` commands, `harness-hook.cjs`/`designer-hook.cjs` + `SubagentStop` `swarm-subagent-guard.cjs` into `.claude/settings.json`), `CLAUDE.md`. Manual: [.claude/rules/install.md](.claude/rules/install.md).

### Maintaining This Source Collection

Edit root `AGENTS.md` directly (compiles `.codex/AGENTS*.md`, `CLAUDE.md`, `.claude/CLAUDE*.md`). Edit builders in `tools/codex/` and `tools/claude/`; maintain `.codex/README.md`, `.codex/CONVERSION_REVIEW.md`, `.codex/profiles.json`, and `tools/claude/profiles.json` directly.

Rebuild and run the empirical gate (46-fixture Designer + 25-fixture Harness corpus, space-path hooks, `harness.mjs` v2, `start.mjs`, mode isolation):

```bash
node tools/provenance.mjs --write
node tools/codex/build.mjs
node tools/claude/build.mjs
node tools/readme-sync.mjs --write
node tools/verify-modes.mjs # --with-browser for UI/motion/browser edits
node tools/check-all.mjs # --no-cache for cold runs
```
