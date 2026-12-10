---
trigger: model_decision
description: Existing codebase design and remediation pipeline. Activate when auditing, refactoring, or redesigning an existing web application or frontend codebase.
---

# Existing Codebase Design & Remediation Pipeline (`starting-existing.md`)

Bring an existing frontend codebase to validated token and browser-quality compliance across 7 bounded phases (Phases 0-6).

## Phase 0: Pre-Flight & Environment Setup
1. **Stack Check:** Inspect the repo first. Run `npm init -y` only in JS/TS repos missing `package.json`; never in PHP, Python, Go, Rust, or other non-Node repos. Preserve existing scripts.
2. **Git Hygiene:** Ensure `.gitignore` covers `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json` (keeping `.impeccable/design.json` trackable if desired).

## Phase 1: Codebase Audit & Baseline Extraction
1. **Recon & Extract:** Scout templates/styles/components with [explorer](../agents/explorer.md), run `.agents/skills/impeccable/scripts/impeccable detect .` (Windows: `impeccable.cmd`), and extract colors, typography, spacing, radii, elevation, and components via [impeccable/reference/document.md](../skills/impeccable/reference/document.md) (Scan mode).
2. **Seed `DESIGN.md`:** If `./DESIGN.md` exists, show it and ask whether to refresh, overwrite, or merge; never overwrite silently. Use Stitch YAML frontmatter (`name`, `description`, `colors`, `typography`, `rounded`, `spacing`, `components`), canonical headings (`Overview`, `Colors`, `Typography`, `Layout`, `Elevation & Depth`, `Shapes`, `Components`, `Do's and Don'ts`), and store extensions in `.impeccable/design.json`.
3. **Architecture & Legacy Scan:** Map coupled boundaries via [architect](../agents/architect.md). Run [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`legacy-scan`) **only** for broad full-codebase modernization; skip on scoped edits.

## Phase 2: Target Aesthetic Direction
Choose one path with the user (`ask_question` when unspecified):
1. **Path A (Full Overhaul):** Set a new visual world via [motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md) (1 signature + 2–4 recipes from `references/techniques/INDEX.md` + `references/craft.md`) and [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) (`start.mjs deal --no-gate` for Track B/C; `--arm-gate`/`gate.mjs --start` for Track A static sites only; `css`/`brand`, `layout-v4.md`, `copy-voice.md`). Confirm before replacing `./DESIGN.md` and keep Stitch headings.
2. **Path B (Incremental Polish):** Keep extracted `DESIGN.md`; refine palette, type, and copy in place via `design-taste-frontend` (`--no-gate`, `layout-v4.md`, `copy-voice.md`) while [impeccable](../skills/impeccable/SKILL.md) (`document.md`, `layout.md`, `craft-floor.md`, `detect`) owns extraction, layout, polish, and `.impeccable/design.json`. Use [unslop](../skills/unslop/SKILL.md)'s 9 redline passes for vibecoded screens, live URLs (`snapshot.mjs`), dashboards/charts, or RTL (`rtl.md`).
3. **Path C (Reference Extraction):** [extract-taste](../skills/extract-taste/SKILL.md) (`taste/<slug>/` specimen -> seed `./DESIGN.md`).
<!-- edition-agy-only-start -->
4. **Path D (Zero-Refactor NB3 Visual Upgrade):** Keep existing layout, tokens, routing, and logic untouched; follow [nano-banana.md](./nano-banana.md) + [nano-banana-assets](../skills/nano-banana-assets/SKILL.md) (`audit_slots.mjs` KEEP-vs-UPGRADE Slot Manifest -> user approves slots -> drop in palette-locked cutouts, plates, SVGs, or one isolated hero `<RelightCanvas>`).
<!-- edition-agy-only-end -->

## Phase 3–5: Product Truth, Scoped Redesign & Rapid Loop
1. **Scope & Direction:** Reuse/extract `./PRODUCT.md` (Sections 1–5; Section 6 = contract) via [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [prompt-enhancer](../skills/prompt-enhancer/SKILL.md), sequence remediation via [architect](../agents/architect.md), and synthesize Track/Visitor Mode per [frontend.md](./frontend.md) Stage 2.
2. **Preserve Stack & Ship P0:** Keep the existing framework unless migration is requested. Apply `DESIGN.md`, [UI_Always.md](./UI_Always.md), [MOTION.md](./MOTION.md) + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md), [anti-ai-slop](../skills/anti-ai-slop/SKILL.md), [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md), `unslop` (when applicable), and [web-accessibility](../skills/web-accessibility/SKILL.md). Ship **P0** first (defer P1–P3), running Rapid Loop checks per [UI_Always.md](./UI_Always.md#7-browser-verification-policy).
3. **Cleanup & Sync:** Remove dead CSS/code, sync tokens to `./DESIGN.md` (`impeccable/reference/document.md`), and review via [code-reviewer](../agents/code-reviewer.md).

## Phase 6: Craft Gates, Visual Verification & Eval
1. **Static, Visual & Eval Gates:** Run [frontend.md](./frontend.md) Stage 3 (32-check `designer-craft-gate.cjs`, `impeccable detect`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` only) and the 5-viewport Completion Visual Pass per [UI_Always.md](./UI_Always.md#7-browser-verification-policy) (`e2e-runner` for CI suites only), then score via [agent-evaluator](../agents/agent-evaluator.md) ([agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)).
2. **Git Hygiene:** Confirm `.gitignore` still matches Phase 0. Never commit unless requested.
