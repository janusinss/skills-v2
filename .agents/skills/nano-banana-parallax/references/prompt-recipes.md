# Prompt Recipes, Style Anchors & Quick Troubleshooting

Keep image prompts **short, concrete, and structurally clear** (`2-3` natural
sentences; avoid camera-jargon soup). Complete your Section 1 spatial plan
before prompting so `z-scene`, `z-mid` / `z-near`, and copy share one harmonious
`16:9` frame.

--------------------------------------------------------------------------------

## 1. Style Anchor Examples (Match the Medium to the Subject)

Derive a 1-sentence **Style Anchor** naming medium, surface feel, palette, and
light direction directly from any reference images or moodboards provided by the
user (or invent one freshly from the brief when no references are given). The
items below are **illustrative examples of how to distill a Style Anchor**, not
a preset menu or rigid guideline to follow:

-   **Bright Commercial / Product Studio:** `"crisp natural-daylight commercial
    photograph on pale limestone and linen, vivid citrus and cobalt accents,
    clean sunlit highlights, subtle shadow depth"`
-   **Natural-Light Documentary Film:** `"35mm documentary photograph in soft
    morning light, weathered oak, warm stoneware, cool slate sky, gentle film
    grain"`
-   **Bold Graphic / Screenprint Illustration:** `"mid-century screenprint and
    gouache poster illustration with crisp flat color blocks, burnt vermilion,
    teal, ochre, and subtle textured paper tooth"`
-   **Modernist Architectural:** `"medium-format architectural photograph in
    crisp overcast light, board-formed concrete, brushed aluminum, rain-slick
    paving, cool silver sky"`
-   **Nocturnal Cinema:** `"cinematic night photograph with warm tungsten pools,
    rain-wet asphalt, deep indigo shadow, and glowing amber interior windows"`
-   **Storybook / Tactile Diorama:** `"hand-painted watercolor and layered
    cut-paper diorama lit by warm side raking light, soft paper edges, deep
    storybook shadows"`

--------------------------------------------------------------------------------

## 2. Example Sightline-Aware Prompt Patterns

Treat the patterns below as **illustrative examples** of how to encode spatial
zones, open copy pockets, and clean foreground silhouettes rather than rigid
scripts to copy verbatim - adapt the wording freely to fit the user's subject,
medium, and references.

### Complete `4K` Base Scene (`z-scene` / `z-far`, pass `--background opaque`)

> `Full-frame edge-to-edge 16:9 [Style Anchor] of [complete far-to-midground
> world, placing the primary focal landmark or subject in its planned open
> region]. Keep [planned copy pocket, e.g. upper-left 50% height / open sky /
> clean wall] generously tall, calm, and free of dark treelines, high horizons,
> or busy detail so typography reads cleanly down to its last line, and keep
> [planned foreground anchor corner/margin] softly understated so a separate
> foreground parallax element can frame the view cleanly.`

*(When lifestyle or documentary scenes include people, prompt for natural skin
texture and varied, candid unposed actions rather than overly glossy stock-photo
smiles or repetitive posed gestures - matching photographic finish to the
subject's genre, whether crisp fashion/wedding portraiture or textured 35mm
documentary.)*

### Edge-Anchored Near-Lens Framing (`z-near` RGBA, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the exact lighting, color temperature, and atmospheric haze of the
> reference image: close-up foreground [native near-lens element] anchored
> strictly along the [confirmed outer corner/margin] and bleeding completely off
> those outer edges of the 16:9 frame, leaving the remaining 72-78% of the frame
> completely empty and transparent so the background sightline stays wide open.
> Crisp natural silhouette, dark ambient shadows, no white rim light, isolated
> on a completely transparent background, RGBA PNG.`

### Grounded Mid-Plane Subject (`z-mid` RGBA, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the exact camera elevation angle, real-world physical scale,
> directional light, and palette of the reference image: a close-up foreground
> [native grounded subject] resting believably off the bottom edge in the
> [confirmed open foreground zone] of the 16:9 frame, keeping its top silhouette
> strictly below [e.g. the lower 35% height] so the upper 65% and open sightline
> stay completely empty and transparent. Realistic perspective and contact
> shadows, no white rim light, RGBA PNG.`

