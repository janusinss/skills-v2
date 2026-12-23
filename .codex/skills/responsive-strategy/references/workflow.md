# Responsive Strategy: Workflow

> Parent skill: [SKILL.md](../SKILL.md). CLI paths (`scripts/...`) are relative to the skill root (`../scripts/...`).

## Workflow

### 1. Find what's fixed, device-shaped or hover-only

Run manually (never wired into hooks):

```bash
node <this-skill>/scripts/check-responsive-strategy.mjs src
```

It lists width media queries in px inside component styles (and px media queries elsewhere, breakpoints that overlap at the same width, and layout decided from `innerWidth` or the user agent), `100vh` heights with no `dvh`/`svh` after them (and Tailwind `h-screen`/`min-h-screen`), things revealed only on `:hover` or opened only on mouseenter, with no path for touch or keyboard, fixed px widths and min-widths on layout blocks (and Tailwind `w-[1200px]`), viewport-only font sizes, clamps with no rem and clamps that can't zoom to 200%, small inputs that make iOS zoom, `viewport-fit=cover` with no safe-area padding and bottom bars that sit on the home indicator, viewport metas that block zoom or set a fixed width, and `@container` queries with no container. `✗` is almost certainly a problem; `?` needs a look in context. `?` findings fold per file; `--all` lists each one. Read every finding before changing anything.

### 2. Measure the content breakpoints in the browser

Open the page, then for each component that changes shape run `measure()` on it in the console and drag the window slowly from 1920 to 320 px, noting the first thing that breaks at each step:

```js
const { measure } = await import("/src/lib/responsive-strategy.js");
measure(document.querySelector(".invoice-table"))        // { width: 540, rem: "33.75rem", query: "@container (width < 33.75rem)" }
```

Measure with the longest real data (the longest customer name, the biggest amount, the longest locale). Then check the shell: its breakpoint is the sidebar plus the main column's measured minimum plus the main column's padding, plus 8–16 px of headroom.

### 3. Write the responsive sheet

