---
trigger: model_decision
description: Greenfield web app pipeline for empty workspaces. Activate when starting a new web app or site from scratch.
---

# Greenfield Pipeline (`starting-brandnew.md`)

## Phase 0: Pre-Flight
- Check `./DESIGN.md` & `./PRODUCT.md`; if present, `ask_question` (reuse/overwrite/abort). Reuse skips Phase 1 or 2.
<!-- why: Silent overwrites discard curated brand tokens and product specs | repro: node tools/verify-modes.mjs | expires: never -->

## Phase 1: Visual Foundation
- Seed `./DESIGN.md` before UI edits ([frontend.md](./frontend.md) S1–2):
  - Motion/Lab: [motionsites](../skills/motionsites-web-builder/SKILL.md) (1 signature + 2–4 mechanics; `scratch/variant-lab.html` pairwise A/B).
  - Direction: [design-taste](../skills/design-taste-frontend/SKILL.md) v2.6 (`style.mjs`, `look.mjs --assets`, `start.mjs deal`) or [extract-taste](../skills/extract-taste/SKILL.md) (`Ref A + Ref B` -> `./DESIGN.md`).
- Batch unresolved choices in one `ask_question`.

## Phase 2: Product Truth
- Scope concept/stack (`frontend.md` S1; optional [deep-research](../skills/deep-research/SKILL.md)).
- Landing layout (skip dashboards/tools):
  <!-- edition-agy-only-start -->
  - NB3 2.5D/3D World (AGY default): React 19 + TS + Tailwind v4 / Next.js ([nano-banana.md](./nano-banana.md)).
  <!-- edition-agy-only-end -->
  - Standard Landing: sticky header, hero, telemetry, bento, sandbox, CTA, footer.
  - Hero-First Catalog: hero, search/filter, grid, stats, footer.
- Write `./PRODUCT.md` via [pe-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [pe-full](../skills/prompt-enhancer/SKILL.md). Scout [explorer](../agents/explorer.md); plan [architect](../agents/architect.md) + [spec](../skills/spec-driven-delivery/SKILL.md).

## Phase 3–5: Build & P0 Loop
- Build primitives via [ui-styling](../skills/ui-styling/SKILL.md) (`:root` from `DESIGN.md`) + [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) (`@theme`/`@container`), following [impeccable](../skills/impeccable/SKILL.md), [UI_Always](./UI_Always.md), [MOTION](./MOTION.md), [a11y](../skills/web-accessibility/SKILL.md), [slop](../skills/anti-ai-slop/SKILL.md), [copy](../skills/avoid-ai-writing/SKILL.md).
- Ship **P0** only; Rapid Loop ([UI_Always §7](./UI_Always.md#7-browser-verification-policy)); sync `./DESIGN.md` ([doc](../skills/impeccable/reference/document.md)).

## Phase 6: Gates & Eval
- Drop dead code; run [lint](../skills/lint-and-validate/SKILL.md), [code-reviewer](../agents/code-reviewer.md), `frontend.md` S3, [seo.md](./seo.md) (indexed), and 3-Axis 5-viewport QA (`UI_Always §7`; `e2e-runner` CI only); score [agent-evaluator](../agents/agent-evaluator.md) ([self-eval](../skills/agent-self-evaluation/SKILL.md)).
- `.gitignore`: `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`. Never commit unasked.