### Cover Foreground Silhouette Over Monumental Title (`z-near` / `z-mid` RGBA, pass `--background transparent --ref work/s1_scene_raw.png`)

> `Matching the exact directional light, haze, and color temperature of the
> reference image: a bold foreground [native architectural frame / archway /
> ridge / product monolith / foliage silhouette] anchored off the bottom or
> outer frame edges of the 16:9 canvas, rising cleanly into the lower-center or
> framing margins so a giant display title sandwiched behind it remains clearly
> readable while partially tucked behind the crisp foreground silhouette. Dark
> ambient shadows, no white rim light, isolated on a completely transparent
> background, RGBA PNG.`

### Window / Aperture Interior Shell (`z-near` RGBA over `z-far`, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the palette and lighting of the reference image: a full-frame 16:9
> view of [interior room / greenhouse frame / doorway / soundhole] bleeding off
> the outer frame edges, with the [window panes / central opening] rendered
> completely empty and transparent so a separate distant world shows cleanly
> through the aperture. Crisp edges, dark interior shadows, no white rim light,
> RGBA PNG.`

### One-Way Physical Transition Wipes (`z-wipe` RGBA, pass `--background transparent` and adjacent scene as `--ref`)

-   **Full-Height Vertical Element (Lateral `Right <-> Left` Pass-Through):**
    `Matching the exact lighting and shadow tones of the reference image: a
    close-up, full-height foreground [native vertical column / trunk / bulkhead
    / stone pier] spanning continuously from the very top edge to the very
    bottom edge across the center 30% of the 16:9 frame, with completely empty
    transparent space on both the left 35% and right 35%. Solid opaque center
    spine, dark natural shadows, no white rim light, RGBA PNG.`
-   **Pillar-Free Horizontal Band (Vertical `Bottom <-> Top` Tilt):** `Matching
    the exact lighting and material palette of the reference image: a close-up,
    full-width horizontal [native ledge / counter slab / crossbeam / parapet]
    spanning continuously from the very left edge to the very right edge across
    the middle 30% height of the 16:9 frame, with completely empty transparent
    space above and below it and zero vertical side pillars. Solid opaque
    material across the full width, crisp top and bottom edges, no white rim
    light, RGBA PNG.`
-   **Symmetrical Parting Doors, Shutters, Curtains, or Foliage:** `Matching the
    directional light of the reference image: symmetrical foreground [native
    paired doors / shutters / curtains / dense foliage] anchored strictly along
    the left 25% and right 25% of the 16:9 frame, bleeding cleanly off the outer
    edges and leaving the center 50% completely empty and transparent. Crisp
    edges, no white rim light, RGBA PNG.`

--------------------------------------------------------------------------------

## 2B. Zero-Credit Google Flow (`Nano Banana 3` `2K / High / x2`) Clean-Inpaint & Chroma-Key Recipes

When running **Path 2** (`https://flow.google.com` via AGY `/browser`, `16:9`
or `21:9`, `2K` `2720x1530`, `Thinking: High`, **`x2`**, `0` credits) — primary
for final full-bleed `2K` Retina 2.5D parallax plates, `21:9` panoramas, and
HTTP 503 fallback from Path 0 — **ALWAYS generate `x2` outputs (never `x3`/`x4`
to stay within Flow rate limits)** on EVERY generation and EVERY `+ Add
ingredients` pass, visually inspect both candidates, and download only the best
1 of 2. Generate the full composite scene first (`x2`, pick best 1 of 2), attach
the winning scene via **`+ Add ingredients`** (`2K / High / x2`, pick best 1 of
2), and run the paired prompts below. Never automate Flow's `Tools -> Image
Extract` applet (sandboxed `*.scf.usercontent.goog` iframe; may consume
credits). *(Path 0 built-in `image-generator` emits `1344x756` `.jpg`s and also
uses the `#FF00FF`/`#00FF00` prompts below + `chroma-to-rgba --despill-radius 2`
for brownfield `<= 672px @ 2x` slots and prototypes.)*

### Clean-Inpaint Base Scene (`z-scene`, export via `export-base`)

