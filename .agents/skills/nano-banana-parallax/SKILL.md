---
name: nano-banana-parallax
description: "Build React 19 + Tailwind v4 2.5D Nano Banana 3 parallax sites. Use for scroll stories."
license: Apache-2.0
metadata:
  author: Google Gemini
  origin: gemini-original
  version: "2.0.0"
---

# Nano Banana Parallax

> **Engine Router & Contrast QA (SSOT):** See [engine-router-and-qa.md](references/engine-router-and-qa.md) for the canonical 3-tier router (Path 0 `image-generator` / Path 2 Flow `2K` / Path 1 API `4K`), hybrid scope, and `1366x768` contrast QA contract.
>
> **Existing app you want to keep intact?** Use sibling skill
> [nano-banana-assets](../nano-banana-assets/SKILL.md) to audit the design
> system and drop in bespoke Nano Banana 3 images, RGBA cutouts, SVGs, or one
> isolated hero relight slot **without refactoring layout or logic**.

Follow this five-stage workflow to plan, generate, engineer, and verify a
**100% full-bleed `2.5D/3D` scroll-driven storytelling site** using Gemini Nano
Banana 3 RGBA layers, **Modern React 19 + TypeScript + Tailwind CSS v4**, and
Playwright pixel-contrast QA.

-   **Modern Frontend Stack First (Mandatory):** Default to **Vite + React 19 +
    TypeScript + Tailwind CSS v4** (or a **Next.js App Router `'use client'`
    stage island**) with typed scene/layer components (`<ParallaxStage>`,
    `<ParallaxLayer>`, `<WipeTransition>`, `<RelightCanvas>`, optional
    `<MorphCanvas>`, native React `<dialog>` modals). **Never fall back to plain
    vanilla HTML/CSS/JS** (`index.html` + `styles.css` + `app.js`) unless the
    user explicitly asks for vanilla. Copy-ready code lives in
    [react-webgl-architecture.md](references/react-webgl-architecture.md).
-   **100% Full-Bleed NB3 Photographic Worlds on EVERY Chapter (Mandatory):**
    Every chapter (opening cover, every middle story chapter, and closing
    finale) MUST live inside an edge-to-edge `100vw x 100dvh` Nano Banana 3
    environment (`z-scene` + `z-mid`/`z-near` RGBA planes). **Explicitly BAN
    flat solid-color bands with boxed rounded-rectangle `<img>` cards**
    interrupting the world.
-   **3-Engine Hybrid Architecture:** Combine engines intentionally without
    diluting static craft or blowing mobile memory budgets:
    1.  **Rigid 2.5D Multi-Plane Parallax (Default across site):** Static
        `4K`/`2K` transparent RGBA planes (`z-scene` + `z-mid` + `z-near` +
        `z-wipe`) creating **spatial depth-of-field offset** while objects stay
        undeformed (`0`-credit Flow `2K / High / x2` or API Path 1).
    2.  **60fps WebGL2 Relighting (Optional on tactile static scenes):**
        Pixel-aligned depth + normal maps (`<RelightCanvas>`).
    3.  **Locked-Camera Temporal Morph Hold (Optional — MAX 1 signature section
        per site):** ONE pinned transformation beat where the hero object itself
        physically transforms (pours, opens, blooms, cooks, assembles) via
        tripod-locked NB3 keyframes, `Gemini Omni 1.2 Flash` (`720p`, `x1`),
        `morph_sequence.mjs`, and `<MorphCanvas>` (see Stage 3 Step E).

--------------------------------------------------------------------------------

## 1. Plan the Whole Frame Before Generating Anything

Unless specified otherwise, plan **5 to 6 full-bleed chapters**: an opening
cinema cover, at least **3 distinct middle story chapters**, and a closing
finale. Draft a **Shot, Sightline & Continuity Plan** before prompting or
coding:

