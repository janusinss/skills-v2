> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Greenfield Design & Development Pipeline (`starting-brandnew.md`)

Build a validated web app from an empty workspace across 7 bounded phases (Phases 0-6).

## Phase 0: Pre-Flight Guard
1. Check whether `./DESIGN.md` or `./PRODUCT.md` exists in the project root.
2. If either exists, use user clarification to confirm reuse, overwrite, or abort before editing.
3. Reuse `DESIGN.md` -> skip Phase 1; reuse `PRODUCT.md` -> skip Phase 2.

## Phase 1: Visual Foundation & `DESIGN.md` (Seed Upfront)
1. **Visual Path & Track:** Seed `./DESIGN.md` before the first UI edit via one path:
   - **Brand Preset ([awesome-design-md](../skills/awesome-design-md/SKILL.md)):** Match the prompt against the 84 systems in `.codex/skills/awesome-design-md/design-md/`, offer up to 5 fits (e.g., `linear.app`, `stripe`, `apple`, `vercel`, `supabase`), and copy the chosen `DESIGN.md` to `./DESIGN.md`.
   - **Trade-Matched Deal ([design-taste-frontend](../skills/design-taste-frontend/SKILL.md)):** Track A (static editorial HTML) runs `start.mjs deal --arm-gate` (or `gate.mjs --start`) + `css`/`brand`; Track B/C (React/Next.js/Vite/Astro/SvelteKit) runs `start.mjs deal --no-gate` + `css`/`brand` (`.taste-skill/build.json` stays unarmed). Seed tokens into `./DESIGN.md`.
2. **Batched Discovery (when the existing user instructions leave a material choice unresolved):** Combine unresolved Phase 1-2 choices (visual path/system, product intent, landing layout, stack) in one prompt.

## Phase 2: Product Truth & Architecture
1. **Scope & Stack (when the existing user instructions leave a material choice unresolved):** Capture concept, audience, problem, and stack per [frontend.md](frontend.md) Stage 1 (plus Next.js Route Handlers/Server Actions, FastAPI + SQLAlchemy 2.0, or Go + PostgreSQL/Prisma/Drizzle when persistence is needed).
2. **Landing Layout Gate:** For marketing sites/storefronts without a custom brief (skip dashboards/internal tools), offer:
   - Standard Landing Page: sticky header, interactive hero preview, telemetry bar, asymmetric bento grid, demo sandbox, conversion CTA, multi-column footer.
   - Hero-First Catalog / Storefront: hero banner, primary search/filter bar, item grid, platform stats bar, directory footer.
3. **Write `PRODUCT.md` & Plan:** Run [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [prompt-enhancer](../skills/prompt-enhancer/SKILL.md) (Sections 1-5 -> `./PRODUCT.md`; Section 6 = contract). Scout existing files via [explorer](../agents/explorer.md) and plan with [architect](../agents/architect.md) + [spec-driven-delivery](../skills/spec-driven-delivery/SKILL.md).

## Phase 3: Direction & Visitor-Mode Synthesis
Follow [frontend.md](frontend.md) Stage 2 to resolve Track (A/B/C), Visitor Mode, Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md` with zero preamble.

## Phase 4: Component Structure & Token Theming
1. Build primitives with [ui-styling](../skills/ui-styling/SKILL.md) and [frontend.md](frontend.md) Stage 1 (including `modern-web-guidance` Baseline checks); bind colors, type, radii, and spacing to `:root` variables from `DESIGN.md`.
2. Enforce [frontend.md](frontend.md) Stage 2 (`design-taste-frontend` + [impeccable](../skills/impeccable/SKILL.md)), [UI_Always.md](UI_Always.md), [MOTION.md](MOTION.md), [web-accessibility](../skills/web-accessibility/SKILL.md), and [anti-ai-slop](../skills/anti-ai-slop/SKILL.md).

## Phase 5: P0 Implementation & Rapid Edit Loop
1. **Ship P0 Scope:** Build only the **P0 roadmap** from `PRODUCT.md` (defer P1-P3) per [frontend.md](frontend.md) Stages 1-2, [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md), and [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).
2. **Rapid Edit Loop:** During iterative edits, run Turbo structural checks (`--audit --no-screenshots --viewports 5 --touch-targets --a11y --block-third-party --block-media`, plus `--batch`/`--ax`) per [UI_Always.md](UI_Always.md#7-browser-verification-policy).
3. **Sync `DESIGN.md`:** Run [impeccable/reference/document.md](../skills/impeccable/reference/document.md) post-build to sync final tokens/components into `./DESIGN.md`.

## Phase 6: Cleanup, Completion Visual Gate & Craft Eval
1. **Cleanup & Gates:** Drop dead code/imports; verify via [lint-and-validate](../skills/lint-and-validate/SKILL.md), [code-reviewer](../agents/code-reviewer.md), and [frontend.md](frontend.md) Stage 3 gates (`impeccable detect .`, `designer-craft-gate.cjs`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` only). Remediate in one pass and re-verify.
2. **Completion Visual Gate & Eval:** Run the full 5-viewport visual pass (`--audit --screenshots scratch --viewports 5 --format png-fast --touch-targets --a11y`, keeping fonts/images) per [UI_Always.md](UI_Always.md#7-browser-verification-policy) (`e2e-runner` for persistent CI suites only), then score craft via [agent-evaluator](../agents/agent-evaluator.md) ([agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)).
3. **Git Hygiene:** Confirm `.gitignore` ignores `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`. Never run `git commit` unless requested.
