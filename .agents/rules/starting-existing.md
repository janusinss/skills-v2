---
trigger: model_decision
description: Brownfield UI audit and redesign pipeline. Activate when auditing, refactoring, or redesigning an existing frontend repo.
---

# Existing Codebase Pipeline (`starting-existing.md`)

## Phase 0: Pre-Flight
- Inspect stack first; `npm init -y` only for JS/TS missing `package.json` (never PHP/Python/Go/Rust).
- `.gitignore`: `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json` (keep `.impeccable/design.json`).

## Phase 1: Audit & Extract
- Scout [explorer](../agents/explorer.md), run `impeccable detect .`, extract tokens via [doc](../skills/impeccable/reference/document.md).
- Seed `./DESIGN.md` (if present, `ask_question` before overwrite/merge); keep Stitch headings (`Overview`..`Do's and Don'ts`) and `.impeccable/design.json`.
<!-- why: Dropping Stitch headings or .impeccable/design.json breaks downstream impeccable tooling sync | repro: impeccable detect . | expires: never -->
- Map boundaries via [architect](../agents/architect.md). Run [modern-web](../skills/modern-web-guidance/SKILL.md) `legacy-scan` only for broad modernization.

## Phase 2: Direction (`ask_question` if unspecified)
- **A (Overhaul):** [motionsites](../skills/motionsites-web-builder/SKILL.md) (`scratch/variant-lab.html`, pairwise `A vs B` & `B vs A`) + [design-taste](../skills/design-taste-frontend/SKILL.md) or `extract-taste` remix.
- **B (Polish):** keep `DESIGN.md`; refine via `design-taste` + [impeccable](../skills/impeccable/SKILL.md). Use [unslop](../skills/unslop/SKILL.md) (`snapshot.mjs`, `story.mjs`, `cjk.md`, `rtl.md`) for vibecoded UI, URLs, dashboards, RTL, or CJK.
- **C (Remix):** [extract-taste](../skills/extract-taste/SKILL.md) (`Ref A + Ref B`, `canvas/annotate.js` -> `./DESIGN.md`) + optional Variant Lab (pairwise `A vs B` & `B vs A`).
<!-- edition-agy-only-start -->
- **D (NB3 Upgrade):** keep layout/tokens/logic; [nano-banana.md](./nano-banana.md) + [nb3-assets](../skills/nano-banana-assets/SKILL.md) (`audit_slots.mjs` -> cutouts/plates/SVGs or 1 hero `<RelightCanvas>`).
<!-- edition-agy-only-end -->

## Phase 3–5: Redesign & P0 Loop
- Reuse/extract `./PRODUCT.md` via [pe-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [pe-full](../skills/prompt-enhancer/SKILL.md); keep existing framework unless asked.
- Apply `DESIGN.md`, [UI_Always](./UI_Always.md), [MOTION](./MOTION.md), [slop](../skills/anti-ai-slop/SKILL.md), [copy](../skills/avoid-ai-writing/SKILL.md), `unslop`, [a11y](../skills/web-accessibility/SKILL.md). Ship **P0** first; Rapid Loop (`UI_Always §7`).
- Drop dead CSS/code, sync `DESIGN.md` (`doc`), review [code-reviewer](../agents/code-reviewer.md).

## Phase 6: Gates & Eval
- Run `frontend.md` S3, [seo.md](./seo.md) (public), `edit-receipt.js` + `look.mjs` (before/after proof), and **3-Axis 5-viewport QA** (`UI_Always §7`; `e2e-runner` CI only); score [agent-evaluator](../agents/agent-evaluator.md) ([self-eval](../skills/agent-self-evaluation/SKILL.md)). Never commit unasked.
