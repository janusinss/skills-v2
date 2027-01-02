---
trigger: model_decision
description: UI direction, Track A/B/C rules, start.mjs deal flags, Variant Lab, hero archetypes, and Stage 3 craft gates. Activate for UI builds.
---

# Frontend Pipeline (`frontend.md`)

**Mesh:** [UI_Always](./UI_Always.md) · [MOTION](./MOTION.md) · [seo](../skills/seo-audit/SKILL.md)<!-- edition-agy-only-start --> · [NB3](../skills/nano-banana-parallax/references/engine-router-and-qa.md)<!-- edition-agy-only-end --> · [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · **32-check `designer-craft-gate.cjs`**.

## Lazy Specialists
[be-delusional](../skills/be-delusional/SKILL.md) · [move-37](../skills/move-37/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · [deep-research](../skills/deep-research/SKILL.md) · [firecrawl](../skills/firecrawl-local/SKILL.md) · [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md)

## Conflict Tie-Breaker Table
| Surface | Resolution |
| --- | --- |
| `DESIGN.md` | Seed before UI edits (`start.mjs deal`, `extract-taste`); sync `impeccable/reference/document.md`. |
| Creative Director | One director per task (do not co-direct one page with both `design-taste-frontend` and `impeccable`). `impeccable` leads bold bespoke concepts, dashboards, and `Operate`/`Read` app UI (`layout`/`adapt`/`operate`/`harden`/`craft-floor.md`); `design-taste-frontend` leads calm editorial and fast-turnaround `Persuade`/`Experience` pages (`style.mjs`, `look.mjs`, `start.mjs deal`, `copy-lint.mjs`, `photos.mjs`); [unslop](../skills/unslop/SKILL.md) handles brownfield redlines (`starting-existing`) only, not greenfield builds. |
| Media & Contrast | Pick by subject: supplied assets; `photos.mjs` for real places, people, food, and goods; an image tool if one is connected; otherwise draw it in code (SVG, Canvas 2D, CSS, R3F/GLSL) for diagrams, data, product geometry, materials, and abstract scenes. Don't imitate a photograph in SVG; label stand-ins. Text over media `>=4.5:1` body/`>=3.0:1` display; leave textless Track A media un-scrimmed. |
| Type | Bespoke `start.mjs deal` pairings; never repeat `impeccable` defaults. |
| Track A vs B/C | **A** (armed `.taste-skill/build.json`): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)`. **B/C**: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)`. Nesting `<=1` (`<=2` grids); 1 radius system. |
| Gates | Shared Stage 3 gates (`impeccable detect`, `designer-craft-gate.cjs`, 5-viewport Playwright); Track A `gate.mjs` only if armed. |
<!-- why: Mixing Track A motion.css rules with Track B GSAP/100dvh rules creates conflicting press timings and viewport jumps | repro: node tools/verify-modes.mjs | expires: never -->

## Stage 1: Stack & Tokens
- **Stack:** Next.js App Router + React 19 + TS + Tailwind + shadcn/ui (or Vite/Astro/SvelteKit); scope via `prompt-enhancer-frontend`; native APIs via `modern-web-guidance` (`<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS, `contrast-color`).
- **Track B & Tokens:** [creative-libraries](../resources/creative-libraries/README.md) (GSAP, Lenis, `LenisGsapBridge`), `interaction-catalog.md`, `@bsmnt/scrollytelling`, `@designcodeio/threeui`; bind `DESIGN.md` to `:root`.

## Stage 2: Direction & Heroes
- **Track (`A`|`B`|`C`) & Mode (`Persuade`|`Operate`|`Read`|`Experience`):** pick one of each and one director from the table above. A committed `DESIGN.md` or user reference outranks the director's defaults; its scripts are aids, not steps.
- **Archetypes:** SaaS: semantic tables, sticky headers, sortable cols, one source per metric. Editorial: asymmetric columns, clear type contrast, `>=1.6` body line-height. Set density from the task.
- **Remix & Variant Lab:** Intake: [find-references](../skills/find-references/SKILL.md), [brandkit](../skills/brandkit/SKILL.md), [image-to-code](../skills/image-to-code/SKILL.md), [extract-taste](../skills/extract-taste/SKILL.md) (`Ref A + Ref B`, `canvas/annotate.js`). When the signature mechanic is still open, prototype the real contenders in `scratch/variant-lab.html` ([motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md)) and compare captures in both orders; when the brief settles it, build it.
- **Heroes:** No full-height heroes on dashboards/docs/blogs/tools/resumes. Don't default to `left copy+KPI | right media`. Compose from the subject; inline cutouts, full-bleed photos, Z-sandwiched type, diagonal framing, and scene switchers are examples, not a menu.
<!-- why: Split 50/50 SaaS heroes and full-height dashboard headers push task content below the fold and trigger generic-template fatigue | repro: node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop | expires: never -->
- **Scale & CTA:** Keep body sizes few and the primary action singular per section. Display `<=6rem`/`-0.04em` on `Operate`/`Read`; on `Persuade`/`Experience`, size to the composition and check wrapping at `320px`.

## Stage 3: Gates & 3-Axis Audit
- Hooks run `impeccable`, the **32-check `designer-craft-gate.cjs`**, the Markdown prose gate, and Track A `gate.mjs` (if armed) at Stop; act on their findings instead of re-running them. Where hooks are off (`--no-hooks`), run those gates yourself once before finishing. Run `copy-lint.mjs` on new page copy.
- **Squint Check:** verify variant hierarchy & identity lock via [impeccable/reference/live.md](../skills/impeccable/reference/live.md) (Phase D; Notan is extension-only `ext-v1.5.6`, not CLI).
- **Cold Visual Loop:** Full 4-Stage builds only; procedure in [UI_Always §7](./UI_Always.md#7-browser-verification-policy).
- Execute **3-Axis QA** at `320/375/768/1280/1440px` ([UI_Always §7](./UI_Always.md#7-browser-verification-policy)) + `agent-evaluator`.
