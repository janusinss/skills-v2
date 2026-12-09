---
trigger: model_decision
description: 3-Track Motion Authority Router, React 19/Next.js and GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion fallbacks. Activate whenever designing, authoring, or reviewing animations, transitions, or micro-interactions.
---

# Motion & Interactive Animation Standards (`MOTION.md`)

Pick 1 track, 1 easing grammar, and 1 reveal idiom per page. Mechanical checks (layout-thrash motion, `transition: all`, legacy `framer-motion`, GSAP `useEffect` leaks, unguarded scroll listeners, missing/universal reduced-motion, scroll-reveal opacity traps, unguarded smooth scroll) run automatically via the 24-check `designer-craft-gate.cjs`.

## 1. 3-Track Motion Authority Router
| Track | Scope & Trigger | Authority | Press & Easing | Allowed Engines |
| --- | --- | --- | --- | --- |
| **Track A: Tasteskill Static** | `.taste-skill/build.json` armed (`--arm-gate` / `gate.mjs --start`) | Yield 100% to [design-taste-frontend/references/motion.md](../skills/design-taste-frontend/references/motion.md) | `90ms` `translateY(1px) scale(.985)`; zero spring | `motion.css`/`motion.js`, `html.m-enter` + `[data-enter]`, paused `[data-m-loop]` `--m-still`; **ban** GSAP, Lenis, `pin`, loaders, magnetic pull, tilt |
| **Track B: React / Next.js Experience & Persuade** | Marketing, launches, portfolios, storefronts (unarmed) | `MOTION.md` + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder/references/techniques/INDEX.md](../skills/motionsites-web-builder/references/techniques/INDEX.md) | `60ms` `scale(0.97)`; `cubic-bezier(0.25, 1, 0.5, 1)` or `(0.65, 0, 0.35, 1)` | `motion/react`, GSAP + Lenis (`LenisGsapBridge`), [scrollytelling](../skills/scrollytelling/SKILL.md), [scroll-experience](../skills/scroll-experience/SKILL.md), [3d-web-experience](../skills/3d-web-experience/SKILL.md) |
| **Track C: Operate / Read Apps** | SaaS, dashboards, admin, editors, docs | Tactile micro-feedback (`<=150ms`); instant text visibility | `60ms` `scale(0.97)`; `cubic-bezier(0.22, 1, 0.36, 1)` | CSS transitions, shared-layout tabs, `GSAP Flip`; **zero** bouncy springs, preloaders, custom cursors, scroll choreography |

## 2. Track B: React 19 / Next.js, Springs & GSAP
- **Islands & Viewport:** Keep `"use client"` strictly on leaf `motion/react` islands (Server Components for pages/layouts); require `viewport={{ once: true, amount: "some" }}` and `<MotionConfig reducedMotion="user">` (or `useReducedMotion()`).
- **GSAP & Native CSS:** Wrap GSAP/ScrollTrigger in `gsap.context()` + `ctx.revert()` (or `useGSAP`), gating spatial motion in `gsap.matchMedia()` for `(prefers-reduced-motion: no-preference)`. Check Baseline support for `animation-timeline` / View Transitions via [frontend.md](./frontend.md) Stage 1.
- **Springs (`stiffness/damping`, Track B only):** Gentle (`120/14`: modals/sheets/reveals) · Snappy (`280/20`: buttons/tabs) · Bouncy (`400/12`, `3%`-`8%` overshoot, `<=300ms`: celebratory only; banned Track A/C).
- **Signature Budget:** `Experience`: 1 hero + 1 loader (`<=1.4s`, once/session) or page transition (`<=500ms`) + 2-3 scroll/gallery moments + unified hover/menu/footer. `Persuade`: 1 hero + 1-2 scroll moments + unified hover/button feel.
- **2.5D/3D Modern-React Fixed-Stage Parallax & WebGL2 Relighting (Designer Mode Track B `Experience`):** Route full-bleed 2.7K/4K RGBA multi-plane stories to [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md):
  - **Ref-Driven 60fps React 19 Loop (Zero Re-Renders, Zero Scroll-Jacking):** Mutate DOM `ref.current.style.transform` / `opacity` / `clipPath` and CSS variables directly inside `requestAnimationFrame` driven by native scroll progress `p` (never store scroll `p` in React `useState` and never hijack native scroll momentum). Add optional **WebGL2 pixel-aligned depth+normal relighting** (`<RelightCanvas>`, zero `.glb`) with automatic static `<img>` fallback under `prefers-reduced-motion: reduce`, `?reducedMotion=1`, or missing WebGL2.
  - **Pre-Stage Plate Gate:** Run `layer_pipeline.mjs chroma-to-rgba` (`edge_spill <= 0.10%` + `clean-rgba`) and `inspect-alpha` (`0` floating islands; solid wipe spine `> 85%` across `>= 30%` width) on every Flow-extracted `%`-zone `z-mid`/`z-near`/`z-wipe` plate (`16:9` or `21:9`) before mounting into the shared `6-10%` overscan `position: fixed; inset: 0` viewport stage over a scroll-height spacer (avoids Chromium HiDPI `position: sticky` clip limits).
  - **One-Way Spine-Locked Wipes:** Lock scene wipes strictly to the moving foreground spine (`clip-path: inset(0 0 0 <50 + tx>%)`, `opacity: 1` on both plates, strict `p >= start` incoming activation verified with `0` pre-wipe flash at `start - 0.001`). Clamp edge-anchored cutouts on inward travel while allowing free `10-30%+` outward tuck.
  - **Z-Sandwiched Cover Titles & GPU Hygiene:** Layer hero covers strictly as `z-scene < h1 < z-near` with subtle opposing fine-pointer parallax (and desktop magnetic CTA) disabled on `pointer: coarse` and `prefers-reduced-motion: reduce`; keep `<= 6` active 2.7K/4K textures per scroll `p` (omit `decoding="async"` on active `<img>`, warm-decode offscreen plates via `img.decode()`), reset `el.style.filter = "none"` once optical rack-focus blur settles, and wire `?reducedMotion=1` QA parity.

## 3. GPU, Progressive-Reveal & Cleanup Invariants (All Tracks)
1. **Compositor & FLIP:** Animate `transform` (`translate3d`/`scale`/`rotate`), `opacity`, `clip-path`, and composited `filter` only; use FLIP/View Transitions for layout shifts and `IntersectionObserver`/`ScrollTrigger`/CSS Scroll-Driven Animations over scroll listeners.
2. **JS-Gated Progressive Reveals (Zero `opacity: 0` Traps):** Never set unconditional `opacity: 0` (or `0.01`) on sections in CSS. Gate initial hidden reveal states behind a JS-ready root class (`.js-ready .m-enter`, `.js-ready [data-reveal]`) with visible fallback so sections never trap blank; gate `scrollIntoView({ behavior: 'smooth' })` on `!matchMedia('(prefers-reduced-motion: reduce)').matches`.
3. **Feel, Bounds & Cleanup:** Skip entrances on high-frequency tools, blend mid-flight interruptions (`[Rest] -> [Active] -> [Rest]`), anchor menus to trigger `transform-origin`, cap mobile (`320`-`430px`) drift at `16`-`32px`, clear `will-change` on settle, pause off-screen RAF/canvas loops, and obey [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) scroll/marquee bans.

## 4. Surgical Reduced-Motion Protocol (Zero Universal `*` Wipe)
Never use `*` or `*:not([data-m-loop])` inside `@media (prefers-reduced-motion: reduce)`. Target strictly component-scoped selectors plus `html { scroll-behavior: auto; }`:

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
