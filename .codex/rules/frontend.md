> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Active Frontend Development Pipeline (`frontend.md`)

Enforce [UI_Always.md](UI_Always.md) (layout/CSS), [MOTION.md](MOTION.md) (3-track motion), and [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) (visual/copy).

## Core Task-Driven Skill Routing
Load only the 1-2 skills matching the active surface (`AGENTS.md` §2/§4 holds the full catalog):
- **Scoping & Tokens:** [prompt-enhancer-frontend](../skills/prompt-enhancer-frontend/SKILL.md) · [awesome-design-md](../skills/awesome-design-md/SKILL.md) · [design-system](../skills/design-system/SKILL.md)
- **Direction, Type & Copy:** [design-taste-frontend](../skills/design-taste-frontend/SKILL.md) · [anti-ai-slop](../skills/anti-ai-slop/SKILL.md) · [unslop](../skills/unslop/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md)
- **Layout & Craft Floor:** [impeccable](../skills/impeccable/SKILL.md) (`layout.md`, `craft-floor.md`, `operate.md`, `adapt.md`, `polish.md`, `harden.md`, `detect`)
- **Frameworks, Styling & Eval:** [frontend-developer](../skills/frontend-developer/SKILL.md) · [ui-styling](../skills/ui-styling/SKILL.md) · [tailwind-patterns](../skills/tailwind-patterns/SKILL.md) · [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) · [react-best-practices](../skills/react-best-practices/SKILL.md) · [react-patterns](../skills/react-patterns/SKILL.md) · [nextjs-best-practices](../skills/nextjs-best-practices/SKILL.md) · [nextjs-app-router-patterns](../skills/nextjs-app-router-patterns/SKILL.md) · [typescript-expert](../skills/typescript-expert/SKILL.md) · [javascript-pro](../skills/javascript-pro/SKILL.md) · [agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)
- **Motion, 3D & Media:** [interaction-catalog.md](../resources/creative-libraries/interaction-catalog.md) · [scrollytelling](../skills/scrollytelling/SKILL.md) · [scroll-experience](../skills/scroll-experience/SKILL.md) · [3d-web-experience](../skills/3d-web-experience/SKILL.md) · [image-to-code](../skills/image-to-code/SKILL.md)
- **Browser QA, A11y & Review:** [playwright-skill](../skills/playwright-skill/SKILL.md) · [agent-browser](../skills/agent-browser/SKILL.md) · [web-accessibility](../skills/web-accessibility/SKILL.md) · [performance-profiling](../skills/performance-profiling/SKILL.md) · [code-reviewer](../agents/code-reviewer.md) · [agent-evaluator](../agents/agent-evaluator.md)

## Specialized Designer Skill Routing
| Skill | Trigger & Boundary |
| --- | --- |
| [move-37](../skills/move-37/SKILL.md) · [be-delusional](../skills/be-delusional/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) | Break obvious visual/UX priors, scope 10x-100x leaps, and deepen creative briefs before Stage 1 |
| [brandkit](../skills/brandkit/SKILL.md) | Image-only brand bento boards, logo grids, identity decks |
| [design](../skills/design/SKILL.md) | Off-web visual assets (logos, mockups, decks, banners, social graphics) |
| [ui-ux-pro-max](../skills/ui-ux-pro-max/SKILL.md) | Secondary chart/UX/palette/font lookup (`design-taste-frontend` + `impeccable` stay primary) |
| [imagegen-frontend-web](../skills/imagegen-frontend-web/SKILL.md) | Section comp images or user-approved custom hero visuals (zero neon/purple clichés) |
| [content-creator](../skills/content-creator/SKILL.md) | Brand-aligned blog posts, social copy, editorial calendars |
| [competitor-alternatives](../skills/competitor-alternatives/SKILL.md) | "Us vs Competitor" and "[Competitor] Alternative" comparison pages |
| [programmatic-seo](../skills/programmatic-seo/SKILL.md) | Data-driven SEO templates, canonicals, structured-data generators |
| [seo-audit](../skills/seo-audit/SKILL.md) | Technical/on-page SEO diagnostics (crawlability, CWV, indexation, canonicals, schema) |

## Conflict Tie-Breaker Table
| # | Conflict Surface | Canonical Resolution |
| --- | --- | --- |
| 1 | **`DESIGN.md` Timing** | Seed `./DESIGN.md` before first UI edit (`awesome-design-md` or `start.mjs deal`); sync back post-build via `impeccable/reference/document.md`. |
| 2 | **Scrims & Hero Imagery** | Track A static editorial blocks without overlaid text stay un-scrimmed; Track B/C text over photos needs a `>=4.5:1` scrim. Prefer real photos (`photos.mjs`/Unsplash/Pexels); approved custom visuals via [imagegen-frontend-web](../skills/imagegen-frontend-web/SKILL.md) ban neon/purple clichés. |
| 3 | **Font Blacklist & Defaults** | Ban `Inter`, `Roboto`, `Open Sans`, `Lato`, `Arial`. Use `start.mjs deal` bespoke pairings; never repeat `impeccable` default fonts across projects. |
| 4 | **Track A vs B/C Ergonomics** | Track A (`.taste-skill/build.json` armed): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)` press. Track B/C: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)` press. Container nesting `<=1` (`<=2` complex data grids); one radius system. |
| 5 | **Automated Craft Gates** | Always run `impeccable detect`, `designer-craft-gate.cjs`, `avoid-ai-writing-gate.js`. Run `design-taste-frontend` `gate.mjs` **only** when Track A is armed (`--arm-gate` or `gate.mjs --start`). |

