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

Incremental frontend prompts produce safe templates. Asking to make visual craft and perceived speed 100x better forces real art direction, viewport-commanding composition, tactile depth, and GPU-smooth motion. Even landing a third of the way to a 100x target beats a 20% polish pass by an order of magnitude—as long as the push is locked to unbreakable layout and accessibility invariants and verified in a real browser.

Strictly for **frontend design and UI/UX craft** (visual, spatial, typographic, motion, perceptual speed). Never reframe a request into backend work, codebase deletion, or application-logic refactoring.

## Input

The task is whatever follows `/be-delusional` or `$be-delusional` (else the most recent UI/design request; if none, ask in one line and stop). Inside an existing project, briefly inspect active components, styles, tokens, and the rendered screen first so the brief targets real DOM surfaces and assets.

## Delusional, not reckless (or bloated)

- **Push craft ceiling, not scope:** Escalate composition, typography, art direction, motion, and perceived speed—never invent unasked pages or unrelated features.
- **Extreme ambition, ironclad invariants:** Lock `0` overflow/clipping at desktop (`1440x900`, `1366x768`) and mobile (`390x844`), WCAG AA contrast (`>= 4.5:1` body, `>= 3.0:1` display), `prefers-reduced-motion` parity, and `0` functional regressions on existing controls.
- **Concrete and falsifiable:** Ban fluff ("world-class", "clean modern UI"). Name exact visual transformations, viewport targets, frame budgets, and DOM/pixel checks.

## Steps

Before writing the brief, answer four questions concisely:

1. **The tame ceiling.** What safe template, flat card grid, or timid tweak is the request implicitly settling for?
2. **The frontend delusional lever.** Pick 1–2 reinforcing levers and state the concrete target:
   - **100x faster & better perceived craft** — GPU-composited `transform`/`opacity`/`clip-path` at `60-120fps`, `< 100ms` interaction response, `CLS = 0`.
   - **Spatial & Z-depth breakthrough** — Replace boxed templates and 50/50 splits with viewport-commanding full-bleed stages, 2.5D multi-plane Z-depth occlusion (foreground cutouts sandwiching monumental display type), scroll choreography, or live interactive canvases.
   - **Bespoke art direction & visual imagination** — Replace generic cards, stock placeholders, and AI-slop gradients with subject-authentic color worlds, custom art-directed photography/cutouts/layered SVGs, architectural type contrast, and tactile material depth.
   - **Visual zero-chrome subtraction** — Strip decorative eyebrows, fake badges/pills, nested card cages, button walls, and template filler (visual clutter only) so typography, imagery, negative space, and one primary action carry the screen.
   - **3–5 Variant Lab & Cross-Ref Remix** — Prototype 3–5 structurally distinct working mechanics side-by-side (`scratch/variant-lab.html`) or synthesize Ref A layout + Ref B transition instead of settling for the first safe motion draft; consider an interactive full-bleed scene switcher for tactile first-second engagement.
   <!-- edition-agy-only-start -->
   - **NB3 2.5D/3D vs Zero-Refactor Upgrade Router** — For greenfield or full-rebuild creative brand, launch, story, or portfolio escalations in Designer Mode, route to [nano-banana-parallax](../nano-banana-parallax/SKILL.md) (React 19 + TS + Tailwind v4 full-bleed multi-plane worlds + optional WebGL2 `<RelightCanvas>` or single-section `<MorphCanvas>` hold; refuse flat boxed-photo bands). For **existing** apps whose design system and layout stay intact, route to [nano-banana-assets](../nano-banana-assets/SKILL.md) (zero-refactor slot-audited NB3 cutouts, plates, SVGs, or isolated hero `<RelightCanvas>`).
   <!-- edition-agy-only-end -->
3. **The hard invariants.** Lock screen scope, `0` overflow/clipping at `1440x900`, `1366x768`, and `390x844`, WCAG AA contrast (`>= 4.5:1` body, `>= 3.0:1` display), `prefers-reduced-motion` parity, and `0` broken controls.
4. **The proof bar.** Require rendered browser screenshots plus DOM/pixel checks (`playwright-skill` or `agent-browser`<!-- edition-agy-only-start -->, plus NB3 alpha and `check-contrast` pixel verification for multi-plane/photo overlays<!-- edition-agy-only-end -->). Name the **honest floor**: if an asset, font, or browser ceiling blocks part of the target, report the measured limit honestly with evidence instead of faking compliance.

## Brief & Immediate Execution

Output the upgraded delusional frontend brief in a single concise fenced block, then execute immediately—do NOT stop or wait for reconfirmation unless a required credential/API key is missing or an irreversible destructive action needs approval. Ground the brief in:

- Chosen frontend delusional lever(s) and concrete visual/motion target
- Existing screen, route, or component baseline
- Ironclad layout, contrast, reduced-motion, and control invariants
- Browser screenshot + DOM/pixel proof bar (and honest-floor rule)
