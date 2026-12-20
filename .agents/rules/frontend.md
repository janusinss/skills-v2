---
trigger: model_decision
description: UI direction, Track A/B/C rules, start.mjs deal flags, Variant Lab, hero archetypes, and Stage 3 craft gates. Activate for UI builds.
---

# Frontend Pipeline (`frontend.md`)

**Rule Mesh:** [UI_Always.md](./UI_Always.md) · [MOTION.md](./MOTION.md) · [seo.md](./seo.md)<!-- edition-agy-only-start --> · [nano-banana.md](./nano-banana.md)<!-- edition-agy-only-end --> · [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · **32-check `designer-craft-gate.cjs`**.

## Lazy Specialists (`AGENTS.md` §2 routes brand/media/a11y)
[be-delusional](../skills/be-delusional/SKILL.md) · [move-37](../skills/move-37/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · [deep-research](../skills/deep-research/SKILL.md) · [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md)

## Conflict Tie-Breaker Table
| # | Surface | Resolution |
| --- | --- | --- |
| 1 | **`DESIGN.md`** | Seed before UI edits (`start.mjs deal`, `extract-taste`); sync `impeccable/reference/document.md`. |
| 2 | **Media & Contrast** | Track A textless blocks un-scrimmed; text-over-media `>=4.5:1` body/`>=3.0:1` display (negative space or feathered scrim); real photos (`photos.mjs`/Unsplash/Pexels) or `imagegen-frontend-web`. |
| 3 | **Type** | Bespoke `start.mjs deal` pairings; never repeat `impeccable` defaults. |
| 4 | **Track A vs B/C** | Track A (armed `.taste-skill/build.json`): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)`. B/C: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)`. Nesting `<=1` (`<=2` grids); 1 radius system. |
| 5 | **Craft Gates** | Stage 3 gates; Track A `gate.mjs` only if armed. |

## Stage 1: Stack & Tokens
- **Stack:** Next.js App Router+React 19+TS+Tailwind+shadcn/ui (or Vite+React, Astro, SvelteKit); scope via `prompt-enhancer-frontend`; prefer `modern-web-guidance` v1.0.5 native APIs (`<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS, `element-shape`, `skeleton`, `contrast-color`, `list --categories`).
- **Track B & Tokens:** [creative-libraries](../resources/creative-libraries/README.md) (GSAP, Lenis, `LenisGsapBridge`), `interaction-catalog.md`, `@bsmnt/scrollytelling`, `@designcodeio/threeui`; bind `DESIGN.md` to `:root`.

## Stage 2: Direction & Heroes
- **Tracks (`PRODUCT.md`+`DESIGN.md`):** Pick Track (`A`|`B`|`C`) & Mode (`Persuade`|`Operate`|`Read`|`Experience`):
  - `Persuade`/`Experience` (A/B): `design-taste-frontend` v2.6 leads direction (`style.mjs --from --start --type`/`--story`, `subskills/*`, `button.mjs`, `sign.mjs`, `rates.mjs`, `look.mjs --assets`; [kit.md](../skills/design-taste-frontend/references/kit.md) `start.mjs deal --arm-gate` A, `--no-gate` B/C), palette, type, `copy-lint.mjs`, `photos.mjs`; `impeccable` owns grids/rhythm/[craft-floor.md](../skills/impeccable/reference/craft-floor.md).
  - `Operate`/`Read` (C): `design-taste-frontend` sets type/palette/copy; `impeccable` (`layout/adapt/operate/harden.md`) owns tables/ergonomics (skip `one-section-per-screen`, `gate.mjs`).
- **Archetypes (`1-to-3`/`85%-15%`):** **SaaS:** Grid/Flex tables, sticky headers, sortable cols, `>=44px` targets. **Editorial:** `2fr 1fr`/`1fr 3fr`, `clamp()`, `>=1.333` ratio, `>=1.6` line-height. 1 metric source, 1 filter bar, 1 focal item/zone (`<=3` points/card), `85%` primary flows at `0` clicks; `>=5` secondary actions in popovers.
- **Remix & Variant Lab:** `Ref A + Ref B` tokens + `canvas/annotate.js` versioned pan/zoom review ([extract-taste](../skills/extract-taste/SKILL.md)); 3–5 signature mechanics in `scratch/variant-lab.html` ([motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md)).
- **Anti-50/50 Heroes:** Zero `100vh` heroes on dashboards/docs/blogs/directories/tools/resumes. Ban `left copy+KPI | right media`; pick: (1) inline cutout in `<h1>`, (2) full-bleed `y=0` photo under borderless header, (3) Z-sandwiched foreground over monumental `<h1>` (`clamp(3.5rem, min(11vw, 18dvh), 11rem)` on `Experience`; hide top chrome at `p=0` via `inert`+skip-link), (4) poster/diagonal framing, (5) full-bleed scene switcher (quiet bottom click/key switcher).
- **Scale & CTA:** `<=3` body sizes below hero (`h1`/wordmark exempt; 4th in dense dashboards), uniform prose/list scale, display `<=6rem`/`-0.04em` on `Operate`/`Read`/standard `Persuade`. Max 1 primary CTA/section; use toggles/tabs/radios/switches/`<select>`.

## Stage 3: Gates & Audit
- Run `impeccable detect <path>`, **32-check `designer-craft-gate.cjs --phase stop`**, `copy-lint.mjs`, `avoid-ai-writing-gate.js` (`avoid-ai-writing` v3.42.0 `--voice-profile` / `scripts/edit-receipt.js`), v2.6 `look.mjs --full` / Track A `gate.mjs` (only if armed); audit `320/375/768/1280/1440px` ([UI_Always.md](./UI_Always.md#7-browser-verification-policy)) + `agent-evaluator`.
