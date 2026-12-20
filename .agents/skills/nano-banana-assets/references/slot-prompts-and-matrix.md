# Nano Banana Assets — Slot Classification Matrix & Prompt Recipes

Use this reference alongside [SKILL.md](../SKILL.md) to classify visual slots
inside an existing design system and craft palette-locked Nano Banana 3 prompts
for each mode without refactoring layout or architecture.

---

## 1. KEEP vs UPGRADE Classification Matrix

| Existing Surface / Pattern | Default Decision | Recommended Mode | Budget & Notes |
| --- | --- | --- | --- |
| `16-24px` UI icons (`lucide`, `heroicons`, arrows, chevrons, close buttons) | **`KEEP`** | None | Never replace crisp UI chrome with AI art. |
| Real user/client product photography, verified team portraits, real screenshots | **`KEEP`** | None | Authentic photography beats synthetic replacements. |
| Data visualizations, KPI tables, form inputs, semantic buttons | **`KEEP`** | None | Functional UI stays pure DOM/charting code. |
| Hero visual box with Unsplash stock photo, empty placeholder, or CSS gradient orb | **`UPGRADE`** (`P0`) | **Mode A** (Cutout), **Mode B** (Sightline Plate), or **Mode D** (Isolated Relight) | `<= 450 KB` WebP (`2x` DPR); lock text pocket to existing DOM coordinates. |
| Feature card headers / bento slots using generic stock or blurry gradient tiles | **`UPGRADE`** (`P1`) | **Mode A** (Cutout) or **Mode B** (Plate) | `<= 250 KB` WebP each; enforce shared Style Anchor across the whole grid. |
| Auth / Onboarding / Waitlist split side panel (`bg-gradient-to-br` filler) | **`UPGRADE`** (`P1`) | **Mode B** (Contextual Plate / Texture) | `<= 350 KB` WebP; keep calm pocket for testimonial/quote text. |
| Empty states (`No projects yet`), 404 pages, onboarding callouts | **`UPGRADE`** (`P1`) | **Mode C** (Layered SVG / Spot Illustration) | `<= 25 KB` SVG or `<= 150 KB` transparent WebP; exact `:root` HEX palette. |
| Clumsy hand-coded inline `<svg>` blobs (`>= 80px`), generic unDraw clipart | **`UPGRADE`** (`P1`) | **Mode C** (Layered SVG / Spot Art) | Match existing border radius & stroke weight DNA. |
| Custom brand emblem, 3D-like tactile feature badge, physical artifact | **`UPGRADE`** (`P1`) | **Mode A** (Transparent RGBA Cutout) | `<= 180 KB` WebP; surface-neutral lighting for light/dark themes. |
| Subtle section surface grain / architectural paper / stone texture | **`UPGRADE`** (`P2`) | **Mode B** (Low-Contrast Seamless Texture) | `<= 180 KB` WebP; `bg_std <= 0.08` so overlaid typography never loses contrast. |

---

## 2. Building the Design-System Style Anchor

Extract these 5 fields from `audit_slots.mjs` (`DESIGN.md` + `:root` tokens) and
combine them into ONE fixed 1-sentence anchor reused on EVERY slot prompt:

1. **Palette:** Exact primary background HEX, primary ink HEX, and 1-2 brand
   accent HEX values.
2. **Surface Mode:** Light editorial (`#F8F6F2`), dark obsidian (`#0B0E11`), or
   dual-theme surface-neutral studio.
3. **Material / Medium:** Tactile editorial photography, studio architectural
   hardware, matte stoneware/ceramic, fine editorial ink-and-wash illustration,
   or precision technical isometric diagram.
4. **Lighting Direction:** One fixed key-light angle (e.g. *soft upper-left
   north-window daylight*, *warm top-right tungsten rim*) + shadow softness.
5. **Avoid List:** *Zero stock gloss, zero neon purple/cyan AI gradients, zero
   watermarks, zero baked-in UI chrome or random gibberish text.*

**Example Style Anchor:**
> `Studio editorial tabletop photography in warm parchment (#F6F2EA), deep ink (#181614), and burnished terracotta (#C4633B), lit by soft upper-left north-window daylight with subtle matte paper texture and gentle grounded shadows, zero stock gloss, zero neon gradients, zero text.`

---

## 3. Copy-Ready Nano Banana 3 Prompt Templates (All 4 Modes)

Always prepend the project's locked **Style Anchor** and route through
Antigravity's **3-Tier Engine Router**:

- **Path 0 (Primary Default — Built-In AGY `image-generator` subagent, `gemini-nano-banana-3`):**
  Zero-browser default for brownfield slots `<= 672px @ 2x` and rapid iteration.
  Supports `Prompt`, `ImageName`, `AspectRatio` (`1:1`, `2:3`, `3:2`, `3:4`,
  `4:3`, `9:16`, `16:9` — no `21:9`), and `ImagePaths`. Always saves opaque
  **`yuvj420p` `.jpg`** (`~1K`, e.g., `1344x756` for `16:9`) into the
  conversation artifact directory (no native RGBA/PNG, no `2K`/`4K` flag, no
  custom save dir). Cap concurrent calls at **`<= 2`** (bursts hit HTTP 503
  `UNAVAILABLE`).
