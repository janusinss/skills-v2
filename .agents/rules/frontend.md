---
trigger: model_decision
description: UI direction, Track A/B/C rules, start.mjs deal flags, Variant Lab, hero archetypes, and Stage 3 craft gates. Activate for UI builds.
---

# Frontend Pipeline (`frontend.md`)

**Mesh:** [UI_Always](./UI_Always.md) · [MOTION](./MOTION.md) · [seo](../skills/seo-audit/SKILL.md)<!-- edition-agy-only-start --> · [NB3](../skills/nano-banana-parallax/references/engine-router-and-qa.md)<!-- edition-agy-only-end --> · [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · **32-check `designer-craft-gate.cjs`**.

## Lazy Specialists
[be-delusional](../skills/be-delusional/SKILL.md) · [move-37](../skills/move-37/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · [deep-research](../skills/deep-research/SKILL.md) · [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md)

## Conflict Tie-Breaker Table
| Surface | Resolution |
| --- | --- |
| `DESIGN.md` | Seed before UI edits (`start.mjs deal`, `extract-taste`); sync `impeccable/reference/document.md`. |
| Media & Contrast | Track A textless blocks un-scrimmed; text-over-media `>=4.5:1` body/`>=3.0:1` display (negative space or feathered scrim); real photos (`photos.mjs`) or `imagegen-frontend-web`. |
| Type | Bespoke `start.mjs deal` pairings; never repeat `impeccable` defaults. |
| Track A vs B/C | **A** (armed `.taste-skill/build.json`): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)`. **B/C**: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)`. Nesting `<=1` (`<=2` grids); 1 radius system. |
| Gates | Stage 3 gates; Track A `gate.mjs` only if armed. |
<!-- why: Mixing Track A motion.css rules with Track B GSAP/100dvh rules creates conflicting press timings and viewport jumps | repro: node tools/verify-modes.mjs | expires: never -->

## Stage 1: Stack & Tokens
- **Stack:** Next.js App Router + React 19 + TS + Tailwind + shadcn/ui (or Vite/Astro/SvelteKit); scope via `prompt-enhancer-frontend`; native APIs via `modern-web-guidance` (`<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS, `contrast-color`).
- **Track B & Tokens:** [creative-libraries](../resources/creative-libraries/README.md) (GSAP, Lenis, `LenisGsapBridge`), `interaction-catalog.md`, `@bsmnt/scrollytelling`, `@designcodeio/threeui`; bind `DESIGN.md` to `:root`.

## Stage 2: Direction & Heroes
- **Track (`A`|`B`|`C`) & Mode (`Persuade`|`Operate`|`Read`|`Experience`):**
  - `Persuade`/`Experience` (A/B): `design-taste-frontend` v2.6 leads direction (`style.mjs --type`/`--story`, `look.mjs --assets`, `start.mjs deal --arm-gate` A / `--no-gate` B/C, `copy-lint.mjs`, `photos.mjs`); `impeccable` owns grids/rhythm/[craft-floor.md](../skills/impeccable/reference/craft-floor.md).
  - `Operate`/`Read` (C): `design-taste-frontend` sets type/palette/copy; `impeccable` (`layout/adapt/operate/harden.md`) owns tables/ergonomics (skip `gate.mjs`).
- **Archetypes:** SaaS: Grid/Flex tables, sticky headers, sortable cols. Editorial: `2fr 1fr`/`1fr 3fr`, `clamp()`, `>=1.333` ratio, `>=1.6` line-height. 1 metric source, 1 filter bar, 1 focal item/zone (`<=3` points/card), `>=5` secondary actions in popovers.
- **Remix & Variant Lab:** Pre-`extract-taste` moodboarding via [find-references](../skills/find-references/SKILL.md), Phase 1 visual identity via [brandkit](../skills/brandkit/SKILL.md), screenshot/Figma intake via [image-to-code](../skills/image-to-code/SKILL.md). `Ref A + Ref B` tokens + `canvas/annotate.js` ([extract-taste](../skills/extract-taste/SKILL.md)). Prototype 3–5 mechanics in `scratch/variant-lab.html` ([motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md)). **Order-Consistent Pairwise A/B:** compare rendered captures in both orders (`A vs B` and `B vs A`) to cancel position bias before committing a signature mechanic.
- **Anti-50/50 Heroes:** No full-height heroes on dashboards/docs/blogs/tools/resumes. Ban `left copy+KPI | right media`; use: (1) inline cutout in `<h1>`, (2) full-bleed `y=0` photo under borderless header, (3) Z-sandwiched foreground over monumental `<h1>` (`clamp(3.5rem, min(11vw, 18dvh), 11rem)` on `Experience`), (4) poster/diagonal framing, (5) full-bleed scene switcher.
<!-- why: Split 50/50 SaaS heroes and full-height dashboard headers push task content below the fold and trigger generic-template fatigue | repro: node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop | expires: never -->
- **Scale & CTA:** `<=3` body sizes below hero (`h1`/wordmark exempt), display `<=6rem`/`-0.04em` on `Operate`/`Read`/standard `Persuade`. Max 1 primary CTA/section.

## Stage 3: Gates & 3-Axis Audit
- Run `impeccable detect <path>`, **32-check `designer-craft-gate.cjs --phase stop`**, `copy-lint.mjs`, `avoid-ai-writing-gate.js` (`edit-receipt.js`), `look.mjs --full` / Track A `gate.mjs` (if armed).
- **Squint Check:** verify variant hierarchy & identity lock via [impeccable/reference/live.md](../skills/impeccable/reference/live.md) (Phase D; Notan is extension-only `ext-v1.5.6`, not CLI).
- Execute **3-Axis QA** at `320/375/768/1280/1440px` ([UI_Always §7](./UI_Always.md#7-browser-verification-policy)) + `agent-evaluator`.
