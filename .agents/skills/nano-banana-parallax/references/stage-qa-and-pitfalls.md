# Nano Banana Parallax: React 19 Stage, QA & Pitfalls

> Back to [SKILL.md](../SKILL.md) | Canonical router & contrast QA: [engine-router-and-qa.md](engine-router-and-qa.md)

## 4. Engineer the Modern React 19 Stage & WebGL2 Layer

Implement using the typed **Vite + React 19 + TypeScript + Tailwind CSS v4**
architecture in [react-webgl-architecture.md](react-webgl-architecture.md)
(or as a Next.js App Router `'use client'` stage island):

-   **Fixed stage + shared overscan container:** Render a `fixed inset-0` stage
    over a scroll-height spacer (`h-[560dvh]`) to avoid Chromium HiDPI
    `position: sticky` clip limits. Stack all `16:9` (or `21:9`) layers inside
    one shared cover-sized container with `6-10%` overscan so cutouts stay
    pixel-locked across aspect ratios.
-   **Zero 60fps React re-render thrashing:** Never store continuous scroll `p`
    in React `useState`. Mutate DOM `ref.current.style.transform` / `opacity` /
    `clipPath` directly inside `requestAnimationFrame`; call `setState` only on
    discrete chrome/modal state crossings.
-   **Asymmetric edge-clamp + scene pan:** Clamp only *inward* travel on
    edge-anchored cutouts so cut borders stay offscreen; allow free `10-30%+`
    *outward* tucking. Pair with `z-scene` pan within `scale(1.12-1.22)`
    headroom to open hero sightlines.
-   **Height-aware copy scaling:** Size display type and vertical offsets with
    `clamp(..., min(vw, dvh), ...)` so copy clears bottom foreground props on
    short `1366x768` screens.
-   **Strict wipe boundaries, `4K` loading & texture budget:** Omit
    `decoding="async"` on active `<img>` tags; warm-decode offscreen plates via
    `img.decode()` after Beat 0 boots. Activate each incoming scene strictly at
    `p >= wipe.start` (zero pre-activation padding) with `clip-path` locked to
    the opaque spine. Cull `100%`-occluded layers (`visibility: hidden`, clear
    `will-change`, reset `filter: none`), keeping `<= 6` active 2.7K/4K textures
    at any `p`. Gate `#stage-loader` strictly on Beat-0
    `img.complete && img.naturalWidth > 0` + `document.fonts.ready`; hide
    immediately (`display: none`) under `?screenshot=1`.
-   **Reversible state, WebGL2 fallback & motion a11y:** Compute all transforms
    and visibility as a pure reversible function of `p`. Disable opposing
    fine-pointer parallax, magnetic CTA (`useMagneticCta`), and WebGL2 relighting
    under `pointer: coarse` or `prefers-reduced-motion: reduce` (rendering the
    clean static `z-scene` `<img>` fallback automatically). Wire every visible
    CTA to a real scroll jump or native React `<dialog>` modal.

--------------------------------------------------------------------------------

## 5. Verify Across Viewports & Run Pixel-Contrast QA

1.  **Deterministic QA hooks in `ParallaxStage.tsx`:** Support `?p=<0..1>`,
    `?screenshot=1` (disables smoothing, hides `#stage-loader` immediately once
    Beat-0 `<img>` + `document.fonts.ready` resolve, waits 2 RAF ticks, sets
    `window.__QA_TEXT_BOXES__` with `{label, color, fontSize, fontWeight, x0,
    y0, x1, y1}` and `document.body.id = "screenshot-ready"`), and
    `?reducedMotion=1`.

