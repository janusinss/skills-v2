---
trigger: model_decision
description: Self-correction rules for frontend layout, UI, mobile responsiveness, styling bugs, and CSS hygiene. Activate whenever inspecting, designing, writing, or refactoring web interfaces, components, or styles.
---

# Frontend Quality Floor (`UI_Always.md`)

Apply automatically when inspecting or editing UI. Track A vs B/C rules follow [frontend.md](./frontend.md#conflict-tie-breaker-table). Mechanical checks (overflow, a11y labels, input-zoom, button `type`, `tabular-nums`, SVG aspect, banned fonts, `<13px` text, pure B/W, unbalanced display headings) run via **32-check `designer-craft-gate.cjs`**.

## 1. Viewport & Layout Integrity (Zero Overflow)
- **Flex/Grid Shell:** `max-width: 100%`, `box-sizing: border-box`, `overflow-x: clip`, `min-width: 0` on text-holding flex/grid items, `min-height: 100dvh` (`100svh` Track A) flex-column shell, `scrollbar-gutter: stable`, `overflow-x: auto` mobile table wrappers.
- **Header Clearance:** Headers `<80px` (`4rem`–`5rem`) with clean mobile (`<=768px`) collapse. Fixed-header marketing heroes use `padding-top: calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))` (omit on sticky/static headers, full-bleed heroes, dashboards).
- **Concentric Radii:** Controls (`4`–`6px`) < containers (`12`–`16px`); `R_inner = Math.max(0, R_outer - Padding)`.

## 2. Touch, Pointer & Mobile Affordance
- `cursor: pointer` on interactive controls, mobile targets `>=44x44px` (inline prose exempt per WCAG 2.5.8), high-contrast `:focus-visible` rings.

## 3. Typography & Scannability
- Cap body measure at `65ch`–`75ch`, apply `text-wrap: balance` on display headings (`h1`/`h2`), enable font smoothing, pair `text-overflow: ellipsis` with `title`/disclosure, meet WCAG AA (`>=4.5:1` body, `>=3:1` large).

## 4. Media & Asset Stability (Zero CLS)
- Explicit `width`/`height` or `aspect-ratio`, `object-fit: cover` + `display: block`, padded SVG `viewBox`, uniform icons (`16px`/`20px`, `1.5px` stroke), `>=4.5:1` scrims on Track B/C text over photos.

## 5. Forms & 8 Control States
- Prefer native `<dialog>`, `popover`, Anchor Positioning, `@starting-style`, `:user-invalid` ([modern-web-guidance](../skills/modern-web-guidance/SKILL.md)).
- **8 States:** 1. `Default` · 2. `Hover` · 3. `Focus-Visible` (`2px` ring, `2px` offset) · 4. `Active` ([MOTION.md](./MOTION.md)) · 5. `Disabled` (`cursor: not-allowed; opacity: 0.6`) · 6. `Loading` (spinner + locked width) · 7. `Error` (semantic border/text + `aria-invalid="true"`) · 8. `Success` (semantic confirmation).

## 6. Anti-AI-Slop & Copy Delegation
- Visual/structural/copy bans -> [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) + [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).

## 7. Browser Verification Policy
- **Engine (`AGENTS.md` §3):** Pair [playwright-skill](../skills/playwright-skill/SKILL.md) + [agent-browser](../skills/agent-browser/SKILL.md) in the main agent (zero scratch `.js`; screenshots in `scratch/` only). Resolve URL via `--detect-url`, `helpers.resolveTargetUrl()`, local `index.html`, or `$env:URL`/`URL=`. Skip for 1-line CSS/copy edits.
- **Two-Speed 5-Viewport Audit (`320`, `375`, `768`, `1280`, `1440px`):**
  1. **Rapid (`~25-80 ms`):** `node .agents/skills/playwright-skill/run.js --audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media` (`--batch`/`--ax`; Windows inline via `--stdin`/`-b`).
  2. **Final Visual (`~480 ms`, keep fonts/CSS/images):** `node .agents/skills/playwright-skill/run.js --audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`
- **Shared Warm CDP (`--daemon cdp`):**
  ```powershell
  $env:AGENT_BROWSER_NO_VERSION_CHECK="1"; $CDP=(node .agents/skills/playwright-skill/run.js --daemon cdp).Trim()
  agent-browser --cdp $CDP --pin-tab batch --bail --json "open <url>" "snapshot -i"
  agent-browser --cdp $CDP --pin-tab batch --bail --json "fill @e1 value" "click @e2" "snapshot -i --delta" "errors" "console"
  node .agents/skills/playwright-skill/run.js --audit --cdp $CDP --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y
  ```
- **Short-Laptop (`1366x768`) & Text-Over-Media Contrast:** For text over photos or layered visuals, add `1366x768` alongside the 5 viewports and verify `>=4.5:1` body / `>=3.0:1` display contrast via clean negative-space framing or feathered scrims.<!-- edition-agy-only-start --> For AGY NB3 2.5D plates, run pixel-contrast QA per [nano-banana.md](./nano-banana.md).<!-- edition-agy-only-end -->
