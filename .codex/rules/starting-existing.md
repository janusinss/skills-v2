> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Existing Codebase Design & Remediation Pipeline (`starting-existing.md`)

Bring an existing frontend codebase to validated token and browser-quality compliance across 7 bounded phases (Phases 0-6).

## Phase 0: Pre-Flight & Environment Setup
1. **Stack Check:** Inspect the repo first. Run `npm init -y` only in JS/TS repos missing `package.json`; never in PHP, Python, Go, Rust, or other non-Node repos. Preserve existing scripts.
2. **Git Hygiene:** Ensure `.gitignore` covers `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json` (keeping `.impeccable/design.json` trackable if desired).

## Phase 1: Codebase Audit & Baseline Extraction
1. **Recon & Extract:** Scout templates/styles/components with [explorer](../agents/explorer.md), run `.codex/skills/impeccable/scripts/impeccable detect .` (Windows: `impeccable.cmd`), and extract colors, typography, spacing, radii, elevation, and components via [impeccable/reference/document.md](../skills/impeccable/reference/document.md) (Scan mode).
2. **Seed `DESIGN.md`:** If `./DESIGN.md` exists, show it and ask whether to refresh, overwrite, or merge; never overwrite silently. Use Stitch YAML frontmatter (`name`, `description`, `colors`, `typography`, `rounded`, `spacing`, `components`), canonical headings (`Overview`, `Colors`, `Typography`, `Layout`, `Elevation & Depth`, `Shapes`, `Components`, `Do's and Don'ts`), and store extensions in `.impeccable/design.json`.
3. **Architecture & Legacy Scan:** Map coupled boundaries via [architect](../agents/architect.md). Run [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`legacy-scan`) **only** for broad full-codebase modernization; skip on scoped edits.

## Phase 2: Target Aesthetic Direction
Choose one path with the user (when unspecified):
1. **Path A (Full Overhaul):** Set a new visual world via [awesome-design-md](../skills/awesome-design-md/SKILL.md) (up to 5 presets) or [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) (`start.mjs deal --no-gate` for Track B/C; `--arm-gate`/`gate.mjs --start` for Track A static sites only; `css`/`brand`, `layout-v4.md`, `copy-voice.md`). Confirm before replacing `./DESIGN.md` and keep Stitch headings.
2. **Path B (Incremental Polish):** Keep extracted `DESIGN.md`; refine palette, type, and copy in place via `design-taste-frontend` (`--no-gate`, `layout-v4.md`, `copy-voice.md`) while [impeccable](../skills/impeccable/SKILL.md) (`document.md`, `layout.md`, `craft-floor.md`, `detect`) owns extraction, layout, polish, and `.impeccable/design.json`. Use [unslop](../skills/unslop/SKILL.md)'s 9 redline passes for vibecoded screens, live URLs (`snapshot.mjs`), dashboards/charts, or RTL (`rtl.md`).

## Phase 3: Product Truth & Scope
1. Reuse/refine `PRODUCT.md` via [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [prompt-enhancer](../skills/prompt-enhancer/SKILL.md); if absent, extract intent/workflows from code and write Sections 1-5 to `./PRODUCT.md`.
2. Use Section 6 (Master Prompt) as the contract and sequence phased remediation via [architect](../agents/architect.md).

## Phase 4: Direction & Visitor-Mode Synthesis
Follow [frontend.md](frontend.md) Stage 2 to resolve Track (A/B/C), Visitor Mode, Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md` with zero preamble.

## Phase 5: Scoped Redesign & Rapid Edit Loop
1. **Preserve Stack & Ship P0:** Keep the existing framework unless migration is requested. Follow [frontend.md](frontend.md) Stages 1-2, `DESIGN.md`, [UI_Always.md](UI_Always.md), [MOTION.md](MOTION.md) + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md), [anti-ai-slop](../skills/anti-ai-slop/SKILL.md), [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md), `unslop` (when applicable), and WCAG 2.2 checks via [web-accessibility](../skills/web-accessibility/SKILL.md). Ship **P0** first; defer P1-P3.
2. **Rapid Edit Loop:** During iterative edits, run Turbo structural checks (`--audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media`, plus `--batch`/`--ax`) per [UI_Always.md](UI_Always.md#7-browser-verification-policy).
3. **Cleanup, Sync & Review:** Remove dead code, duplicate CSS, and wrapper debt; sync final tokens to `./DESIGN.md` via `impeccable/reference/document.md`; verify with [code-reviewer](../agents/code-reviewer.md) and [architect](../agents/architect.md).

## Phase 6: Completion Visual Gate & Craft Eval
1. **Static & Copy Gates:** Run [frontend.md](frontend.md) Stage 3 gates (`impeccable detect .`, `designer-craft-gate.cjs`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` only), fix in one pass, and re-verify.
2. **Completion Visual Gate & Eval:** Run the full 5-viewport visual pass (`--audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`, keeping fonts/images) per [UI_Always.md](UI_Always.md#7-browser-verification-policy) (`e2e-runner` for persistent CI suites only), then score craft via [agent-evaluator](../agents/agent-evaluator.md) ([agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)).
3. **Git Hygiene:** Confirm `.gitignore` still matches Phase 0. Never run `git commit` unless requested.