- **Path 2 (Google Flow `/browser` `https://flow.google.com`, `🍌 Nano Banana 3`):**
  Use for full-width `2K` Retina hero banners (`> 1344px`), `21:9` banners, or
  automatic fallback when Path 0 hits HTTP 503. Keep settings locked to
  **`2K / Thinking: High / x2` (`0` credits — cap at `x2`, never `x3`/`x4`)**,
  inspect both outputs, download only the best `1` of `2`, and never automate
  `Tools -> Image Extract` iframes.
- **Path 1 (`GEMINI_API_KEY` + `layer_pipeline.mjs generate`):**
  Native `4K` lossless RGBA PNG cutouts (`--background transparent --thinking high`)
  and native layered editable `<svg>` exports.

### Mode A — Surface-Matched Transparent RGBA Cutout (`#FF00FF` Path 0 / Flow, or Native RGBA API)

Use when replacing a floating hero object, tactile product/feature centerpiece,
or editorial spot cutout inside an existing container.

> `[STYLE ANCHOR] Isolated studio hero object ONLY: [exact subject, material,
> angle, and subtle grounded contact detail], framed cleanly inside a [1:1 /
> 4:3 / 16:9] canvas with 12% breathing margin on all four edges so nothing is
> clipped. Light the subject softly so its silhouette reads cleanly on a
> [light #F6F2EA / dark #0E1116 / dual light-and-dark] web surface.
> [PATH 0 AGY / PATH 2 FLOW:] Place the subject on a completely flat, uniform,
> unlit solid pure magenta (#FF00FF) chromakey backdrop with ZERO gradients,
> ZERO cast shadows onto the magenta, ZERO pink rim bounce, and crisp silhouette
> edges.
> [PATH 1 API:] Completely empty and transparent RGBA PNG background with zero
> backdrop color or white fringe.`

*(Both Path 0 `image-generator` and Path 2 Flow emit opaque `yuvj420p` `.jpg`—
never ask Path 0 for transparent PNG. If the subject itself contains pink,
magenta, or violet tones, replace `#FF00FF` with solid pure green `#00FF00` and
run `chroma-to-rgba --key green`.)*

```bash
# Offline 2-pass VFX chroma-to-rgba + alpha audit (Path 0 artifact .jpg or Path 2 Flow .jpg)
node ../nano-banana-parallax/scripts/layer_pipeline.mjs chroma-to-rgba \
  --src "<artifact_dir>/<slot>_magenta.jpg" --out public/assets/nb3/<slot>.webp \
  --key magenta --despill-radius 2 --max-spill-pct 0.10 --bleed <surface_R,G,B>
node ../nano-banana-parallax/scripts/layer_pipeline.mjs inspect-alpha \
  --src public/assets/nb3/<slot>.webp
```

### Mode B — Sightline-Locked Backdrop Plate / Banner / Card Cover

Use when replacing a hero background, auth side panel, or card photo where
**existing DOM text** overlays the image. Substitute the exact measured text
pocket from `audit_slots.mjs` (`left 48%`, `upper 42%`, `bottom 35%`, etc.):

> `[STYLE ANCHOR] Full-bleed edge-to-edge [16:9 / 4:3 / 3:4 / 21:9*] editorial
> scene depicting [concrete domain subject & setting]. Composition lock: keep
> the [left 48% / upper 45% / center-left band] calm, low-contrast, and visually
> uncluttered in [calm background surface tone matching existing text contrast:
> e.g. deep shadowed slate #10151B for light ink, or pale sunlit plaster #F4EFE6
> for dark ink] so existing UI typography reads effortlessly at >= 7:1 contrast;
> anchor all rich focal detail, specular highlights, and primary subject mass
> strictly in the [right 50% / lower-right quadrant]. Zero baked text, zero
> borders, zero rounded frames, zero UI widgets.`

*(`21:9` and full-width Retina hero banners `> 1344px` route to Path 2 Flow `2K`
or Path 1 API `4K`; slots `<= 672px @ 2x` run on Path 0 `image-generator` and
convert the returned artifact `.jpg` to `2x`-sized WebP in
`public/assets/nb3/<slot>.webp` via `layer_pipeline.mjs export-base` or
`ffmpeg`.)*

### Mode C — Palette-Tokenized Layered SVG / Spot Illustration / Empty State

- **Path 1 (`GEMINI_API_KEY` native layered SVG / vector illustration):**
  > `[STYLE ANCHOR] Clean architectural editorial spot illustration / layered
  > vector graphic for an app [empty state / onboarding step / 404 / feature
  > card] depicting [concrete metaphor, e.g. an open archival drafting folder
  > with brass compass]. Restrict palette strictly to exact HEX values
  > [bg HEX], [ink HEX], [accent HEX], and [muted neutral HEX] with uniform
  > [1.5px / 2px] line weight and crisp geometric curves matching [radius DNA].
  > No text labels unless explicitly quoted; clean grouped semantic paths ready
  > for inline SVG embedding.`
