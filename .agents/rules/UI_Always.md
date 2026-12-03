---
trigger: model_decision
description: Self-correction rules for frontend layout, UI, mobile responsiveness, styling bugs, and CSS hygiene. Activate whenever inspecting, designing, writing, or refactoring web interfaces, components, or styles.
---

# Frontend Quality Floor (`UI_Always.md`)

Apply automatically when inspecting, writing, or refactoring UI; fix violations directly. Track A vs B/C rules (`100svh`/`100dvh`, press timing, media scrims) follow [frontend.md](./frontend.md#conflict-tie-breaker-table).

## 1. Viewport & Layout Integrity (Zero Overflow)
- **Horizontal Clipping (`overflow-x: clip`):** Set `max-width: 100%` and `box-sizing: border-box` to prevent horizontal scrollbars. Use `overflow-x: clip` when clipping is needed; **ban `overflow-x: hidden` on `html`/`body`** (breaks `position: sticky` and masks root overflow).
- **Flex/Grid & Sticky Footer:** Set `min-width: 0` on flex/grid items holding text/wrapping content. Use `min-height: 100dvh` (`100svh` on Track A per [frontend.md](./frontend.md#conflict-tie-breaker-table)) with a flex column shell for sticky footers, plus `scrollbar-gutter: stable;` on root/body.
- **Header & Hero Clearance:** Keep top headers `<80px` (`--header-height` max `4rem`-`5rem`). On marketing heroes under fixed headers, set top padding to `calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))` (`24px` inset); omit on sticky/static headers, full-bleed heroes, and dashboards.
- **Concentric Radii:** Controls (`4px`-`6px`) < outer containers (`12px`-`16px`); compute nested radii as `R_inner = Math.max(0, R_outer - Padding)`.

## 2. Touch, Pointer & Mobile Affordance
- **Pointer & Targets:** Set `cursor: pointer` on interactive controls (`<button>`, `<a>`, dropdowns, tabs, accordions, clickable cards). Keep mobile hit areas `>=44x44px` via padding/pseudo-elements (inline prose links use WCAG 2.5.8 exemption).
- **iOS Auto-Zoom & Focus:** Keep mobile `<input>`, `<select>`, `<textarea>` font sizes `>=16px`. Never remove `outline` without a high-contrast `:focus-visible` ring.

## 3. Typography & Scannability
- **Measure & Smoothing:** Cap body copy at `max-width: 65ch`-`75ch`; apply `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;`.
- **Tabular Numerals & Truncation:** Use `font-variant-numeric: tabular-nums` on prices, dates, counters, tables. Pair `text-overflow: ellipsis` with `title` or accessible disclosure.
- **Contrast (WCAG AA):** `>=4.5:1` body text, `>=3:1` large headlines.

## 4. Media & Asset Stability (Zero CLS)
- **Zero CLS & Fit:** Declare explicit `width`/`height` or `aspect-ratio` on images, videos, iframes. Use `object-fit: cover` and `display: block` on responsive editorial/hero media.
- **Scrims & Icons:** On Track B/C text over photos, apply a `>=4.5:1` scrim (e.g., `linear-gradient(to top, rgba(0,0,0,0.7), transparent)`); Track A follows [frontend.md](./frontend.md#conflict-tie-breaker-table). Keep SVG icons consistent (`16px`/`20px`, `1.5px` stroke), with `aria-hidden="true"` on decorative icons and `aria-label` on standalone icon controls.

## 5. Forms & Interactive Control States
- **Labels & Native Primitives:** Bind every input to `<label for="id">` or `aria-label`; put `type="button"` on non-submitting `<button>` inside `<form>`. Prefer native `<dialog>`, `popover`, CSS Anchor Positioning, `@starting-style`, `:user-invalid` ([modern-web-guidance](../skills/modern-web-guidance/SKILL.md)).
- **8 Control States:**
  - Baseline (all controls): 1. `Default` · 2. `Hover` · 3. `Focus-Visible` (`2px` high-contrast ring, `2px` offset) · 4. `Active` (press timing per [MOTION.md](./MOTION.md) / [frontend.md](./frontend.md#conflict-tie-breaker-table)) · 5. `Disabled` (`disabled` + `cursor: not-allowed; opacity: 0.6;`).
  - Async/submittable (submits, inputs, mutations): 6. `Loading` (inline spinner + locked width) · 7. `Error` (semantic error border/text + `aria-invalid="true"`) · 8. `Success` (semantic confirmation).

## 6. Anti-AI-Slop & Copy Delegation
- Visual/structural/palette/type/media/scroll bans -> [anti-ai-slop](../skills/anti-ai-slop/SKILL.md).
- Prose voice, synthetic-data bans, copy gates -> [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).

## 7. Browser Verification Policy
- **Engine (`AGENTS.md` §3):** Pair [playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md). Ban IDE previews, `browser_subagent`, and scratch `.js` files; the main agent runs ad-hoc checks directly.
- **Target & Scope:** Resolve live apps via `--detect-url`, `helpers.resolveTargetUrl()`, local `index.html`, or `$env:URL`/`URL=`; never guess a port. Skip browser runs for 1-line CSS/copy edits; run audits for layout, nav, responsive, or multi-step UI changes.
- **Two-Speed 5-Viewport Audit (`320`, `375`, `768`, `1280`, `1440px`):**
  1. **Rapid Edit Loop (Structural Turbo, `~25-80 ms` via warm daemon):**
     ```powershell
     node .agents/skills/playwright-skill/run.js --audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media
     ```
  2. **Completion Visual Pass (`~480 ms` lossless fast PNG; keep fonts, CSS, and images enabled, never `--block-media`):**
     ```powershell
     node .agents/skills/playwright-skill/run.js --audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
     ```
  Use `--batch '<json-or-@file>'` for multi-step login/form/click + `@eN` snapshot + audit in one warm-daemon roundtrip, and `--ax <url>` for a compact `@eN` CDP accessibility snapshot. On Windows PowerShell, pass custom inline scripts via `--stdin` or base64 `-b` instead of `-e`.
- **Shared Warm Browser CDP Handoff (`--daemon cdp`):** Reuse ONE warm `chrome-headless-shell`, set `AGENT_BROWSER_NO_VERSION_CHECK=1`, batch flows with `batch --bail --json`, and read `snapshot -i --delta` after the first snapshot. Prefer `--cdp` over standalone `--session`; never omit the URL on `--audit --session` without `--cdp`.
  ```bash
  # POSIX; PowerShell: $env:AGENT_BROWSER_NO_VERSION_CHECK="1"; $CDP=(node .agents/skills/playwright-skill/run.js --daemon cdp).Trim()
  export AGENT_BROWSER_NO_VERSION_CHECK=1
  CDP="$(node .agents/skills/playwright-skill/run.js --daemon cdp)"
  agent-browser --cdp "$CDP" --pin-tab batch --bail --json "open <url>" "snapshot -i"
  agent-browser --cdp "$CDP" --pin-tab batch --bail --json "fill @e1 value" "click @e2" "snapshot -i --delta" "errors" "console"
  node .agents/skills/playwright-skill/run.js --audit --cdp "$CDP" --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
  ```
- **Artifacts:** Save screenshots in git-ignored `scratch/` only when visual proof is needed; zero scratch `.js` files.