> `Using the attached reference scene, seamlessly remove ONLY the foreground
> [list exact near-lens / midground elements to extract, e.g. close pine boughs
> on left and right margins] and naturally inpaint the occluded background
> [terrain / sky / architecture] behind them. KEEP CLAUSE: preserve the exact
> camera framing, horizon line, lighting direction, color grading, clouds, and
> every distant landmark pixel-for-pixel outside the removed foreground zones.`

### Edge-Anchored `#FF00FF` Chroma-Key Isolation (`z-near` / `z-mid`, convert via `chroma-to-rgba`)

> `Using the attached reference scene, isolate ONLY the foreground [exact
> element, e.g. close-up pine branches anchored along the bottom-left and
> bottom-right borders] in its exact original screen position, scale, camera
> angle, lighting, and fine edge detail. Replace everything else in the 16:9
> frame with a completely flat, uniform, unlit solid pure magenta (#FF00FF)
> chroma-key backdrop with ZERO gradients, ZERO shadows or cast falloff on the
> magenta backdrop, and ZERO pink rim glow on the subject edges.`

*(Subject color rule: `#FF00FF` magenta is absent from 99% of natural
photography and is the default `--key magenta` target. If the isolated subject
contains pink, magenta, or violet florals/garments, substitute solid pure green
`#00FF00` and pass `--key green`, or pure blue `#0000FF` with `--key blue` when
the subject mixes green foliage and pink accents.)*

### Standalone Full-Height `#FF00FF` Wipe (`z-wipe`, convert via `chroma-to-rgba`)

-   **Vertical Column (`Right <-> Left` lateral wipe):** `Matching the exact
    directional light, palette, and photographic grain of the attached reference
    scene: a close-up, full-height foreground [native vertical column / trunk /
    stone pier] spanning continuously from the very top edge to the very bottom
    edge across the center 32% of the 16:9 frame. Solid opaque center spine with
    crisp natural edges, isolated on a completely flat uniform pure magenta
    (#FF00FF) backdrop across both the left 34% and right 34%, zero shadows or
    gradients on the magenta background.`
-   **Horizontal Band (`Bottom <-> Top` vertical wipe):** `Matching the exact
    lighting and material texture of the attached reference scene: a close-up,
    full-width horizontal [native stone ledge / counter slab / crossbeam]
    spanning continuously from the very left edge to the very right edge across
    the middle 32% height of the 16:9 frame, with zero vertical side pillars.
    Isolated on a completely flat uniform pure magenta (#FF00FF) backdrop above
    and below, zero cast shadows or gradients on the magenta background.`

```bash
# Atomic offline 2-pass VFX chroma-key + 4:2:0 JPEG border-ring despill -> 4K RGBA WebP
node {skill_dir}/scripts/layer_pipeline.mjs chroma-to-rgba \
  --src work/s1_near_magenta.jpg --out assets/layers/s1-near-3840.webp \
  --key magenta --bleed 12,18,22
node {skill_dir}/scripts/layer_pipeline.mjs inspect-alpha \
  --src assets/layers/s1-near-3840.webp
```

--------------------------------------------------------------------------------

## 2C. Explicit `%`-Zone `#FF00FF` Foreground Layers (Zero-Collision Stacking)

Explicitly budget vertical or horizontal frame occupancy (`%` bands) so stacked
`z-mid`, `z-near`, and `z-wipe` plates never collide across `16:9` vertical or
`21:9` horizontal scroll. Use `solid pure magenta (#FF00FF)` for Flow Path 2
(`chroma-to-rgba --key magenta`) or `completely empty and transparent, RGBA PNG`
for Path 1 API (`--background transparent`):

-   **Bottom-Edge Band (`z-mid` / `z-near`, Bottom 30% Only):**
    > `Matching the exact camera elevation, lighting direction, and palette of
    > the attached reference scene: close-up foreground [native stone terrace /
    > wildflowers / dune ridge / counter edge] occupying ONLY the bottom 30% of
    > the frame and bleeding completely off the bottom, left, and right edges.
    > Keep the entire upper 70% of the frame a completely flat, uniform, unlit
    > solid pure magenta (#FF00FF) backdrop (or completely empty and transparent
    > RGBA PNG on Path 1) with zero gradients, zero shadows on the backdrop, and
    > zero floating fragments.`
