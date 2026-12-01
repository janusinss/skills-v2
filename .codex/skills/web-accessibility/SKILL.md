---
name: "web-accessibility"
description: "Design and audit WCAG 2.2 AA/AAA web and native UI for semantic HTML, WAI-ARIA, keyboard focus, contrast, touch targets, and screen readers. Use when building components, design systems, or accessibility checks."
license: "MIT"
---

# Web & Native Accessibility (WCAG 2.2)

Design and verify Perceivable, Operable, Understandable, and Robust (POUR) interfaces across Web (HTML/WAI-ARIA) and Native platforms (SwiftUI, Jetpack Compose). This skill operates in both Designer Mode and Harness Mode.

## 3-Step Workflow

### 1. Contextual Discovery
- Identify the target platform (**Web**, **iOS / SwiftUI**, or **Android / Jetpack Compose**).
- Classify the interaction complexity (static content, standard control, form workflow, or composite widget such as tabs, menu, dialog, or data grid).
- Spot early blockers before styling: color-only status cues, non-semantic click handlers (`<div onClick>`), untrapped modals, fixed containers that clip at 400% zoom, or undersized icon buttons.

### 2. Implementation
- Prefer native HTML elements (`<button>`, `<a href>`, `<input>`, `<select>`, `<dialog>`, `<details>`) before adding WAI-ARIA. Never override native semantics unnecessarily.
- Define the full keyboard focus order and escape paths before finalizing layout or motion.
- Enforce touch/pointer targets: minimum **24x24 CSS px** (WCAG 2.2 AA SC 2.5.8), recommended **44x44 CSS px/pt** (WCAG AAA SC 2.5.5 / iOS) or **48x48 dp** (Android), with at least `4px` spacing between adjacent compact targets.
- Consult [UI_Always.md](../../rules/UI_Always.md) and [frontend.md](../../rules/frontend.md) for layout and focus-ring hygiene.

### 3. Validation & Documentation
- Verify every component against the WCAG 2.2 checklist below and inspect the live accessibility tree.
- For each component or audit deliverable, state:
  1. **Semantic code** (HTML/ARIA or Native).
  2. **Accessibility tree readout** (what a screen reader announces: name, role, state/value).
  3. **WCAG 2.2 criteria mapped** and why any non-obvious attribute (`aria-live`, `aria-describedby`, `accessibilityHint`) is present.

---

## WCAG 2.2 AA / AAA Compliance Matrix

### 1. Perceivable
- **Text alternatives (1.1.1)**: Every meaningful image, icon button, and SVG carries a concise text alternative (`alt`, `<label>`, `aria-label`). Decorative icons and images use `alt=""` or `aria-hidden="true"`.
- **Contrast (1.4.3 AA / 1.4.6 AAA / 1.4.11)**:
  - Normal text: `>= 4.5:1` (AA), `>= 7:1` (AAA).
  - Large text (`>= 18pt` / `24px`, or bold `>= 14pt` / `18.67px`): `>= 3:1` (AA), `>= 4.5:1` (AAA).
  - UI controls, borders, icons, and focus indicators: `>= 3:1` against adjacent backgrounds.
- **Non-color cues (1.4.1)**: Pair error, status, or chart colors with text, icons, or patterns.
- **Reflow & Zoom (1.4.4 / 1.4.10)**: Content stays usable at 200% text resize and 400% zoom (`320px` viewport width) with zero horizontal scrolling or clipped text.
- **Media & Motion**: Provide captions/transcripts for audio/video; disable autoplay audio; honor `prefers-reduced-motion: reduce` and `prefers-contrast: more`.

### 2. Operable
- **Full keyboard access (2.1.1 / 2.1.2)**: Reach and activate every control via `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, and arrow keys. Eliminate keyboard traps.
- **Focus order & visibility (2.4.3 / 2.4.7 / 2.4.11 / 2.4.12 / 2.4.13)**:
  - Tab order matches visual reading order; avoid positive `tabindex` (`tabindex="1+"`).
  - Focused elements are never hidden behind sticky headers, cookie banners, or drawers (`scroll-margin-top` offsets sticky bars; SC 2.4.11 AA / 2.4.12 AAA).
  - Focus indicators remain high-contrast (`>= 3:1`, `>= 2px` perimeter; `:focus-visible`, never `outline: none` without a visible replacement).
- **Pointer gestures & dragging (2.5.1 / 2.5.7)**: Provide single-pointer button/input alternatives for drag-and-drop, sliders, swipe carousels, and pinch-zoom controls.
- **Target size (2.5.8 AA / 2.5.5 AAA)**: Interactive controls meet `>= 24x24` CSS px (or `24px` spacing circle) at AA, and `>= 44x44` CSS px for primary/touch/AAA targets.

### 3. Understandable
- **Consistent navigation & help (3.2.3 / 3.2.6)**: Keep landmark order, control labels, and help entry points consistent across routes.
- **Forms & error recovery (3.3.1 / 3.3.2 / 3.3.3)**:
  - Bind every input to an explicit `<label for="...">` (placeholder text is not a label).
  - Connect hints and validation messages with `aria-describedby` and mark invalid inputs with `aria-invalid="true"`.
  - State what failed and how to fix it (for example, `"Enter a 5-digit ZIP code"`).
- **Redundant entry (3.3.7)**: Auto-populate or reuse data the user already entered within the same multi-step flow.
- **Accessible authentication (3.3.8 AA / 3.3.9 AAA)**: Allow password managers, paste, and passkeys/magic links; never require cognitive puzzles or transcribing codes from memory.

### 4. Robust
- **Name, Role, Value (4.1.2)**: Custom widgets expose accurate ARIA roles, accessible names, and live state attributes (`aria-expanded`, `aria-selected`, `aria-checked`, `aria-pressed`).
- **Status messages (4.1.3)**: Announce dynamic feedback without stealing focus:
  - Non-urgent updates (toasts, search result counts, saved states): `role="status"` or `aria-live="polite"`.
  - Urgent errors or session expiry warnings: `role="alert"` or `aria-live="assertive"`.

---

## Core Implementation Patterns

### Semantic Search Control (Web)
```html
<form role="search">
  <label for="site-search" class="sr-only">Search the site</label>
  <input type="search" id="site-search" name="q" />
  <button type="submit" aria-label="Search">
    <svg aria-hidden="true" focusable="false"><!-- icon --></svg>
  </button>
