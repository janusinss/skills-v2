---
trigger: model_decision
description: AGY-only Nano Banana 3 & Google Flow pipeline for 2.5D/3D parallax, WebGL2 relighting, morph holds, and brownfield slots.
---

# Nano Banana 3 Pipeline (`nano-banana.md`, AGY-Only)

**Rule Mesh:** [frontend.md](./frontend.md) · [MOTION.md](./MOTION.md) · [UI_Always.md](./UI_Always.md#7-browser-verification-policy).

## 1. Greenfield vs Brownfield
- **Non-NB3:** `Operate`/`Read` -> `frontend.md` Track C; Track A -> `photos.mjs`.
- **Greenfield (`Experience`):** [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md) — full-bleed React 19 + TS + Tailwind v4 2.5D/3D worlds (ban boxed `<img>` bands).
- **Brownfield Slots:** [nano-banana-assets](../skills/nano-banana-assets/SKILL.md) — zero-refactor `audit_slots.mjs` KEEP/UPGRADE -> `#FF00FF` cutouts, plates, SVGs, or 1 hero `<RelightCanvas>`.

## 2. 3-Tier AGY Engine Router
- **Path 0 — `image-generator` (`gemini-nano-banana-3`):** Schema `Prompt`, `ImageName`, `AspectRatio` (`1:1`/`2:3`/`3:2`/`3:4`/`4:3`/`9:16`/`16:9`; **no `21:9`**), `ImagePaths`. Emits opaque `yuvj420p` `.jpg` (`~1K`, `1344x756` at `16:9`) to artifact dir (no PNG/RGBA, `2K`/`4K`, custom dir -> `public/assets/*.webp` via `export-base`, `chroma-to-rgba --despill-radius 2` + `inspect-alpha`, or `ffmpeg`). Fits `<MorphCanvas>` `K1..KN` (`1344x756`>`1280x720`, `send_message`+`ImagePaths:[k1_path]`+Keep Clause, `MAD<=12`), slots (`<=672px @ 2x`+screenshot `ImagePaths`), Recipe #59 Scene Switcher, `check-contrast` self-healing, prototypes. **`<=2` concurrent** (bursts hit 503); `#FF00FF`/`#00FF00` only; **HTTP 503 fallback -> Path 2 Flow `2K` or Path 1 API `4K`**.
- **Path 2 — Google Flow (`/browser` `flow.google.com`, `🍌 Nano Banana 3` `2K / High / x2`, `0` credits + `Omni 1.2 Flash` `720p` `x1`):** Final `2K` (`2720x1530`) Retina parallax (`1440x900 @ 2x` + `1.18x` overscan), `21:9`, `Frames to Video`, 503 fallback. Cutouts: `chroma-to-rgba`+`inspect-alpha`; never automate `Tools -> Image Extract` iframes.
- **Path 1 — Gemini API (`GEMINI_API_KEY` + `layer_pipeline.mjs generate`):** Native `4K` (`3840x2160`) RGBA PNG (`--background transparent --thinking high`), editable `<svg>`, `21:9`, headless batches.

## 3. 3-Engine Hybrid Scope
- **Default:** Rigid `4K`/`2K` multi-plane parallax & spine-locked wipes. **Relight:** WebGL2 `<RelightCanvas>` hero lighting.
- **Morph Hold (MAX 1/site):** Pinned `<MorphCanvas>` (`K1`-branched -> `check-alignment` -> `Omni 1.2 Flash` `720p` `x1` -> `extract` `24fps`/`16fps` WebP + bounded `ImageBitmap` LRU + reduced-motion stepper).

## 4. `1366x768` & Pixel-Contrast QA
- Run `check-contrast`/`qa_capture.mjs` with `UI_Always.md#7-browser-verification-policy`: `bg_std<=0.20`, median `>=4.5:1`/`>=3.0:1`, worst-15%, `3x2` sub-cells, bottom-30% clearance (`--cover-allow-busy-bg` for Z-sandwiched covers only).
- **Self-healing first:** Calm failing pockets via Path 0 (`send_message`+`ImagePaths`+Keep Clause) before adding a feathered radial veil or `>=4.5:1` scrim strictly on failing pixels.
