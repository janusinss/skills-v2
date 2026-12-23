---
name: imagegen-frontend-web
description: "Generate horizontal website section comps in one palette. Use for image-only web mockups."
license: MIT
---

# Imagegen Frontend Web

Generate high-craft, Awwwards-level frontend reference images as **one separate horizontal image per section**, locked to one consistent brand palette, typography family, and conversion path.

## Hard Output Rule: One Section Per Image

- **1 section -> 1 image**, **landing page -> 6 images**, **full website / marketing site -> 8 images** (4 -> 4, 12 -> 12).
- Never combine multiple sections into one frame or return a single tall full-page slice.
- Render horizontal aspect ratios (`16:9`, `16:10`, or `21:9`), sequentially announcing `Section X of N: <name>` until the full set is delivered.

## Hero Composition Bias

Avoid defaulting to **left-text / right-image**. Prefer alternatives matched to the brief: centered over background image, bottom-left or bottom-right over image, top-left lead, stacked center, image-as-canvas, off-grid editorial, mini minimalist, or inverted right-text / left-image.

## Core Defaults & Response Loop

- **Baseline dials (1–10):** Art direction `8`, implementation clarity `9`, image usage `9`, spacing generosity `8`, layout variation `8`, conversion discipline `8`. The user's brief always overrides defaults.
- **Anti-slop discipline:** Break default dark/purple AI glow, floating blobs, dashboard card spam, weak type hierarchy, and cloned slabs. Keep `>= 1` full-bleed or atmospheric background and `>= 1` mini minimalist section on non-minimalist multi-section sets.
- **Workflow:** Commit out loud to section count `N`, lock Hero Scale + palette + type + 4 signature components, vary composition anchor and background mode across sections, run the 21-point Clarity Check, and deliver all `N` horizontal comps.

## Reference Router

| Sections | Topic | File |
|---|---|---|
| Core, 1, 5–7 | Hard output rule, hero bias, dials, brief-to-direction mapping, slicing & image-first rules | [references/baseline-and-slicing.md](references/baseline-and-slicing.md) |
| 2–4 | Combinatorial variation engine, frontend reference & hero minimalism rules | [references/variation-engine-and-hero-rules.md](references/variation-engine-and-hero-rules.md) |
| 8–16 | Anti-AI-slop, typography, section rhythm, components, color & site packs | [references/execution-and-material-rules.md](references/execution-and-material-rules.md) |
| 17–21 | 21-point clarity check, extra creativity edge, response behavior & examples | [references/art-direction-and-examples.md](references/art-direction-and-examples.md) |

<!-- edition-agy-only-start -->
---

## 22. Nano Banana 3 Prompting Core & Asset Router

- **Dual-Path Asset & Pipeline Router:** Follow the canonical NB3 engine router (Path 1 `GEMINI_API_KEY` native `4K` RGBA/SVG vs Path 2 `0`-credit Google Flow `2K / High / x2` -> `chroma-to-rgba` + `inspect-alpha`) in [nano-banana-parallax](../nano-banana-parallax/SKILL.md) for full-bleed 2.5D/3D builds or [nano-banana-assets](../nano-banana-assets/SKILL.md) for zero-refactor existing-app exports into `public/assets/`. Never automate Flow's cross-site `Tools` iframes.
- **5 Narrative Fundamentals:** (1) Write 2–3 natural sentences (`[Subject]+[Action]+[Location]+[Composition]+[Style/specs]`); (2) include a Photographer's Brief (camera/lens/film/surface imperfections + short avoid list); (3) declare explicit light source, temperature, shadow density, and mood; (4) separate subject placement from optical/material style anchors; (5) use positive framing for empty calm zones (`45–55%` copy pocket).
- **4 Golden NB3 Editing Habits:** (1) End every edit with a mandatory *Keep Clause* locking pose, angle, lighting, palette, and type; (2) use unambiguous targeting (canvas position, ref `#`, colored sketch mark + `"remove all marks"`, or 1K silhouette mask); (3) reinforce transparency, aspect ratio, or vector/layer mode inside the prompt; (4) branch in 1–2 hops from one approved 1K–2K master, then upscale to 4K/8K last (prompt-free).
- **4 Native NB3 Output Modes:** Sightline-aware section comps (exact `DESIGN.md` HEX + named web fonts), transparent PNG cutouts (zero backdrop words/rim halo), `thinking: high` aligned layer decomposition, and layered SVGs with live editable `<text>`.
<!-- edition-agy-only-end -->
