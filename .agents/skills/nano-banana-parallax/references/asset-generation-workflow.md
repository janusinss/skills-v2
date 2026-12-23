# Nano Banana Parallax: 3-Tier Asset Generation Workflow

> Back to [SKILL.md](../SKILL.md) | Canonical router & contrast QA: [engine-router-and-qa.md](engine-router-and-qa.md)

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
        (**always `x2` outputs — never `x3`/`x4` to stay within Flow rate
        limits**; `0` credits) full scenes on `https://flow.google.com` via
        `/browser`, visually inspect both candidates, and pick the best 1 of 2
        (never automate Flow's `Tools -> Image Extract` applet — sandboxed
        `*.scf.usercontent.goog` iframe, may consume credits).
    2.  Attach each winning scene via `+ Add ingredients` (`2K`, `Thinking:
        High`, **`x2` — never `x3`/`x4`**, `0` credits), inspect both outputs,
        and download only the cleanest 1 of 2 using Sections 2B-2D of
        [prompt-recipes.md](prompt-recipes.md): (a) **Clean-Inpaint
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
[prompt-recipes.md](prompt-recipes.md):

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
    [prompt-recipes.md](prompt-recipes.md) to generate:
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
    [prompt-recipes.md](prompt-recipes.md) §2F):
    -   **Step E1 — Tripod-Locked Studio Keyframes (`Path 0 image-generator`
        fastest zero-browser default, or Path 2 Flow `2K / High / x2` / Path 1
        API `--ref`):** Generate `4` keyframes (Compact default) or `6`
        keyframes (Flagship cinema tier), **always branching `K2..KN` directly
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
        [react-webgl-architecture.md](react-webgl-architecture.md)
        §8) inside ONE pinned Hold section driven by the shared `ParallaxStage`
        RAF progress `p` (forward & backward with scroll wheel/touch,
        Anchor-First + Progressive Stride preload, bounded `ImageBitmap` LRU
        cache calling `.close()` on eviction for `< 120 MB` mobile RAM, and
        `prefers-reduced-motion: reduce` interactive keyframe stepper).
        *Zero-video fallback:* the same `4-6` locked-camera keyframes work
        cleanly as a crisp zero-video GPU Hold section if video credits are
        unavailable.
