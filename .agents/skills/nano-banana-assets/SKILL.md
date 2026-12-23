---
name: nano-banana-assets
description: "Slot Nano Banana 3 images, RGBA cutouts, and SVGs into apps. Use for brownfield upgrades."
license: MIT
metadata:
  author: local-original
  version: "1.0.0"
---

# Nano Banana Assets (Zero-Refactor Visual Upgrade)

> **Engine Router & Contrast QA (SSOT):** See [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md) for the canonical 3-tier router (Path 0 / Path 2 Flow `2K` / Path 1 API `4K`), hybrid scope, and `1366x768` contrast QA contract.

Upgrade visual craft in an **existing** app or design system with **Gemini Nano Banana 3** without rewriting layout, routing, tokens, or logic.

| `nano-banana-assets` (this skill) | `nano-banana-parallax` |
| --- | --- |
| Existing app/SaaS/storefront/docs keeping its design system intact. | Greenfield or full-rebuild 2.5D/3D cinema scroll story. |
| Drop-in images, RGBA cutouts, SVGs, textures, or **1** hero relight slot. | Full-bleed `100vw x 100dvh` multi-plane parallax chapters. |

## 1. Zero-Refactor Contract (Hard Invariants)

1. **Keep Architecture:** Leave grids, layout, routing, state/logic, fonts, spacing, and token names untouched.
2. **Visual-Only Diff:** Save assets under `public/assets/nb3/` (or existing static dir); edit only approved visual slots (`<img>`, `<picture>`, inline `<svg>`, or one `<RelightCanvas>`).
3. **Zero Shift or Regression:** Set explicit `width`/`height` (`CLS <= 0.01`), `0` overflow at `320/375/768/1280/1440px`, light/dark legibility, semantic `alt` (`alt=""` for decoration), and `prefers-reduced-motion: reduce`.
4. **Approval Gate:** Present the Stage 1 **Slot Upgrade Manifest** before generating (protects `image-generator` and Flow rate limits) unless `--auto` is requested.

## 2. Stage 1: Audit Design System & Classify Slots

Audit `DESIGN.md`, `:root`/`@theme`/`.dark` tokens, `src/`, `public/`, and optional live DOM geometry:

```bash
# Static audit (zero deps, <300 ms)
node {skill_dir}/scripts/audit_slots.mjs --root . --out scratch/nb3-slot-audit.json
# Optional live DOM enrichment (px, aspect ratio, bg contrast, text overlap)
node {skill_dir}/scripts/audit_slots.mjs --root . --url http://localhost:3000 --out scratch/nb3-slot-audit.json
```

Classify each slot using [slot-prompts-and-matrix.md](references/slot-prompts-and-matrix.md):
- **`KEEP`:** Crisp `16-24px` UI icons (`lucide`, `heroicons`, `tabler`), real photos, charts, tables, controls.
- **`UPGRADE` Mode A (RGBA Cutout):** Floating product/hardware centerpiece, tactile emblem, or prop replacing placeholders.
- **`UPGRADE` Mode B (Plate / Texture):** Hero backdrop, banner, auth panel, card header, or surface texture replacing muddy gradients/stock clichés. Reserve calm negative space behind overlaid text.
- **`UPGRADE` Mode C (Layered SVG / Spot Art):** Empty states, 404s, onboarding, brand marks, or diagrams replacing clumsy `<svg>` blobs (`>= 80px`) or clipart.
- **`UPGRADE` Mode D (1 Isolated Hero Relight):** Inside **one** hero container only (zero surrounding layout changes) using `<RelightCanvas>` (albedo + depth + normal maps) or 2-layer micro-parallax with `<img>` reduced-motion fallback.

**Approval Manifest (pause unless `--auto`):** Output `<= 5` top-priority slots as `Slot ID | File & Component | Current Issue | Mode (A/B/C/D) | Aspect & DPR | Est. Calls (Path 0 / Flow x2)`. Capture `playwright-skill` screen shots when running locally so Stage 3 can ground `ImagePaths`.

## 3. Stage 2: Lock One Unified Style Anchor

Distill the design system into a single reusable 1-sentence **Style Anchor** prepended to every prompt:

> `[Visual Medium & Finish] rendered in [Primary Surface HEX], [Ink HEX], and [Accent HEX], lit by [consistent directional light & shadow weight], matching [brand material/stroke personality], zero stock gloss, zero neon AI gradients.`

For dual light/dark themes: prefer surface-neutral Mode A cutouts with soft AO, `<picture>` theme pairs for Mode B plates, and `:root` vars (`currentColor` / `var(--accent)`) for Mode C SVGs.

## 4. Stage 3: Generate & Process (3-Tier AGY Engine Router)

Reuse `../nano-banana-parallax/scripts/layer_pipeline.mjs` (zero duplicate scripts) in **Path 0 -> Path 2 -> Path 1** order:

