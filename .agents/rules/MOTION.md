---
trigger: model_decision
description: 3-Track Motion Authority Router, React 19/Next.js and GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion fallbacks. Activate whenever designing, authoring, or reviewing animations, transitions, or micro-interactions.
---

# Motion & Interactive Animation Standards (`MOTION.md`)

Pick 1 track, 1 easing grammar, and 1 reveal idiom per page. Mechanical checks (layout-thrash, `transition: all`, legacy `framer-motion`, GSAP leaks, scroll listeners/scroll-`setState`, reduced-motion, `opacity: 0` traps, smooth scroll) run via **32-check `designer-craft-gate.cjs`**.

## 1. 3-Track Motion Authority Router
| Track | Scope & Trigger | Authority | Press & Easing | Allowed Engines |
| --- | --- | --- | --- | --- |
| **Track A: Tasteskill Static** | `.taste-skill/build.json` armed (`--arm-gate` / `gate.mjs --start`) | [design-taste-frontend/references/motion.md](../skills/design-taste-frontend/references/motion.md) | `90ms` `translateY(1px) scale(.985)`; no spring | `motion.css`/`motion.js`, `html.m-enter`, paused `[data-m-loop]` `--m-still`; **ban** GSAP, Lenis, `pin`, loaders, magnetic, tilt |
| **Track B: React / Next.js Experience & Persuade** | Marketing, launches, portfolios, storefronts (unarmed) | `MOTION.md` + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder/references/techniques/INDEX.md](../skills/motionsites-web-builder/references/techniques/INDEX.md) | `60ms` `scale(0.97)`; `cubic-bezier(0.25, 1, 0.5, 1)` or `(0.65, 0, 0.35, 1)` | `motion/react`, GSAP + Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [scroll-experience](../skills/scroll-experience/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **Track C: Operate / Read Apps** | SaaS, dashboards, admin, editors, docs | Micro-feedback (`<=150ms`); instant text | `60ms` `scale(0.97)`; `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared-layout tabs, `GSAP Flip`; **zero** bouncy springs, preloaders, custom cursors, scroll choreography |

## 2. Track B: React 19, Springs, GSAP & 2.5D Router
- **Islands & GSAP:** Keep `"use client"` on leaf `motion/react` islands (`viewport={{ once: true, amount: "some" }}`, `<MotionConfig reducedMotion="user">`). Wrap GSAP in `gsap.context()` + `ctx.revert()` (or `useGSAP`) and `gsap.matchMedia()`. Check `animation-timeline`/View Transitions via [frontend.md](./frontend.md) Stage 1.
- **Springs (`stiffness/damping`, Track B):** Gentle (`120/14`: modals/reveals) · Snappy (`280/20`: buttons/tabs) · Bouncy (`400/12`, `3%`–`8%`, `<=300ms`: celebratory only; banned Track A/C).
- **Signature Budget:** `Experience`: 1 hero + 1 loader (`<=1.4s`, once/session) or transition (`<=500ms`) + 2–3 scroll/gallery moments + unified hover/menu/footer. `Persuade`: 1 hero + 1–2 scroll moments + unified hover/button feel.
- **2.5D/3D Parallax & Recipe Router:** Route full-bleed ref-driven React 19 multi-plane stories, spine-locked wipes, and WebGL2 `<RelightCanvas>` relighting to [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md); pick standard recipes from [motionsites-web-builder/references/techniques/INDEX.md](../skills/motionsites-web-builder/references/techniques/INDEX.md). For at most ONE pinned physical-transformation beat per site, use its optional Locked-Camera `<MorphCanvas>` (`NB3` tripod-locked keyframes -> `Omni 1.2 Flash` `720p` `x1` -> `morph_sequence.mjs` `24fps` WebP + bounded `ImageBitmap` LRU + reduced-motion stepper).

## 3. GPU, Progressive Reveals & Cleanup (All Tracks)
- **Compositor & Reveals:** Animate `transform`, `opacity`, `clip-path`, and composited `filter` only (FLIP/View Transitions for layout shifts). Gate hidden reveal states behind `.js-ready` so sections never trap blank.
- **Feel & Cleanup:** Skip entrances on high-frequency tools, blend mid-flight interruptions, anchor menus to trigger `transform-origin`, cap mobile (`320`–`430px`) drift at `16`–`32px`, clear `will-change` on settle, pause off-screen RAF/canvas loops, and obey [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll/marquee bans.

## 4. Surgical Reduced-Motion Protocol (Zero `*` Wipe)
Target strictly component-scoped selectors plus `html { scroll-behavior: auto; }`:

```css
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }

  /* Preserve Track A still-frame loops frozen at --m-still */
  [data-m-loop], [data-m-loop] * {
    animation-iteration-count: infinite !important;
    animation-play-state: paused !important;
    animation-delay: var(--m-still, 0s) !important;
  }

  /* Component-scoped reveal & motion reset — zero universal * selector */
  .m-enter, [data-reveal], .js-ready .m-enter, .js-ready [data-reveal] {
    opacity: 1;
    transform: none;
    animation: none;
    transition-property: color, background-color, border-color, opacity;
    transition-duration: 120ms;
  }
}
```

Verify transitions, below-fold visibility, and `prefers-reduced-motion: reduce` per [UI_Always.md](./UI_Always.md#7-browser-verification-policy).
