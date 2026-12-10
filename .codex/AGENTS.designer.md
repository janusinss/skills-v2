# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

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
| Brand New App | [starting-brandnew.md](.codex/rules/starting-brandnew.md) + [prompt-enhancer-frontend](.codex/skills/prompt-enhancer-frontend/SKILL.md) + [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md) |
| Existing App | [starting-existing.md](.codex/rules/starting-existing.md) + [unslop](.codex/skills/unslop/SKILL.md) |
| Direction & Brand | [frontend.md](.codex/rules/frontend.md) + [design-taste-frontend](.codex/skills/design-taste-frontend/SKILL.md) + [extract-taste](.codex/skills/extract-taste/SKILL.md) + [be-delusional](.codex/skills/be-delusional/SKILL.md) + [design-system](.codex/skills/design-system/SKILL.md) + [brandkit](.codex/skills/brandkit/SKILL.md) + [ui-ux-pro-max](.codex/skills/ui-ux-pro-max/SKILL.md) |
| Layout, UI & CSS | [UI_Always.md](.codex/rules/UI_Always.md) + [impeccable](.codex/skills/impeccable/SKILL.md) + [ui-styling](.codex/skills/ui-styling/SKILL.md) + [tailwind-patterns](.codex/skills/tailwind-patterns/SKILL.md) + [frontend-developer](.codex/skills/frontend-developer/SKILL.md) |
| APIs & A11y | [modern-web-guidance](.codex/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.codex/skills/web-accessibility/SKILL.md) |
| Motion & 3D | [MOTION.md](.codex/rules/MOTION.md) + [interaction-catalog.md](.codex/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.codex/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.codex/skills/3d-web-experience/SKILL.md) + [scrollytelling](.codex/skills/scrollytelling/SKILL.md) + [scroll-experience](.codex/skills/scroll-experience/SKILL.md) |
| Visual Media | [imagegen-frontend-web](.codex/skills/imagegen-frontend-web/SKILL.md) + [image-to-code](.codex/skills/image-to-code/SKILL.md) + [design](.codex/skills/design/SKILL.md) |
| SEO & Content | [.codex/rules/seo.md](.codex/rules/seo.md) + [seo-audit](.codex/skills/seo-audit/SKILL.md) + [programmatic-seo](.codex/skills/programmatic-seo/SKILL.md) + [competitor-alternatives](.codex/skills/competitor-alternatives/SKILL.md) + [content-creator](.codex/skills/content-creator/SKILL.md) |
| Anti-Slop & Copy | [anti-ai-slop](.codex/skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](.codex/skills/avoid-ai-writing/SKILL.md) |
| Swarm | [swarm.md](.codex/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Visual Audits**: Follow [UI_Always.md](.codex/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.codex/skills/playwright-skill/SKILL.md) (rapid `--no-screenshots`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.codex/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.

---

## 4. Subagents & Skills-First Cognitive Routing

- **Skills-First & Multi-Agent V2 (`$swarm`)**: Default to Skills for creative workflows; spawn lean specialists from `.codex/agents/<role>.toml` (`[features.multi_agent_v2]` in `.codex/config.toml`) with `fork_turns: "none"` and native parent `wait` (`default_wait_timeout_ms = 30000`). Follow [.codex/rules/swarm.md](.codex/rules/swarm.md) and `$swarm` for parallel waves.
- **Coordinator**: Preserve user-selected `gpt-6.2-astra` (`xhigh`/`max`) or `gpt-6.2-sol` (`xhigh`/`max`) in UI/config; never auto-escalate.

| Rung / Tier | GPT / Codex Routing | Agents ([.codex/agents/](.codex/agents)) |
| :--- | :--- | :--- |
| **Rung 1** (`brain` architect) | `gpt-6.2-sol` (`high`; `xhigh` for complex layouts/architecture), `read-only` (`model_tier: reasoning`) | `architect` |
| **Rung 2** (`brain` reviewers) | `gpt-6.2-sol` (`high`), `read-only` (`model_tier: reasoning`) | `code-reviewer`, `agent-evaluator` |
| **Rung 3** (`builder`) | `gpt-6.2-sol` (`medium`), `workspace-write` (`model_tier: codex`) | `build-resolver`, `e2e-runner` |
| **Rung 4** (`reflex` recon) | `gpt-6.2-sol` (`medium`), `read-only` (`model_tier: mini`) | `explorer` (fast read-only recon; never plans or edits) |

- **Creative Triggers**: `explorer` (`>= 3` files) -> `architect` + `frontend.md` / `MOTION.md` (direction & layout architecture) -> build + `build-resolver` -> visual/a11y browser audit + `code-reviewer` / `agent-evaluator` (before delivery).

---

## 5. 4-Stage Creative Web Delivery Loop

1. **Direction, Brand & Remix**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via `design-taste-frontend`, `extract-taste` (single-source or `Ref A + Ref B` remix), `design-system`, `be-delusional`, and `prompt-enhancer-frontend`/`spec-driven-delivery`.
2. **Variant Lab, Build & Motion**: Prototype 3–5 working mechanics for the 1 signature moment (`motionsites-web-builder`), then ship UI, Tailwind/React components, motion/3D scenes, and a11y via `frontend.md`, `MOTION.md`, `interaction-catalog.md`, `ui-styling`, `tailwind-patterns`, `3d-web-experience`, `scrollytelling`, and `web-accessibility`.
3. **Craft Gate & Polish**: Run **32-check `designer-craft-gate.cjs`**, `anti-ai-slop`, `impeccable`, `unslop`, `avoid-ai-writing`, and [seo.md](.codex/rules/seo.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, targets, reduced-motion, and a11y via [playwright-skill](.codex/skills/playwright-skill/SKILL.md) + [agent-browser](.codex/skills/agent-browser/SKILL.md), then score via `agent-evaluator` ([agent-self-evaluation](.codex/skills/agent-self-evaluation/SKILL.md)).
