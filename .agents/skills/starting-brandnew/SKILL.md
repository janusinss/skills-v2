---
name: starting-brandnew
description: "Greenfield web app pipeline from DESIGN.md to P0 QA gates. Use when starting a new web app or site."
license: MIT
---

# Greenfield Pipeline (`starting-brandnew`)

## Phase 0: Pre-Flight
- Check `./DESIGN.md` & `./PRODUCT.md`; if present, `ask_question` (reuse/overwrite/abort). Reuse skips Phase 1 or 2.
<!-- why: Silent overwrites discard curated brand tokens and product specs | repro: node tools/verify-modes.mjs | expires: never -->

## Phase 1: Visual Foundation
- Seed `./DESIGN.md` before UI edits ([frontend.md](../../rules/frontend.md) S1–2):
  - Motion/Lab: [motionsites](../motionsites-web-builder/SKILL.md) (1 signature + 2–4 quiet supports; `scratch/variant-lab.html` when the signature is undecided).
  - Direction: [design-taste](../design-taste-frontend/SKILL.md) v2.6 (`style.mjs`, `look.mjs --assets`, `start.mjs deal`), [find-references](../find-references/SKILL.md) (moodboarding), [brandkit](../brandkit/SKILL.md) (visual identity), [image-to-code](../image-to-code/SKILL.md) (screenshot/Figma intake), or [extract-taste](../extract-taste/SKILL.md) (`Ref A + Ref B` -> `./DESIGN.md`).
- Batch unresolved choices in one `ask_question`.

## Phase 2: Product Truth
- Scope concept/stack (`frontend.md` S1; optional [deep-research](../deep-research/SKILL.md)).
- Landing layout (skip dashboards/tools):
  <!-- edition-agy-only-start -->
  - NB3 2.5D/3D World (AGY default): React 19 + TS + Tailwind v4 / Next.js ([nano-banana-parallax](../nano-banana-parallax/SKILL.md)).
  <!-- edition-agy-only-end -->
  - Derive sections from the visitor's questions, in the order they would ask them; there is no default sequence.
  - Name the page's one visual idea and its medium: photograph, image tool, or [code-drawn](../3d-web-experience/references/code-drawn-visuals.md).
- Write `./PRODUCT.md` via [pe-frontend](../prompt-enhancer-frontend/SKILL.md) or [pe-full](../prompt-enhancer/SKILL.md). Scout [explorer](../../agents/explorer.md); plan [architect](../../agents/architect.md) + [spec](../spec-driven-delivery/SKILL.md).

## Phase 3–5: Build & P0 Loop
- Load only the skills this build needs. Build primitives via [ui-styling](../ui-styling/SKILL.md) (`:root` from `DESIGN.md`) + [tailwind-patterns](../tailwind-patterns/SKILL.md) (`@theme`/`@container`) + [responsive-strategy](../responsive-strategy/SKILL.md), following [impeccable](../impeccable/SKILL.md), [UI_Always](../../rules/UI_Always.md), [MOTION](../../rules/MOTION.md), [a11y](../web-accessibility/SKILL.md), [slop](../anti-ai-slop/SKILL.md), [copy](../avoid-ai-writing/SKILL.md).
- Ship **P0** only; Rapid Loop ([UI_Always §7](../../rules/UI_Always.md#7-browser-verification-policy)); sync `./DESIGN.md` ([doc](../impeccable/reference/document.md)).

## Phase 6: Gates & Eval
- Drop dead code; run [lint](../lint-and-validate/SKILL.md), [code-reviewer](../../agents/code-reviewer.md), `frontend.md` S3, [seo-audit](../seo-audit/SKILL.md) (indexed), and 3-Axis 5-viewport QA (`UI_Always §7`; `e2e-runner` CI only); score [agent-evaluator](../../agents/agent-evaluator.md) ([self-eval](../agent-self-evaluation/SKILL.md)).
- `.gitignore`: `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`, `/references/`. Never commit unasked.
