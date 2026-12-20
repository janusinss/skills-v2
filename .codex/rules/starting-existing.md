> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.

# Existing Codebase Pipeline (`starting-existing.md`)

## Phase 0: Pre-Flight
- Stack check: inspect repo first. Run `npm init -y` only in JS/TS repos missing `package.json` (never PHP/Python/Go/Rust) and preserve existing scripts.
- `.gitignore`: exclude `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json` (keep `.impeccable/design.json`).

## Phase 1: Audit & Extract
- Scout [explorer](../agents/explorer.md), run `impeccable detect .` (`.codex/skills/impeccable/scripts/`, Win: `.cmd`), and Scan-extract tokens via [doc](../skills/impeccable/reference/document.md).
- Seed `./DESIGN.md`: if present, show it and user clarification (refresh/overwrite/merge, never overwrite silently). Keep Stitch frontmatter/headings (`Overview`..`Do's and Don'ts`) and `.impeccable/design.json`.
- Map boundaries via [architect](../agents/architect.md). Run [modern-web](../skills/modern-web-guidance/SKILL.md) (`legacy-scan`) only for broad modernization, skipping scoped edits.

## Phase 2: Direction
Pick one via user clarification if unspecified ([frontend.md](frontend.md) S2):
- Path A (Overhaul): [motionsites](../skills/motionsites-web-builder/SKILL.md) (1 signature + 2-4 mechanics; optional Variant Lab `scratch/variant-lab.html`) + [design-taste](../skills/design-taste-frontend/SKILL.md) or `Ref A + Ref B` remix (`extract-taste`). Confirm before replacing `./DESIGN.md`; keep Stitch headings.
- Path B (Polish): keep `DESIGN.md` and refine via `design-taste` + [impeccable](../skills/impeccable/SKILL.md). Use [unslop](../skills/unslop/SKILL.md) (9 passes, `snapshot.mjs`, `story.mjs` step-0 proof, `cjk.md`, Arabic/Hebrew `rtl.md`) for vibecoded UI, live URLs, dashboards, RTL, or CJK.
- Path C (Remix): [extract-taste](../skills/extract-taste/SKILL.md) single-source or `Ref A + Ref B` (`taste/<slug>/` + `canvas/annotate.js` -> `./DESIGN.md`), plus optional Variant Lab (`motionsites`).

## Phase 3-5: Redesign & P0 Loop
- Reuse/extract `./PRODUCT.md` (S1-5; S6 = contract) via [pe-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [pe-full](../skills/prompt-enhancer/SKILL.md), sequence with `architect`, and resolve Track/Visitor Mode (`frontend.md` S2).
- Keep existing framework unless migration requested. Apply `DESIGN.md`, [UI_Always](UI_Always.md), [MOTION](MOTION.md) + [catalog](../resources/creative-libraries/interaction-catalog.md), [slop](../skills/anti-ai-slop/SKILL.md), [copy](../skills/avoid-ai-writing/SKILL.md), `unslop`, [a11y](../skills/web-accessibility/SKILL.md). Ship **P0** first (defer P1-P3); Rapid Loop ([UI_Always §7](UI_Always.md#7-browser-verification-policy)).
- Drop dead CSS/code, sync `./DESIGN.md` (`doc`), review [code-reviewer](../agents/code-reviewer.md).

## Phase 6: Gates & Eval
- Run `frontend.md` S3, [seo.md](seo.md) (public/indexed sites), `avoid-ai-writing` `scripts/edit-receipt.js` & `design-taste-frontend` `look.mjs` (before/after copy/visual proof), and 5-viewport audit (`UI_Always` §7; `e2e-runner` CI only), then score [agent-evaluator](../agents/agent-evaluator.md) ([self-eval](../skills/agent-self-evaluation/SKILL.md)).
- Confirm `.gitignore` matches Phase 0. Never commit unless requested.
