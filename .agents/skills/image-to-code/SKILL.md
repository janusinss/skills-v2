---
name: image-to-code
description: "Generate section reference images and code matching sites. Use for image-driven web builds."
license: MIT
---

# Image to Code

Turn a visual source into a working frontend that keeps its composition, type, and light. Use it for screenshots, Figma exports, approved comps, and visual-first page builds. Skip it for bug fixes and structural work.

## 1. Pick the visual source

Start from the best source available:

1. **The user's screenshot, comp, or Figma export.** It is the design. Open it at full size before writing code, and don't replace it with a generated version.
2. **Generated section images**, when an image tool is connected and there is no supplied source. Make one large horizontal image per section so text and spacing stay readable, and hold palette, type, and radius steady across the set.
3. **A code-drawn composition**, when there is no image tool. Write the direction in a few lines (subject, focal point, light, type, palette), then build the first section as a real render and treat that capture as the reference. For drawn visuals, see [code-drawn-visuals.md](../3d-web-experience/references/code-drawn-visuals.md).

<!-- edition-agy-only-start -->
On AGY, prompting, transparent cutouts, layered output, and edits for Nano Banana 3 follow [nano-banana-parallax](../nano-banana-parallax/SKILL.md) for new builds and [nano-banana-assets](../nano-banana-assets/SKILL.md) for existing apps.
<!-- edition-agy-only-end -->

Explicit user constraints and a committed `DESIGN.md` outrank anything seen in an image.

## 2. Read it like a specification

Look at the whole image first, then zoom or crop to read detail. Crops are for inspection; keep proportions from the full frame. Regenerate only when the source itself is unclear.

Record what the build needs:

- **Composition:** focal point, alignment, where the eye lands second, and how much canvas stays open.
- **Type:** character, scale steps, line breaks, and tracking. Match an available font by its shapes; name the substitute.
- **Space:** section rhythm, gutters, and measured ratios between elements.
- **Surface:** sampled colors, border and shadow logic, radii, and light direction.
- **Media:** crop, aspect ratio, and what the picture has to show.
- **Unknowns:** states, breakpoints, and motion that a still image can't show. Decide these yourself and say so.

## 3. Build and compare

- Implement in the project's stack with semantic HTML and live text. Don't ship a reference image as the page, or bake text into media.
- Put recurring values in `DESIGN.md` tokens instead of copying pixels one by one.
- Render at the source's own width, place the capture beside the source, and compare region by region: composition, then type, then space, then color. Fix the largest mismatch first.
- Then check `375px` and `1440px`. The narrow layout is a design decision; stacking everything is rarely the answer.
- Interface states and accessibility follow [UI_Always](../../rules/UI_Always.md); motion follows [MOTION](../../rules/MOTION.md).

When a source contains a weak pattern (unreadable text, fake controls, invented logos), keep the composition, fix the pattern, and tell the user.

## References

- [variation-engine-and-hero-rules.md](references/variation-engine-and-hero-rules.md): when generating images and the direction is open.
- [extraction-and-implementation-rules.md](references/extraction-and-implementation-rules.md): when text, type, spacing, or color is hard to extract.
- [quality-packs-and-response.md](references/quality-packs-and-response.md): starting points by site type, and the final checks.
