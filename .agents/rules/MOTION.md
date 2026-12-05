---
trigger: model_decision
description: 3-Track Motion Authority Router, React 19/Next.js and GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion fallbacks. Activate whenever designing, authoring, or reviewing animations, transitions, or micro-interactions.
---

# Motion & Interactive Animation Standards (`MOTION.md`)

Motion communicates state, manipulation, or spatial continuity. Pick 1 track, 1 easing grammar, and 1 reveal idiom per page.

## 1. 3-Track Motion Authority Router
Select the active track before writing animation code:

| Track | Scope & Trigger | Authority | Press & Easing | Allowed Engines |
| --- | --- | --- | --- | --- |
| **Track A: Tasteskill Static** | `.taste-skill/build.json` armed (`--arm-gate` or `gate.mjs --start`) | Yield 100% to [design-taste-frontend/references/motion.md](../skills/design-taste-frontend/references/motion.md) (`motion.css`/`motion.js`) | `90ms` `translateY(1px) scale(.985)`; zero spring/bounce | `motion.css`/`motion.js`, `html.m-enter` + `[data-enter]` hero reveal, paused `[data-m-loop]` `--m-still`; **ban** GSAP, Lenis, `pin`, loaders, magnetic pull, card tilt |
| **Track B: React / Next.js Experience & Persuade** | Marketing, launches, portfolios, storefronts without `.taste-skill/build.json` | `MOTION.md` + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) | `60ms` `:active` `scale(0.97)`; `cubic-bezier(0.25, 1, 0.5, 1)` or `cubic-bezier(0.65, 0, 0.35, 1)` | `motion/react`, GSAP + Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [scroll-experience](../skills/scroll-experience/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **Track C: Operate / Read Apps** | SaaS, dashboards, admin, editors, docs | Tactile micro-feedback (`<=150ms`); instant text visibility | `60ms` `:active` `scale(0.97)`; `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared-layout tabs, `GSAP Flip` reflows; **zero** bouncy springs, preloaders, custom cursors, scroll choreography |

## 2. Track B: React 19 / Next.js, Springs & GSAP Rules
- **Imports & Islands:** Import from `motion/react` (never `framer-motion`). Put `"use client"` strictly on leaf motion islands; keep pages/layouts as Server Components.
- **Viewport & Reduced Motion:** Require `viewport={{ once: true, amount: "some" }}` on scroll-revealed Motion blocks so tall sections never stall at `opacity: 0`. Wrap client roots in `<MotionConfig reducedMotion="user">` (or gate via `useReducedMotion()`).
- **GSAP Lifecycle & A11y:** Wrap GSAP/ScrollTrigger in `gsap.context()` with `ctx.revert()` on unmount (or `useGSAP`); gate spatial motion inside `gsap.matchMedia()` for `(prefers-reduced-motion: no-preference)`.
- **Spring Presets (Track B only, `stiffness/damping`):** Gentle (`120/14`: modals, sheets, drawers, large reveals) · Snappy (`280/20`: buttons, tabs, compact states) · Bouncy (`400/12`, `3%`-`8%` overshoot, `<=300ms`: celebratory accents only; banned on Track A/C).
- **Signature Budget:** `Experience`: 1 hero + 1 loader (`<=1.4s`, once/session) or page transition (`<=500ms`) + 2-3 scroll/gallery moments + unified hover/menu/footer. `Persuade`: 1 hero + 1-2 scroll/section moments + unified hover/button feel.
- **Native CSS Motion:** Check Baseline support for `animation-timeline` or View Transitions per [frontend.md](./frontend.md) Stage 1 (`modern-web-guidance`).

## 3. Shared GPU, Responsive & Cleanup Invariants (All Tracks)
1. **Compositor-Only:** Animate only `transform` (`translate3d`, `scale`, `rotate`), `opacity`, `clip-path`, and composited `filter`.
2. **Layout & `transition: all` Ban:** Ban `transition: all` and animating `width`, `height`, `top`, `left`, `right`, `bottom`, `margin`, or `padding`. Use FLIP or View Transitions for layout shifts.
3. **Scroll Listeners:** Never read/write layout geometry in unguarded `scroll` listeners without `requestAnimationFrame` throttling (prefer `IntersectionObserver`, `ScrollTrigger`, or CSS Scroll-Driven Animations).
4. **Frequency-Gated, Interruptible & Anchored Motion:** Apply `frequency-gated motion` (skip entrance animations on high-frequency tools/controls), enforce `interruptible animation` (`[Rest] -> [Active] -> [Rest]`, blending mid-flight without snapping), and anchor popovers/menus to trigger `transform-origin` for spatial continuity.
5. **Bounds & Cleanup:** Cap mobile (`320px`-`430px`) drift at `16px`-`32px`, clamp desktop (`1280px+`) travel in-container, clear `will-change` on settle, pause off-screen RAF/canvas loops via `IntersectionObserver`, and obey [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll fade-up and marquee bans.

## 4. Surgical Reduced-Motion Protocol
Never use a nuclear `* { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }` reset (breaks Track A `[data-m-loop]` `--m-still` freezes and kills `120ms` color/opacity feedback). Use this stylesheet:

```css
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto !important;
  }

  /* Preserve Track A still-frame loops frozen at --m-still */
  [data-m-loop],
  [data-m-loop] * {
    animation-iteration-count: infinite !important;
    animation-play-state: paused !important;
    animation-delay: var(--m-still, 0s) !important;
  }

  /* Disable spatial transform choreography while preserving brief color/opacity state feedback */
  *:not([data-m-loop]):not([data-m-loop] *),
  *:not([data-m-loop]):not([data-m-loop] *)::before,
  *:not([data-m-loop]):not([data-m-loop] *)::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-property: color, background-color, border-color, opacity !important;
    transition-duration: 120ms !important;
  }
}
```

## 5. Verification
Verify transitions, interruptions, and `prefers-reduced-motion: reduce` in a real browser per [UI_Always.md](./UI_Always.md#7-browser-verification-policy) for zero clipping, zero layout thrash, and intact `[data-m-loop]` still-frames.