1.  **Full-Bleed Opening Cover (Giant Z-Sandwiched Title + Zero Top Chrome at `p = 0`):**
    -   **Zero header chrome at `p = 0`:** Keep top controls hidden (`opacity: 0;
        visibility: hidden; pointer-events: none` + `inert`) on arrival. Once
        scroll starts (`p > 0.025`), reveal only a transparent, bar-free corner
        header with generous top padding: **wordmark top-left** and **`1-2`
        primary CTA buttons top-right** (opening native `<dialog>` modals). Skip
        chapter-jump nav links and floating pill bars unless explicitly requested.
    -   **Monumental Z-Sandwiched Cover Title:** Place a giant cover title
        (`clamp(3.5rem, min(11vw, 18dvh), 11rem)`) **inside the shared layer
        stack, sandwiched in Z-order between `z-scene` (behind) and `z-mid` /
        `z-near` (in front)**. Letting a crisp foreground silhouette (archway,
        ridge, monolith, product bottle, foliage) partially overlap the lower or
        outer letters while keeping the title readable creates instant 2.5D
        depth on frame one.

2.  **3 Real Depth Planes Per Scene (`z-scene` + `z-mid` + `z-near`), Explicit `%`-Zones & `21:9` Panorama Option:**
    Target **3 distinct visual image planes** on the cover and most chapters
    (2 planes only for tight macro beats). Choose **`16:9` vertical scroll**
    (default) or **`21:9` panoramic horizontal scroll** for wide sweeping
    narratives, and budget **explicit `%`-zone occupancy** in every foreground
    prompt (e.g. `"occupy ONLY the bottom 30% of the frame, upper 70% solid
    #FF00FF / transparent"`, `"left 25% flank only"`, `"center 32% column"`) so
    stacked planes never collide:
    -   **`z-scene` / `z-far`:** Complete photographic world encoding the open
        hero sightline, calm copy pocket, and understated foreground anchor zones.
    -   **`z-mid`:** Grounded closer subject bled off the bottom/side edge in an
        open counter-balance `%`-zone, drifting faster than `z-scene`.
    -   **`z-near`:** Near-lens framing `0.5-2m` from the camera along `1-2`
        outer borders or an aperture shell, drifting `2x-3x` faster than
        `z-scene` with opposing fine-pointer parallax and optional shallow bokeh.
    -   **Open copy pocket:** Reserve a calm, low-detail area tall enough to
        hold headline + body + **last line of text/CTA** cleanly on both
        `1440x900` (`16:10`) and `1366x768` (`16:9`), with generous margin
        rather than hugging corners by default.

3.  **Mix Within-Scene Depth Mechanisms:**
    -   *Window / aperture split:* Foreground interior, doorway, or canopy
        (`z-near` with transparent opening) over a distant `z-far` world.
    -   *Near-lens edge framing:* Close elements along `1-2` outer `%`-margins.
    -   *Midground subject separation:* Compose `z-scene` without the closest
        grounded object; isolate that subject onto `z-mid` bled off the bottom.

4.  **One-Way Physical Transitions & Optional Optical Focus:** Carry momentum in
    one physical direction between chapters and ensure every moving foreground
    layer clears `100%` of the viewport before culling:
    -   *Zoom forward* through an existing doorway/canopy until it clears.
    -   *Lateral/vertical wipe behind a solid foreground prop* (column, trunk,
        stone pier, ledge): keep both plates at `opacity: 1` and lock incoming
        `clip-path` strictly inside the opaque spine so zero double-exposure
        ghosting occurs.
    -   *Lift an overhead prop* already at the top edge, *part symmetrical
        doors/shutters*, or execute a *pure pan/tilt* across shared sky/water.
    -   *Selective optical focus (`1-3` beats, optional):* Softly rack-focus
        (`filter: blur(...)`) a close foreground or busy background behind a
        reading beat, resetting `el.style.filter = "none"` once blur nears zero.

--------------------------------------------------------------------------------

## 2. Craft Subject-Authentic Identity, Typography & Copy

Design the visual system freshly from first principles for the subject:

-   **Copyright-safe inspiration intake:** Distill user moodboards into a
    1-sentence text **Style Anchor** (medium, surface, palette, light). Pass
    `--ref` only with your own generated scene plates or user-owned assets.
-   **Subject-authentic typography:** Match the font voice to the subject
    (neo-grotesk, condensed poster, slab serif, high-contrast serif, humanist
    sans) and vary chapter alignment (left, right, centered, bottom-third)
    according to each image's calm negative space.
-   **Warm, direct human copy:** Open every beat directly with a natural `4-8`
    word headline + `1-2` concrete sentences explaining why it matters (never
    narrate what is already obvious in the photo).
