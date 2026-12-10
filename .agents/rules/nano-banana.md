---
trigger: model_decision
description: AGY-only Nano Banana 3 and Google Flow creative asset pipeline for full-bleed 2.5D/3D parallax worlds, WebGL2 relighting, locked-camera morph holds, and zero-refactor brownfield upgrades. Activate only in AGY Designer Mode for bespoke NB3 visuals.
---

# Nano Banana 3 Asset Pipeline (`nano-banana.md`, AGY-Only)

Routes bespoke Nano Banana 3 (`NB3`) worlds, brownfield slot upgrades, WebGL2 relighting, and single-section morph beats in AGY Designer Mode.

## Skills
- **Greenfield / Full Rebuild:** [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md) (3-Engine Hybrid 2.5D/3D/Relight/Morph worlds).
- **Zero-Refactor Brownfield:** [nano-banana-assets](../skills/nano-banana-assets/SKILL.md) (slot-audited cutouts, plates, SVGs, or one isolated hero `<RelightCanvas>`).

## 1. Greenfield vs Brownfield Routing
- **Scope:** `Operate`/`Read` stay on functional UI ([frontend.md](./frontend.md) Track C); Track A uses real photography (`photos.mjs`).
- **Greenfield Track B:** Brand, launch, and portfolio `Experience` sites promote full-bleed React 19 + TS + Tailwind v4 2.5D/3D worlds via `nano-banana-parallax` (ban flat solid sections with boxed `<img>` cards).
- **Brownfield Slots:** Existing apps preserving layout/tokens route to `nano-banana-assets`: run `audit_slots.mjs` (KEEP-vs-UPGRADE Slot Manifest), confirm approved slots, and drop in `#FF00FF` RGBA cutouts, plates, SVGs, or one isolated hero `<RelightCanvas>`.

## 2. Dual-Path Engine Router
- **Path 1 (`GEMINI_API_KEY`):** Run `layer_pipeline.mjs generate` for native `4K` RGBA plates, cutouts, and SVGs.
- **Path 2 (Zero-API Google Flow `flow.google.com`):** Use `🍌 Nano Banana 3` (`2K / High / x2` cap, `0` credits, pick best 1 of 2), then convert locally via `chroma-to-rgba` + `inspect-alpha`. Never automate `Tools -> Image Extract` iframes.

## 3. 3-Engine Hybrid Scope
- **Default:** Rigid `4K`/`2K` transparent multi-plane parallax chapters and spine-locked wipes.
- **Optional Relight:** Depth/normal WebGL2 `<RelightCanvas>` for focal hero lighting.
- **Optional Morph Hold (MAX 1/site):** Pinned Locked-Camera `<MorphCanvas>` (`K1`-branched keyframes -> `morph_sequence.mjs check-alignment` -> `Gemini Omni 1.2 Flash` `720p` `x1` -> `morph_sequence.mjs extract` `24fps`/`16fps` WebP + bounded `ImageBitmap` LRU + reduced-motion stepper).

## 4. Short-Laptop (`1366x768`) & Pixel-Contrast QA
- Run `layer_pipeline.mjs check-contrast` / `qa_capture.mjs` alongside [UI_Always.md](./UI_Always.md#7-browser-verification-policy): `bg_std <= 0.20`, median `>=4.5:1`/`>=3.0:1`, worst-15%, `3x2` sub-cells, bottom-30% last-line clearance (`--cover-allow-busy-bg` for Z-sandwiched covers only).
- Apply a feathered radial veil or `>=4.5:1` scrim strictly on failing pixels.
