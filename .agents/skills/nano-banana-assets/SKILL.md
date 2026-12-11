---
name: nano-banana-assets
description: "Audits an existing design system without refactoring layout or logic, selects slots for Nano Banana 3 images, RGBA cutouts, SVGs, or hero relighting, and verifies pixel contrast. Use for brownfield visual upgrades."
license: MIT
metadata:
  author: local-original
  version: "1.0.0"
---

# Nano Banana Assets (Zero-Refactor Visual Upgrade)

Upgrade the visual craft of an **existing** web application or design system using
**Gemini Nano Banana 3** without rewriting its layout, routing, tokens, or business
logic.

| Choose `nano-banana-assets` (this skill) | Choose `nano-banana-parallax` |
| --- | --- |
| Existing app, SaaS, storefront, portfolio, docs, or landing page with a working design system you want to **keep intact**. | Greenfield or full-rebuild immersive visual story, brand launch, or multi-plane 2.5D/3D cinema site. |
| Surgical drop-in images, transparent RGBA cutouts, layered SVGs, textures, or **one** isolated hero micro-depth slot. | Full-bleed `100vw x 100dvh` multi-plane parallax across every chapter with physical wipes. |

---

## 1. The Zero-Refactor Contract (Hard Invariants)

Before touching any file, lock these non-negotiable boundaries:

1. **Preserve the Existing Architecture:** Do NOT rewrite CSS grids, page layout
   structure, routing, state/business logic, font families, spacing scale, or
   existing token names.