-   **Natural contrast & closed-loop self-healing first:** Pair high-contrast
    ink with calm negative space (`45-55%` uncluttered frame) and default to
    `text-shadow: none`. When `check-contrast` flags a busy text pocket, first
    self-heal the plate via Path 0 `image-generator` (`send_message` +
    `ImagePaths: [failing_plate]` + Keep Clause) to calm only that region; fall
    back to a generously feathered `::before` `radial-gradient(closest-side,
    ...)` veil only if edits or repositioning are unsuitable (reserve
    `text-shadow` as a rare verified fallback).

--------------------------------------------------------------------------------

## 3. Generate & Check `4K`/`2K` Assets Layer-by-Layer

### 3-Tier Execution Router (AGY Designer Mode)

Route each workload to the matching AGY Nano Banana 3 engine tier:

-   **Path 0 (Built-In AGY `image-generator` subagent — `gemini-nano-banana-3`):**
    -   *Schema & output:* `Prompt`, `ImageName`, `AspectRatio` (`1:1`, `2:3`,
        `3:2`, `3:4`, `4:3`, `9:16`, `16:9` — **no `21:9`**), and **`ImagePaths`**
        (reference/edit input paths). Always writes opaque **`yuvj420p` `.jpg`**
        at **`~1K` (`1344x756` for `16:9`)** into the conversation artifact dir
        (no native PNG/RGBA alpha, no `2K`/`4K` flag, no custom save dir ->
        copy/convert artifact `.jpg` into `public/assets/*.webp` via
        `layer_pipeline.mjs export-base` / `chroma-to-rgba --despill-radius 2`
        + `inspect-alpha` / `ffmpeg`).
    -   *Best-fit workloads:* (a) `<MorphCanvas>` `K1..KN` locked-camera
        keyframes (`1344x756` > `1280x720`; `send_message` + `ImagePaths:
        [k1_path]` + Keep Clause), (b) brownfield `nano-banana-assets` slots
        (`<= 672px @ 2x` + screenshot-grounded `ImagePaths` edits), (c) Recipe
        #59 Scene Switcher mood/lighting variants, (d) closed-loop
        `check-contrast` self-healing edits, and (e) rapid composition
        prototyping.
    -   *Hard guardrails:* Cap concurrency to **`<= 2` in-flight `image-generator`
        subagents** (burst fan-out hits HTTP 503 `UNAVAILABLE`); never request
        transparent PNG (use `#FF00FF` / `#00FF00` -> `chroma-to-rgba
        --despill-radius 2` + `inspect-alpha`); **auto-fallback to Path 2 (Flow
        `2K`) or Path 1 (API `4K`) on HTTP 503**.
-   **Path 2 (Google Flow `/browser` `https://flow.google.com` — `🍌 Nano Banana
    3` `2K / High / x2`, `0` credits + `Gemini Omni 1.2 Flash` `720p` `x1`):**
    Primary for **final full-bleed `2K` (`2720x1530`) Retina 2.5D parallax
    plates** (`1440x900 @ 2x` + `1.18x` overscan needs `2K`), **`21:9`
    panoramas**, **`Gemini Omni 1.2 Flash` `Frames to Video` morph clips**, and
    **HTTP 503 fallback** from Path 0.
    1.  Generate `16:9` (`2720x1530`) or `21:9` `2K / Thinking: High / x2`
        (**ALWAYS `x2` outputs — never `x3`/`x4` to stay within Flow rate
        limits**; `0` credits) full scenes on `https://flow.google.com` via
        `/browser`, visually inspect both candidates, and pick the best 1 of 2
        (never automate Flow's `Tools -> Image Extract` applet — sandboxed
        `*.scf.usercontent.goog` iframe, may consume credits).
    2.  Attach each winning scene via `+ Add ingredients` (`2K`, `Thinking:
        High`, **`x2` — never `x3`/`x4`**, `0` credits), inspect both outputs,
        and download only the cleanest 1 of 2 using Sections 2B-2D of
        [prompt-recipes.md](references/prompt-recipes.md): (a) **Clean-Inpaint
        `z-scene`** (`export-base`), and (b) **Explicit `%`-zone `#FF00FF`
        Chroma-Key `z-near`/`z-mid`/`z-wipe`** (use `#00FF00` + `--key green`
        for pink/magenta subjects).
    3.  Convert every cutout offline (zero API key; 2-pass 4:2:0 VFX despill +
        `clean-rgba`, enforcing `edge_spill <= 0.10%`) and verify via
        `inspect-alpha` (`0` floating islands; solid wipe spine `>= 30%`):

        ```bash
        node {skill_dir}/scripts/layer_pipeline.mjs chroma-to-rgba \
          --src work/s1_near_magenta.jpg --out assets/layers/s1-near-3840.webp \
          --key magenta --despill-radius 2 --bleed 12,18,22
        ```