</form>
```
- **Screen reader readout**: Search landmark -> `"Search the site, search text field"` -> `"Search, button"`.

### Modal Dialog Focus Management
1. Prefer native `<dialog>` opened with `.showModal()` (provides top-layer backdrop, `Escape` dismissal, and background inertness).
2. If building a custom dialog, set `role="dialog"`, `aria-modal="true"`, and `aria-labelledby` pointing to the dialog heading; mark background siblings `inert`.
3. Move initial focus to the first interactive control (or the dialog container with `tabindex="-1"`).
4. Trap `Tab`/`Shift+Tab` inside the dialog while open, close on `Escape`, and restore focus to the triggering element on close.

### Composite Widgets (Tabs, Menus, Disclosures)
- **Disclosure / Accordion**: `<button type="button" aria-expanded="false" aria-controls="panel-1">`.
- **Tabs / Toolbars / Menus**: Use roving `tabindex` (`0` on active item, `-1` on siblings) so `Tab` enters and leaves the group in one stop while arrow keys move between items.
- **Landmarks & Headings**: Provide one `<main>`, semantic `<header>`/`<nav>`/`<footer>`, a skip link (`Skip to main content`), and sequential heading levels (`h1` -> `h2` -> `h3`, never skipping levels for styling).

### Native Platform Parity
- **SwiftUI**: Attach `.accessibilityLabel(...)`, `.accessibilityHint(...)`, `.accessibilityAddTraits(...)`, and enforce `.frame(minWidth: 44, minHeight: 44)` on compact icon buttons. Support Dynamic Type without fixed clipping frames.
- **Jetpack Compose**: Set `contentDescription` on icons/images (`null` when decorative), expose state via `Modifier.semantics { ... }`, and enforce `48.dp` minimum touch targets.

---

## Screen-Reader & Automated Browser Testing

Run both automated and interactive verification before signing off UI changes:

1. **Automated DOM & Target Audit**:
   Run [playwright-skill](../playwright-skill/SKILL.md) with `--audit --touch-targets --a11y` at `375px`, `768px`, and `1280px` viewports to catch axe/ARIA violations, contrast failures, horizontal overflow, and undersized targets.
2. **Live Accessibility Tree Snapshot**:
   Run [agent-browser](../agent-browser/SKILL.md) (`open`, `snapshot -i`) to inspect every interactive control's computed accessible role and name, verifying zero unnamed buttons or broken labels.
3. **Keyboard-Only Walkthrough**:
   Navigate the full user journey with keyboard only (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, arrows). Confirm visible focus on every stop, zero focus obscuration by sticky UI, and focus restoration after closing dialogs/popovers.
4. **Screen-Reader Spot Check (VoiceOver / NVDA / JAWS)**:
   Verify landmark list, heading outline, form label/error readout, dynamic `aria-live` announcements, and table `<th>` headers (`scope="col"` / `scope="row"`).

---

## Common Anti-Patterns

| Issue | Why It Fails | Fix |
| :--- | :--- | :--- |
| **"Click Here" / "Read More" links** | Meaningless when read out of context in a screen-reader link list | Use descriptive link text naming the destination |
| **Fixed-height/width text containers** | Clips text or breaks layout at 200%-400% zoom | Use flexible sizing (`min-height`, `rem`, wrapping flex/grid) |
| **Keyboard traps** | Keyboard users cannot exit a widget or modal | Support `Escape` and verify `Tab` escape path |
| **Auto-playing audio or unpausable motion** | Interferes with screen-reader audio and vestibular comfort | Mute by default, provide pause/stop, honor `prefers-reduced-motion` |
| **Empty icon-only buttons** | Announced as `"button"` with no accessible name | Add `aria-label` (Web) or `accessibilityLabel` (Native) and hide decorative SVG |
| **`<div onClick>` controls** | Unfocusable via `Tab` and missing button role/keyboard activation | Use `<button type="button">` or `<a href>` |

---

## Accessibility Decision Record (ADR-ACC) Template

Use this record for design-system or cross-platform accessibility trade-offs:

````markdown
# ADR-ACC-000: [Decision Title]

## Status
Proposed | Accepted | Deprecated | Superseded by [ADR-XXX]

## Context
- **Platform**: Web | iOS | Android | Cross-platform
- **WCAG 2.2 Success Criterion**: e.g., 2.5.8 Target Size (Minimum)
- **Barrier**: Concrete description of the user barrier.

## Decision
Exact implementation standard (target dimensions, focus behavior, ARIA contract, or fallback).

## Implementation
```swift
Button(action: close) {
  Image(systemName: "xmark")
    .frame(minWidth: 44, minHeight: 44)
}
.accessibilityLabel("Close dialog")
```
````

## References
- Rules: [UI_Always.md](../../rules/UI_Always.md), [frontend.md](../../rules/frontend.md)
- Skills: [ui-styling](../ui-styling/SKILL.md), [modern-web-guidance](../modern-web-guidance/SKILL.md), [anti-ai-slop](../anti-ai-slop/SKILL.md), [agent-browser](../agent-browser/SKILL.md), [playwright-skill](../playwright-skill/SKILL.md)
