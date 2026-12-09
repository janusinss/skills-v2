> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# Active Frontend Development Pipeline (`frontend.md`)

Enforce [UI_Always.md](UI_Always.md), [MOTION.md](MOTION.md), and [anti-ai-slop](../skills/anti-ai-slop/SKILL.md). Mechanical checks (banned fonts, `>2` families, `<13px` text, pure B/W, `<br><em>`, unbalanced display headings, decorative prefixes, scroll-`setState`, reduced-motion, a11y/input-zoom) run via **32-check `designer-craft-gate.cjs`**.

## Specialized Skill Routing
**Lazy-On-Demand Rule:** Default to active domain rules alone on routine builds; open a specialist skill (`0–1` max) **only** when that skill's specific capability is explicitly required (`AGENTS.md` §2 routes core direction, motion, a11y, browser, and NB3 skills):
- **Brand & Ideation:** [move-37](../skills/move-37/SKILL.md) · [be-delusional](../skills/be-delusional/SKILL.md) · [be-ambitious](../skills/be-ambitious/SKILL.md) · [design-system](../skills/design-system/SKILL.md) · [ui-ux-pro-max](../skills/ui-ux-pro-max/SKILL.md) · [brandkit](../skills/brandkit/SKILL.md) · [design](../skills/design/SKILL.md) · [imagegen](../skills/imagegen-frontend-web/SKILL.md) · [image-to-code](../skills/image-to-code/SKILL.md)
- **Content & SEO:** [content](../skills/content-creator/SKILL.md) · [competitors](../skills/competitor-alternatives/SKILL.md) · [prog-seo](../skills/programmatic-seo/SKILL.md) · [seo-audit](../skills/seo-audit/SKILL.md)
- **Frameworks & Perf:** [fe-dev](../skills/frontend-developer/SKILL.md) · [tailwind](../skills/tailwind-patterns/SKILL.md) · [react-perf](../skills/react-best-practices/SKILL.md) · [react](../skills/react-patterns/SKILL.md) · [next](../skills/nextjs-best-practices/SKILL.md) · [next-app](../skills/nextjs-app-router-patterns/SKILL.md) · [ts](../skills/typescript-expert/SKILL.md) · [js](../skills/javascript-pro/SKILL.md) · [perf](../skills/performance-profiling/SKILL.md)

## Conflict Tie-Breaker Table
| # | Conflict Surface | Canonical Resolution |
| --- | --- | --- |
| 1 | **`DESIGN.md` Timing** | Seed `./DESIGN.md` before first UI edit (`start.mjs deal`, `extract-taste`); sync back via `impeccable/reference/document.md`. |
| 2 | **Scrims & Media** | Track A static blocks without text stay un-scrimmed; Track B/C text over photos needs `>=4.5:1` scrim. Prefer real photos (`photos.mjs`/Unsplash/Pexels); custom visuals via `imagegen-frontend-web`. |
| 3 | **Type Defaults** | Use `start.mjs deal` bespoke pairings; never repeat `impeccable` defaults across projects. |
| 4 | **Track A vs B/C** | Track A (`.taste-skill/build.json` armed): `motion.md`, `100svh`, `90ms` `translateY(1px) scale(.985)`. Track B/C: `MOTION.md`/`UI_Always.md`, `100dvh`, `60ms` `scale(0.97)`. Nesting `<=1` (`<=2` data grids); one radius system. |
| 5 | **Craft Gates** | Always run `impeccable detect`, **32-check `designer-craft-gate.cjs`**, `avoid-ai-writing-gate.js`; run Track A `gate.mjs` **only** when armed. |
| 6 | **NB3 Worlds vs Brownfield & Contrast** | `Operate`/`Read` stay on functional UI; Track A uses real photos. Greenfield/rebuild Track B `Experience`/brand/launch/portfolio sites promote full-bleed React 19 + TS + Tailwind v4 2.5D/3D worlds via [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md) (ban flat solid sections with boxed `<img>` cards); zero-refactor brownfield upgrades route to [nano-banana-assets](../skills/nano-banana-assets/SKILL.md). Verify text-over-media via `qa_capture.mjs`/`check-contrast` (`bg_std <= 0.20`), falling back to a feathered radial veil or `>=4.5:1` scrim only on failing pixels. |

## Stage 1: Stack, Scoping & Tokens
- **Stack & APIs:** Default greenfield to Next.js App Router + React 19 + TS + Tailwind CSS + shadcn/ui (or Vite+React+TS+Tailwind, Astro, SvelteKit; skip vanilla HTML/CSS/JS unless requested). Scope complex views via `prompt-enhancer-frontend`; check `modern-web-guidance` before polyfilling `<dialog>`, `popover`, anchors, View Transitions, or Scroll-Driven CSS.
- **Libraries & Tokens:** Track B: [creative-libraries](../resources/creative-libraries/README.md) (GSAP, Lenis, `LenisGsapBridge`) + `interaction-catalog.md`; Scrollytelling: `@bsmnt/scrollytelling`; ThreeUI: `@designcodeio/threeui`. Bind `DESIGN.md` tokens to `:root` CSS vars.

