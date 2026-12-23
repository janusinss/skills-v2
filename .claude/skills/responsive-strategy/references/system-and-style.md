# Responsive Strategy: System and Style

> Parent skill: [SKILL.md](../SKILL.md). CLI paths (`scripts/...`) are relative to the skill root (`../scripts/...`).

## The system

| Decision | The rule | The numbers | In code |
| --- | --- | --- | --- |
| Where a breakpoint goes | Where the content stops fitting: the sum of the parts at their minimum useful widths, the gaps and the padding. Round up to the next 0.25rem | A table of customer 176 + contact 120 + status 96 + amount 96, three 12 px gaps, 2 × 8 px padding = **540 px → 33.75rem** | `measure(el)` |
| Who asks | Components ask their container (`@container`); only the page shell asks the viewport (`@media`) | queries in **rem** for containers, **em** for media (both follow the user's text size; px media queries don't) | `container(540)`, `media(800)` |
| Which way | Base styles for the narrowest shape, then `width >=` (mobile-first). Desktop-first (`width <`) only for a dense desktop tool whose phone view is designed on purpose. One direction per component | range syntax `(width >= 48em)`: no 767.98 px, no overlap at exactly 768 | |
| What is fluid | Page gutters, section spacing, page titles and display type. Not control text, icons, borders, radii, row heights or density | gutters **16 → 40 px**, sections **32 → 80**, body **16 → 18**, titles **22 → 28** in apps, display **40 → 55** | `fluid`, `spaceScale`, `typeScale` |
| Between which sizes | From the narrowest phone you design for to where the content column stops growing | **360 → 1280 px** (320 if you support the first iPhone SE or 400% zoom of 1280) | `RANGE` |
| How fluid | `clamp(min, intercept + slope·100vw, max)` with min, max and intercept in **rem**; for a component, `cqi` instead of `vw` | **max ≤ 2.5 × min** or zoom can't reach 200% | `fluidParts().zoomSafe` |
| When the layout changes shape | Only at a content breakpoint; an outer layout that depends on an inner one breaks first, with headroom | shell 800 px measured → **51rem** (16 px of headroom) | |
| How it changes | Instantly on a window drag; gliding in **320 ms** `cubic-bezier(.65,0,.25,1)` when the user caused it (opened a panel, collapsed the sidebar, rotated, moved a split) | arrivals fade in **200 ms** after 35% | `shift(root, mutate)` |
| How tall the screen is | `100dvh` for app shells with a bottom bar, `100svh` for heroes, `100lvh` for backgrounds; always after a `100vh` fallback | iOS Safari's toolbar: lvh − svh ≈ 80–150 px on a phone | `.rs-screen`, `.rs-hero` |
| The keyboard | A bottom bar stays above it: `interactive-widget=resizes-content` on Android, the visual viewport on iOS | a phone keyboard covers **≈ 40%** of the screen (≈ 290–340 px) | `viewport()` → `--rs-kb` |
| The notch and home indicator | `viewport-fit=cover`, then content padding `max(design, env(safe-area-inset-*))` | bottom **34 px** in portrait (21 in landscape), top **47–59 px**, sides ≈ 47–59 px in landscape | `.rs-safe-bottom` |
| The input in hand | Hover is an extra: hide anything until hover only inside `(hover: hover) and (pointer: fine)` | **44 px** targets under `(any-pointer: coarse)` (sizes belong to [web-accessibility](../../web-accessibility/SKILL.md)) | `modality()`, `.rs-reveal` |
| What never happens | Horizontal scroll at **320 CSS px** (WCAG 1.4.10), a layout block with a fixed px width, `user-scalable=no`, an input under **16 px** on touch (iOS zooms the page) | | checker |

### The fluid math

A fluid value is the straight line through two points — (360 px wide, 16 px) and (1280 px wide, 20 px) — held flat outside them:

```
slope      = (max − min) / (to − from)          = (20 − 16) / (1280 − 360) = 0.004348  → 0.4348vw
intercept  = min − slope × from                 = 16 − 0.004348 × 360      = 14.435 px → 0.9022rem
value      = clamp(1rem, 0.9022rem + 0.4348vw, 1.25rem)
```

The rem term is what makes it zoomable: `4vw` alone shrinks as the user zooms in (zooming halves the CSS width), so text gets smaller when someone asks for it bigger. With a rem intercept and **max ≤ 2.5 × min**, the text still reaches 200% at every width (WCAG 1.4.4). Display type that must grow more than 2.5× (a 16 → 64 px hero) needs a min of at least 26 px, or a second step at a breakpoint. `node scripts/responsive-strategy.js fluid 16 20` prints it, and says when it isn't zoom-safe.

A modular scale is fluid too: the base and the ratio both grow (16 px × 1.2 on a phone, 18 px × 1.25 at 1280), so headings spread apart on a wide screen and stay close on a phone, where a 1.25 ratio makes an h1 too big for two words on a line:

