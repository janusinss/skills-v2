---
trigger: model_decision
description: Active UI pipeline pairing design-taste-frontend (primary visual, typography, and palette director) with impeccable (layout, spatial rhythm, and craft floor), plus UI_Always.md and MOTION.md.
---

# Active Frontend Development Pipeline (`frontend.md`)

Enforce [UI_Always.md](./UI_Always.md) (layout/CSS), [MOTION.md](./MOTION.md) (3-track motion), and [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) (visual/copy).

## Core Task-Driven Skill Routing
Load only the 1-2 skills matching the active surface (`AGENTS.md` §2/§4 holds the full catalog):
- **Scoping & Tokens:** [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) · [awesome-design-md](../skills/awesome-design-md/SKILL.md) · [design-system](../skills/design-system/SKILL.md)
- **Visual Direction, Typography & Copy:** [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) · [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · [unslop](../skills/unslop/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md)
- **Layout Architecture, Ergonomics & Craft Floor:** [impeccable](../skills/impeccable/SKILL.md) (`layout.md`, `craft-floor.md`, `operate.md`, `adapt.md`, `polish.md`, `harden.md`, `detect`)
- **Frameworks & Styling:** [frontend-developer](../skills/frontend-developer/SKILL.md) · [ui-styling](../skills/ui-styling/SKILL.md) · [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) · [modern-web-guidance](../skills/modern-web-guidance/SKILL.md)
- **Motion, 3D & Media:** [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) · [scrollytelling](../skills/scrollytelling/SKILL.md) · [scroll-experience](../skills/scroll-experience/SKILL.md) · [3d-web-experience](../skills/3d-web-experience/SKILL.md) · [image-to-code](../skills/image-to-code/SKILL.md)
- **Browser QA, A11y & Review:** [playwright-skill](../skills/playwright-skill/SKILL.md) · [agent-browser](../skills/agent-browser/SKILL.md) · [web-accessibility](../skills/web-accessibility/SKILL.md) · [code-reviewer](../agents/code-reviewer.md) · [performance-profiling](../skills/performance-profiling/SKILL.md)

## Specialized Designer Skill Routing
Load these Designer-only skills only when the task matches their trigger:

| Skill | Trigger & Boundary |
| --- | --- |
| [brandkit](../skills/brandkit/SKILL.md) | Image-only brand-guideline bento boards, logo construction grids, and identity decks |
| [design](../skills/design/SKILL.md) | Off-web visual marketing assets (logos, CIP mockups, slide decks, banners, social graphics) |
| [ui-ux-pro-max](../skills/ui-ux-pro-max/SKILL.md) | Secondary reference lookup for chart types, UX heuristics, or extra palette/font ideas (`design-taste-frontend` + `impeccable` remain primary) |
| [imagegen-frontend-web](../skills/imagegen-frontend-web/SKILL.md) | Section-by-section website design comp images or user-approved custom hero visuals (strictly avoid neon/purple clichés) |
| [content-creator](../skills/content-creator/SKILL.md) | Brand-aligned blog articles, social copy, and editorial content calendars |
| [competitor-alternatives](../skills/competitor-alternatives/SKILL.md) | "Us vs Competitor" and "[Competitor] Alternative" comparison landing pages |
| [programmatic-seo](../skills/programmatic-seo/SKILL.md) | Data-driven SEO page templates, canonical rules, and structured-data generators at scale |
| [seo-audit](../skills/seo-audit/SKILL.md) | Technical and on-page SEO diagnostics (crawlability, CWV, indexation, canonicals, schema) |

---

## Conflict Tie-Breaker Table

When two Designer rules or skills appear to disagree, apply this exact precedence:

| # | Conflict Surface | Canonical Resolution |
| --- | --- | --- |
| 1 | **`DESIGN.md` Timing** | Seed tokens into `./DESIGN.md` upfront before the first UI edit (`awesome-design-md` or `start.mjs deal`); sync back after build via `impeccable/reference/document.md`. |
| 2 | **Photo Scrims & AI Hero Imagery** | Track A static editorial media blocks without overlaid text stay un-scrimmed; Track B/C text overlaid on photos requires a `>= 4.5:1` contrast scrim. Prefer real assets (`photos.mjs`/Unsplash/Pexels); any user-approved custom visuals via [imagegen-frontend-web](../skills/imagegen-frontend-web/SKILL.md) must avoid neon/purple clichés. |
| 3 | **Font Blacklists & Defaults** | Always ban `Inter`, `Roboto`, `Open Sans`, `Lato`, and `Arial`. Use `start.mjs deal` bespoke pairings and never repeat `impeccable` default fonts across unrelated projects. |
| 4 | **Track A vs Track B/C Ergonomics** | Track A (`.taste-skill/build.json` armed) uses `motion.md`, `100svh`, and `90ms` `translateY(1px) scale(.985)` press. Track B/C uses `MOTION.md`/`UI_Always.md`, `100dvh`, and `60ms` `scale(0.97)` press. Keep container nesting `<= 1` (`<= 2` max for complex data grids) with one consistent radius system. |
| 5 | **Automated Craft Gates** | Always run `impeccable detect`, `designer-craft-gate.cjs`, and `avoid-ai-writing-gate.js`. Run `design-taste-frontend` `gate.mjs` **only** when Track A is explicitly armed (`--arm-gate` or `gate.mjs --start`). |

---

## Stage 1: Stack, Scoping & Token Alignment
- **Greenfield Stack:** Default to **Next.js App Router + React 19 + TypeScript + Tailwind CSS + shadcn/ui** (or Vite + React + TS + Tailwind, Astro, or SvelteKit); never vanilla HTML/CSS/JS unless requested or editing a vanilla app.
- **UI Scoping:** Run `prompt-enhancer-frontend` on new views or complex UIs for P0-P3 components, states, and responsive flows.
- **Baseline Web API Check:** Query [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`search`->`retrieve`) before polyfills for `<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS, forms, or CWV; skip backend/trivial tasks; degrade gracefully offline.
- **Component & Library Intake:**
  - **Creative Libraries:** Use [creative-libraries](../resources/creative-libraries/README.md) (GSAP Club Suite, Lenis, `LenisGsapBridge`) + `interaction-catalog.md` for Track B scroll, hero, hover, loader, text, and transition mechanics.
  - **Scrollytelling:** `npm install @bsmnt/scrollytelling gsap` (`scrollytelling`) for pinned stages or scrubbed canvases.
  - **ThreeUI:** `npm install @designcodeio/threeui three @types/three`; copy `node_modules/@designcodeio/threeui/lib-dist/assets/` to `./public/`.
  - **Shadcn Registry:** `npx shadcn@latest add "<url>"` for registry primitives.
- **Token Precedence:** Treat `DESIGN.md` as authoritative; declare palette colors as `:root` CSS variables and drop hardcoded hex.

---

## Stage 2: Visual Direction, Layout Architecture & Interactive Feel
- **Silent Direction Synthesis:** Resolve Track (A | B | C), Visitor Mode (`Persuade` | `Operate` | `Read` | `Experience`), Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md` without a preamble.
- **Primary Design Director (`design-taste-frontend`):**
  - Owns visual identity, trade-matched palette dealing (`start.mjs deal --no-gate` for Track B/C apps; `start.mjs deal --arm-gate` for Track A static sites; zero AI violet or template palettes), and typography pairings (`layout-v4.md`, `system.md`).
  - Owns copy voice (`copy.md`, `copy-voice.md`, `copy-lint.mjs`), real photos and brand icons (`photos.mjs`, `icons.mjs`; zero captions), and visual moments (`moments.mjs`, `effects-creative.md`).
- **Layout & Craft Floor Architect (`impeccable`):**
  - Owns grid structure, spatial rhythm, and multi-surface ergonomics via [layout.md](../skills/impeccable/reference/layout.md), [adapt.md](../skills/impeccable/reference/adapt.md), and [operate.md](../skills/impeccable/reference/operate.md).
  - Enforces contrast, depth, spacing floor, and refusals via [craft-floor.md](../skills/impeccable/reference/craft-floor.md) (`polish.md`, `harden.md`, `bolder.md`, `delight.md` for refinement passes).
- **Surface-Mode Coordination:**
  - **`Persuade` & `Experience` (Marketing, Launches, Portfolios, Studios, Storefronts):** `design-taste-frontend` drives identity, palette/type deal, hero, copy voice, and moments; `impeccable` enforces grids, rhythm, `craft-floor.md`, and polish. Follow `MOTION.md` Track A or Track B.
  - **`Operate` & `Read` (SaaS, Dashboards, Admin, Editors, Docs):** `design-taste-frontend` supplies typography pairings, tinted palettes, and direct copy; `impeccable` (`layout.md`, `operate.md`, `craft-floor.md`, `harden.md`) owns app ergonomics and Archetype A tables. Follow `MOTION.md` Track C. Never apply marketing-only `one-section-per-screen` rules or `gate.mjs` to dashboards.
- **Layout Archetypes:**
  - **Archetype A (SaaS & Dashboards):** Grid/Flex tables with sticky headers, sortable columns, `prefers-color-scheme`, and `>=44px` interactive targets.
  - **Archetype B (Editorial & Content):** Asymmetric grids (`2fr 1fr`, `1fr 3fr`), `clamp()` spacing, `>=1.333` heading ratio, `>=1.6` body line-height, and art-directed media.
- **Dashboard Telemetry Hygiene (`1-to-3` / `85%-15%` Rule):**
  - Keep one metric source of truth; never repeat KPIs across headers and cards.
  - Use one page-level filter/date bar instead of per-card controls; skip decorative tip banners and 3D globes.
  - Cap each zone at `1` focal element (max `3` data points/card); keep `85%` of primary flows at `0` clicks and collapse `>=5` secondary actions into popovers.
- **Delegated Standards:** Defer motion to `MOTION.md`, layout/states to `UI_Always.md`, and anti-slop/copy to `anti-ai-slop` + `avoid-ai-writing` (`unslop` for 9-pass redlining of existing screens, live URLs, or RTL).

---

## Stage 3: Bounded Quality Audit & Remediation
- **Impeccable, Craft & Copy Gates:** Run `.agents/skills/impeccable/scripts/impeccable detect <file-or-dir>` (Windows: `impeccable.cmd`), `node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop`, `copy-lint.mjs` (when applicable), and `avoid-ai-writing-gate.js`.
- **Opt-In Tasteskill Gate (Track A only):** Run `design-taste-frontend` `gate.mjs` **only** when `.taste-skill/build.json` is explicitly armed on a static marketing/company site; never on SaaS dashboards or non-tasteskill apps.
- **Bounded Remediation:** Fix contrast, token, rhythm, and copy findings in one bounded pass, then re-verify. Extract repeated UI blocks into reusable components.

---

## Stage 4: Real Browser & Responsive Verification
- Verify `320px`, `375px`, `768px`, `1280px`, and `1440px` viewports per [UI_Always.md](./UI_Always.md#7-browser-verification-policy) (`0` overflow, `0` console/network errors, `>=44x44px` touch targets, `--a11y`, reduced-motion check).
- Save screenshots in git-ignored `scratch/` when visual proof is needed; create zero scratch `.js` files.