-   **Lateral Flank Framing (`z-near`, Left or Right 25% Margin Only):**
    > `Matching the exact lighting and color temperature of the attached
    > reference scene: close-up near-lens [native archway pier / cedar boughs /
    > draped linen / architectural reveal] occupying ONLY the [left 25% / right
    > 25%] vertical margin of the frame and bleeding cleanly off the outer edge.
    > Keep the remaining 75% of the frame a completely flat, uniform, unlit
    > solid pure magenta (#FF00FF) backdrop (or transparent RGBA PNG on Path 1)
    > with zero cast shadows or pink rim glow.`
-   **Full-Height Vertical Wipe Column (`z-wipe`, Center 32% Column Only):**
    > `Matching the exact lighting, grain, and shadow tones of the attached
    > reference scene: a close-up, full-height opaque [native monolith / timber
    > column / canyon rock face / tree trunk] spanning continuously from top
    > edge to bottom edge and occupying ONLY the center 32% column of the frame.
    > Keep BOTH the left 34% and right 34% completely flat, uniform, unlit solid
    > pure magenta (#FF00FF) (or transparent RGBA PNG on Path 1) with a solid
    > uninterrupted center spine and crisp silhouette edges.`

--------------------------------------------------------------------------------

## 2D. `21:9` Panoramic Horizontal Parallax Plates

For wide lateral-scrolling stories, set aspect ratio to **`21:9`** in Flow Path 2
(`2K / High / x2`, `0` credits — always `x2`, pick best 1 of 2) or API Path 1
(Path 0 `image-generator` does not support `21:9`) and partition every layer by `%`
height bands so horizon sightlines sweep uninterrupted across the full width:

-   **`21:9` Base Panorama (`z-scene`, opaque):**
    > `Full-frame edge-to-edge ultra-wide 21:9 [Style Anchor] panoramic vista of
    > [continuous left-to-right landscape / canyon lagoon / coastal estate /
    > workshop gallery]. Compose a continuous horizontal sightline across all
    > three thirds with the upper 45% kept calm and uncluttered for height-aware
    > typography, and the lower 25% visually understated so separate foreground
    > parallax planes slide cleanly across it.`
-   **`21:9` Mid-Plane Horizon Strip (`z-mid`, bottom 35% only):**
    > `Matching the exact light, haze, and 21:9 perspective of the attached
    > reference panorama: a continuous horizontal midground [ridge / water edge
    > / low wall / architectural colonnade] occupying ONLY the bottom 35% height
    > across the full 21:9 width, bleeding off the bottom, left, and right
    > edges. Upper 65% flat uniform pure magenta (#FF00FF) backdrop (or
    > transparent RGBA PNG on Path 1), zero gradients or rim spill.`
-   **`21:9` Near-Lens Anchors (`z-near`, outer flanks or bottom 22%):**
    > `Matching the exact light and optical bokeh of the attached 21:9 reference
    > panorama: close-up near-lens [foliage / architectural piers / stone frame]
    > occupying ONLY the bottom 22% (or outer 18% left/right flanks) with the
    > remaining 78%+ completely flat uniform pure magenta (#FF00FF) (or
    > transparent RGBA PNG on Path 1), drifting 2.5x faster than z-scene during
    > horizontal scroll.`

--------------------------------------------------------------------------------

## 2E. Pixel-Aligned Depth & Normal Maps (WebGL2 `<RelightCanvas>`)

Generate both maps directly from an **approved `z-scene` plate** attached via
**Flow `+ Add ingredients` (`2K / High / x2`, `0` credits — always `x2`, inspect both and pick the cleanest 1 of 2)** or **Path 1 API
(`--ref work/sN_scene_raw.png --thinking high --background opaque`)**. Zero 3D
`.glb` models required; export both via `export-base` as WebP alongside the
albedo plate (see [react-webgl-architecture.md](react-webgl-architecture.md) §4).

### 8-Bit Greyscale Depth Map (`sN-depth-3840.webp`)

