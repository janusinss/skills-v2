---
name: "web-accessibility"
description: "Design and audit WCAG 2.2 AA/AAA web and native UI for semantic HTML, WAI-ARIA, keyboard focus, contrast, touch targets, and screen readers. Use when building UI components or running accessibility audits."
license: "MIT"
---

# Web & Native Accessibility (WCAG 2.2)

Designer Mode WCAG 2.2 AA/AAA standard for Web (HTML/WAI-ARIA) and Native UI (SwiftUI, Jetpack Compose).

## 3-Step Workflow
1. **Discover**: Identify platform (Web, SwiftUI, Compose) and interaction type (static, form, composite: tabs, menu, dialog, grid). Flag blockers early: color-only cues, `<div onClick>`, untrapped modals, clipping at 400% zoom, or undersized targets.
2. **Implement**: Prefer native HTML (`<button>`, `<a href>`, `<input>`, `<select>`, `<dialog>`, `<details>`) before WAI-ARIA. Lock keyboard order and escape paths before styling/motion. Enforce touch targets: `>= 24x24` CSS px min (AA 2.5.8), `>= 44x44` CSS px/pt recommended (AAA 2.5.5 / iOS), `48x48 dp` (Android), `>= 4px` spacing. Follow [UI_Always.md](../../rules/UI_Always.md) and [frontend.md](../../rules/frontend.md).
3. **Validate**: Check against the matrix, static craft gate, and live a11y tree; report semantic markup, screen-reader readout (name/role/state), and mapped WCAG 2.2 criteria.

## WCAG 2.2 AA / AAA Matrix

### 1. Perceivable
- **Text alternatives (1.1.1)**: Concise `alt`/`<label>`/`aria-label` on meaningful images/icon buttons/SVGs; `alt=""` or `aria-hidden="true"` on decorative media.
- **Contrast (1.4.3 / 1.4.6 / 1.4.11)**: Body text `>= 4.5:1` (AA) / `>= 7:1` (AAA); large text (`>= 24px` or bold `>= 18.67px`) `>= 3:1` (AA) / `>= 4.5:1` (AAA); UI controls, borders, icons, focus rings `>= 3:1`.
- **Non-color cues (1.4.1)**: Pair status/error/chart colors with text, icons, or patterns.
- **Reflow, Zoom & Motion (1.4.4 / 1.4.10)**: Usable at 200% text resize and 400% zoom (`320px`) with `0` horizontal scroll or clipping; captions/transcripts, no autoplay audio, honor `prefers-reduced-motion` and `prefers-contrast`.

### 2. Operable
- **Keyboard access (2.1.1 / 2.1.2)**: Full control via `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, and arrows; zero keyboard traps.
- **Focus order & visibility (2.4.3 / 2.4.7 / 2.4.11–2.4.13)**: Match visual order (no positive `tabindex`); keep focus clear of sticky UI (`scroll-margin-top`); visible `:focus-visible` ring (`>= 3:1`, `>= 2px`; never bare `outline: none`).
- **Pointer gestures & targets (2.5.1 / 2.5.7 / 2.5.8 / 2.5.5)**: Single-pointer alternatives for drag/swipe/pinch; `>= 24x24` CSS px (AA) / `>= 44x44` CSS px (AAA/touch).

### 3. Understandable
- **Consistent navigation & help (3.2.3 / 3.2.6)**: Stable landmark order, labels, and help placement across routes.
- **Forms & errors (3.3.1–3.3.3)**: Explicit `<label for="...">` (never placeholder-only), hints/errors linked via `aria-describedby`, `aria-invalid="true"`, and concrete recovery guidance (`"Enter a 5-digit ZIP code"`).
- **Redundant entry & auth (3.3.7–3.3.9)**: Reuse prior step inputs; allow password managers, paste, and passkeys/magic links (no cognitive puzzles).

### 4. Compatibility & Status (4.1)
- **Name, Role, Value (4.1.2)**: Accurate roles, names, and states (`aria-expanded`, `aria-selected`, `aria-checked`, `aria-pressed`).
- **Status messages (4.1.3)**: Non-focus-stealing live regions—`role="status"` / `aria-live="polite"` for updates, `role="alert"` / `aria-live="assertive"` for urgent errors.

## Core Patterns
```html
<form role="search">
  <label for="site-search" class="sr-only">Search the site</label>
  <input type="search" id="site-search" name="q" />
  <button type="submit" aria-label="Search">
    <svg aria-hidden="true" focusable="false"><!-- icon --></svg>
  </button>
</form>
```
- **Landmarks & Headings**: One `<main>`, semantic `<header>`/`<nav>`/`<footer>`, skip link (`Skip to main content`), sequential headings (`h1` -> `h2` -> `h3`).
- **Modal Dialogs**: Prefer native `<dialog>` + `.showModal()`. Custom dialogs need `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `inert` background siblings, trapped `Tab`/`Shift+Tab`, `Escape` close, and focus return to trigger.
- **Disclosures & Composites**: `<button type="button" aria-expanded aria-controls>` for accordions; roving `tabindex` (`0` active, `-1` siblings) + arrow keys for tabs/menus/toolbars.
- **Native Parity**: **SwiftUI** uses `.accessibilityLabel`, `.accessibilityHint`, `.accessibilityAddTraits`, `.frame(minWidth: 44, minHeight: 44)`, and Dynamic Type without fixed clipping frames. **Jetpack Compose** uses `contentDescription` (`null` if decorative), `Modifier.semantics`, and `48.dp` min targets.

## Automated & Interactive Verification
1. **Static A11y Craft Gate**: Run the **32-check `designer-craft-gate.cjs`** (`node .codex/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop`) to catch missing labels, contrast/token violations, and semantic defects.
2. **5-Viewport Warm-CDP Audit**: Run [playwright-skill](../playwright-skill/SKILL.md) with `--daemon cdp --audit --touch-targets --a11y` across `320/375/768/1280/1440px` for axe/ARIA checks, contrast, `0` overflow, and target sizing.
3. **Live A11y Tree**: Attach [agent-browser](../agent-browser/SKILL.md) (`--cdp`, `snapshot -i`) to verify clean roles and accessible names on every control.
4. **Keyboard & Screen-Reader Check**: Walk the full journey by keyboard only (focus visibility, sticky clearance, modal focus return) and spot-check landmarks, headings, form errors, `aria-live`, and `<th scope>` in VoiceOver/NVDA.

## Anti-Patterns
| Issue | Fix |
| :--- | :--- |
| `"Click Here"` / `"Read More"` links | Name the concrete destination |
| Fixed-size text containers | Use `min-height`, `rem`, wrapping flex/grid for 400% zoom |
| Keyboard traps / `<div onClick>` | Add `Escape` + `Tab` exit; use `<button type="button">` or `<a href>` |
| Unnamed icon buttons / auto-playing media | Add `aria-label` + hide SVG; mute by default, honor `prefers-reduced-motion` |

## References
- Rules: [UI_Always.md](../../rules/UI_Always.md), [frontend.md](../../rules/frontend.md)
- Skills: [ui-styling](../ui-styling/SKILL.md), [modern-web-guidance](../modern-web-guidance/SKILL.md), [anti-ai-slop](../anti-ai-slop/SKILL.md), [agent-browser](../agent-browser/SKILL.md), [playwright-skill](../playwright-skill/SKILL.md)
