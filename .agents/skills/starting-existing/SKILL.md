---
name: starting-existing
description: "Brownfield UI audit, token sync, and redesign pipeline. Use when auditing or redesigning an existing UI."
license: MIT
---

# Existing Codebase Pipeline (`starting-existing`)

## Phase 0: Pre-Flight
- Inspect stack first; `npm init -y` only for JS/TS missing `package.json` (never PHP/Python/Go/Rust).
- `.gitignore`: `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`, `/references/` (keep `.impeccable/design.json`).

## Phase 1: Audit & Extract
- Scout [explorer](../../agents/explorer.md), run `impeccable detect .`, extract tokens via [doc](../impeccable/reference/document.md).
- Seed `./DESIGN.md` (if present, `ask_question` before overwrite/merge); keep Stitch headings (`Overview`..`Do's and Don'ts`) and `.impeccable/design.json`.
<!-- why: Dropping Stitch headings or .impeccable/design.json breaks downstream impeccable tooling sync | repro: impeccable detect . | expires: never -->
- Map boundaries via [architect](../../agents/architect.md). Run [modern-web](../modern-web-guidance/SKILL.md) `legacy-scan` only for broad modernization.

## Phase 2: Direction (`ask_question` if unspecified)
- **A (Overhaul):** [motionsites](../motionsites-web-builder/SKILL.md) (`scratch/variant-lab.html`, pairwise `A vs B` & `B vs A`) + [design-taste](../design-taste-frontend/SKILL.md), [find-references](../find-references/SKILL.md) (moodboarding), [brandkit](../brandkit/SKILL.md) (identity), [image-to-code](../image-to-code/SKILL.md) (screenshot/Figma intake), or `extract-taste` remix.
- **B (Polish):** keep `DESIGN.md`; refine via `design-taste` + [impeccable](../impeccable/SKILL.md). Use [unslop](../unslop/SKILL.md) (`snapshot.mjs`, `story.mjs`, `cjk.md`, `rtl.md`) for vibecoded UI, URLs, dashboards, RTL, or CJK.
- **C (Remix):** [extract-taste](../extract-taste/SKILL.md) (`Ref A + Ref B`, `canvas/annotate.js` -> `./DESIGN.md`) + optional Variant Lab (pairwise `A vs B` & `B vs A`).
<!-- edition-agy-only-start -->
- **D (NB3 Upgrade):** keep layout/tokens/logic; [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md), [nb3-parallax](../nano-banana-parallax/SKILL.md) + [nb3-assets](../nano-banana-assets/SKILL.md) (`audit_slots.mjs` -> cutouts/plates/SVGs or 1 hero `<RelightCanvas>`).
<!-- edition-agy-only-end -->

## Phase 3–5: Redesign & P0 Loop
- Reuse/extract `./PRODUCT.md` via [pe-frontend](../prompt-enhancer-frontend/SKILL.md) or [pe-full](../prompt-enhancer/SKILL.md); keep existing framework unless asked.
- Apply `DESIGN.md`, [UI_Always](../../rules/UI_Always.md), [MOTION](../../rules/MOTION.md), [responsive-strategy](../responsive-strategy/SKILL.md), [slop](../anti-ai-slop/SKILL.md), [copy](../avoid-ai-writing/SKILL.md), `unslop`, [a11y](../web-accessibility/SKILL.md). Ship **P0** first; Rapid Loop (`UI_Always §7`).
- Drop dead CSS/code, sync `DESIGN.md` (`doc`), review [code-reviewer](../../agents/code-reviewer.md).

## Phase 6: Gates & Eval
- Run `frontend.md` S3, [seo-audit](../seo-audit/SKILL.md) (public), `edit-receipt.js` + `look.mjs` (before/after proof), and **3-Axis 5-viewport QA** (`UI_Always §7`; `e2e-runner` CI only); score [agent-evaluator](../../agents/agent-evaluator.md) ([self-eval](../agent-self-evaluation/SKILL.md)). Never commit unasked.
