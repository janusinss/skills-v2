---
trigger: model_decision
description: 3-Track motion router, React 19/GSAP lifecycle, GPU hygiene, and surgical reduced-motion fallbacks. Activate for animations and transitions.
---

# Motion Standards (`MOTION.md`)

1 track, 1 easing grammar, 1 reveal idiom per page. Pair with [frontend.md](./frontend.md) & [UI_Always §7](./UI_Always.md#7-browser-verification-policy). Mechanical checks (compositor-only, `gsap.context()`, reduced-motion guard, `.js-ready`, no `*` wipe, guarded smooth scroll): **32-check `designer-craft-gate.cjs`**.

## 1. 3-Track Authority Router
| Track | Scope | Authority | Press & Easing | Engines |
| --- | --- | --- | --- | --- |
| **A: Static** | `.taste-skill/build.json` armed | [motion.md](../skills/design-taste-frontend/references/motion.md) | `90ms` `translateY(1px) scale(.985)`; no spring | `motion.css`/`motion.js`, `html.m-enter`, paused `[data-m-loop]` `--m-still`; **ban** GSAP/Lenis/`pin`/tilt |
| **B: React/Next** | Marketing, launches, portfolios (unarmed) | `MOTION.md` + [catalog](../resources/creative-libraries/interaction-catalog.md) + [techniques](../skills/motionsites-web-builder/references/techniques/INDEX.md) | `60ms` `scale(0.97)`; `cubic-bezier(0.25, 1, 0.5, 1)` | `motion/react`, GSAP+Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **C: Operate/Read** | SaaS, admin, editors, docs | Micro-feedback `<=150ms`; instant text | `60ms` `scale(0.97)`; `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared tabs, `GSAP Flip`; **zero** bouncy springs, preloaders, scroll choreography |

## 2. Track B: React 19, Springs & Budgets
- **Islands:** `"use client"` on leaf `motion/react` islands (`viewport={{ once: true, amount: "some" }}`, `<MotionConfig reducedMotion="user">`). Scope GSAP with `gsap.context()`+`ctx.revert()` or `useGSAP`, plus `gsap.matchMedia()`.
- **Springs (`stiffness/damping`):** Gentle `120/14` (reveals) · Snappy `280/20` (tabs/buttons) · Bouncy `400/12` (`<=300ms` celebratory only; banned A/C).
- **Budget & Target:** Global restraint floor: **1 Signature + 2–4 Quiet Supports (`<=1` heavy)**, sustaining **`60fps` on a laptop**. This is the default; an `Experience` brief may go past it when a trace holds the frame target. Shaders, 3D, and scroll stages are welcome with capped DPR, off-screen pause, and a poster fallback. Skip loaders unless real assets block first paint.<!-- edition-agy-only-start --> NB3 `<RelightCanvas>`/1 `<MorphCanvas>`: [engine-router-and-qa.md](../skills/nano-banana-parallax/references/engine-router-and-qa.md) ([parallax](../skills/nano-banana-parallax/SKILL.md) · [assets](../skills/nano-banana-assets/SKILL.md)).<!-- edition-agy-only-end -->

## 3. Hygiene (All Tracks)
- **4 Motion Laws (Emil Kowalski):**
  1. `0 ms` instant response on high-frequency and keyboard controls (`Cmd/Ctrl+K` palettes, menus, tabs — zero entrance animation).
  2. Cap animated `filter: blur()` at `<=20px` to prevent `>25 ms` jank frames.
  3. Treat `will-change` as a last resort only (do not sprinkle it preemptively; clear on settle).
  4. Keep transitions interruptible (do not disable or lock controls mid-animation).
- Anchor menus to trigger `transform-origin`, cap mobile (`320–430px`) drift at `16–32px`, pause off-screen RAF/canvas, and follow [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll bans.

## 4. Surgical Reduced-Motion (Zero `*` Wipe)
<!-- why: Universal * { animation: none !important } breaks Track A paused loops (--m-still) and kills purposeful color/opacity feedback | repro: node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop | expires: never -->
```css
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  [data-m-loop], [data-m-loop] * {
    animation-iteration-count: infinite !important;
    animation-play-state: paused !important;
    animation-delay: var(--m-still, 0s) !important;
  }
  .m-enter, [data-reveal], .js-ready .m-enter, .js-ready [data-reveal] {
    opacity: 1; transform: none; animation: none;
    transition-property: color, background-color, border-color, opacity;
    transition-duration: 120ms;
  }
}
```
Verify per `UI_Always.md#7-browser-verification-policy` (Track A/B HTML: add `look.mjs --task steps.json --motion task`).

## 5. On-Demand Micro-Interaction References
- For bespoke app micro-interactions, consult `https://github.com/21ar/open-ui` on demand via `AI.md`, `guides/index.json`, and matching text `DESIGN.md` guides.
- Skip pulling MP4s or raw video frames mid-build when a text `DESIGN.md` guide already specifies the interaction behavior.
- **License:** Upstream has no open-source license (all rights reserved); treat it as concept reference only and never copy, mirror, or vendor media, JSON, or guide files into `skills-v2`.
