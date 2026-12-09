---
trigger: model_decision
description: Self-correction rules for frontend layout, UI, mobile responsiveness, styling bugs, and CSS hygiene. Activate whenever inspecting, designing, writing, or refactoring web interfaces, components, or styles.
---

# Frontend Quality Floor (`UI_Always.md`)

Apply automatically when inspecting, writing, or refactoring UI; fix violations directly. Track A vs B/C rules (`100svh`/`100dvh`, press timing, media scrims) follow [frontend.md](./frontend.md#conflict-tie-breaker-table). Mechanical CSS/a11y/input-zoom/form-type/tabular-nums/SVG-aspect checks are enforced automatically by the 24-check `designer-craft-gate.cjs`.

## 1. Viewport & Layout Integrity (Zero Overflow)
- **Clipping & Flex/Grid:** Set `max-width: 100%`, `box-sizing: border-box`, `overflow-x: clip` (never `overflow-x: hidden` on `html`/`body`), `min-width: 0` on text-holding flex/grid items, `min-height: 100dvh` (`100svh` Track A) flex-column shell for sticky footers, and `scrollbar-gutter: stable`. Wrap wide data tables in `overflow-x: auto` containers on mobile.
- **Header & Hero Clearance:** Keep top headers `<80px` (`--header-height` max `4rem`-`5rem`) and collapse mobile (`<=768px`) navs cleanly (avoid wrapped 2-row sticky headers overlapping content). On marketing heroes under fixed headers, set top padding to `calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))` (`24px` inset); omit on sticky/static headers, full-bleed heroes, and dashboards.
- **Concentric Radii:** Controls (`4px`-`6px`) < outer containers (`12px`-`16px`); compute nested radii as `R_inner = Math.max(0, R_outer - Padding)`.

## 2. Touch, Pointer & Mobile Affordance
- **Pointer, Targets & Focus:** Set `cursor: pointer` on interactive controls (`<button>`, `<a>`, tabs, accordions, clickable cards). Keep mobile hit areas `>=44x44px` (inline prose links use WCAG 2.5.8 exemption), mobile `<input>`/`<select>`/`<textarea>` font sizes `>=16px`, and high-contrast `:focus-visible` rings.

## 3. Typography & Scannability
- **Measure, Numerals & Contrast:** Cap body copy at `max-width: 65ch`-`75ch`, apply font smoothing (`-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;`), use `font-variant-numeric: tabular-nums` on prices/dates/counters/tables, pair `text-overflow: ellipsis` with `title` or disclosure, and meet WCAG AA (`>=4.5:1` body, `>=3:1` large headlines).

## 4. Media & Asset Stability (Zero CLS)
- **Zero CLS & Fit:** Declare explicit `width`/`height` or `aspect-ratio` on images/videos/iframes; use `object-fit: cover` and `display: block` on editorial/hero media. Keep inline SVG `viewBox` labels padded and unclipped (never `preserveAspectRatio="none"` on circles/marks).
- **Scrims & Icons:** On Track B/C text over photos, apply a `>=4.5:1` scrim (Track A follows [frontend.md](./frontend.md#conflict-tie-breaker-table)). Keep SVG icons consistent (`16px`/`20px`, `1.5px` stroke), with `aria-hidden="true"` on decorative icons and `aria-label` on standalone icon controls.

## 5. Forms & Interactive Control States
- **Labels & Native Primitives:** Bind every input to `<label for="id">` or `aria-label`; set explicit `type` on `<button>` inside `<form>`. Prefer native `<dialog>`, `popover`, CSS Anchor Positioning, `@starting-style`, `:user-invalid` ([modern-web-guidance](../skills/modern-web-guidance/SKILL.md)).
- **8 Control States:**
  - Baseline (all controls): 1. `Default` · 2. `Hover` · 3. `Focus-Visible` (`2px` high-contrast ring, `2px` offset) · 4. `Active` (press timing per [MOTION.md](./MOTION.md) / [frontend.md](./frontend.md#conflict-tie-breaker-table)) · 5. `Disabled` (`disabled` + `cursor: not-allowed; opacity: 0.6;`).
  - Async/submittable: 6. `Loading` (inline spinner + locked width) · 7. `Error` (semantic error border/text + `aria-invalid="true"`) · 8. `Success` (semantic confirmation).

## 6. Anti-AI-Slop & Copy Delegation
- Visual/structural/palette/type/media/scroll bans -> [anti-ai-slop](../skills/anti-ai-slop/SKILL.md).
- Prose voice, synthetic-data bans, copy gates -> [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).

## 7. Browser Verification Policy
- **Engine (`AGENTS.md` §3):** Pair [playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md) directly in the main agent (zero scratch `.js`; screenshots in git-ignored `scratch/` only). Resolve URLs via `--detect-url`, `helpers.resolveTargetUrl()`, local `index.html`, or `$env:URL`/`URL=`. Skip browser runs for 1-line CSS/copy edits.
- **Two-Speed 5-Viewport Audit (`320`, `375`, `768`, `1280`, `1440px`):**
  1. **Rapid Loop (`~25-80 ms` warm daemon):** `node .agents/skills/playwright-skill/run.js --audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media` (plus `--batch` / `--ax <url>`; on Windows pass inline scripts via `--stdin` or `-b`).
  2. **Completion Visual Pass (`~480 ms`, keep fonts/CSS/images, never `--block-media`):** `node .agents/skills/playwright-skill/run.js --audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`
- **Shared Warm CDP Handoff (`--daemon cdp`):** Share one `chrome-headless-shell` with `AGENT_BROWSER_NO_VERSION_CHECK=1`, `--cdp` + `--pin-tab`, `batch --bail --json`, and `snapshot -i --delta`:
  ```powershell
  $env:AGENT_BROWSER_NO_VERSION_CHECK="1"; $CDP=(node .agents/skills/playwright-skill/run.js --daemon cdp).Trim()
  agent-browser --cdp $CDP --pin-tab batch --bail --json "open <url>" "snapshot -i"
  agent-browser --cdp $CDP --pin-tab batch --bail --json "fill @e1 value" "click @e2" "snapshot -i --delta" "errors" "console"
  node .agents/skills/playwright-skill/run.js --audit --cdp $CDP --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
  ```
<!-- edition-agy-only-start -->
- **Short-Laptop (`1366x768`) & Real-Pixel Contrast Audit (Text Over Photos / 2.5D Plates):** Whenever text overlays photography or 2.5D plates, add a `1366x768` short-laptop check and verify real-pixel WCAG contrast + background luminance variance (`bg_std <= 0.20` non-cover, median `>=4.5:1` body / `>=3.0:1` large, worst-15%, `3x2` sub-cells, and bottom-30% last-line clearance) via `node .agents/skills/nano-banana-parallax/scripts/layer_pipeline.mjs check-contrast --image <png> --boxes <json>` (or `qa_capture.mjs`; pass `--cover-allow-busy-bg` strictly for Z-sandwiched cover titles).
<!-- edition-agy-only-end -->