Before touching code, write one line per decision: the fluid range and the fluid tokens (gutter, section space, titles, the type steps if it's a content site); the page shell's shapes and the measured width of each change; each component that changes shape, its container, its breakpoint and its narrow shape; the screen height unit of each full-height screen; what stays above the keyboard; which bars need safe areas; what is hover-only today and its touch path; and the widths you will test. Most products need about fifteen lines. A blank line is a size the user will find first.

### 4. Apply native Tailwind v4 first (or opt into the runtime & CSS)

Prefer native Tailwind v4 (`@container`, `h-dvh`, `min-h-svh`, `clamp()`, `pb-[max(12px,env(safe-area-inset-bottom))]`) and standard CSS custom properties. **Only when opting into the vanilla runtime**, copy `scripts/responsive-strategy.js` and `scripts/responsive-strategy.css` into the project (e.g. `src/lib/`) so it doesn't depend on this skill being installed. The JS is one ES module with no dependencies; its generators also run in Node, so the tokens can be produced at build time:

```bash
node scripts/responsive-strategy.js type 16:1.2 18:1.25 --steps -2..5 > src/styles/type-steps.css
node scripts/responsive-strategy.js space 16 20 > src/styles/space-steps.css
node scripts/responsive-strategy.js fluid 16 28 --from 390 --to 880 --unit cqi       # a component-relative value
```

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
```

```css
.invoices { container: invoices / inline-size; }
.invoice-row { display: grid; grid-template-columns: minmax(11rem, 1fr) 7.5rem 6rem 6rem; gap: 12px; }
@container invoices (width < 33.75rem) {                    /* measured: four columns need 540 px */
  .invoice-row { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "name amount" "contact status"; }
}
.checkout { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; }
.checkout-bar { position: sticky; bottom: var(--rs-kb, 0px); padding-bottom: max(12px, env(safe-area-inset-bottom)); }
```

```js
import { viewport, modality, adapt, shift } from "./lib/responsive-strategy.js";
viewport();                                   // --rs-kb, --rs-vvh, --rs-vh, [data-rs-keyboard] on <html>
modality();                                   // [data-rs-pointer], [data-rs-hover], [data-rs-input] on <html>
sidebarToggle.onclick = () => shift(shell, () => shell.classList.toggle("collapsed"));   // the parts glide 320 ms
```

In a project with its own tokens, keep them and map: the CSS file's `--step-*`, `--space-*`, `--rs-gutter` and `--rs-measure` are defaults to replace with the generated values, and its breakpoints (51rem, 30rem, 33.75rem) are the demo's measurements, to be replaced with yours.

### 5. Wire it in React (and other frameworks)

CSS container queries need no JS. Use the runtime where JS has to know the size — rendering a different component, or animating the change:

```jsx
import { adapt, shift } from "./lib/responsive-strategy.js";

function useContainerSize(ref, points, opts) {              // { cards: 0, table: 540 } → "cards" | "table"
  const [size, setSize] = useState(null);
  useLayoutEffect(() => adapt(ref.current, points, { ...opts, onChange: setSize }).destroy, []);
  return size;
}

function Invoices({ rows }) {
  const ref = useRef(null), size = useContainerSize(ref, { cards: 0, table: 540 });
  return <section ref={ref} className="invoices">{size === "table" ? <InvoiceTable rows={rows} /> : <InvoiceCards rows={rows} />}</section>;
}
```

- **Animate a shape change React renders:** give the parts `data-rs-key` (the same key in both components: `data-rs-key={"amount-" + row.id}`), then `shift(ref.current, () => flushSync(() => setCollapsed(c => !c)))`. `adapt(el, points, { animate: true })` does it for size changes.
- **Server rendering:** never choose the component from `window.innerWidth` during render (the server has no window and hydration flips it). Render the CSS-query version, or render nothing size-dependent until `adapt()` reports, with a skeleton of the same height.
- **Tailwind:** `@container` on the wrapper and `@md:` / `@[33.75rem]:` variants on the children (v4 built in, v3 with `@tailwindcss/container-queries`); `h-dvh`, `min-h-svh` (3.4+); `pb-[max(12px,env(safe-area-inset-bottom))]`; hover-only reveals as `[@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`.
- **Vue and Svelte:** the same, with a template ref and `onMounted` / `$effect`.

### 6. Verify

- **Authoritative matrix (`UI_Always.md`).** Run the 5-viewport audit at **320, 375, 768, 1280, and 1440 px** via `playwright-skill` + `agent-browser` (no horizontal overflow, `CLS = 0`, touch targets, a11y).
- **Drag test & extra stops.** Drag the window from 1920 to 320 px and back, slowly: every change of shape happens where something would otherwise break, nothing truncates important values, nothing scrolls sideways, and nothing flips twice near a breakpoint. Spot-check 360, 390, 430, 820, 1024, 1180, 1920, landscape phone (844 × 390), and 200%/400% zoom at 1280 (= 640 and 320 CSS px).
- **Components in every container.** Each component that queries its container, placed in the main column, a side panel, a dialog and a grid cell, takes the right shape in each, at the same window width.
- **Fluid values.** At 360 and 1280 the values are the min and the max; in between they move with no step; at 200% zoom text is twice as big (`getComputedStyle(h1).fontSize`).
- **A real phone.** In iOS Safari: the bottom bar is above the toolbar on load and after scrolling; the keyboard opens and the bar rides above it; the tab bar clears the home indicator; nothing sits under the notch in landscape; focusing a field doesn't zoom the page. On Android Chrome, the same with the keyboard.
- **Touch.** With a touch device (or device emulation with touch), every hover-only reveal is visible or reachable by tap, menus open on tap, nothing waits on mouseenter.
- **Shifts.** Toggle the sidebar and open the side panel: the keyed parts glide and land without a jump; with reduced motion, the layout changes at once.
- **Run the checker again** manually and report what is fixed and what is left as `?` on purpose.

State what you could not check (a real iPhone, an Android keyboard, a foldable, VoiceOver), rather than implying it was.