## Stage 1: Stack, Scoping & Token Alignment
- **Stack:** Greenfield defaults to **Next.js App Router + React 19 + TypeScript + Tailwind CSS + shadcn/ui** (or Vite+React+TS+Tailwind, Astro, SvelteKit); skip vanilla HTML/CSS/JS unless requested or editing one.
- **Scoping & Baseline APIs:** Run `prompt-enhancer-frontend` on new/complex views for P0-P3 states/flows. Query [modern-web-guidance](../skills/modern-web-guidance/SKILL.md) (`search`->`retrieve`) before polyfills for `<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS, forms, or CWV (skip trivial/backend; degrade offline).
- **Library Intake:**
  - Creative motion (Track B): [creative-libraries](../resources/creative-libraries/README.md) (GSAP Club Suite, Lenis, `LenisGsapBridge`) + `interaction-catalog.md`.
  - Scrollytelling: `npm install @bsmnt/scrollytelling gsap`.
  - ThreeUI: `npm install @designcodeio/threeui three @types/three`; copy `node_modules/@designcodeio/threeui/lib-dist/assets/` to `./public/`.
  - Shadcn Registry: `npx shadcn@latest add "<url>"`.
- **Tokens:** `DESIGN.md` is authoritative; bind palette colors to `:root` CSS variables and drop hardcoded hex.

## Stage 2: Visual Direction, Layout & Interactive Feel
- **Silent Synthesis:** Resolve Track (A|B|C), Visitor Mode (`Persuade`|`Operate`|`Read`|`Experience`), Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md` with zero preamble.
- **Primary Director (`design-taste-frontend`):** Owns identity, trade-matched palette deals (`start.mjs deal --no-gate` for Track B/C; `--arm-gate` for Track A static sites; zero AI violet/template palettes), type pairings (`layout-v4.md`, `system.md`), copy voice (`copy.md`, `copy-voice.md`, `copy-lint.mjs`), real photos/brand icons (`photos.mjs`, `icons.mjs`; zero captions), and moments (`moments.mjs`, `effects-creative.md`).
- **Layout & Craft Architect (`impeccable`):** Owns grids, spatial rhythm, and ergonomics ([layout.md](../skills/impeccable/reference/layout.md), [adapt.md](../skills/impeccable/reference/adapt.md), [operate.md](../skills/impeccable/reference/operate.md)), plus contrast, depth, spacing floor, and refusals ([craft-floor.md](../skills/impeccable/reference/craft-floor.md), `polish.md`, `harden.md`, `bolder.md`, `delight.md`).
- **Surface Coordination:**
  - `Persuade` / `Experience` (Marketing, Launches, Portfolios, Studios, Storefronts): `design-taste-frontend` leads identity, deal, hero, copy, moments; `impeccable` enforces grids, rhythm, craft floor, polish (Track A/B motion).
  - `Operate` / `Read` (SaaS, Dashboards, Admin, Editors, Docs): `design-taste-frontend` supplies type, tinted palettes, direct copy; `impeccable` (`layout.md`, `operate.md`, `craft-floor.md`, `harden.md`) owns ergonomics and Archetype A tables (Track C motion; never apply `one-section-per-screen` or `gate.mjs`).
- **Archetypes:** **A (SaaS/Dashboards):** Grid/Flex tables, sticky headers, sortable columns, `prefers-color-scheme`, `>=44px` targets. **B (Editorial/Content):** Asymmetric grids (`2fr 1fr`, `1fr 3fr`), `clamp()` spacing, `>=1.333` heading ratio, `>=1.6` body line-height, art-directed media.
- **Telemetry (`1-to-3` / `85%-15%`):** One metric source (no duplicate KPIs); one page-level filter/date bar (no per-card controls, tip banners, 3D globes); `1` focal element/zone (`<=3` data points/card); `85%` primary flows at `0` clicks; tuck `>=5` secondary actions into popovers.
- **Delegation:** Motion -> `MOTION.md`; layout/states -> `UI_Always.md`; anti-slop/copy -> `anti-ai-slop` + `avoid-ai-writing` (`unslop` for 9-pass redlining of existing screens, live URLs, RTL).

## Stage 3: Bounded Quality Audit & Remediation
- Run `.codex/skills/impeccable/scripts/impeccable detect <path>` (Windows: `impeccable.cmd`), `node .codex/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop`, `copy-lint.mjs` (when applicable), and `avoid-ai-writing-gate.js`.
- Run `design-taste-frontend` `gate.mjs` **only** when Track A (`.taste-skill/build.json`) is armed on a static site; never on dashboards or non-tasteskill apps.
- Fix contrast, token, rhythm, and copy findings in one bounded pass, re-verify, and extract repeated UI blocks.

## Stage 4: Real Browser Verification & Craft Eval
- Run the Two-Speed 5-viewport (`320`, `375`, `768`, `1280`, `1440px`) Chromium audit per [UI_Always.md](UI_Always.md#7-browser-verification-policy) (`0` overflow, `0` console/network errors, `>=44x44px` targets, `--a11y`, reduced-motion check; screenshots in `scratch/`, zero scratch `.js`).
- Score visual craft before delivery via [agent-evaluator](../agents/agent-evaluator.md) ([agent-self-evaluation](../skills/agent-self-evaluation/SKILL.md)).