-   **Path 1 (Gemini API — `GEMINI_API_KEY` + `layer_pipeline.mjs generate`):**
    Native **`4K` (`3840x2160`) lossless RGBA PNG cutouts** (`--background
    transparent --thinking high`), native editable `<svg>`, `21:9` plates, or
    headless batch runs. Export `GEMINI_API_KEY` (or `GOOGLE_API_KEY`; optional
    `GEMINI_IMAGE_MODEL`) in the user environment or pass
    `node --env-file=.env` — never commit keys or ship runtime API calls.

*(Windows PowerShell 5.1: prefer `--boxes <json>` or single-quoted `--region '...'`
because `|` is the PowerShell pipe operator.)*

Install pipeline & Playwright QA dependencies once:

```bash
cd {skill_dir}/scripts && npm install && npx playwright install chromium
```

Prefer sequential `4K` API calls (at most `2` concurrent) and follow
[prompt-recipes.md](references/prompt-recipes.md):

1.  **Step A — Generate `z-scene` with spatial zones explicit (`--background opaque`):**

    ```bash
    node {skill_dir}/scripts/layer_pipeline.mjs generate --background opaque \
      --prompt "<Full-bleed 16:9 or 21:9 scene encoding hero sightline + tall calm copy pocket + understated foreground anchor zones>" \
      --out work/s1_scene_raw.png
    node {skill_dir}/scripts/layer_pipeline.mjs export-base \
      --src work/s1_scene_raw.png --out public/assets/layers/s1-scene-3840.webp
    ```

2.  **Step B — Inspect `z-scene` visually BEFORE prompting foregrounds:**
    Verify (a) unobstructed hero sightline and open `z-mid`/`z-near` `%`-zones,
    and (b) **last-line vertical clearance** on `1366x768` (nav + headline +
    body/CTA typically span `10%`-`62%` height). Re-roll now if a treeline or
    horizon crosses that band.

3.  **Step C — Generate `z-mid`, `z-near`, and `z-wipe` with explicit `%`-zones:**
    Pass `--background transparent --ref work/sN_scene_raw.png` on Path 1 (or
    `+ Add ingredients` + `#FF00FF` `%`-zone prompts on Path 2). Match
    `z-scene`'s exact camera elevation, real-world physical scale, and surface
    contact; run `clean-rgba` (or `chroma-to-rgba`) + `inspect-alpha`:

    ```bash
    node {skill_dir}/scripts/layer_pipeline.mjs generate --background transparent \
      --prompt "<Grounded z-mid subject occupying ONLY bottom 30% in open counter-balance zone>" \
      --ref work/s1_scene_raw.png --out work/s1_mid_raw.png
    node {skill_dir}/scripts/layer_pipeline.mjs clean-rgba --src work/s1_mid_raw.png \
      --bleed 12,16,14 --out public/assets/layers/s1-mid-3840.webp
    node {skill_dir}/scripts/layer_pipeline.mjs inspect-alpha \
      --src public/assets/layers/s1-mid-3840.webp
    ```

    *(Use `clean-rgba --flip-x` only when directional light matches; pass
    `--split-left` / `--split-right` for symmetrical parting doors/shutters.)*

