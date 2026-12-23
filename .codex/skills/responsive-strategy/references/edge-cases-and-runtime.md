# Responsive Strategy: Edge Cases, Runtime, and Checker

> Parent skill: [SKILL.md](../SKILL.md). CLI paths (`scripts/...`) are relative to the skill root (`../scripts/...`).

## Edge cases

- **Short viewports.** A phone sideways is ~390 px tall minus the browser's toolbar. Under `@media (height < 30em)` compact the header, hide the tab bar's labels, and never let fixed header + fixed footer take more than a third of the height.
- **Foldables and split screens.** The width changes while the page is open (and an iPad app in Split View can be 320 px wide): everything above must hold for a live resize, which container queries and `adapt()` do; `matchMedia` checked once at load doesn't.
- **Big screens.** Past 1280–1440 px, content stops growing: the column keeps its `max-inline-size`, extra room becomes margin or a third pane, never longer lines or bigger controls. Very wide dashboards may add columns of cards (auto-fit), not stretch them.
- **Print.** `@media print` drops the shell (sidebar, tab bar, toolbars), sets the content to the page width and turns cards back into a table if it fits.
- **Text size settings.** Users with a 20 px default font get em/rem breakpoints at 1.25× the px; check that the narrow shapes hold at that size (they will, if the breakpoints were measured in rem).
- **Dynamic content.** A list whose items load later, or a name that changes, can push a component past its breakpoint while it's on screen; that's fine with container queries (it just changes shape) but measure with the longest data so it doesn't happen on every page.
- **Fixed-size canvases** (maps, editors, charts, video): they may keep a fixed aspect ratio (`aspect-ratio`) but never a fixed width; a chart re-renders its axis labels on resize (`ResizeObserver`), it isn't scaled with CSS.
- **Scrolling tables instead of cards.** Some data must stay a table (comparisons, spreadsheets). Then pin the first column, scroll the rest inside the table's frame with edge fades (see [tailwind-patterns](../../tailwind-patterns/SKILL.md) / [impeccable](../../impeccable/SKILL.md) for overflow styling), and keep the page itself from scrolling sideways.
- **Old browsers.** Container queries: Chrome 105, Safari 16, Firefox 110; dvh/svh/lvh: Chrome 108, Safari 15.4, Firefox 101; range syntax: Chrome 104, Safari 16.4, Firefox 63; `interactive-widget`: Chromium on Android only. Fall back with the `100vh` line first, a media query beside a container query for the one or two components that matter, and `--rs-vh` from `viewport()`.

## Runtime reference

```
fluid(min, max, { from: 360, to: 1280, unit: "vw" | "cqi", base: 16, precision: 4 }) → "clamp(1rem, 0.9022rem + 0.4348vw, 1.25rem)"
fluidParts(min, max, opts) → { css, slope, intercept, zoomSafe, at(width) → px }
typeScale({ min: [16, 1.2], max: [18, 1.25], steps: [-2, 5], prefix: "--step", from, to, unit }) → { tokens, rows, css }
spaceScale({ min: 16, max: 20, sizes: SPACE, pairs: "adjacent" | [[a, b]…], prefix: "--space", from, to, unit }) → { tokens, rows, css }
rem(px) · em(px) · media(px, ">=" | "<") · container(px, { name, dir })        units and query strings
measure(el, { min: 160, max: 1920, test: fits }) → { width, rem, query }      the narrowest width where it still fits
fits(el) → boolean                          nothing scrolls sideways, truncates or sticks out
adapt(el, { cards: 0, table: 540 }, { attr: "data-size", onChange, animate, hysteresis: 8 }) → { size, destroy }
shift(root, mutate, { duration: 320, easing, keys: "[data-rs-key]", fade: true, arc: false }) → Animation[]
  [data-rs-key]  parts that glide (a key may move to another element) · [data-rs-shift="size"] plain surfaces that also scale
  [data-rs-arc]  "x" | "y" | "none" per part
viewport({ root, threshold: 120 }) → { keyboard(), destroy }   --rs-vh --rs-vvh --rs-kb, [data-rs-keyboard]
modality({ root }) → { destroy }            [data-rs-pointer=fine|coarse|none] [data-rs-hover=hover|none] [data-rs-any-coarse] [data-rs-input]
constants   RANGE { from: 360, to: 1280 } · ZOOM_SAFE 2.5 · SPACE · T { shift: 320, fadeIn: 200, fadeOut: 160 } · ARC
            EASE cubic-bezier(.65,0,.25,1) · OUT cubic-bezier(.2,0,0,1) · VIEWPORT_META · VIEWPORT_META_APP
CLI         node responsive-strategy.js fluid <min> <max> [--from --to --unit] · type <size:ratio> <size:ratio> [--steps a..b] · space <min> <max>
CSS hooks   .rs-screen .rs-screen-fixed .rs-hero .rs-cover-bg .rs-app .rs-shell .rs-side .rs-nav .rs-nav-label .rs-main .rs-tabs
            .rs-list .rs-table .rs-row .rs-head .rs-cell .rs-primary .rs-num [data-label] .rs-safe .rs-safe-top .rs-safe-bottom
            .rs-dock .rs-dock-fixed .rs-hide-with-keyboard .rs-reveal .rs-target .rs-measure .rs-wrap-anywhere
            --step--1…--step-5 --space-2xs…--space-xl --space-s-l --space-l-2xl --rs-gutter --rs-measure --rs-side --rs-rail
            --rs-tabbar --rs-target --rs-cols --rs-line --rs-muted --rs-pad --rs-kb --rs-vh --rs-vvh
```

## Checker reference

```
node scripts/check-responsive-strategy.mjs [dirs…] [options]
  --only <rules>   comma separated: component-media, breakpoints, viewport-height, hover-only, fixed-width,
                   fluid-type, safe-area, viewport-meta, container
  --json           machine-readable output
  --check          exit 1 when there are ✗ findings (CI, pre-commit)
  --all            list every ? finding instead of folding them per file
```

It reads JS/TS, JSX/TSX, Vue, Svelte, Astro, HTML and CSS/SCSS/Less, `<style>` blocks and styled-components / `css` templates, and skips `node_modules`, build folders, dot-folders, tests, fixtures, stories and minified bundles. A file counts as a component when it's a CSS module, a styled-components or Vue/Svelte/Astro component, or lives under `components/`, `ui/` or `widgets/`. Project facts (container queries in use, `viewport-fit=cover`, safe-area padding, dvh, Tailwind and its version) are per package, so one good example in a monorepo doesn't excuse the rest. It knows Tailwind's `sm:`–`2xl:` and `@container` variants, `h-screen`, `min-h-screen`, `h-dvh`, `w-[…]`, `group-hover:` and `hover:` with `focus-within:`, and React's, Vue's and Svelte's mouse events. It is a regex heuristic, not a parser: it can't see styles a component library applies at runtime, it can't tell that a hover-only element has a touch alternative elsewhere in the tree, and it reads a whole file as one component. Confirm each finding in context.