> `Convert the attached reference photograph into a strictly pixel-aligned
> 8-bit greyscale Z-depth map with IDENTICAL camera framing, focal length, and
> object silhouettes (zero crop, zero shift, zero added or removed geometry).
> Encode distance strictly as smooth linear luminance: pure white (#FFFFFF) for
> the closest near-lens surfaces, neutral mid-greys for midground subjects, and
> pure black (#000000) for the farthest infinity sky and horizon. Render ONLY
> clean flat depth values with ZERO surface textures, ZERO color, ZERO cast
> shadows, and ZERO text or annotations.`

### OpenGL Tangent-Space RGB Normal Map (`sN-normal-3840.webp`)

> `Convert the attached reference photograph into a strictly pixel-aligned
> OpenGL tangent-space RGB normal map with IDENTICAL camera framing and exact
> silhouette registration (zero crop, zero camera shift, zero altered shapes).
> Use standard right-handed OpenGL normal encoding: +X right-facing surfaces in
> red, +Y upward-facing surfaces in green, +Z camera-facing flat planes in
> neutral periwinkle blue (#8080FF), with smooth continuous curvature across
> organic surfaces and crisp plane breaks along architectural edges. Render ONLY
> pure surface-orientation RGB normals with ZERO albedo color, ZERO lighting,
> ZERO shadows, and ZERO text.`

*(Alignment gate: overlay `sN-depth` and `sN-normal` at 50% opacity over
`sN-scene` in a quick preview check before wiring into `<RelightCanvas>`. If any
landmark shifts by more than `2-3px`, re-roll with `Thinking: High` so depth
parallax and directional relighting lock cleanly to every silhouette.)*

--------------------------------------------------------------------------------

## 2F. Locked-Camera Studio Keyframes (`Nano Banana 3`) & First/Last-Frame Morph Videos (`Gemini Omni 1.2 Flash`)

Reserve this pipeline for **at most ONE pinned Hold section per site** where the
hero object itself physically transforms (pours, opens, blooms, cooks, assembles)
while the camera stays rock-steady on a studio tripod. Generate `4` keyframes
(Compact default: `3` clips, `~180-280` desktop frames) or `6` keyframes
(Flagship cinema tier: `5` clips, `~300-476` desktop frames).

### 1. Master Keyframe `K1` (Path 0 `image-generator` `AspectRatio: "16:9"` `1344x756`, Flow `2K / High / x2`, or API `--background opaque`)

**Directional Orientation Rule:** Orient directional parts (spouts, lids, hinges,
levers) toward their `K2` action target from Frame 1 (`K1`) so the object
lifts/tilts smoothly during morphing instead of flipping horizontally
mid-transition.

> `Full-frame 16:9 [Style Anchor] studio tabletop photograph shot from a
> strictly locked-off tripod at [exact front-on / three-quarter 25-degree]
> angle, 50mm lens, zero camera tilt. Place [hero subject in State 1, e.g.
> sealed brass-and-glass espresso brewer / unopened ceramic vessel / folded
> origami lamp, with directional spout/lid/hinge/lever already oriented toward
> its State 2 action target] anchored firmly on [clean matte stone/linen tabletop
> surface] at [dead center / right rule-of-thirds], with a calm, uncluttered
> studio backdrop leaving the [left 42% / upper 40%] clear as a generous open
> text pocket. Fixed studio softbox key light from upper-left, crisp natural
> contact shadow on the tabletop, zero text or logos.`

### 2. Branching Keyframes `K2..KN` (Attach ONLY Master `K1` via Path 0 `ImagePaths: [k1_artifact_path]`, Flow `+ Add ingredients`, or API `--ref work/k1.jpg`)

**Critical Rule — Never chain `K2 -> K3 -> K4`!** Always branch every subsequent
keyframe (`K2`, `K3`, `K4`, ...) directly from master **`K1`** so camera drift
and lighting creep never compound across states:

-   **Path 0 (`image-generator` — fastest zero-browser default):** Keep
    `AspectRatio: "16:9"` (`1344x756` > `1280x720` desktop target), send
    `ImagePaths: [k1_artifact_path]` via `send_message`, cap concurrency to
    **`<= 2` in-flight subagents**, copy artifact `.jpg`s into `work/k1..kN.jpg`,
    and **auto-fallback to Flow `2K` on HTTP 503**.
