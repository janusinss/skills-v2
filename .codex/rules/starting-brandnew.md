> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Greenfield Design & Development Pipeline (`starting-brandnew.md`)

Build a validated web app from an empty workspace across 7 bounded phases (Phases 0-6).

## Phase 0: Pre-Flight Guard
1. Check whether `./DESIGN.md` or `./PRODUCT.md` exists in the project root.
2. If either exists, use user clarification to confirm reuse, overwrite, or abort before editing.
3. Reuse `DESIGN.md` -> skip Phase 1; reuse `PRODUCT.md` -> skip Phase 2.

## Phase 1: Visual Foundation & `DESIGN.md` (Seed Upfront)
1. **Visual Path & Track:** Seed `./DESIGN.md` before the first UI edit via one path:
   - **Cinematic Signature & Craft ([motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md)):** Pair 1 signature + 2–4 quiet supporting techniques (`<= 1` heavy effect) from its 59-recipe library (`references/techniques/INDEX.md`) + `references/craft.md` (with optional 3–5 Variant Lab prototypes in `scratch/variant-lab.html` for the 1 signature moment) with `start.mjs deal` or [extract-taste](../skills/extract-taste/SKILL.md) to seed `./DESIGN.md`.
   - **Trade-Matched Deal ([design-taste-frontend](../skills/design-taste-frontend/SKILL.md)):** Track A (static editorial HTML) runs `start.mjs deal --arm-gate` (or `gate.mjs --start`) + `css`/`brand`; Track B/C (React/Next.js/Vite/Astro/SvelteKit) runs `start.mjs deal --no-gate` + `css`/`brand` (`.taste-skill/build.json` stays unarmed). Seed tokens into `./DESIGN.md`.
   - **Reference Extraction & Remix ([extract-taste](../skills/extract-taste/SKILL.md)):** Build `taste/<slug>/` specimen (single-source or `Ref A + Ref B` cross-reference remix) -> seed `./DESIGN.md`.
2. **Batched Discovery (when the existing user instructions leave a material choice unresolved):** Combine unresolved Phase 1-2 choices (visual path/system, product intent, landing layout, stack) in one prompt.

## Phase 2: Product Truth & Architecture
1. **Scope & Stack (when the existing user instructions leave a material choice unresolved):** Capture concept, audience, problem, and stack per [frontend.md](frontend.md) Stage 1 (plus Next.js Route Handlers/Server Actions, FastAPI + SQLAlchemy 2.0, or Go + PostgreSQL/Prisma/Drizzle when persistence is needed).
2. **Landing Layout Gate:** For marketing sites/storefronts without a custom brief (skip dashboards/internal tools), offer:
   - **Immersive 2.5D/3D NB3 World (Designer Mode Creative Default for brand/story/launch sites):** full-bleed Nano Banana 3 photographic chapters on every viewport ([nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md)), Vite + React 19 + TS + Tailwind CSS v4 (or Next.js App Router), zero flat boxed-photo fallback bands, optional pixel-aligned depth/normal WebGL2 relighting (`<RelightCanvas>`) and at most one single-section scroll-scrubbed `<MorphCanvas>` beat.
   - Standard Landing Page: sticky header, interactive hero preview, telemetry bar, asymmetric bento grid, demo sandbox, conversion CTA, multi-column footer.
   - Hero-First Catalog / Storefront: hero banner, primary search/filter bar, item grid, platform stats bar, directory footer.
3. **Write `PRODUCT.md` & Plan:** Run [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) or [prompt-enhancer](../skills/prompt-enhancer/SKILL.md) (Sections 1-5 -> `./PRODUCT.md`; Section 6 = contract). Scout existing files via [explorer](../agents/explorer.md) and plan with [architect](../agents/architect.md) + [spec-driven-delivery](../skills/spec-driven-delivery/SKILL.md).

## Phase 3–5: Direction, Token Build & P0 Edit Loop
1. **Synthesize & Theme:** Follow [frontend.md](frontend.md) Stages 1–2 to resolve Track (A/B/C), Visitor Mode, and tokens with zero preamble. Build primitives via [ui-styling](../skills/ui-styling/SKILL.md) (binding `:root` variables from `DESIGN.md`) and enforce `design-taste-frontend`, [impeccable](../skills/impeccable/SKILL.md), [UI_Always.md](UI_Always.md), [MOTION.md](MOTION.md) + [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md), [web-accessibility](../skills/web-accessibility/SKILL.md), [anti-ai-slop](../skills/anti-ai-slop/SKILL.md), and [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md).
2. **Ship P0 & Iterate:** Ship only **P0** from `PRODUCT.md` (defer P1–P3), running Rapid Loop structural checks per [UI_Always.md](UI_Always.md#7-browser-verification-policy). Sync final tokens into `./DESIGN.md` via [impeccable/reference/document.md](../skills/impeccable/reference/document.md).

## Phase 6: Cleanup, Craft Gates & Eval
1. **Gates & Review:** Drop dead code/imports; verify via [lint-and-validate](../skills/lint-and-validate/SKILL.md), [code-reviewer](../agents/code-reviewer.md), and [frontend.md](frontend.md) Stage 3 (32-check `designer-craft-gate.cjs`, `impeccable detect`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` only).
2. **Visual Gate & Eval:** Run the 5-viewport Completion Visual Pass per [UI_Always.md](UI_Always.md#7-browser-verification-policy) (`e2e-runner` for CI suites only) and score via [agent-evaluator](../agents/agent-evaluator.md) ([agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)).
3. **Git Hygiene:** Ensure `.gitignore` excludes `node_modules/`, `scratch/`, `test-results/`, `tests/screenshots/`, `.impeccable/*.png`, `.impeccable/live/`, `.impeccable/config.local.json`. Never commit unless requested.
