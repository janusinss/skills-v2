# CLAUDE.md

Instructions, operating rules, and creative UI/UX workspace routing for Anthropic Claude Code.

---

## 1. Operating Rules (ADHD Mode & Action-First)

- **Action First**: Command, path, diff, or tool call on Line 1; zero intros/restatement.
- **Bounded Steps**: Atomic single-verb steps; concrete units ("~10 min", "2 files"); max 5 items/list.
- **Tool Autonomy & Errors**: Run tools directly; show verification results; report errors as **Location**, **Cause**, **Fix**.
- **2/3-Strike Breaker**: Strike 2 (2 failed visual/browser/a11y checks) -> escalate `builder` to `brain` (`architect`). Strike 3 -> STOP editing, ask before reverting, output (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B).
- **Zero Filler**: Ban openers ("Sure!", "Let me...", "I'll..."), closers ("Hope this helps!"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Apply the matching rule before generic skills:

| Surface | Mandatory Rule / Skill |
| --- | --- |
| Brand New App | [starting-brandnew.md](.claude/rules/starting-brandnew.md) + [prompt-enhancer-frontend](.claude/skills/prompt-enhancer-frontend/SKILL.md) + [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md) |
| Existing App | [starting-existing.md](.claude/rules/starting-existing.md) + [unslop](.claude/skills/unslop/SKILL.md) |
| Direction & Brand | [frontend.md](.claude/rules/frontend.md) + [design-taste-frontend](.claude/skills/design-taste-frontend/SKILL.md) + [extract-taste](.claude/skills/extract-taste/SKILL.md) + [be-delusional](.claude/skills/be-delusional/SKILL.md) + [design-system](.claude/skills/design-system/SKILL.md) + [brandkit](.claude/skills/brandkit/SKILL.md) + [ui-ux-pro-max](.claude/skills/ui-ux-pro-max/SKILL.md) |
| Layout, UI & CSS | [UI_Always.md](.claude/rules/UI_Always.md) + [impeccable](.claude/skills/impeccable/SKILL.md) + [ui-styling](.claude/skills/ui-styling/SKILL.md) + [tailwind-patterns](.claude/skills/tailwind-patterns/SKILL.md) + [frontend-developer](.claude/skills/frontend-developer/SKILL.md) |
| APIs & A11y | [modern-web-guidance](.claude/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.claude/skills/web-accessibility/SKILL.md) |
| Motion & 3D | [MOTION.md](.claude/rules/MOTION.md) + [interaction-catalog.md](.claude/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.claude/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.claude/skills/3d-web-experience/SKILL.md) + [scrollytelling](.claude/skills/scrollytelling/SKILL.md) + [scroll-experience](.claude/skills/scroll-experience/SKILL.md) |
| Visual Media | [imagegen-frontend-web](.claude/skills/imagegen-frontend-web/SKILL.md) + [image-to-code](.claude/skills/image-to-code/SKILL.md) + [design](.claude/skills/design/SKILL.md) |
| SEO & Content | [.claude/rules/seo.md](.claude/rules/seo.md) + [seo-audit](.claude/skills/seo-audit/SKILL.md) + [programmatic-seo](.claude/skills/programmatic-seo/SKILL.md) + [competitor-alternatives](.claude/skills/competitor-alternatives/SKILL.md) + [content-creator](.claude/skills/content-creator/SKILL.md) |
| Anti-Slop & Copy | [anti-ai-slop](.claude/skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](.claude/skills/avoid-ai-writing/SKILL.md) |
| Swarm | [swarm.md](.claude/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Visual Audits**: Follow [UI_Always.md](.claude/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.claude/skills/playwright-skill/SKILL.md) (rapid `--no-screenshots`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.claude/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.

---

## 4. Subagents & Skills-First Cognitive Routing

- **Skills-First & Advisor-First Routing**: Default to Skills for creative direction and craft checklists; delegate specialized work to [.claude/agents/](.claude/agents/) via `@<agent>` or slash commands (`/swarm`, `/plan`, `/review`, `/eval`), or coordinate parallel `Agent` subagents (`isolation: "worktree"` for writers) via `/swarm` per [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator (UI Lead)**: Run `/swarm` on `sonnet` (preserving user UI effort; omit command `model:` frontmatter to protect prompt cache) with user-global `"advisorModel": "opus"` in `~/.claude/settings.json`. Zero `model: opus` frontmatter; reserve `Agent(model: "opus")` strictly for Strike-2 escalations after Opus advisor fails twice.

| Rung | Claude Code Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **Rung 1** *(Architects)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `architect` |
| **Rung 2** *(Review & Evaluation)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `code-reviewer`, `agent-evaluator` |
| **Rung 3** *(Routine Builders)* | `model: sonnet`, `effort: medium` (+ Opus advisor) | `build-resolver`, `e2e-runner` |
| **Rung 4** *(Recon)* | `model: haiku`, `effort: high` | `explorer` (fast read-only recon; never plans or edits) |

- **Closure Guard**: Native `SubagentStop` hook (`node .claude/scripts/swarm-subagent-guard.cjs`) verifies every subagent reports modified files or verified findings before closing.
- **Creative Triggers**: `@explorer` (`>= 3` files) -> `@architect` + `frontend.md` / `MOTION.md` (direction & layout architecture) -> build + `@build-resolver` -> visual/a11y browser audit + `@code-reviewer` / `@agent-evaluator` (before delivery).

---

## 5. 4-Stage Creative Web Delivery Loop

1. **Direction, Brand & Remix**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via `design-taste-frontend`, `extract-taste` (single-source or `Ref A + Ref B` remix), `design-system`, `be-delusional`, and `prompt-enhancer-frontend`/`spec-driven-delivery`.
2. **Variant Lab, Build & Motion**: Prototype 3–5 working mechanics for the 1 signature moment (`motionsites-web-builder`), then ship UI, Tailwind/React components, motion/3D scenes, and a11y via `frontend.md`, `MOTION.md`, `interaction-catalog.md`, `ui-styling`, `tailwind-patterns`, `3d-web-experience`, `scrollytelling`, and `web-accessibility`.
3. **Craft Gate & Polish**: Run **32-check `designer-craft-gate.cjs`**, `anti-ai-slop`, `impeccable`, `unslop`, `avoid-ai-writing`, and [seo.md](.claude/rules/seo.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, targets, reduced-motion, and a11y via [playwright-skill](.claude/skills/playwright-skill/SKILL.md) + [agent-browser](.claude/skills/agent-browser/SKILL.md), then score via `agent-evaluator` ([agent-self-evaluation](.claude/skills/agent-self-evaluation/SKILL.md)).