2. **Visual-Only Diff Boundary:** Write generated assets under
   `public/assets/nb3/` (or the project's existing static media directory) and
   make strictly scoped drop-in edits inside the approved visual slots (`<img>`,
   `<picture>`, inline `<svg>`, or one self-contained `<RelightCanvas>` slot).
3. **Zero Layout Shift & Zero Regressions:** Match each existing container's
   rendered aspect ratio (`width`/`height` attributes explicit, `CLS <= 0.01`),
   keep `0` horizontal overflow at `320/375/768/1280/1440px`, preserve light/dark
   mode legibility, keep semantic `alt` text (`alt=""` for purely decorative
   textures), and honor `prefers-reduced-motion: reduce`.
4. **Rate-Limit-Aware Pacing (Default Approval Gate):** Always run Stage 1
   (Audit) and present the ranked **Slot Upgrade Manifest** for user approval
   before generating assets—protecting `image-generator` concurrency and Google
   Flow rate limits—unless the user explicitly invokes `--auto` (or says
   *"just do it"* / *"run autonomously"*).

---

## 2. Stage 1 — Audit the Design System & Classify Every Visual Slot

Start from the project's raw primary sources—`DESIGN.md`, CSS `:root` /
`@theme` / `.dark` variables, `src/` components, existing `public/` media, and
(when a local server is running) live Playwright DOM geometry:

```bash
# Static codebase audit (zero dependencies, <300 ms)
node {skill_dir}/scripts/audit_slots.mjs --root . --out scratch/nb3-slot-audit.json

# Optional live DOM enrichment (measures exact rendered px, aspect ratio, dark/light bg, text overlap)
node {skill_dir}/scripts/audit_slots.mjs --root . --url http://localhost:3000 --out scratch/nb3-slot-audit.json
```

### Classify Every Slot as `KEEP` vs `UPGRADE`

Review the script output plus key screens visually and sort every surface using
[slot-prompts-and-matrix.md](references/slot-prompts-and-matrix.md):

- **`KEEP` (Do Not Touch):** Crisp `16-24px` UI chrome icons (`lucide`,
  `heroicons`, `tabler`), authentic user/client photography, charts/data tables,
  and semantic controls. Never generate AI replacements where real UI or real
  photography already works.
- **`UPGRADE — Mode A (Transparent RGBA Cutout)`:** Floating hero product or
  hardware centerpiece, tactile feature emblem, 3D-like editorial object, or
  avatar/card focal prop replacing stock placeholders or empty boxes.
- **`UPGRADE — Mode B (Sightline-Locked Plate / Texture)`:** Hero backdrops,
  banner strips, auth/onboarding side panels, card headers, or subtle surface
  textures replacing muddy CSS gradients, Unsplash clichés, or busy photos.
  Measure existing overlaid text DOM boxes first so calm negative space lands
  directly behind the existing headline and CTA.
- **`UPGRADE — Mode C (Palette-Tokenized Layered SVG / Spot Illustration)`:**
  Empty states, 404 pages, onboarding art, custom brand marks, or explanatory
  feature diagrams replacing clumsy hand-coded inline `<svg>` blobs (`>= 80px`)
  or generic unDraw-style clipart.
- **`UPGRADE — Mode D (Optional Isolated Hero Micro-Depth / Relight)`:**
  Strictly inside **one** existing hero media container (zero surrounding layout
  changes!) when a focal product/architectural visual benefits from live cursor
  `<RelightCanvas>` lighting (albedo + pixel-aligned depth & normal maps) or
  2-layer container micro-parallax with automatic `<img>` fallback under
  `prefers-reduced-motion: reduce`.

### Present the Approval Manifest (Pause Unless `--auto`)

Output a compact table (`<= 5` top-priority slots per batch by default) showing:
`Slot ID | File & Component | Current Issue | Mode (A/B/C/D) | Aspect & DPR Target | Est. Calls (Path 0 / Flow x2)`.
When a local dev server is running, capture `playwright-skill` screenshots of
the target screens so Stage 3 can ground `image-generator` via `ImagePaths`.
Wait for the user to approve, drop, or adjust slots before generating.

---

## 3. Stage 2 — Lock ONE Unified Design-System Style Anchor

Before prompting Nano Banana 3, distill the audited design system into a single
reusable 1-sentence **Style Anchor** locked to the project's actual DNA:

> `[Visual Medium & Finish] rendered in the exact palette of [Primary Surface HEX], [Ink HEX], and [Accent HEX], lit by [consistent directional light & shadow weight], matching [brand material/stroke personality], zero stock gloss, zero neon AI gradients.`

Prepend this **exact same Style Anchor** to every approved slot prompt so every
image, cutout, texture, and SVG across the entire app feels authored by one
studio—never a patchwork of conflicting AI aesthetics.

For dual light/dark apps, decide per slot:
- Prefer **surface-neutral RGBA cutouts (Mode A)** with soft ambient occlusion
  that sit naturally on both light and dark surfaces.
- Use `<picture>` / theme-switched pairs (or subtle translucent edge lighting)
  for Mode B backdrops and Mode C SVGs that bind directly to `:root` CSS
  variables (`currentColor` / `var(--accent)`).

---

## 4. Stage 3 — Generate & Process Assets (3-Tier AGY Engine Router)

Reuse the shared processing pipeline at
`../nano-banana-parallax/scripts/layer_pipeline.mjs` (zero duplicated scripts)
and route every approved slot through Antigravity's empirically verified
**Path 0 -> Path 2 -> Path 1** hierarchy:

- **Path 0 — Built-In AGY `image-generator` Subagent (`gemini-nano-banana-3` — Primary Zero-Browser Default for Brownfield Slots `<= 672px @ 2x` & Rapid Iteration):**
  1. **Parameters & Screenshot Grounding:** Call `image-generator` with
     `Prompt`, `ImageName`, `AspectRatio` (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`,
     `9:16`, `16:9` — no `21:9`), and **`ImagePaths`**. Pass live
     `playwright-skill` screenshots of the existing app so generated drop-ins
     match real surface tint, lighting, and framing—or pass a generated master
     plate via `send_message` + `ImagePaths` for Recipe #59 switcher variants,
     depth/normal maps, and closed-loop `check-contrast` pocket self-healing.
  2. **Format & Hard Limits:** `image-generator` ALWAYS saves an opaque
     **`yuvj420p` `.jpg`** (`~1K`, e.g., `1344x756` for `16:9`) into the
     conversation artifact directory. There is NO native RGBA/PNG output, NO
     `2K`/`4K` flag, and NO custom save directory parameter—never prompt it for
     a transparent PNG.
  3. **Concurrency & Fallback Guardrail:** Cap concurrent `image-generator`
     subagents at **`<= 2`** (burst fan-out hits HTTP 503 `UNAVAILABLE`). Fall
     back cleanly to **Path 2 (Google Flow `/browser`)** on HTTP 503 or whenever
     a full-width Retina hero banner (`> 1344px`) or `21:9` aspect ratio
     requires `2K` sharpness.
  4. **Mode A Cutouts & Mode C Spot Art:** Prompt the isolated subject on
     completely flat unlit pure magenta `#FF00FF` (or `#00FF00` `--key green`
     if the subject contains pink/magenta/violet), then convert the returned
     artifact `.jpg` offline with 2-pass VFX despill:

     ```bash
     node ../nano-banana-parallax/scripts/layer_pipeline.mjs chroma-to-rgba \
       --src "<artifact_dir>/<slot>_magenta.jpg" --out public/assets/nb3/<slot>.webp \
       --key magenta --despill-radius 2 --max-spill-pct 0.10 --bleed <R,G,B>
     node ../nano-banana-parallax/scripts/layer_pipeline.mjs inspect-alpha \
       --src public/assets/nb3/<slot>.webp
     ```

  5. **Mode B Plates / Textures:** Copy and convert the returned artifact `.jpg`
     into `public/assets/nb3/<slot>.webp` sized to `2x` the slot's real rendered
     width (via `layer_pipeline.mjs export-base` or `ffmpeg`; never ship raw 4K
     files into a `400px` card): `<= 250 KB` for cards/spots/empty states,
     `<= 450 KB` for full-width hero banners.
  6. **Mode D Isolated Hero Relight (Optional):** Pass the approved hero plate
     via `send_message` + `ImagePaths` (Path 0 for `<= 672px @ 2x` slots) or
     Flow `+ Add ingredients` (Path 2 for `> 1344px` Retina heroes) using
     Section 2E of
     [../nano-banana-parallax/references/prompt-recipes.md](../nano-banana-parallax/references/prompt-recipes.md)
     to generate pixel-aligned greyscale depth + OpenGL tangent-space normal
     maps, mounted strictly inside the existing hero slot via `<RelightCanvas>`
     ([../nano-banana-parallax/references/react-webgl-architecture.md](../nano-banana-parallax/references/react-webgl-architecture.md)).

- **Path 2 — Google Flow (`/browser` `https://flow.google.com`, `🍌 Nano Banana 3`, `2K / High / x2`, `0` credits):**
  Use for full-width `2K` Retina hero banners (`> 1344px`), `21:9` banners, or
  automatic fallback when Path 0 hits HTTP 503. Keep Flow locked to `2K`,
  `Thinking: High`, and **`x2` outputs** (`0` credits; never `x3`/`x4`), pick
  only the single best `1` of `2`, and never automate `Tools -> Image Extract`
  iframes (`*.scf.usercontent.goog`). Run the same offline post-processing as
  Path 0 (`chroma-to-rgba --despill-radius 2` + `inspect-alpha` for Mode A/C;
  `2x` WebP for Mode B; `+ Add ingredients` for Mode D).

- **Path 1 — Gemini API (`GEMINI_API_KEY` + `layer_pipeline.mjs generate`):**
  Use when `GEMINI_API_KEY` is present and native `4K` lossless RGBA PNG cutouts
  (`--background transparent --thinking high`), sightline-aware `4K` plates
  (`--background opaque`), or native layered editable `<svg>` exports (quoted
  strings, semantic IDs, exact `DESIGN.md` HEX tokens) are required. Run
  `clean-rgba` + `inspect-alpha` on every RGBA cutout.

Prompt recipes and screenshot-grounded / self-healing edit patterns live in
[slot-prompts-and-matrix.md](references/slot-prompts-and-matrix.md).

---

## 5. Stage 4 — Surgical Drop-In Wiring

Wire each approved asset strictly inside its existing component slot:

1. **Lock Dimensions (`CLS = 0`):** Set explicit `width`, `height`, and
   `object-cover` (Mode B) or `object-contain` (Mode A/C) matching the existing
   wrapper so surrounding cards, grids, and text never shift.
2. **Loading Priority:** Apply `loading="eager"` + `fetchPriority="high"` ONLY
   on the primary above-the-fold LCP hero asset; set `loading="lazy"` +
   `decoding="async"` on every below-the-fold slot.
3. **Accessible Semantics:** Write descriptive, domain-accurate `alt` copy for
   meaningful product/feature imagery; set `alt=""` and `aria-hidden="true"` on
   purely decorative textures or ambient backdrops.
4. **Theme-Aware SVGs:** For inline `<svg>` drops (Mode C), replace hardcoded
   brand accents with the project's existing CSS custom properties
   (`var(--...)`) or `currentColor` where appropriate, strip editor metadata,
   and ensure unique `id` prefixes so defs never collide across multiple cards.
5. **Isolated Mode D Wrapper:** If mounting `<RelightCanvas>` in an existing
   hero slot, confine all WebGL2 state inside that single leaf component with a
   static `<img>` fallback on `prefers-reduced-motion: reduce`, context loss, or
   non-WebGL devices.

---

## 6. Stage 5 — Objective Before/After Verification Gate

Never declare completion on visual intuition alone. Run every applicable check:

1. **Zero-Refactor Layout & A11y Audit (`playwright-skill`):**
   ```bash
   node ../playwright-skill/run.js --audit --no-screenshots --touch-targets --a11y --viewports 5 "<dev-url>"
   ```
   Require `0` console errors, `0` failed image/404 requests, `0` horizontal
   overflow across `320/375/768/1280/1440px`, and `0` serious/critical a11y
   violations.
2. **Real-Pixel Contrast Audit & Closed-Loop Self-Healing (Any Slot With Text Over New Imagery):**
   Run `layer_pipeline.mjs check-contrast` against captured `1440x900` and
   `1366x768` screenshots (`>= 4.5:1` body, `>= 3.0:1` display,
   `bg_std <= 0.20`). If pixels fail, first self-heal the plate via
   `send_message` to `image-generator` with `ImagePaths: [failing_plate.jpg]`
   and a Keep Clause calming ONLY the failing text pocket; fall back to a
   feathered radial veil or subtle CSS scrim only if a second check still fails—
   never ship unreadable text.
3. **Cutout Alpha & Asset Weight Gate:**
   Confirm every Mode A RGBA cutout passed `edge_spill <= 0.10%` and
   `inspect-alpha` (zero magenta/green fringes, zero clipped edges), and verify
   output file sizes (`<= 250 KB` card/spot WebP, `<= 450 KB` hero WebP,
   `<= 25 KB` SVG).
4. **Visual Before/After Sign-Off:**
   Capture desktop (`1440x900`) and mobile (`390x844`) screenshots into
   `scratch/nb3-assets-qa/` and inspect them directly via `read_file` to confirm
   cohesive art direction across every upgraded slot.
5. **Project Build & Existing Tests:**
   Run the repo's existing typecheck / lint / build command (`npm run build`,
   `tsc --noEmit`, etc.) to prove `0` regressions. Report any skipped `KEEP`
   slots honestly with reasons.
