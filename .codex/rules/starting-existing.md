> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Existing Codebase Design & Remediation Pipeline (`starting-existing.md`)

Bring an existing frontend codebase to validated token and browser-quality compliance across these 7 bounded phases (Phases 0-6).

---

## Phase 0: Pre-Flight & Environment Setup
1. **Stack & Manifest Check:** Inspect the stack first. Run `npm init -y` only in JS/TS repos missing `package.json`; never run it in PHP, Python, Go, Rust, or other non-Node repos. Preserve existing scripts.
2. **Browser Verification:** Follow [UI_Always.md](UI_Always.md#7-browser-verification-policy) for all browser audits.
3. **Git Hygiene:** Verify `.gitignore` exists (create if absent) and ignores `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, and `.impeccable/config.local.json`.

---

## Phase 1: Codebase Audit & Baseline Extraction
1. **Reconnaissance & Detection:** Run [explorer](../agents/explorer.md) across templates, styles, and components, and run `.codex/skills/impeccable/scripts/impeccable detect .` (Windows: `impeccable.cmd`).
2. **Extract Existing System:** Follow [impeccable/reference/document.md](../skills/impeccable/reference/document.md) (Scan mode) to extract colors, typography, spacing, radii, elevation, and components.
3. **Seed Canonical `DESIGN.md`:** If `./DESIGN.md` exists, show it first and ask whether to refresh, overwrite, or merge; never overwrite silently.
   - Use Stitch YAML frontmatter (`name`, `description`, `colors`, `typography`, `rounded`, `spacing`, `components`) and canonical headings (`Overview`, `Colors`, `Typography`, `Layout`, `Elevation & Depth`, `Shapes`, `Components`, `Do's and Don'ts`).
   - Store schema extensions (shadows, motion, breakpoints, snippets) in `.impeccable/design.json`.
4. **Architecture & Scoped Legacy Checks:**
   - Map coupled boundaries and migration blueprints with [architect](../agents/architect.md).
   - Run [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`legacy-scan`) **only** for broad full-codebase modernization requests; never on targeted audits or scoped edits.

---

## Phase 2: Target Aesthetic Direction
Choose one path with the user (when unspecified):
1. **Path A (Full Overhaul):** Establish a replacement visual world via [awesome-design-md](../skills/awesome-design-md/SKILL.md) (up to 5 presets) or [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) (`start.mjs deal --no-gate` for Track B/C React/Next.js/Vite apps; `start.mjs deal --arm-gate` or `gate.mjs --start` only for Track A static editorial sites; plus `css`/`brand`, `layout-v4.md`, `copy-voice.md`).
   - Confirm before replacing `./DESIGN.md` and keep canonical Stitch headings.
2. **Path B (Incremental Polish):** Keep extracted `DESIGN.md` and refine palette, typography, and copy in place via [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) (`start.mjs deal --no-gate`, `layout-v4.md`, `copy-voice.md`).
   - Let [impeccable](../skills/impeccable/SKILL.md) (`document.md`, `layout.md`, `craft-floor.md`, `detect`) own baseline extraction, layout structure, and polish, regenerating `.impeccable/design.json` alongside it.
   - For vibecoded screens, live URLs (`snapshot.mjs`), dashboard/chart cleanup, or RTL layouts (`rtl.md`), apply [unslop](../skills/unslop/SKILL.md)'s 9 ordered redline passes.

---

## Phase 3: Product Truth & Scope ([prompt-enhancer](../skills/prompt-enhancer/SKILL.md))
1. **Existing `PRODUCT.md`:** Confirm reuse or refine via [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [prompt-enhancer](../skills/prompt-enhancer/SKILL.md).
2. **Absent `PRODUCT.md`:** Extract intent, audience, and workflows from the codebase, run the matching enhancer, and write Sections 1-5 to `./PRODUCT.md`.
3. **Execution Plan:** Use Section 6 (Master Prompt) as the contract and sequence phased remediation tasks with [architect](../agents/architect.md).

---

## Phase 4: Direction & Visitor-Mode Synthesis
Follow [frontend.md](frontend.md) Stage 2 to align Track (A/B/C), Visitor Mode, Page Type, Audience, Visual World, and Constraints directly from `PRODUCT.md` and `DESIGN.md` without a preamble.

---

## Phase 5: Scoped Redesign & Remediation
1. **Preserve Stack & Follow [frontend.md](frontend.md) Stages 1-2:** Keep the existing framework unless a migration is requested (use Stage 1 for migrations or new modules).
   - Pair `design-taste-frontend` (visual identity, typography, palette, copy) with `impeccable` (`layout.md`, `craft-floor.md`, `operate.md`) for layout structure and ergonomics.
   - Apply `DESIGN.md`, [UI_Always.md](UI_Always.md), and [MOTION.md](MOTION.md) + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md).
   - Enforce [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) and [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md) across UI copy, pairing [unslop](../skills/unslop/SKILL.md) when redlining vibecoded screens, live URLs, or RTL layouts.
2. **Accessibility & Scope:** Audit WCAG 2.2 semantics and keyboard flows with [web-accessibility](../skills/web-accessibility/SKILL.md). Deliver **P0** remediation first; defer P1-P3 to later cycles.
3. **Cleanup, Sync & Review:** Remove dead code, duplicate stylesheets, and wrapper debt, sync final tokens back to `./DESIGN.md` via `impeccable/reference/document.md`, then verify with [code-reviewer](../agents/code-reviewer.md) and [architect](../agents/architect.md).

---

## Phase 6: Audit & Real-Browser Verification
1. **Static & Copy Gates:** Run `.codex/skills/impeccable/scripts/impeccable detect .` (Windows: `impeccable.cmd`) plus [frontend.md](frontend.md) Stage 3 gates (`designer-craft-gate.cjs`, `avoid-ai-writing-gate.js`, and opt-in `gate.mjs` for Track A only). Fix findings in one bounded pass and re-verify.
2. **Real-Browser Verification:** Run Chromium checks (`320`, `375`, `768`, `1280`, `1440px`) directly per [frontend.md](frontend.md) Stage 4 and [UI_Always.md](UI_Always.md#7-browser-verification-policy). Reserve `e2e-runner` for persistent CI E2E suites only.
3. **Git Hygiene:** Confirm `.gitignore` matches Phase 0 (keeping `.impeccable/design.json` trackable if desired while ignoring ephemeral `.impeccable/` files). Never run `git commit` unless requested.
