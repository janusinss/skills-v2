---
name: "brandkit"
description: "Generate visual brand-guideline bento boards and logo grids. Use for image-only identity kits."
license: "MIT"
---

# Brandkit

Produce one brand board that argues for an identity: what the brand stands for, the idea behind the mark, and how it holds up across screen, print, and image. Every panel should belong to this brand and no other.

## 1. Pick the output route

- **Image tool connected:** generate one overview image. Default to a `3 × 3` grid at `4:3` or `16:10`.
- **No image tool:** build the board as one HTML page with the mark in SVG and live text, then capture it at the requested size. Draw applications and textures in code ([code-drawn-visuals.md](../3d-web-experience/references/code-drawn-visuals.md)), and use supplied or licensed photographs for image panels. An SVG mark is also easier for the user to reuse.

Requested dimensions, aspect ratio, and orientation override the defaults; they describe the whole board, not the grid. If the tool can't produce them, use the closest supported size with the same ratio and report the actual output size. Ask only when cropping or recomposing would change the result.

## 2. Establish the brand

Before image generation, determine whether this is a new identity or an extension of an existing brand. Choose based on the user's stated intent, not on whether assets are attached.

Use the request, earlier context, and supplied assets first. Do not ask again for information already provided.

If unclear, ask one short intake question covering only the missing details:
- create from scratch, extend, or refresh / rebrand
- existing logo / wordmark
- brand colors / palette
- typography / fonts
- visual direction / mood references

Inspiration or mood references alone do not establish an existing identity; treat them as brand constraints only when the user identifies them that way.

Choose the flow:

- **Create from scratch:** If the user requests a new identity or confirms that no existing brand identity applies, follow the full generation flow below.
- **Build on existing brand:** Reuse supplied logos, names, colors, typography, and direction consistently across the board and mockups. Do not invent replacements or reinterpret the logo.

For partial inputs, preserve supplied elements and develop only missing parts to fit them. If existing assets are needed but unavailable, request them and wait before generation.

An explicit refresh or rebrand request takes priority; change only the elements within the requested scope.

Existing identity constraints take priority over the style, palette, and new-logo defaults below.

## 3. Find the idea

Work out the audience, what the product does for them, the tone they would trust, and what the brand must not look like. Then name one core metaphor in a sentence and derive the rest from it: symbol, type, palette, image world.

- **Look:** choose background, density, texture, and light from this brand's category and character. Dark charcoal with halftone and tiny labels is one possible look, not the default.
- **Open direction:** when the brief leaves it open, sketch three or four directions that differ in idea, pick the strongest, and say why in a line.
- **Mark:** when a new logo is needed, follow [logo-methods.md](references/logo-methods.md). It should work as an icon at `16px` and be recognizable in one color.
- **Mode ideas:** [visual-modes-and-direction.md](references/visual-modes-and-direction.md) lists looks by category. Treat them as starting points to depart from.

## 4. Compose the board

Mix loud and quiet panels, and let one idea dominate. Repeat the mark consistently, limit text to words large enough to read, and tie each accent color to a role. Panel sets, alternative grids, and a prompt template are in [board-layouts.md](references/board-layouts.md).

From inspiration references, take rhythm, scale, and spacing. Don't copy a logo, name, slogan, or exact composition. Assets the user supplies as their own identity are the opposite: reuse them exactly.

## 5. Check the result

Open the finished board at full size and confirm:

- Supplied logos, names, and colors are unchanged.
- The mark is identical in every panel, and all text is spelled correctly.
- Panels share one light, palette, and type system.
- Covering the name, the board still suggests this brand's category and character.

Fix or regenerate what fails, then deliver the board with its actual size and a short note on the idea.