- **Path 0: Built-In AGY `image-generator` (`gemini-nano-banana-3`, default for `<= 672px @ 2x` slots):**
  - **Params:** `Prompt`, `ImageName`, `AspectRatio` (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `9:16`, `16:9`; no `21:9`), and `ImagePaths` (pass live `playwright-skill` screenshots, or a master plate via `send_message` + `ImagePaths` for Recipe #59 variants, depth/normal maps, and contrast self-healing).
  - **Hard Limits:** Always writes opaque **`yuvj420p` `.jpg`** (`~1K`, e.g., `1344x756` for `16:9`) to the conversation artifact dir; no native RGBA/PNG, no `2K`/`4K`, no custom save dir.
  - **Concurrency:** Cap at **`<= 2`** concurrent subagents (HTTP 503 `UNAVAILABLE` above). Fall back to **Path 2 (Flow)** on 503, `> 1344px` Retina heroes, or `21:9`.
  - **Mode A/C Cutouts:** Prompt on flat unlit `#FF00FF` (or `#00FF00` `--key green` if subject has pink/magenta/violet), then despill offline:
    ```bash
    node ../nano-banana-parallax/scripts/layer_pipeline.mjs chroma-to-rgba \
      --src "<artifact_dir>/<slot>_magenta.jpg" --out public/assets/nb3/<slot>.webp \
      --key magenta --despill-radius 2 --max-spill-pct 0.10 --bleed <R,G,B>
    node ../nano-banana-parallax/scripts/layer_pipeline.mjs inspect-alpha --src public/assets/nb3/<slot>.webp
    ```
  - **Mode B Plates:** Convert to `public/assets/nb3/<slot>.webp` at `2x` rendered width (`export-base` or `ffmpeg`): `<= 250 KB` card/spot, `<= 450 KB` hero banner.
  - **Mode D Relight:** Pass approved hero via `send_message` + `ImagePaths` (Path 0) or Flow `+ Add ingredients` (Path 2, `> 1344px`) using Section 2E of [prompt-recipes.md](../nano-banana-parallax/references/prompt-recipes.md) for greyscale depth + OpenGL tangent-space normals, mounted in `<RelightCanvas>` ([react-webgl-architecture.md](../nano-banana-parallax/references/react-webgl-architecture.md)).

- **Path 2: Google Flow (`/browser` `https://flow.google.com`, `2K / High / x2`, `0` credits):**
  For `> 1344px` Retina heroes, `21:9` banners, or Path 0 HTTP 503 fallback. Lock `2K`, `Thinking: High`, **`x2`** (`0` credits; never `x3`/`x4`); pick `1` of `2`. Never automate `Tools -> Image Extract` iframes (`*.scf.usercontent.goog`). Run the same Path 0 post-processing.

- **Path 1: Gemini API (`GEMINI_API_KEY` + `layer_pipeline.mjs generate`):**
  For native `4K` RGBA PNG cutouts (`--background transparent --thinking high`), `4K` plates (`--background opaque`), or editable layered `<svg>` exports with `DESIGN.md` HEX tokens. Run `clean-rgba` + `inspect-alpha` on cutouts.

Prompt recipes and self-healing patterns: [slot-prompts-and-matrix.md](references/slot-prompts-and-matrix.md).

## 5. Stage 4: Surgical Drop-In Wiring

1. **Lock Size (`CLS = 0`):** Explicit `width`, `height`, `object-cover` (Mode B) or `object-contain` (Mode A/C).
2. **Priority:** `loading="eager"` + `fetchPriority="high"` on the primary LCP hero only; `loading="lazy"` + `decoding="async"` below the fold.
3. **Semantics:** Descriptive `alt` for meaningful art; `alt=""` + `aria-hidden="true"` for decorative textures.
4. **Theme-Aware SVGs:** Replace hardcoded accents with `var(--...)` / `currentColor`, strip editor metadata, and namespace `id` prefixes.
5. **Mode D Isolation:** Confine WebGL2 state inside one `<RelightCanvas>` leaf with static `<img>` fallback for `prefers-reduced-motion: reduce`, context loss, or non-WebGL browsers.

## 6. Stage 5: Before/After Verification Gate

1. **Layout & A11y (`playwright-skill`):**
   ```bash
   node ../playwright-skill/run.js --audit --no-screenshots --touch-targets --a11y --viewports 5 "<dev-url>"
   ```
   Require `0` console errors, `0` failed image/404s, `0` overflow across `320/375/768/1280/1440px`, and `0` serious/critical a11y issues.
2. **Pixel Contrast & Self-Heal:** Run `layer_pipeline.mjs check-contrast` on `1440x900` and `1366x768` captures (`>= 4.5:1` body, `>= 3.0:1` display, `bg_std <= 0.20`). On failure, heal only the text pocket via `send_message` + `ImagePaths: [failing_plate.jpg]` with a Keep Clause; use a feathered radial veil/scrim only if a second check fails.
3. **Alpha & Weight:** Confirm `edge_spill <= 0.10%` and clean `inspect-alpha` (zero fringes/clipping), plus `<= 250 KB` card/spot WebP, `<= 450 KB` hero WebP, `<= 25 KB` SVG.
4. **Visual Sign-Off:** Save `1440x900` and `390x844` shots to `scratch/nb3-assets-qa/` and inspect via `read_file`.
5. **Build & Tests:** Run the repo's typecheck/lint/build (`npm run build`, `tsc --noEmit`, etc.) for `0` regressions; report skipped `KEEP` slots with reasons.
