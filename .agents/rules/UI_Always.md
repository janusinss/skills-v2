---
trigger: model_decision
description: CSS layout integrity, overflow guards, concentric radii, 8 control states, and 5-viewport browser QA. Activate when styling or debugging UIs.
---

# Frontend Quality Floor (`UI_Always.md`)

Track A/B/C & media contrast: [frontend.md](./frontend.md#conflict-tie-breaker-table). Mechanical checks: **32-check `designer-craft-gate.cjs`**.

## 1. Layout Integrity
- **Shell:** `max-width: 100%`, `box-sizing: border-box`, `overflow-x: clip`, `min-width: 0` on flex/grid text items, `min-height: 100dvh` (`100svh` Track A) flex-column shell, `scrollbar-gutter: stable`, `overflow-x: auto` mobile tables; [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) v4 `@theme` tokens & `@container` queries for component-responsive grids.
- **Header & Radii:** Header `<80px` (`4rem`–`5rem`), `<=768px` collapse; fixed-header heroes use `padding-top: calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))` (omit on sticky/static/full-bleed/dashboards). Radii: controls `4`–`6px` < containers `12`–`16px`, `R_inner = Math.max(0, R_outer - Padding)`.

## 2. Touch & Focus
- `cursor: pointer`, `>=44x44px` mobile targets (inline prose exempt, WCAG 2.5.8), high-contrast `:focus-visible`.

## 3. Typography
- `65ch`–`75ch` measure, `text-wrap: balance` (`h1`/`h2`), font smoothing, `text-overflow: ellipsis` + `title`/disclosure, WCAG AA (`>=4.5:1` body, `>=3:1` large).

## 4. Media (`CLS = 0`)
- Explicit `width`/`height` or `aspect-ratio`, `object-fit: cover`, `display: block`, padded SVG `viewBox`, `16px`/`20px` icons (`1.5px` stroke). Scrims: `frontend.md#conflict-tie-breaker-table`.

## 5. APIs & 8 States
- Native `<dialog>`, `popover`, Anchor Positioning, `@starting-style`, `:user-invalid`, `element-shape`, `contrast-color` ([modern-web-guidance](../skills/modern-web-guidance/SKILL.md) v1.0.5).
- **8 States:** 1 `Default` · 2 `Hover` · 3 `Focus-Visible` (`2px` ring/offset) · 4 `Active` ([MOTION.md](./MOTION.md)) · 5 `Disabled` (`cursor: not-allowed; opacity: 0.6`) · 6 `Loading` (spinner+locked width) · 7 `Error` (semantic+`aria-invalid="true"`) · 8 `Success`.

## 6. Slop & Copy
- Bans: [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).

## 7. Browser Verification Policy
- **Engine (`AGENTS.md` §3):** [playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md) (no scratch `.js`; shots in `scratch/`). URL: `--detect-url`, `helpers.resolveTargetUrl()`, `index.html`, or `$env:URL`/`URL=`. Skip 1-line edits.
- **Two-Speed 5-Viewport (`320/375/768/1280/1440px`; `PW=.agents/skills/playwright-skill/run.js`):**
  1. **Rapid (`~25–80 ms`):** `node $PW --audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media` (`--batch`/`--ax`; Win `--stdin`/`-b`).
  2. **Final (`~480 ms`, keep fonts/CSS/images):** `node $PW --audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`
- **Shared Warm CDP (`--daemon cdp`):**
  ```powershell
  $env:AGENT_BROWSER_NO_VERSION_CHECK="1"; $PW=".agents/skills/playwright-skill/run.js"; $CDP=(node $PW --daemon cdp).Trim()
  agent-browser --cdp $CDP --pin-tab batch --bail --json "open <url>" "snapshot -i"
  agent-browser --cdp $CDP --pin-tab batch --bail --json "fill @e1 val" "click @e2" "snapshot -i --delta" "errors" "console"
  node $PW --audit --cdp $CDP --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
  ```
- **Short-Laptop (`1366x768`):** Add for text-over-media/layered visuals (contrast: `frontend.md#conflict-tie-breaker-table`).<!-- edition-agy-only-start --> NB3 plates: [nano-banana.md](./nano-banana.md).<!-- edition-agy-only-end -->
