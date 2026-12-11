---
name: be-delusional
license: MIT
description: Escalate frontend UI/UX craft to its 100x spatial, typographic, visual, and motion ceiling with hard invariants and browser proof, then execute immediately. Use when pushing a screen or landing page past safe templates.
---

# Be delusional

Inspired by [Lauren Tan (@poteto)](https://x.com/poteto/status/2126754224843473374):

> your prompts should feel a little delusional
>
> - make this 100x faster / 100x better

Incremental frontend prompts produce safe templates. Aiming 100x higher forces real art direction, viewport-commanding composition, tactile depth, and GPU-smooth motion. Even landing a third of the way to a 100x target beats a 20% polish pass—provided the push stays locked to unbreakable layout and accessibility invariants verified in a real browser.

Strictly for **frontend design and UI/UX craft** (visual, spatial, typographic, motion, perceptual speed). Never reframe a request into backend work, codebase deletion, or application-logic refactoring.

## Input

The task is whatever follows `/be-delusional` or `$be-delusional` (else the most recent UI/design request; if none, ask in one line and stop). Inside an existing project, inspect active components, styles, tokens, and the rendered screen first so the brief targets real DOM surfaces and assets.

## Delusional, not reckless (or bloated)

- **Push craft ceiling, not scope:** Escalate composition, typography, art direction, motion, and perceived speed—never invent unasked pages or unrelated features.
- **Extreme ambition, ironclad invariants:** Lock `0` overflow/clipping across `320/375/768/1280/1440px` + `1366x768`, WCAG AA contrast (`>= 4.5:1` body, `>= 3.0:1` display), `prefers-reduced-motion` parity, and `0` regressions on existing controls.
- **Concrete and falsifiable:** Ban fluff ("world-class", "clean modern UI"). Name exact visual transformations, viewport targets, frame budgets, and DOM/pixel checks.

## Steps

Before writing the brief, answer four questions concisely:

1. **The tame ceiling.** What safe template, flat card grid, or timid tweak is the request implicitly settling for?
2. **The frontend delusional lever.** Pick 1–2 reinforcing levers and state the concrete target:
   - **100x faster & better perceived craft** — GPU-composited `transform`/`opacity`/`clip-path` at `60-120fps`, `< 100ms` interaction response, `CLS = 0`.
   - **Spatial & Z-depth breakthrough** — Replace boxed templates and 50/50 splits with full-bleed stages, 2.5D multi-plane Z-depth occlusion (foreground cutouts sandwiching monumental display type), scroll choreography, or live interactive canvases.
   - **Bespoke art direction & visual imagination** — Replace generic cards, stock placeholders, and AI-slop gradients with subject-authentic color worlds, custom art-directed photography/cutouts/layered SVGs, architectural type contrast, and tactile material depth.
   - **Visual zero-chrome subtraction** — Strip decorative eyebrows, fake badges/pills, nested card cages, button walls, and template filler (visual clutter only) so typography, imagery, negative space, and one primary action carry the screen.
   - **3–5 Variant Lab & Cross-Ref Remix** — Prototype 3–5 distinct working mechanics side-by-side (`scratch/variant-lab.html`) or synthesize Ref A layout + Ref B transition instead of settling for the first safe draft; consider a full-bleed scene switcher for immediate tactile engagement.
   <!-- edition-agy-only-start -->
   - **NB3 2.5D/3D vs Zero-Refactor Router** — Use [nano-banana.md](../../rules/nano-banana.md) Path 0 (`image-generator`) / Flow / API: route greenfield brand/story escalations to [nano-banana-parallax](../nano-banana-parallax/SKILL.md) (full-bleed React 19 + TS + Tailwind v4 multi-plane worlds + optional WebGL2 `<RelightCanvas>` or single-section `<MorphCanvas>` hold) and existing apps to [nano-banana-assets](../nano-banana-assets/SKILL.md) (zero-refactor slot-audited cutouts, plates, SVGs, or hero `<RelightCanvas>`).
   <!-- edition-agy-only-end -->
3. **The hard invariants.** Lock screen scope, `0` overflow/clipping at `320/375/768/1280/1440px` + `1366x768`, WCAG AA contrast (`>= 4.5:1` body, `>= 3.0:1` display), `prefers-reduced-motion` parity, and `0` broken controls.
4. **The proof bar.** Require the **32-check `designer-craft-gate.cjs`** plus rendered screenshots and DOM/pixel checks via `playwright-skill` and `agent-browser`<!-- edition-agy-only-start --> (plus NB3 alpha and `check-contrast` pixel verification on multi-plane/photo overlays)<!-- edition-agy-only-end -->. Name the **honest floor**: if an asset, font, or browser ceiling blocks part of the target, report the measured limit honestly with evidence instead of faking compliance.

## Brief & Immediate Execution

Output the upgraded delusional frontend brief in a single concise fenced block, then execute immediately—do NOT stop or wait for reconfirmation unless a required credential/API key is missing or an irreversible destructive action needs approval. Ground the brief in:

- Chosen frontend delusional lever(s) and concrete visual/motion target
- Existing screen, route, or component baseline
- Ironclad `320/375/768/1280/1440px` + `1366x768`, contrast, reduced-motion, and control invariants
- `designer-craft-gate.cjs` + browser screenshot/DOM proof bar (and honest-floor rule)