- **Path 0 AGY / Path 2 Flow (`#FF00FF` -> Transparent Spot Art WebP):**
  > `[STYLE ANCHOR] Crisp minimalist editorial spot illustration depicting
  > [concrete metaphor], drawn strictly in [ink HEX], [accent HEX], and [muted
  > tone HEX] with clean uniform linework and flat editorial shading, centered
  > with 15% breathing margin inside a [1:1 / 4:3] frame.
  > [PATH 0 AGY / PATH 2 FLOW:] Completely flat, uniform, unlit solid pure
  > magenta (#FF00FF) backdrop with ZERO shadows, ZERO paper box border, and
  > ZERO text.` -> run `chroma-to-rgba --key magenta --despill-radius 2`.

### Mode D — Isolated Single-Slot Hero Micro-Depth / WebGL2 Relighting

Use ONLY when an existing hero media container (e.g. a product showcase box or
editorial hero banner) can receive a drop-in `<RelightCanvas>` **without
changing any surrounding layout or grid**:

1. Generate the slot's hero albedo plate via Mode B (Path 0 `image-generator`
   for `<= 672px @ 2x` slots, or Path 2 Flow `2K / High / x2` picking best `1`
   of `2` for full-width Retina heroes `> 1344px`).
2. Feed that approved hero plate back via Path 0 `send_message` + `ImagePaths`
   (or Path 2 Flow `+ Add ingredients`, `2K / High / x2`, `0` credits) and run
   the exact pixel-aligned **8-Bit Greyscale Depth Map** + **OpenGL
   Tangent-Space RGB Normal Map** prompts from Section 2E of
   [../../nano-banana-parallax/references/prompt-recipes.md](../../nano-banana-parallax/references/prompt-recipes.md).
3. Drop `<RelightCanvas>` strictly inside the existing hero media container
   (`position: relative; overflow: hidden`), keeping its static `<img>` fallback
   active for `prefers-reduced-motion: reduce` and non-WebGL browsers.

---

## 4. Screenshot-Grounded & Self-Healing Edit Patterns (Path 0 `ImagePaths`)

Use built-in `image-generator` with `ImagePaths` (and multi-turn `send_message`)
to ground brownfield assets in real rendered pixels and fix failures without
throwing away approved compositions:

1. **Screenshot-Grounded Drop-In (`ImagePaths: [playwright_screenshot.png]`):**
   Capture the live existing screen via `playwright-skill` and pass that
   screenshot in `ImagePaths`. Instruct `image-generator`:
   > `[STYLE ANCHOR] Match the exact surface warmth, ambient shadow softness,
   > and visual density shown in the attached live app screenshot. Generate ONLY
   > the isolated [slot subject / backdrop plate] for the [target card / hero
   > panel]—do NOT copy any UI text, navbars, buttons, or borders from the
   > screenshot.`
2. **Closed-Loop `check-contrast` Pocket Self-Healing (`send_message` + `ImagePaths: [failing_plate.jpg]`):**
   When `layer_pipeline.mjs check-contrast` reports a failing text box (`ratio`
   too low or `bg_std > 0.20`), reply to the `image-generator` subagent via
   `send_message` passing the failing plate in `ImagePaths` with an explicit
   **Keep Clause** before resorting to a CSS scrim:
   > `KEEP CLAUSE: Preserve the exact camera angle, focal subject silhouette,
   > material finish, lighting direction, and palette from the attached plate.
   > Surgical edit ONLY: calm and smooth the [failing pocket coordinates, e.g.
   > left 45% upper band] into a quiet, low-variance [calm surface tone #HEX]
   > gradient with zero bright highlights or sharp texture edges so overlaid
   > [light/dark] typography clears >= 4.5:1 WCAG contrast and bg_std <= 0.15.`
3. **Recipe #59 Switcher / Theme-Pair Variants (`send_message` + `ImagePaths: [master_plate.jpg]`):**
   Pass the approved master plate in `ImagePaths` to produce pixel-aligned
   light/dark counterparts or multi-state switcher variants while locking
   camera geometry and focal placement.

---

## 5. Light / Dark Mode Asset Pairing Rules

| Theme Setup | Recommended Strategy |
| --- | --- |
| Single light OR single dark app | Match `--bleed R,G,B` and lighting tint directly to the active surface HEX. |
| Dual light + dark app (Mode A cutout) | Use neutral studio rim lighting with soft neutral contact tone; avoid baking bright white or deep black background reflections into cutout edges. |
| Dual light + dark app (Mode B backdrop / texture) | Generate a paired light-mode plate and dark-mode plate (or use dark-friendly moody photography inside an isolated dark media frame) switched via CSS `.dark` / `<picture media="(prefers-color-scheme: dark)">`. |
| Dual light + dark app (Mode C inline SVG) | Bind strokes/fills to `currentColor` and existing `:root` CSS variables (`var(--accent)`, `var(--muted)`) so the SVG adapts automatically with zero duplicate files. |
