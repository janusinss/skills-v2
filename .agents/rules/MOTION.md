---
trigger: model_decision
description: 3-Track motion router, React 19/GSAP lifecycle, GPU hygiene, and surgical reduced-motion fallbacks. Activate for animations and transitions.
---

# Motion & Animation Standards (`MOTION.md`)

Pick 1 track, 1 easing grammar, 1 reveal idiom per page. Pair with [frontend.md](./frontend.md) & [UI_Always.md](./UI_Always.md#7-browser-verification-policy); mechanical checks: **32-check `designer-craft-gate.cjs`**.

## 1. 3-Track Motion Authority Router
| Track | Scope & Trigger | Authority | Press & Easing | Allowed Engines |
| --- | --- | --- | --- | --- |
| **A: Static** | `.taste-skill/build.json` armed (`--arm-gate`/`gate.mjs --start`) | [motion.md](../skills/design-taste-frontend/references/motion.md) | `90ms` `translateY(1px) scale(.985)`; no spring | `motion.css`/`motion.js`, `html.m-enter`, paused `[data-m-loop]` `--m-still`; **ban** GSAP, Lenis, `pin`, loaders, magnetic, tilt |
| **B: React/Next** | Marketing, launches, portfolios, storefronts (unarmed) | `MOTION.md` + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) + [techniques/INDEX.md](../skills/motionsites-web-builder/references/techniques/INDEX.md) | `60ms` `scale(0.97)`; `cubic-bezier(0.25, 1, 0.5, 1)` or `(0.65, 0, 0.35, 1)` | `motion/react`, GSAP+Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **C: Operate/Read** | SaaS, dashboards, admin, editors, docs | Micro-feedback (`<=150ms`); instant text | `60ms` `scale(0.97)`; `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared-layout tabs, `GSAP Flip`; **zero** bouncy springs, preloaders, custom cursors, scroll choreography |

## 2. Track B: React 19, Springs & Budgets
- **Islands & GSAP:** `"use client"` on leaf `motion/react` islands (`viewport={{ once: true, amount: "some" }}`, `<MotionConfig reducedMotion="user">`). Scope GSAP with `gsap.context()`+`ctx.revert()` (or `useGSAP`) and `gsap.matchMedia()`. Check `animation-timeline`/View Transitions via `frontend.md` Stage 1.
- **Springs (`stiffness/damping`):** Gentle `120/14` (modals/reveals) · Snappy `280/20` (buttons/tabs) · Bouncy `400/12` (`3%`–`8%`, `<=300ms`: celebratory only; banned A/C).
- **Budget:** `Experience`: 1 hero + 1 loader (`<=1.4s`, once/session) or transition (`<=500ms`) + 2–3 scroll/gallery moments + unified hover/menu/footer. `Persuade`: 1 hero + 1–2 scroll moments + unified hover/press.<!-- edition-agy-only-start --> NB3 worlds, `<RelightCanvas>`, 1 `<MorphCanvas>`: [nano-banana.md](./nano-banana.md).<!-- edition-agy-only-end -->

## 3. GPU Hygiene & Cleanup (All Tracks)
- Animate `transform`, `opacity`, `clip-path`, composited `filter` only (FLIP/View Transitions for layout); gate hidden reveals behind `.js-ready`.
- Skip entrances on frequent tools, blend interruptions, anchor menus to trigger `transform-origin`, cap mobile (`320`–`430px`) drift at `16`–`32px`, clear `will-change` on settle, pause off-screen RAF/canvas, follow [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll/marquee bans.

## 4. Surgical Reduced-Motion Protocol (Zero `*` Wipe)
```css
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  /* Freeze Track A loops at --m-still */
  [data-m-loop], [data-m-loop] * {
    animation-iteration-count: infinite !important;
    animation-play-state: paused !important;
    animation-delay: var(--m-still, 0s) !important;
  }
  /* Component-scoped reveal reset — zero * selector */
  .m-enter, [data-reveal], .js-ready .m-enter, .js-ready [data-reveal] {
    opacity: 1; transform: none; animation: none;
    transition-property: color, background-color, border-color, opacity;
    transition-duration: 120ms;
  }
}
```
Verify transitions, below-fold visibility, and `prefers-reduced-motion: reduce` per `UI_Always.md#7-browser-verification-policy` (offline HTML Track A/B: add v2.6 `look.mjs --task steps.json --motion task`).