-   **Path 2 (Flow `2K / High / x2`, `0` credits) / Path 1 (API `--ref`):**
    Inspect both Flow candidates and pick the cleanest 1 of 2 (or pass
    `--ref work/k1.jpg` on API).

> `Using the attached master photograph K1 as an exact locked-camera plate,
> transform ONLY the central [hero subject] into [State N, e.g. State 2: lid
> unlatched and steam beginning to rise / State 3: rich amber espresso pouring
> smoothly into the glass carafe / State 4: settled full carafe with crisp crema
> glow]. STRICT TRIPOD-LOCK KEEP CLAUSE: keep the exact camera position, focal
> length, tabletop horizon line, outer backdrop perimeter, studio key light
> direction, shadow angle, and open text pocket 100% identical pixel-for-pixel
> to K1. Zero camera pan, zero zoom, zero crop, zero lighting shift.`

### 3. Pre-Video Alignment Gate (`morph_sequence.mjs check-alignment`)

Run BEFORE spending any video credits. Measures outer-border `MAD` (`<= 12.0`
default) across the locked tabletop/backdrop perimeter while ignoring the
morphing center subject; exits `1` if any keyframe drifted:

```bash
node {skill_dir}/scripts/morph_sequence.mjs check-alignment \
  --master work/k1.jpg --targets work/k2.jpg work/k3.jpg work/k4.jpg \
  --border-pct 15 --max-mad 12.0
```

*(If any target fails `check-alignment`, re-roll ONLY that keyframe branching
from master `K1` before opening Flow Video.)*

### 4. First/Last-Frame Continuous Morph Video (`Gemini Omni 1.2 Flash`)

In Google Flow (`https://flow.google.com`), switch to **`Video -> Frames to
Video`**, select **`Gemini Omni 1.2 Flash`**, **`720p`**, and **`x1` output
ONLY** (conserves video credits; adjustable clip duration). Run `N - 1` adjacent
pairs: `(Start: K1, End: K2)` -> `work/m1.mp4`, `(Start: K2, End: K3)` ->
`work/m2.mp4`, ..., `(Start: K_{N-1}, End: K_N)` -> `work/m{N-1}.mp4`:

> `Static locked-off studio tripod shot, completely frozen camera with ZERO pan,
> ZERO tilt, ZERO zoom, ZERO dolly, ZERO cut, and ZERO lighting or exposure
> shift. Smoothly and continuously animate ONLY the physical transformation of
> [hero subject] from the start frame into the end frame: [describe exact
> continuous physical motion, e.g. latch turns open, lid lifts smoothly, steady
> amber pour fills the glass carafe with rising steam]. Tabletop surface,
> horizon line, and background backdrop remain completely motionless.`

### 5. Seam-Deduplicated Dual-Tier WebP Extraction (`morph_sequence.mjs extract`)

Extracts desktop (`1280px`, `24fps`) and mobile (`720px`, `16fps`) WebP frames,
drops duplicated boundary frames between adjacent clips (`m1` -> `m2` -> `m3`),
verifies seam continuity `MAD` and byte budget, and emits `manifest.json`:

```bash
node {skill_dir}/scripts/morph_sequence.mjs extract \
  --clips work/m1.mp4 work/m2.mp4 work/m3.mp4 \
  --out public/assets/morph \
  --fps 24 --width 1280 --mobile-width 720 --mobile-fps 16
```

*(Zero-video fallback: if video credits are unavailable, copy the `4-6` aligned
`K1..KN` WebP keyframes into `public/assets/morph/keyframes/` and drive a crisp
zero-video GPU Hold section or `<MorphCanvas>` reduced-motion stepper directly.)*

### 6. Closed-Loop Self-Healing Edit (Path 0 `ImagePaths` on `check-contrast` Failure)

When `layer_pipeline.mjs check-contrast` fails on a busy text pocket (`bg_std >
0.20` or sub-cell contrast below target), pass `ImagePaths: [failing_plate]` to
`image-generator` via `send_message` (auto-fallback to Flow `2K` on HTTP 503)
and re-export via `export-base` before adding a radial veil:

> `Using the attached plate, softly calm ONLY the [failing text pocket, e.g. upper-left 42% sky/wall] into clean, low-detail negative space at the same luminance band for crisp typography.`
> `KEEP CLAUSE: preserve exact camera framing, horizon line, hero subject, directional lighting, and all silhouettes outside that pocket pixel-for-pixel.`
> `Zero crop, zero zoom, zero color-grade shift, zero added props.`