4.  **Step D (Optional) — Pixel-Aligned Depth & Normal Maps for 60fps WebGL2 Relighting:**
    For tactile materials (stone, metal, glass, horology, foliage, canyons),
    attach the approved `z-scene` plate via Path 1 `--ref --thinking high` or
    `0`-credit Flow Path 2 `+ Add ingredients` (`2K / High / x2` — always `x2`,
    inspect both and pick the cleanest 1 of 2) using Section 2E of
    [prompt-recipes.md](references/prompt-recipes.md) to generate:
    -   **8-bit greyscale depth map** (`sN-depth-3840.webp`, `near = white
        #FFFFFF`, `far = black #000000`), and
    -   **OpenGL tangent-space RGB normal map** (`sN-normal-3840.webp`,
        `+X red, +Y green, +Z blue #8080FF`).
    Feed albedo + depth + normal into `<RelightCanvas>` for live cursor/scroll
    directional lighting and depth-guided 3D micro-parallax with **zero `.glb`
    models** and automatic static `<img>` fallback under
    `prefers-reduced-motion: reduce` or missing WebGL2.

5.  **Step E (Optional — MAX 1 Signature Section Per Site) — Locked-Camera Temporal Morph Hold:**
    Use ONLY for ONE pinned transformation beat where the hero object itself
    physically transforms (pours, opens, blooms, cooks, assembles); keep all
    other chapters on Rigid 2.5D Multi-Plane Parallax (recipes in
    [prompt-recipes.md](references/prompt-recipes.md) §2F):
    -   **Step E1 — Tripod-Locked Studio Keyframes (`Path 0 image-generator`
        fastest zero-browser default, or Path 2 Flow `2K / High / x2` / Path 1
        API `--ref`):** Generate `4` keyframes (Compact default) or `6`
        keyframes (Flagship cinema tier), **ALWAYS branching `K2..KN` directly
        from master `K1`** (never chain `K2->K3->K4`!). On Path 0, generate `K1`
        at `AspectRatio: "16:9"` (`1344x756` > `1280x720` desktop target), then
        branch `K2..KN` via `send_message` + `ImagePaths: [k1_path]` + Keep
        Clause (`<= 2` concurrent; auto-fallback to Flow `2K` on HTTP 503) and
        copy artifact `.jpg`s into `work/k1..kN.jpg`. Verify zero camera drift
        (`MAD <= 12.0`) BEFORE generating video:

        ```bash
        node {skill_dir}/scripts/morph_sequence.mjs check-alignment \
          --master work/k1.jpg --targets work/k2.jpg work/k3.jpg work/k4.jpg
        ```

    -   **Step E2 — First/Last-Frame Continuous Morph Videos (`Gemini Omni 1.2
        Flash`):** Pair adjacent keyframes `(K1->K2)`, `(K2->K3)`, ...,
        `(K_{N-1}->K_N)` in Google Flow `Video -> Frames to Video` (`Gemini Omni
        1.2 Flash`, `720p`, **`x1` output** only to conserve video credits,
        adjustable duration) to produce `N - 1` (`3-5`) continuous morphing
        clips.
    -   **Step E3 — Seam-Deduplicated WebP Extraction (`morph_sequence.mjs
        extract`):** Extract dual-tier desktop/mobile WebP frames (`~180-476`
        desktop, `~100-240` mobile), drop duplicated boundary frames, and emit
        `manifest.json`:

        ```bash
        node {skill_dir}/scripts/morph_sequence.mjs extract \
          --clips work/m1.mp4 work/m2.mp4 work/m3.mp4 --out public/assets/morph \
          --fps 24 --width 1280 --mobile-width 720 --mobile-fps 16
        ```

    -   **Step E4 — Bidirectional Scroll-Scrubbed `<MorphCanvas>`:** Mount
        `<MorphCanvas>` (see
        [react-webgl-architecture.md](references/react-webgl-architecture.md)
        §8) inside ONE pinned Hold section driven by the shared `ParallaxStage`
        RAF progress `p` (forward & backward with scroll wheel/touch,
        Anchor-First + Progressive Stride preload, bounded `ImageBitmap` LRU
        cache calling `.close()` on eviction for `< 120 MB` mobile RAM, and
        `prefers-reduced-motion: reduce` interactive keyframe stepper).
        *Zero-video fallback:* the same `4-6` locked-camera keyframes work
        cleanly as a crisp zero-video GPU Hold section if video credits are
        unavailable.

--------------------------------------------------------------------------------

## 4. Engineer the Modern React 19 Stage & WebGL2 Layer

Implement using the typed **Vite + React 19 + TypeScript + Tailwind CSS v4**
architecture in [react-webgl-architecture.md](references/react-webgl-architecture.md)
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