| Step | 360 px | 1280 px | Use |
| --- | --- | --- | --- |
| −1 | 13.33 | 14.4 | captions, meta |
| 0 | 16 | 18 | body |
| 1 | 19.2 | 22.5 | h4, lead |
| 2 | 23.04 | 28.13 | h3 |
| 3 | 27.65 | 35.16 | h2 |
| 4 | 33.18 | 43.95 | h1 |
| 5 | 39.81 | 54.93 | display |

The scale's ratios and space steps follow [impeccable](../../impeccable/SKILL.md) and [tailwind-patterns](../../tailwind-patterns/SKILL.md) (with [anti-ai-slop](../../anti-ai-slop/SKILL.md) craft gates); this skill decides how they move between sizes. In a product UI (an app, a dashboard), keep control text fixed at the design system's size (13–14 px) and make only the page gutter and the page title fluid: an app whose buttons grow with the window feels like a web page, not a tool.

### Shapes, not devices

A layout has a few shapes. Each change of shape is decided by content, and each has a pattern that keeps the same things in the same order.

| From → to | When (the content rule) | The pattern |
| --- | --- | --- |
| Sidebar (200–240 px) → rail (56 px) | the main column would drop under its content's minimum | icons stay, labels clip and fade, the active item keeps its fill; a tooltip names each icon on hover and focus |
| Rail → bottom tab bar | under ~30rem the rail costs over 12% of the width, and the thumb is at the bottom | **5 destinations at most**, 49 px plus `env(safe-area-inset-bottom)`, icon over a 10 px label, never icons alone; the tab bar hides while the keyboard is open |
| Rail → drawer | more than 5 destinations, or a tree | a menu button in the header; the drawer comes from the leading edge, at most 85% of the width and 320 px, with a scrim |
| Table → cards | the container is narrower than the columns' minimum widths | each row becomes a card with the name, the two values people compare and the status, in the same order and sort; headers stay for screen readers |
| List + detail → one pane | the detail would be narrower than ~26rem | the list is the page; the detail pushes in with a Back that returns to the same scroll position |
| Toolbar → toolbar + More | the actions don't fit (measured, not at a breakpoint) | the lowest-priority actions move into a More menu first; the primary action never does |
| Two-column form → one column | a field would be narrower than its longest expected value | one column, labels above the fields, the primary button full width at the bottom |
| Dialog → bottom sheet | under ~30rem, or on a coarse pointer | follow [impeccable](../../impeccable/SKILL.md) and [anti-ai-slop](../../anti-ai-slop/SKILL.md) for sheet motion and transitions |
| Hover card, tooltip → tap | by input, never by width | a tap or a long press opens it ([web-accessibility](../../web-accessibility/SKILL.md) owns focus and dismissal) |

Layouts that need no breakpoint at all — a stack, a cluster that wraps, `repeat(auto-fit, minmax(min(16rem, 100%), 1fr))` grids, a sidebar that wraps under its content — use native CSS / [tailwind-patterns](../../tailwind-patterns/SKILL.md) primitives first, and reach for a query only where a component has to change shape.

### Display sizes

On a cover video, a slide or a large demo, slow every duration by 1.5× (a shift in ~480 ms) and hold each shape for a moment before the next. Keep the easings.

## The style

