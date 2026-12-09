---
name: be-delusional
license: MIT
description: Escalate frontend design and UI/UX craft to its 100x spatial, typographic, visual, and motion ceiling with hard invariants and browser proof, then execute immediately. Use when pushing a screen, landing page, or interface past safe templates.
---

# Be delusional

Inspired by [Lauren Tan (@poteto)](https://x.com/poteto/status/2126754224843473374):

> your prompts should feel a little delusional
>
> - make this 100x faster / 100x better

Incremental frontend prompts produce safe templates. Ask to "polish this page"
and you get minor padding tweaks and another boxed hero; ask to make the visual
craft and perceived speed 100x better and the target forces real art direction,
viewport-commanding composition, tactile depth, and GPU-smooth motion. Even
landing a third of the way to a 100x frontend target beats a 20% polish pass by
an order of magnitude—as long as the push is locked to unbreakable layout and
accessibility invariants and verified in a real browser.

This skill is strictly for **frontend design and UI/UX craft** (visual,
spatial, typographic, motion, and perceptual speed). Never reframe a request
into backend work, codebase deletion, or application-logic refactoring.

## Input

The task is whatever follows the skill invocation (`/be-delusional` or
`$be-delusional`). If nothing follows, use the user's most recent UI/design
request in this conversation. If there is none, ask for the screen or visual
goal in one line and stop.

Inside an existing project, inspect the active components, styles, tokens, and
rendered screen briefly first so the upgraded brief targets real DOM surfaces
and existing visual assets.

## Delusional, not reckless (or bloated)

- **Push the same screen to its craft ceiling; don't add scope.** Escalate
  composition, typography, art direction, motion, and perceived speed—never
  invent unasked extra pages or unrelated product features.
- **Extreme visual ambition, ironclad frontend invariants.** Pair the bold
  design target with non-negotiable guardrails: `0` horizontal overflow or
  clipping at desktop (`1440x900`, `1366x768`) and mobile (`390x844`), WCAG AA
  contrast (`>= 4.5:1` body, `>= 3.0:1` display), `prefers-reduced-motion`
  parity, and `0` functional regressions on existing interactive controls.
- **Concrete and falsifiable, never vague.** Ban fluff like "make it
  world-class" or "clean modern UI." Name exact visual transformations,
  viewport targets, frame budgets, and DOM/pixel checks.

## Steps

Before writing the brief, answer four questions concisely:

1. **The tame ceiling.** What safe template, flat card grid, or timid tweak is
   the current request implicitly settling for?
2. **The frontend delusional lever.** Pick the sharpest lever (or combine two
   that reinforce each other) and state the specific target:
   - **100x faster & better perceived craft** — Push visual polish, motion
     fluidity (`60-120fps` GPU-composited `transform`/`opacity`/`clip-path`,
     `< 100ms` interaction response, `CLS = 0`), and perceptual quality far
     past incremental tweaks.
   - **Spatial & Z-depth breakthrough** — Abandon flat boxed templates and
     50/50 split clichés for viewport-commanding full-bleed stages, 2.5D
     multi-plane Z-depth occlusion (foreground cutouts sandwiching monumental
     display type), scroll choreography, or live interactive canvases<!-- edition-agy-only-start --> — in AGY Designer Mode, actively reach for the `nano-banana-parallax` pipeline (Z-sandwiched `z-scene < h1 < z-near` occlusion and one-way spine-locked `clip-path` wipes built from `#FF00FF` `chroma-to-rgba` foreground plates or `GEMINI_API_KEY` native `4K` RGBA)<!-- edition-agy-only-end -->.
   - **Bespoke art direction & visual imagination** — Replace generic cards,
     stock placeholders, and AI-slop gradients with subject-authentic color
     worlds, custom art-directed visuals (using native transparent cutouts,
     layer decomposition, or layered editable SVGs when available<!-- edition-agy-only-start -->; in AGY Designer Mode, default to `0`-credit Google Flow `/browser` `🍌 Nano Banana 3` (`2K / High / x2` `2720x1530` — cap at `x2` outputs, never `x3`/`x4` to stay within Flow rate limits, pick the best 1 of 2 on every scene & `+ Add ingredients` pass) + clean-inpaint & `#FF00FF` `chroma-to-rgba` -> `nano-banana-parallax`, or `GEMINI_API_KEY` native `4K` RGBA when available, to ship real art-directed `2.7K/4K` photography instead of CSS gradients or stock placeholders<!-- edition-agy-only-end -->),
     architectural type contrast, and tactile material depth.
   - **Visual zero-chrome subtraction** — Strip decorative eyebrows, fake
     badges/pills, nested card cages, button walls, and template filler (visual
     clutter only—not refactoring application logic) so typography, imagery,
     negative space, and one unmistakable primary action carry the screen.
<!-- edition-agy-only-start -->
   - **AGY Full-Bleed Modern-React 2.5D/3D vs Zero-Refactor Asset Upgrade** —
     For greenfield or full-rebuild creative brand, launch, story, or portfolio
     escalations in AGY Designer Mode, default to full-bleed **Vite + React 19 +
     TypeScript + Tailwind CSS v4** (or Next.js App Router)
     `nano-banana-parallax` multi-plane worlds (`16:9`/`21:9` `%`-zone RGBA
     layers + optional pixel-aligned depth/normal WebGL2 `<RelightCanvas>`
     relighting), refusing flat boxed-photo fallback bands and plain vanilla
     HTML scaffolds. When escalating an **existing** app whose design system and
     layout must stay intact, route to `nano-banana-assets` (`audit_slots.mjs`
     -> palette-locked NB3 cutouts, sightline plates, layered SVGs, or isolated
     hero `<RelightCanvas>` without refactoring structure).
<!-- edition-agy-only-end -->
3. **The hard invariants.** Lock the screen scope, `0` overflow/clipping at
   `1440x900`, `1366x768`, and `390x844`, WCAG AA contrast (`>= 4.5:1` body,
   `>= 3.0:1` display), `prefers-reduced-motion` parity, and `0` broken
   interactive controls.
4. **The proof bar.** Require rendered browser screenshots plus DOM/pixel
   verification (`playwright-skill` or `agent-browser`<!-- edition-agy-only-start -->, plus `layer_pipeline.mjs chroma-to-rgba` (`edge_spill <= 0.10%`), `inspect-alpha`, and `qa_capture.mjs` / `check-contrast` pixel contrast audit<!-- edition-agy-only-end -->). Name the **honest floor**: if an asset, font, or browser
   ceiling blocks part of the target, report the measured limit honestly with
   evidence instead of faking compliance.

## Brief & Immediate Execution

Output the upgraded delusional frontend brief in a single concise fenced block,
then execute it immediately — do NOT stop, ask permission, or wait for the user
to recheck. Pause only if a required external credential/API key is missing or
an irreversible destructive action requires confirmation.

Keep the brief punchy, direct, and grounded in:

- The chosen frontend delusional lever(s) and concrete visual/motion target
- The existing screen, route, or component baseline
- The ironclad layout, contrast, reduced-motion, and control invariants
- The browser screenshot + DOM/pixel proof bar (and honest-floor rule)
