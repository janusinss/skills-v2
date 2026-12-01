---
trigger: model_decision
description: 3-Track Motion Authority Router, React 19/Next.js and GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion fallbacks. Activate whenever designing, authoring, or reviewing animations, transitions, or micro-interactions.
---

# Motion & Interactive Animation Standards (`MOTION.md`)

Animations must communicate state, confirm direct manipulation, or guide spatial continuity. Never mix conflicting motion dialects on one page: pick 1 track, 1 easing grammar, and 1 reveal idiom.

---

## 1. 3-Track Motion Authority Router

Select the active track before writing any CSS or JS animation code:

| Track | Scope & Trigger | Authoritative Rules | Press & Easing | Allowed Engines |
| --- | --- | --- | --- | --- |
| **Track A: Tasteskill Static Editorial** | `.taste-skill/build.json` explicitly armed (`--arm-gate` or `gate.mjs --start`) | Yield 100% to [design-taste-frontend/references/motion.md](../skills/design-taste-frontend/references/motion.md) (`motion.css` / `motion.js`) | `90ms` `translateY(1px) scale(.985)`; zero spring overshoot or bounce | `motion.css`/`motion.js`, `html.m-enter` + `[data-enter]` hero reveal, paused `[data-m-loop]` `--m-still`; **ban** GSAP, Lenis, `pin`, loaders, magnetic pull, card tilt |
| **Track B: Custom React / Next.js Experience & Persuade** | Marketing, launches, portfolios, storefronts without `.taste-skill/build.json` | `MOTION.md` + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) | `60ms` `:active` `scale(0.97)`; ease-out `cubic-bezier(0.25, 1, 0.5, 1)` or S-curve `cubic-bezier(0.65, 0, 0.35, 1)` | Motion (`motion/react`), GSAP + Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [scroll-experience](../skills/scroll-experience/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **Track C: Operate / Read Apps & Dashboards** | SaaS, dashboards, admin tools, editors, docs | Tactile-only micro-feedback (`<= 150ms`); immediate text visibility | `60ms` `:active` `scale(0.97)`; ease-out `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared-layout tabs, `GSAP Flip` list reflows; **zero** bouncy springs, preloaders, custom cursors, or scroll choreography |

---

## 2. Track B: React 19 / Next.js App Router, Springs & GSAP Rules

- **Modern Motion Imports:** Always import from `motion/react` (never legacy `framer-motion`).
- **Client Island Boundaries:** Place `"use client"` strictly on leaf motion islands; keep parent pages and layouts as Server Components.
- **Viewport Triggers:** Require `viewport={{ once: true, amount: "some" }}` on every scroll-revealed Motion component so tall blocks never stall at `opacity: 0`.
- **Root Reduced Motion:** Wrap client roots in `<MotionConfig reducedMotion="user">` (or gate custom animations with `useReducedMotion()`).
- **GSAP Cleanup & Accessibility:** Wrap all GSAP/ScrollTrigger code in `gsap.context()` with `ctx.revert()` on unmount (or `useGSAP`), and gate spatial motion inside `gsap.matchMedia()` for `(prefers-reduced-motion: no-preference)`.
- **Spring Presets (Track B only):**
  - **Gentle** (`120 / 14`): Modals, sheets, drawers, large reveals (`stiffness / damping`).
  - **Snappy** (`280 / 20`): Button presses, tab toggles, compact state changes.
  - **Bouncy** (`400 / 12`, `3%`–`8%` overshoot, `<= 300ms`): Celebratory accents only. Never use on Track A or Track C (`Operate`/`Read`).
- **Signature Budget (Track B):**
  - **`Experience`:** 1 hero signature + 1 loader (`<= 1.4s`, once/session) or page transition (`<= 500ms`) + 2–3 scroll/gallery moments + unified hover/menu/footer feel.
  - **`Persuade`:** 1 hero signature + 1–2 scroll/section moments + unified hover/button feel.
- **Native Web Motion Baseline:** Query [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`search`/`retrieve`) before using CSS Scroll-Driven Animations (`animation-timeline`) or View Transitions.

---

## 3. Shared GPU, Responsive & Cleanup Invariants (All Tracks)

1. **Compositor-Only Properties:** Animate only `transform` (`translate3d`, `scale`, `rotate`), `opacity`, `clip-path`, and composited `filter`.
2. **Strict Layout-Property & `transition: all` Ban:** Never write `transition: all`. Never animate `width`, `height`, `top`, `left`, `right`, `bottom`, `margin`, or `padding`. Use FLIP transforms or View Transitions for layout shifts.
3. **Scroll Listener Hygiene:** Never attach unguarded `scroll` listeners that read or write layout geometry without `requestAnimationFrame` throttling (prefer `IntersectionObserver`, `ScrollTrigger`, or CSS Scroll-Driven Animations).
4. **Deterministic Interruption:** Follow `[Rest] -> [Active] -> [Rest]`. Mid-flight triggers must blend smoothly into the new target without snapping.
5. **Responsive Bounds & Cleanup:** Keep mobile (`320px`–`430px`) drift within `16px`–`32px`, clamp desktop (`1280px+`) travel inside containers, clear `will-change` after settling, pause off-screen RAF/canvas loops via `IntersectionObserver`, and follow [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll fade-up and marquee bans.

---

## 4. Surgical Reduced-Motion Protocol

Never use a nuclear `*:not(...) { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }` reset. That breaks Track A `[data-m-loop]` still-frame freezes and kills non-spatial color/opacity feedback.

Use this surgical reduced-motion stylesheet instead:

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

- **Track A Loops:** `[data-m-loop]` elements remain frozen cleanly at their `--m-still` frame.
- **Functional Feedback:** Color, background, border, focus-ring, and opacity transitions stay legible (`120ms`) while spatial translates, parallax, springs, and bounces stop.

---

## 5. Verification

Verify animations, interrupted transitions, and `prefers-reduced-motion: reduce` in a real browser per [UI_Always.md](./UI_Always.md#7-browser-verification-policy) for zero clipping, zero layout thrash, and intact `[data-m-loop]` still-frames.
