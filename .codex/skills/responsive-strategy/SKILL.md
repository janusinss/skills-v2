---
name: "responsive-strategy"
description: "Build content-first breakpoints, container queries, and fluid clamp() layouts. Use when auditing mobile, dvh, or touch UX."
license: "MIT"
---

# Responsive strategy

Most responsive work relies on copied framework breakpoints (640, 768, 1024), viewport-coupled cards, fixed `100vh` shells, and hover-only actions. This skill makes size a system: **breakpoints come from the content, never from devices — each component changes shape at its own container's width, where its parts stop fitting; type and space move continuously between two sizes with clamp() that still zooms; the layout changes shape only where the content runs out, and those shifts glide when the user caused them; and every screen answers to the real viewport (the toolbar, the keyboard, the notch) and to the input in hand, not to the screen's width.**

## Tie-Breaker with `UI_Always.md`

When working inside this repo, [`UI_Always.md`](../../rules/UI_Always.md) takes precedence over this skill on three points:

1. **Authoritative viewport audit matrix:** Keep `UI_Always.md`'s **`320 / 375 / 768 / 1280 / 1440px`** visual audit matrix authoritative (via `playwright-skill` + `agent-browser`). Extra drag stops below are supplemental spot checks, not replacements.
2. **Native Tailwind v4 first (opt-in vanilla runtime):** Prefer native Tailwind v4 (`@container`, `h-dvh`, `min-h-svh`, `clamp()`, `pb-[max(12px,env(safe-area-inset-bottom))]`) over copying `scripts/responsive-strategy.js` and `scripts/responsive-strategy.css` into `src/lib/`. Treat the vanilla JS/CSS runtime as **strictly opt-in** for non-Tailwind projects or custom FLIP layout shifts (`shift()`).
3. **Manual-only checker (no hooks):** Run `scripts/check-responsive-strategy.mjs` **manually on demand only**. **never** wire it into `PreToolUse`, `PostToolUse`, or `Stop` hooks — `designer-craft-gate.cjs` stays single-pass with zero duplicate latency.

## Reference router

Load only the reference file needed for the current task:

| File | Contents |
| --- | --- |
| [references/system-and-style.md](references/system-and-style.md) | Decision matrix, fluid math & modular scale, layout shape patterns, display sizes, and authoring rules |
| [references/workflow.md](references/workflow.md) | 6-step workflow: audit, measure content breakpoints, responsive sheet, Tailwind v4/runtime setup, React/SSR wiring, and verification |
| [references/edge-cases-and-runtime.md](references/edge-cases-and-runtime.md) | Short viewports, foldables, big screens, print, old browsers, runtime API/CSS hook reference, and checker CLI reference |
| [scripts/check-responsive-strategy.mjs](scripts/check-responsive-strategy.mjs) | Manual on-demand heuristic checker for px media queries, `100vh`, hover-only UI, fixed widths, clamps, safe areas, and containers |
| [scripts/responsive-strategy.js](scripts/responsive-strategy.js) | Opt-in zero-dependency ES module & Node generator (`fluid`, `typeScale`, `spaceScale`, `measure`, `adapt`, `shift`, `viewport`, `modality`) |
| [scripts/responsive-strategy.css](scripts/responsive-strategy.css) | Opt-in CSS hooks (`.rs-screen`, `.rs-hero`, `.rs-safe-bottom`, `.rs-reveal`, etc.) and default fluid tokens |

## Quick rules

- Measure breakpoints where content stops fitting (in `rem` for `@container`, `em` for `@media`) using range syntax (`width >= 48em`).
- Keep `clamp()` zoom-safe: `rem` min/max/intercept, `vw` or `cqi` slope, and `max <= 2.5 × min` for text.
- Use `100dvh` for app shells with bottom bars, `100svh` for heroes, and `100lvh` for backgrounds after a `100vh` fallback.
- Guard hover-only reveals with `(hover: hover) and (pointer: fine)`; ensure 44 px targets under `(any-pointer: coarse)`.
- Prevent horizontal overflow at 320 CSS px (WCAG 1.4.10) and keep zoom enabled (inputs `>= 16px` on touch).