2.  **Build & run multi-viewport capture + automated pixel-contrast QA:**

    ```bash
    npm run build && npx vite preview --port 8124 --strictPort
    node {skill_dir}/scripts/qa_capture.mjs \
      --url "http://localhost:8124" --out-dir "./qa-captures" \
      --chapters "0.00,0.06,0.22,0.44,0.66,0.88,0.98" \
      --transitions "0.14:0.20,0.36:0.42,0.58:0.64,0.80:0.86" \
      --cover-allow-busy-bg
    ```

    `qa_capture.mjs` captures `1440x900` (`16:10`), `1366x768` (`16:9`),
    `390x844` (mobile), `?reducedMotion=1`, and transition boundaries
    (`start - 0.001`, `start`, `25%`, `50%`, `95%`), running `check-contrast`
    on desktop viewports (`>= 4.5:1` body, `>= 3.0:1` large display, worst-15%,
    `3x2` sub-cells, bottom-30% last-line contrast, and `bg_std` clutter gate).
    Run standalone checks with `layer_pipeline.mjs check-contrast --image ... --boxes ...`
    (reserve `--allow-busy-bg` for single Z-sandwiched cover titles only). When
    a text pocket fails contrast or clutter (`bg_std > 0.20`), run closed-loop
    self-healing via Path 0 `image-generator` (`send_message` + `ImagePaths:
    [failing_plate]` + Keep Clause) and re-export before falling back to a
    feathered radial veil.

3.  **Side-by-side visual review:** Compare each raw `sN-scene-3840.webp` plate
    against `1440x900`, `1366x768`, `390x844`, and `?reducedMotion=1` captures:
    -   **Cohesive photograph test:** Every `z-mid`/`z-near` layer matches
        `z-scene` perspective, physical scale, and ground contact.
    -   **Unobstructed sightlines & last-line clearance:** No cutout covers a
        hero landmark/face; lowest text/CTA line clears horizons and props.
    -   **Boundary cleanliness:** Zero pre-wipe flashes (`start - 0.001` vs
        `start`), zero mid-screen culling pops, and pixel-aligned `<RelightCanvas>`
        silhouettes with clean `?reducedMotion=1` fallback.

4.  **Clean delivery:** Prune `work/` and temporary `qa-captures/` from the
    production bundle, verify `npm run build` (`dist/`) cleanly, and deliver.

--------------------------------------------------------------------------------

## 6. Things to Avoid

**Architecture, Visual & Motion Pitfalls**

-   **Plain vanilla HTML/CSS/JS fallback:** Never drop down to vanilla
    `index.html` + `styles.css` + `app.js` unless the user explicitly asked for
    vanilla; ship Vite + React 19 + TS + Tailwind v4 (or Next.js App Router).
-   **Flat solid-color bands with boxed rounded-rectangle `<img>` cards:** Keep
    **100% of chapters** inside full-bleed edge-to-edge Nano Banana 3 worlds;
    never break immersion with plain beige/white/dark sections holding boxed
    photo cards.
-   **Flat 1-layer chapters, 2-layer monotony, or fake CSS gradient-veil
    parallax:** Target 3 real planes (`z-scene` + `z-mid` + `z-near`) with
    explicit `%`-zone occupancy so layers never collide.
-   **Cluttered opening covers & isolated unanchored cutouts:** Hide top chrome
    at `p = 0`; bleed foreground cutouts cleanly off `1-2` outer edges.
-   **Same-edge "yo-yo" wipes (`Math.sin(Math.PI * t)`), sharp opacity
    crossfades, fake RGBA fog cutouts, or per-frame React `useState` scroll
    loops:** Use one-way spine-locked `clip-path` wipes and ref-mutated RAF.
-   **Multiple morph sequences, unbounded frame decoding, or keyframe drift
    chaining:** Never place `>= 2` full WebP morph sequences on one page, never
    eager-decode all `476` frames on mount without a bounded `ImageBitmap` LRU
    calling `.close()` on eviction, and never chain `K2->K3->K4` instead of
    branching every keyframe directly from the `K1` master plate.

**Copy & UI Clutter**

-   **Eyebrows/kickers above headlines**, **UI numbering / Roman numerals**
    (`01`, `I`, `Stage 1`), **scroll cues** (`Scroll to explore`), **em/en
    dashes** (`U+2014`/`U+2013`), and **pure `#000000`/`#ffffff` tokens**.
-   **Heavy top navbars, floating pill bars, chapter-jump clutter, or stacked
    link underlines:** Stick to transparent wordmark top-left + `1-2` clean CTA
    buttons top-right after scroll starts.
-   **Overused AI mood clichés** (`"quiet"`, `"quietly"`, `"unhurried"`,
    `"whisper"`, `"honest"`) and **template chrome** (`v1.0`, `BETA`, status
    dots, rotated vertical text, `<br>`-*italic* headline splits, fake `<div>`
    UI mockups, fabricated photo credits).
