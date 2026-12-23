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
> **Existing app you want to keep intact?** Use sibling skill [nano-banana-assets](../nano-banana-assets/SKILL.md) to audit the design system and drop in bespoke Nano Banana 3 images, RGBA cutouts, SVGs, or one isolated hero relight slot **without refactoring layout or logic**.

Plan, generate, engineer, and verify a **100% full-bleed `2.5D/3D` scroll-driven storytelling site** using Gemini Nano Banana 3 RGBA layers, **Modern React 19 + TypeScript + Tailwind CSS v4**, and Playwright pixel-contrast QA.

## Non-Negotiable Architecture

- **Modern Frontend Stack First:** Default to **Vite + React 19 + TypeScript + Tailwind CSS v4** (or a Next.js App Router `'use client'` stage island) with typed components (`<ParallaxStage>`, `<ParallaxLayer>`, `<WipeTransition>`, `<RelightCanvas>`, optional `<MorphCanvas>`, native `<dialog>` modals). Never fall back to plain vanilla HTML/CSS/JS unless explicitly requested. Copy-ready code lives in [react-webgl-architecture.md](references/react-webgl-architecture.md).
- **100% Full-Bleed NB3 Worlds on Every Chapter:** Every chapter (opening cover, middle chapters, closing finale) must live inside an edge-to-edge `100vw x 100dvh` Nano Banana 3 environment (`z-scene` + `z-mid`/`z-near` RGBA planes). Ban flat solid-color bands with boxed rounded-rectangle `<img>` cards.
- **3-Engine Hybrid Architecture:**
  1. **Rigid 2.5D Multi-Plane Parallax (default across site):** Static `4K`/`2K` transparent RGBA planes (`z-scene` + `z-mid` + `z-near` + `z-wipe`).
  2. **60fps WebGL2 Relighting (optional on tactile static scenes):** Pixel-aligned depth + normal maps (`<RelightCanvas>`).
  3. **Locked-Camera Temporal Morph Hold (optional, max 1 signature section per site):** Tripod-locked NB3 keyframes branched from `K1`, `Gemini Omni 1.2 Flash` (`720p`, `x1`), `morph_sequence.mjs`, and `<MorphCanvas>`.

## Five-Stage Workflow

1. **Plan the whole frame:** Draft a 5–6 chapter Shot, Sightline & Continuity Plan (zero top chrome at `p = 0`, giant Z-sandwiched cover title, 3 depth planes with explicit `%`-zones, one-way transitions). Details: [planning-and-identity.md](references/planning-and-identity.md).
2. **Craft identity, typography & copy:** Build a subject-authentic type/alignment system, warm direct copy, and calm `45–55%` negative-space copy pockets. Details: [planning-and-identity.md](references/planning-and-identity.md).
3. **Generate & verify `4K`/`2K` layer assets:** Route through Path 0 (`image-generator`, `<= 2` concurrent), Path 2 (Google Flow `2K / High / x2`, `0` credits), or Path 1 (`GEMINI_API_KEY` native `4K` RGBA). Inspect `z-scene` before foregrounds, clean cutouts via `clean-rgba`/`chroma-to-rgba` + `inspect-alpha`, and optionally add depth/normal maps or 1 morph sequence. Details: [asset-generation-workflow.md](references/asset-generation-workflow.md) and [prompt-recipes.md](references/prompt-recipes.md).
4. **Engineer the React 19 stage:** Use a `fixed inset-0` stage over a scroll spacer, direct `ref.current.style` RAF mutations (zero `useState` scroll loops), asymmetric edge clamps, strict `p >= wipe.start` spine-locked wipes, and `<= 6` active textures. Details: [stage-qa-and-pitfalls.md](references/stage-qa-and-pitfalls.md) and [react-webgl-architecture.md](references/react-webgl-architecture.md).
5. **Verify viewports & contrast:** Run `qa_capture.mjs` across `1440x900`, `1366x768`, `390x844`, `?reducedMotion=1`, and transition boundaries; self-heal failing text pockets via Path 0 edits before considering feathered radial veils; prune `work/` and `qa-captures/`. Details: [stage-qa-and-pitfalls.md](references/stage-qa-and-pitfalls.md).

## Reference Router

| Topic | File |
|---|---|
| Canonical 3-tier engine router & contrast QA | [references/engine-router-and-qa.md](references/engine-router-and-qa.md) |
| Stages 1–2: framing, `%`-zones, identity & copy | [references/planning-and-identity.md](references/planning-and-identity.md) |
| Stage 3: Path 0/1/2 asset workflow & Steps A–E | [references/asset-generation-workflow.md](references/asset-generation-workflow.md) |
| NB3 prompt recipes (cutouts, chroma, depth/normal, morph) | [references/prompt-recipes.md](references/prompt-recipes.md) |
| React 19 + TS + Tailwind v4 + WebGL2 + `<MorphCanvas>` code | [references/react-webgl-architecture.md](references/react-webgl-architecture.md) |
| Stages 4–6: stage rules, QA checks & pitfalls | [references/stage-qa-and-pitfalls.md](references/stage-qa-and-pitfalls.md) |
| Layer & contrast CLI pipeline | [scripts/layer_pipeline.mjs](scripts/layer_pipeline.mjs) |
| Morph alignment & WebP extraction CLI | [scripts/morph_sequence.mjs](scripts/morph_sequence.mjs) |
| Multi-viewport Playwright QA capture CLI | [scripts/qa_capture.mjs](scripts/qa_capture.mjs) |