--------------------------------------------------------------------------------

## 3. Quick Troubleshooting

Symptom                                                                                                               | Fix
:-------------------------------------------------------------------------------------------------------------------- | :--
Last line of body or address text hits a dark treeline, horizon, or `z-mid`/`z-near` prop on `16:9` screens           | Verify `1366x768` alongside `1440x900`, scale display type with `min(vw, dvh)`, tuck `z-mid`/`z-near` further outward, or re-roll `z-scene` with a taller calm pocket. Confirm via `layer_pipeline.mjs check-contrast`.
Muted accent text looks fine on quick glance but fails contrast                                                       | Run `check-contrast` (or `qa_capture.mjs`) on every chapter; switch to deep dark ink or crisp light ink rather than same-hue mid-tones over textured photography.
Foreground layer looks pasted on (wrong camera angle, oversized relative to nearby furniture, or floating over water) | Re-generate `z-mid` / `z-near` explicitly matching `z-scene`'s camera elevation and real-world scale, or rescale/tuck it until the composite reads as a single believable photograph.
Foreground cutout crowds a background landmark or face                                                                | Tuck the corner cutout `12-30%+` further outward past its bled edge, nudge `z-scene` within overscan headroom, mirror with `clean-rgba --flip-x` (when light matches), or relocate `z-mid`/`z-near` to an open opposite corner.
Cutout looks like a floating sticker or duplicates a `z-scene` prop                                                   | Bleed `z-mid`/`z-near` off `1-2` outer borders, keep that zone empty in `z-scene`, pass `--background transparent --ref work/sN_scene_raw.png`, and clamp inward travel so cut borders stay offscreen.
Next scene flashes full-screen for a split second right before a wipe starts                                          | Lock incoming scene activation strictly inside the wipe or closed-door window with zero pre-activation padding, warm-decode offscreen `4K` layers after Beat 0 boots, and verify `start - 0.001` / `start` boundary captures in QA.
Double-exposure ghosting during a wipe                                                                                | Keep both plates at `opacity: 1` and lock `incoming.style.clipPath` inside the solid spine/band (`inspect-alpha` verified) or swap behind closed overlapping doors.
Playwright QA times out waiting for `#screenshot-ready`                                                               | Confirm `ParallaxStage.tsx` hides `#stage-loader` immediately on `?screenshot=1`, gates readiness on Beat-0 `img.complete && img.naturalWidth > 0` plus `document.fonts.ready`, and sets `document.body.id = "screenshot-ready"`.
Flow JPEG `4:2:0` cutout shows `1-2%` magenta/green chroma-subsampling tint on fine backlit tips (pine needles, hair) | Re-run `layer_pipeline.mjs chroma-to-rgba` with `--despill-radius 2` (or `3` for heavy JPEG ringing) and `--edge-low 0.04` until `edge_spill <= 0.10%`; switch backdrop to `#00FF00` + `--key green` if the subject itself has pink/magenta tones.
`<RelightCanvas>` shows haloing or shifted lighting edges                                                             | Overlay `sN-depth` / `sN-normal` at 50% over `sN-scene` to verify pixel alignment; re-roll shifted maps with `Thinking: High`, keep `parallaxStrength` between `0.006` and `0.015`, and verify static `<img>` fallback under `?reducedMotion=1`.
Morph Hold section jumps or shifts horizon between keyframes                                                          | Never chain `K2->K3->K4`; re-generate drifted keyframes branching directly from master `K1` with the Tripod-Lock Keep Clause and verify `morph_sequence.mjs check-alignment` exits `0` before generating `Omni 1.2 Flash` clips.
Morph Hold briefly freezes at clip boundaries or stalls mobile Safari RAM                                             | Confirm `morph_sequence.mjs extract` ran with default seam deduplication (`seamDeltas` logged in `manifest.json`), keep MAX 1 `<MorphCanvas>` per site, and keep the bounded `ImageBitmap` LRU (`maxDecoded: 96` mobile / `200` desktop) calling `.close()` on eviction.