- **Measure the breakpoint, don't pick it.** Make the window narrower until the first thing breaks — a label wraps, a value truncates, a column crushes, something scrolls sideways — and put the change there. In code: the parts' minimum widths + gaps + padding, or `measure(el)`, which tries widths until the content stops fitting. Do it in the longest locale you ship (German and Finnish run 30–40% longer than English; check expansion and RTL with [web-accessibility](../../web-accessibility/SKILL.md)), with real data, not "Lorem".
- **Components ask their container.** A card, a table, a stat tile or a form is placed in a main column, a side panel, a dialog and a grid cell; only its container knows how much room it has. Put `container: <name> / inline-size` on its wrapper and write `@container <name> (width < 33.75rem)`. Media queries are for the page shell (the sidebar, the header, the overall grid) and for things that really are about the viewport (safe areas, the keyboard, orientation).
- **Container setup has three traps.** An element can't query itself: the container is the wrapper, the styles go on its children (and a container's own properties resolve `cqi` against the next container up). Inline-size containment means the container's width can't come from its content: inside a shrink-to-fit parent (an auto-width flex item, an inline-block, an auto grid track, an absolutely positioned box) it collapses to zero, so give it a width (`flex: 1; min-width: 0` or `width: 100%`). `container-type: size` also contains the height and collapses it unless the height is set; use it only for fixed-height panels.
- **Queries in rem and em, written as ranges.** `@media (width >= 48em)` and `@container card (width < 22.5rem)`: they follow the user's default text size, and a user with 20 px text gets the narrow layout sooner, which is right. Range syntax removes `max-width: 767.98px` and the classic overlap where `max-width: 768px` and `min-width: 768px` both apply at exactly 768.
- **One direction.** Mobile-first: the base is the narrowest shape, each query adds room. Desktop-first only for a dense desktop tool whose small view is designed on purpose; then every query is `width <`. A component written in both directions ends up with rules that undo each other.
- **Fluid between two sizes, fixed outside them.** `clamp()` from 360 to 1280 px; nothing grows past where the content column stops (`max-inline-size` on the column, ~65–75ch for text). Line length stays 45–75 characters at every width: wider screens get more columns or more margin, never longer lines.
- **Fluid values keep a rem.** Min, max and intercept in rem, the slope in `vw` (page) or `cqi` (component). Never `font-size: 4vw`, never a clamp whose middle is only `vw`, never max over 2.5 × min for text.
- **Space breathes, components don't.** Page gutters (16 → 40 px), section spacing (32 → 80 px) and the gap between cards are fluid; padding inside a button, an input, a table cell or a menu item is fixed, and so are icon sizes, borders, radii and row heights.
- **An outer breakpoint leaves headroom for an inner one.** When the shell's sidebar collapses to give the main column room, put the shell's breakpoint 8–16 px above the width where the main column's content would break; otherwise, for those few pixels (or for the length of the sidebar's animation), the table flips to cards and back. The demo: the table needs 540, the shell measures 800, the query is 51rem.
- **Shifts glide when the user caused them.** A sidebar collapsing on a toggle, a panel opening, a split moving, a rotation: `shift(root, mutate)` measures the keyed parts, applies the change and glides each one from where it was (320 ms `cubic-bezier(.65,0,.25,1)`, transforms only; a key may move to another element, so the rail's icon becomes the tab bar's). Diagonal moves across a reflowing card arc (`arc: true`): down first when they move down, across first when they move up, so a value never crosses the text beside it. A window being dragged can simply change shape; it happens once per crossing.
- **Same content, same order.** A shape change rearranges, it never hides what people came for: the card keeps the row's name, its two key values and its status; the tab bar keeps the destinations; the More menu keeps the actions. Hiding a column on mobile is fine only if the detail view shows it.
- **Screens use the dynamic viewport.** `min-height: 100vh; min-height: 100dvh` for app shells, chat and checkout, so the bottom bar sits above Safari's toolbar; `100svh` for heroes (they don't grow and reflow as the toolbar hides); `100lvh` only for a background that must reach under the toolbars. `100vh` alone on a phone is the tallest viewport, so its bottom ~80–150 px start under the browser's own toolbar. Never set a height from `window.innerHeight` once at load.
- **The keyboard is part of the viewport.** A bottom action bar or a chat composer stays visible above the keyboard. With `<meta name="viewport" content="…, interactive-widget=resizes-content">`, Chrome on Android shrinks the layout viewport and dvh with the keyboard. iOS Safari ignores that and never changes dvh: it only shrinks the visual viewport, so `viewport()` reports the covered height as `--rs-kb` and the bar uses `bottom: var(--rs-kb)` (or the page's layout height uses `var(--rs-vvh)`). Hide the tab bar while typing; scroll the focused field above the bar.
- **Safe areas: backgrounds to the edge, content inside.** With `viewport-fit=cover`, every fixed bar and every edge-to-edge screen pads with `max(<design padding>, env(safe-area-inset-*))`: the tab bar is 49 px + the bottom inset (34 px on a Face ID iPhone in portrait), the header clears the status bar, landscape content clears the notch on both sides. Without `viewport-fit=cover` the insets are zero and the browser letterboxes; with it and no `env()`, content sits under the notch.
- **Hover is an extra, never the only way.** Hide row actions, card overlays and "…" buttons only inside `@media (hover: hover) and (pointer: fine)`; elsewhere they're visible at rest. Reveal on `:hover` and `:focus-within`. Menus open on click and tap; hover may open them sooner with a mouse. Put `:hover` styles inside `(hover: hover)` too, or iOS keeps them stuck after a tap. `(any-pointer: coarse)` catches a laptop with a touch screen; the sizes for coarse pointers (44 px) follow [web-accessibility](../../web-accessibility/SKILL.md) and [anti-ai-slop](../../anti-ai-slop/SKILL.md).
- **Never detect touch or "mobile" from the width or the user agent.** An iPad Pro is 1024–1366 px wide and has a finger; a narrow desktop window has a mouse; a foldable changes width mid-session. Width is for layout, `pointer` and `hover` are for input, and both can change while the page is open (`modality()` follows them).
- **Nothing is fixed-width.** Layout blocks get `inline-size: min(100% - 2rem, 75rem)` or `max-inline-size`, never `width: 1200px`; a min-width over 320 px on a block scrolls sideways on a phone. Flex and grid children that hold text get `min-width: 0` (and `minmax(0, 1fr)` tracks), or one long word pushes the whole layout wider. Media get `max-inline-size: 100%; block-size: auto` with `width` and `height` attributes, and `sizes` that match the layout. User content (URLs, hashes, emails) gets `overflow-wrap: anywhere`. Everything reflows at 320 CSS px (1280 at 400% zoom) with no horizontal scroll, except tables, maps and code that scroll inside their own frame.
- **Never block zoom.** No `maximum-scale=1`, no `user-scalable=no`. To stop iOS zooming into a field on focus, make the field's text 16 px on touch (`font-size: max(16px, 1em)` under `(pointer: coarse)`), not the page unzoomable.
