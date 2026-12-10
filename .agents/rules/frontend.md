---
trigger: model_decision
description: Active UI pipeline pairing design-taste-frontend (primary visual, typography, and palette director) with impeccable (layout, spatial rhythm, and craft floor), plus UI_Always.md and MOTION.md.
---

# Active Frontend Development Pipeline (`frontend.md`)

Enforce [UI_Always.md](./UI_Always.md), [MOTION.md](./MOTION.md), and [anti-ai-slop](../skills/anti-ai-slop/SKILL.md). Mechanical checks run via **32-check `designer-craft-gate.cjs`**.

## Specialized Skill Routing (Lazy-On-Demand)
Default to domain rules; open `0–1` specialist only when needed (`AGENTS.md` §2 routes brand/direction, motion, a11y, media, and browser skills; SEO/editorial copy route to [seo.md](./seo.md)):
- **Ideation & Systems:** [move-37](../skills/move-37/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · `be-delusional` · `design-system` · `ui-ux-pro-max` · `brandkit` · `design` · `imagegen-frontend-web` · `image-to-code`
- **Frameworks & Perf:** [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [js](../skills/javascript-pro/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md)
<!-- edition-agy-only-start -->
- **AGY NB3 Media:** Route bespoke 2.5D/3D worlds and brownfield slots to [nano-banana.md](./nano-banana.md).
<!-- edition-agy-only-end -->

## Conflict Tie-Breaker Table
| # | Surface | Canonical Resolution |
| --- | --- | --- |
| 1 | **`DESIGN.md`** | Seed `./DESIGN.md` before first UI edit (`start.mjs deal`, `extract-taste`); sync via `impeccable/reference/document.md`. |
| 2 | **Media** | Track A textless blocks stay un-scrimmed; prefer real photos (`photos.mjs`/Unsplash/Pexels) and `imagegen-frontend-web`. |
| 3 | **Type** | Use `start.mjs deal` bespoke pairings; never repeat `impeccable` defaults across projects. |
| 4 | **Track A vs B/C** | Track A (`.taste-skill/build.json` armed): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)`. Track B/C: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)`. Nesting `<=1` (`<=2` grids); one radius system. |
| 5 | **Craft Gates** | Run `impeccable detect`, **32-check `designer-craft-gate.cjs`**, `avoid-ai-writing-gate.js`; run Track A `gate.mjs` **only** when armed. |
| 6 | **Text-Over-Media Contrast** | Hold `>=4.5:1` body and `>=3.0:1` display contrast over photography via negative-space placement or feathered scrims. |

## Stage 1: Stack, Scoping & Tokens
- **Stack & APIs:** Default to Next.js App Router + React 19 + TS + Tailwind + shadcn/ui (or Vite+React+TS+Tailwind, Astro, SvelteKit). Scope via `prompt-enhancer-frontend`; check `modern-web-guidance` before polyfilling `<dialog>`, `popover`, anchors, View Transitions, or Scroll-Driven CSS.
- **Libraries & Tokens:** Track B uses [creative-libraries](../resources/creative-libraries/README.md) (GSAP, Lenis, `LenisGsapBridge`) + `interaction-catalog.md`, `@bsmnt/scrollytelling`, and `@designcodeio/threeui`. Bind `DESIGN.md` tokens to `:root` CSS vars.

## Stage 2: Direction, Surface Coordination & Judgment
- **Silent Synthesis:** Resolve Track (A|B|C), Visitor Mode (`Persuade`|`Operate`|`Read`|`Experience`), Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md`.
- **Surface Coordination:**
  - `Persuade`/`Experience`: `design-taste-frontend` leads identity, palette (`start.mjs deal --no-gate` Track B/C; `--arm-gate` Track A), type, copy (`copy-lint.mjs`), and photos (`photos.mjs`); `impeccable` owns grids, rhythm, and [craft-floor.md](../skills/impeccable/reference/craft-floor.md).
  - `Operate`/`Read`: `design-taste-frontend` sets type/palettes/copy; `impeccable` (`layout.md`, `adapt.md`, `operate.md`, `harden.md`) owns ergonomics and tables (Track C; skip `one-section-per-screen` and `gate.mjs`).
- **Archetypes (`1-to-3` / `85%-15%`):** **A (SaaS):** Grid/Flex tables, sticky headers, sortable columns, `>=44px` targets. **B (Editorial):** Asymmetric grids (`2fr 1fr`, `1fr 3fr`), `clamp()` spacing, `>=1.333` heading ratio, `>=1.6` line-height. One metric source, one filter bar, `1` focal item/zone (`<=3` data points/card), `85%` primary flows at `0` clicks; tuck `>=5` secondary actions in popovers.
- **Variant Lab & Remix:** Synthesize `Ref A + Ref B` tokens in [extract-taste](../skills/extract-taste/SKILL.md) and prototype 3–5 mechanics for the 1 signature moment in `scratch/variant-lab.html` via [motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md).
- **Opening Format:** Zero `100vh` hero banners on dashboards, docs, blogs, directories, tools, or resumes.
- **Anti-50/50 Hero Archetypes:** Never default to `left copy+KPI | right media box`. Pick intentionally: (1) inline cutout in `<h1>`, (2) full-bleed `y=0` photo behind borderless header, (3) Z-sandwiched foreground occlusion overlapping monumental `<h1>` (`clamp(3.5rem, min(11vw, 18dvh), 11rem)` on `Experience`; hide top chrome at `p=0` with `inert` + skip-link), (4) poster/diagonal framing, or (5) interactive full-bleed scene switcher (quiet bottom-edge click/keyboard switcher).
- **3-Size Body & Max-1 CTA:** Keep `<= 3` body size steps below hero (`h1`/wordmark exempt; 4th only in dense dashboards), uniform paragraph/list scale, display `<= 6rem` / `-0.04em` on `Operate`/`Read`/standard `Persuade`. Cap each section at 1 primary CTA; use toggles, tabs, radios, switches, or `<select>` for choices.

## Stage 3: Bounded Audit & Browser Eval
- Run `impeccable detect <path>`, **32-check `designer-craft-gate.cjs --phase stop`**, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, and Track A `gate.mjs` **only** when armed.
- Run the 5-viewport (`320/375/768/1280/1440px`) audit per [UI_Always.md](./UI_Always.md#7-browser-verification-policy), then score via `agent-evaluator`.
