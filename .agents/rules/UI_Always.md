---
trigger: model_decision
description: CSS layout integrity, overflow guards, concentric radii, 8 control states, and 5-viewport browser QA. Activate when styling or debugging UIs.
---

# Frontend Quality Floor (`UI_Always.md`)

Track A/B/C & scrims: [frontend.md](./frontend.md#conflict-tie-breaker-table). Mechanical checks (`overflow-x: clip`, `100dvh`, `>=44px` touch, `:focus-visible`, `text-wrap: balance`, `img`/`svg` attrs): **32-check `designer-craft-gate.cjs`**.

## 1. Layout & Radii
- `box-sizing: border-box`, `min-width: 0` on flex/grid text items, `scrollbar-gutter: stable`, `overflow-x: auto` mobile tables; [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) v4 `@theme` & `@container` + [responsive-strategy](../skills/responsive-strategy/SKILL.md).
- Header `<80px`, `<=768px` collapse; fixed-header heroes add `padding-top: calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))` (omit on sticky/full-bleed/dashboards). Radii: controls `4–6px` < containers `12–16px`, `R_inner = Math.max(0, R_outer - Padding)`.
- **Macro Breathing & Surfaces:** Keep `>=35–45%` open canvas on marketing and editorial sections with desktop vertical section rhythm `clamp(5rem, 10vh, 9rem)`, prefer unboxed typographic bands over default bordered card grids, and hold `1` focal subject per viewport. Use OKLCH perceptual elevation and surface steps paired with `1px` hairline luminance borders instead of heavy drop shadows. These are defaults: a committed `DESIGN.md` or a dense reference overrides them.
<!-- why: overflow-x: hidden breaks position: sticky descendants; mismatched inner/outer radii create visual pinch corners | repro: node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop | expires: never -->

## 2. Type & Readability
- `65ch–75ch` measure, font smoothing, `text-overflow: ellipsis` + `title`/disclosure, WCAG AA (`>=4.5:1` body, `>=3:1` large).

## 3. Media (`CLS = 0`)
- Explicit `width`/`height` or `aspect-ratio`, `object-fit: cover`, `display: block`, `16px`/`20px` icons (`1.5px` stroke).

## 4. APIs & 8 Control States
- Native `<dialog>`, `popover`, Anchor Positioning, `@starting-style`, `:user-invalid`, `contrast-color` ([modern-web-guidance](../skills/modern-web-guidance/SKILL.md)).
- **8 States:** `Default` · `Hover` · `Focus-Visible` (`2px` ring/offset) · `Active` ([MOTION.md](./MOTION.md)) · `Disabled` (`opacity: 0.6`) · `Loading` (locked width) · `Error` (`aria-invalid="true"`) · `Success`.

## 5. Slop & Copy
- [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).

## 7. Browser Verification Policy
- **Engine:** [playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md) (no scratch `.js`; shots in `scratch/`). URL: `--detect-url`, `index.html`, or `URL=`. Skip 1-line edits.
- **3-Axis Rendered Verification:**
  1. **Executability:** `0` console/runtime/hydration errors + warm CDP interactive flows (`fill`/`click`/`snapshot --delta`).
  2. **Static Aesthetics:** 5-viewport (`320/375/768/1280/1440px`) `png-fast` contrast, `CLS=0`, concentric radii, zero horizontal overflow.
  3. **Interactive Aesthetics:** all 8 control states + GPU-composited motion + surgical `prefers-reduced-motion` check.
<!-- why: Static HTML gates miss hydration errors, mobile overflow, and broken reduced-motion/state transitions | repro: node tools/verify-modes.mjs --with-browser | expires: never -->
- **Two-Speed 5-Viewport (`PW=.agents/skills/playwright-skill/run.js`):**
  1. **Rapid (layout and a11y only, no pixels):** `node $PW --audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media`
  2. **Final:** `node $PW --audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`
- **Warm CDP:**
  ```powershell
  $env:AGENT_BROWSER_NO_VERSION_CHECK="1"; $PW=".agents/skills/playwright-skill/run.js"; $CDP=(node $PW --daemon cdp).Trim()
  agent-browser --cdp $CDP --pin-tab batch --bail --json "open <url>" "snapshot -i"
  agent-browser --cdp $CDP --pin-tab batch --bail --json "fill @e1 val" "click @e2" "snapshot -i --delta" "errors" "console"
  node $PW --audit --cdp $CDP --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
  ```
- **Cold Visual Loop (Full 4-Stage builds; skip Fast Path 1-file tweaks):** Before coding, open the user's reference or approved comp and note its composition, scale, and light. After Pass 1, render `375px` and `1440px` PNGs plus a keyframe strip of the signature motion, view them at full size, and fix the weakest region. Then give a fresh critic only the brief, reference, captures, and `DESIGN.md` (zero builder prose) to name what looks generic, cramped, clipped, or janky, by region. Run a blind A/B check between old and new renders and keep the winner (**2 rounds max**).
- **Short-Laptop (`1366x768`):** Add for text-over-media/layered visuals.<!-- edition-agy-only-start --> NB3: [engine-router-and-qa.md](../skills/nano-banana-parallax/references/engine-router-and-qa.md) ([parallax](../skills/nano-banana-parallax/SKILL.md) · [assets](../skills/nano-banana-assets/SKILL.md)).<!-- edition-agy-only-end -->
