---
trigger: model_decision
description: Greenfield web app pipeline for empty workspaces. Activate when starting a new web app or site from scratch.
---

# Greenfield Pipeline (`starting-brandnew.md`)

## Phase 0: Pre-Flight
- Check `./DESIGN.md` and `./PRODUCT.md`; if either exists, `ask_question` to reuse, overwrite, or abort (never overwrite silently).
- Reuse `DESIGN.md` -> skip Phase 1; reuse `PRODUCT.md` -> skip Phase 2.

## Phase 1: Visual Foundation
- Seed `./DESIGN.md` before first UI edit ([frontend.md](./frontend.md) Stages 1-2):
  - Motion craft: [motionsites](../skills/motionsites-web-builder/SKILL.md) (1 signature + 2-4 mechanics; optional Variant Lab `scratch/variant-lab.html`) + `design-taste-frontend` or `extract-taste`.
  - Trade deal: [design-taste](../skills/design-taste-frontend/SKILL.md) v2.6 (`style.mjs --type`/`--story`, `look.mjs --assets`, or kit `start.mjs deal` -> `./DESIGN.md`).
  - Reference/remix: [extract-taste](../skills/extract-taste/SKILL.md) (single-source or `Ref A + Ref B` remix -> `taste/<slug>/` -> `./DESIGN.md`).
- Batch unresolved Phase 1-2 choices (path, intent, layout, stack) in one `ask_question`.

## Phase 2: Product Truth
- Scope concept, audience, problem, and stack (`frontend.md` S1; optional [deep-research](../skills/deep-research/SKILL.md) for unfamiliar market/competitor/peer grounding; add Next.js Route Handlers/Server Actions, FastAPI + SQLAlchemy 2.0, or Go + PostgreSQL/Prisma/Drizzle if persistent).
- Landing Layout Gate (marketing/storefronts without brief; skip dashboards/tools):
  <!-- edition-agy-only-start -->
  - NB3 2.5D/3D World (AGY brand/story/launch default): React 19 + TS + Tailwind v4 / Next.js ([nano-banana.md](./nano-banana.md)).
  <!-- edition-agy-only-end -->
  - Standard Landing: sticky header, hero preview, telemetry, bento, sandbox, CTA, footer.
  - Hero-First Catalog: hero, search/filter, grid, stats, directory footer.
- Write `./PRODUCT.md` (S1-5; S6 = contract) via [pe-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [pe-full](../skills/prompt-enhancer/SKILL.md). Scout [explorer](../agents/explorer.md); plan [architect](../agents/architect.md) + [spec](../skills/spec-driven-delivery/SKILL.md).

## Phase 3-5: Build & P0 Loop
- Resolve Track/Visitor Mode (`frontend.md` S1-2). Build primitives via [ui-styling](../skills/ui-styling/SKILL.md) (`.tsx`/`.jsx` via `shadcn_add.py`, `:root` vars from `DESIGN.md`) + [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) (v4 `@theme` + `@container`), enforcing [impeccable](../skills/impeccable/SKILL.md), [UI_Always](./UI_Always.md), [MOTION](./MOTION.md) + [catalog](../resources/creative-libraries/interaction-catalog.md), [a11y](../skills/web-accessibility/SKILL.md), [slop](../skills/anti-ai-slop/SKILL.md), [copy](../skills/avoid-ai-writing/SKILL.md).
- Ship **P0** only (defer P1-P3), run Rapid Loop ([UI_Always §7](./UI_Always.md#7-browser-verification-policy)), and sync `./DESIGN.md` ([doc](../skills/impeccable/reference/document.md)).

## Phase 6: Gates & Eval
- Drop dead code; run [lint](../skills/lint-and-validate/SKILL.md), [code-reviewer](../agents/code-reviewer.md), `frontend.md` S3 (incl. v2.6 `look.mjs --full` peer check), and [seo.md](./seo.md) (indexed sites).
- Run 5-viewport audit (`UI_Always` §7; `e2e-runner` CI only); score [agent-evaluator](../agents/agent-evaluator.md) ([self-eval](../skills/agent-self-evaluation/SKILL.md)).
- `.gitignore`: exclude `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`. Never commit unless requested.