## Stage 2: Direction, Surface Coordination & Judgment
- **Silent Synthesis:** Resolve Track (A|B|C), Visitor Mode (`Persuade`|`Operate`|`Read`|`Experience`), Page Type, Audience, Visual World, and Constraints from `PRODUCT.md` + `DESIGN.md` with zero preamble.
- **Surface Coordination:**
  - `Persuade` / `Experience`: `design-taste-frontend` leads identity, palette deal (`start.mjs deal --no-gate` Track B/C; `--arm-gate` Track A), type, copy (`copy-lint.mjs`), photos (`photos.mjs`), and moments; `impeccable` enforces grids, rhythm, and [craft-floor.md](../skills/impeccable/reference/craft-floor.md) (Track A/B).
  - `Operate` / `Read`: `design-taste-frontend` supplies type, tinted palettes, and copy; `impeccable` ([layout.md](../skills/impeccable/reference/layout.md), [adapt.md](../skills/impeccable/reference/adapt.md), [operate.md](../skills/impeccable/reference/operate.md), `harden.md`) owns ergonomics and Archetype A tables (Track C; never apply `one-section-per-screen` or `gate.mjs`).
- **Archetypes & Telemetry (`1-to-3` / `85%-15%`):** **A (SaaS):** Grid/Flex tables, sticky headers, sortable columns, `>=44px` targets. **B (Editorial):** Asymmetric grids (`2fr 1fr`, `1fr 3fr`), `clamp()` spacing, `>=1.333` heading ratio, `>=1.6` line-height. One metric source, one page-level filter/date bar, `1` focal element/zone (`<=3` data points/card), `85%` primary flows at `0` clicks; tuck `>=5` secondary actions into popovers.
- **NB3 Dual-Path Router:** Full-bleed 2.5D/3D (`<RelightCanvas>` optional) -> [nano-banana-parallax](../skills/nano-banana-parallax/SKILL.md); zero-refactor brownfield -> [nano-banana-assets](../skills/nano-banana-assets/SKILL.md). Path 1 (`GEMINI_API_KEY`) runs `4K` RGBA/SVG `layer_pipeline.mjs generate`; Path 2 (Zero-API) uses Flow `🍌 Nano Banana 3` (`2K / High / x2` cap, `0` credits, pick best 1 of 2; never automate `Tools -> Image Extract` iframes) -> `chroma-to-rgba`.
- **Variant Lab & Cross-Ref Remix:** For high-craft launches or multi-reference briefs, synthesize `Ref A + Ref B` tokens in [extract-taste](../skills/extract-taste/SKILL.md) and prototype 3–5 working mechanics for the 1 signature moment in `scratch/variant-lab.html` via [motionsites-web-builder](../skills/motionsites-web-builder/SKILL.md) before baking the winner into production.
- **Opening-Format Fit:** Zero `100vh` hero banners on dashboards, docs, blogs, news, directories, tools, or resumes — open directly into the working surface or article.
- **Anti-50/50 Hero Archetypes:** Never default to `left copy+KPI strip | right media box`. Pick intentionally: (1) inline RGBA cutout inside `<h1>`, (2) full-bleed `y=0` photo behind borderless header, (3) Z-sandwiched foreground occlusion overlapping monumental `<h1>` (`clamp(3.5rem, min(11vw, 18dvh), 11rem)` on `Experience`/2.5D; hide top chrome at `p=0` with `inert` + skip-link), (4) poster/diagonal wall-to-wall framing, or (5) interactive full-bleed scene switcher (quiet bottom-edge click/keyboard backdrop switcher for tactile second-1 engagement).
- **3-Size Body Discipline:** Keep `<= 3` body size steps below hero (`h1`/wordmark exempt; 4th only in dense dashboards), uniform paragraph/list scale (no oversized `.lead`/shrunk lists), and display `<= 6rem` / `-0.04em` on `Operate`/`Read`/standard `Persuade`.
- **Max-1 Primary CTA & Non-Button Controls:** Cap each section at 1 primary CTA; use segmented toggles, tabs, radios, switches, or `<select>` for mode, filter, billing, or size choices.

## Stage 3: Bounded Audit & Browser Eval
- Run `impeccable detect <path>`, **32-check `designer-craft-gate.cjs --phase stop`**, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, and Track A `gate.mjs` **only** when armed. Remediate in one pass and re-verify.
- Run the Two-Speed 5-viewport (`320/375/768/1280/1440px`) audit per [UI_Always.md](UI_Always.md#7-browser-verification-policy), then score via `agent-evaluator`.
