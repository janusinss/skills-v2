---
trigger: model_decision
description: AGY-only Nano Banana 3 & Google Flow pipeline for 2.5D/3D parallax, WebGL2 relighting, morph holds, and brownfield slots.
---

# Nano Banana 3 Pipeline (`nano-banana.md`, AGY-Only)

**Mesh:** [frontend.md](./frontend.md) · [MOTION.md](./MOTION.md) · [UI_Always §7](./UI_Always.md#7-browser-verification-policy).

## 1. Scope
- **Non-NB3:** `Operate`/`Read` -> Track C; Track A -> `photos.mjs`.
- **Greenfield (`Experience`):** [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md) — full-bleed React 19 + TS + Tailwind v4 2.5D/3D worlds (ban boxed `<img>` bands).
- **Brownfield Slots:** [nano-banana-assets](../skills/nano-banana-assets/SKILL.md) — `audit_slots.mjs` KEEP/UPGRADE -> `#FF00FF` cutouts, plates, SVGs, or 1 hero `<RelightCanvas>`.

## 2. 3-Tier Engine Router
- **Path 0 (`image-generator` / `gemini-nano-banana-3`):** `Prompt`, `ImageName`, `AspectRatio` (no `21:9`), `ImagePaths`. Opaque `~1K` `.jpg` (`1344x756` at `16:9`) -> `public/assets/*.webp` (`export-base`, `chroma-to-rgba --despill-radius 2` + `inspect-alpha`, or `ffmpeg`). Fits `<MorphCanvas>` `K1..KN` (`send_message`+`ImagePaths:[k1_path]`+Keep Clause, `MAD<=12`), slots (`<=672px @ 2x`), Scene Switcher, contrast self-healing. **`<=2` concurrent**; `#FF00FF`/`#00FF00` only; **503 -> Path 2 Flow `2K` or Path 1 API `4K`**.
<!-- why: Parallel bursts >2 hit HTTP 503 on gemini-nano-banana-3; omitting Keep Clause breaks K1-to-KN morph alignment | repro: nano-banana-parallax check-alignment | expires: when generator concurrency limits change -->
- **Path 2 (Google Flow `flow.google.com`, `2K / High / x2`, `0` credits + `Omni 1.2 Flash` `720p` `x1`):** Retina `2K` (`2720x1530`) parallax, `21:9`, `Frames to Video`, 503 fallback. Cutouts: `chroma-to-rgba`+`inspect-alpha`; never automate `Tools -> Image Extract` iframes.
- **Path 1 (Gemini API `GEMINI_API_KEY` + `layer_pipeline.mjs generate`):** Native `4K` (`3840x2160`) RGBA PNG (`--background transparent --thinking high`), editable `<svg>`, `21:9`, headless batches.

## 3. Hybrid Scope
- **Default:** Rigid `4K`/`2K` multi-plane parallax & spine-locked wipes. **Relight:** WebGL2 `<RelightCanvas>`.
- **Morph Hold (MAX 1/site):** Pinned `<MorphCanvas>` (`K1`-branched -> `check-alignment` -> `Omni 1.2 Flash` `720p` `x1` -> `24/16fps` WebP + bounded `ImageBitmap` LRU + reduced-motion stepper).

## 4. `1366x768` Contrast QA
- `check-contrast`/`qa_capture.mjs` (`UI_Always §7`): `bg_std<=0.20`, median `>=4.5:1`/`>=3.0:1`, worst-15%, `3x2` sub-cells, bottom-30% clearance.
- **Self-heal first:** calm failing pockets via Path 0 (`send_message`+`ImagePaths`+Keep Clause) before adding feathered veils/scrims strictly on failing pixels.
