---
name: prompt-enhancer-frontend
description: "Expand UI ideas into component, journey, and a11y specs. Use for frontend-only specs."
---

# Prompt Enhancer: Frontend & UX

Turns a UI concept into a Designer-Mode `./PRODUCT.md` spec (routes, components, tokens, motion, a11y, copy) and copy-ready Master Prompt.

## Core Directives

1. **Zero Fluff**: Lead with the spec/contract; use `->` or `→` (no LaTeX).
2. **Modern Stack**: Default to Next.js App Router (React 19, TS, Tailwind, shadcn/ui, Motion/`@bsmnt/scrollytelling`/GSAP), Vite+React, Astro, or SvelteKit + native APIs ([modern-web-guidance](../modern-web-guidance/SKILL.md): `<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS). Avoid vanilla HTML/CSS/JS unless requested.
3. **P0-P3 Coverage**: List every route, modal, drawer, toast, empty/skeleton/error boundary, and `403` state (no "etc."). Build P0 first; keep P1-P3 boundaries clean.
4. **Disambiguation**: Skip questions after [starting-brandnew](../starting-brandnew/SKILL.md), [starting-existing](../starting-existing/SKILL.md), or [frontend.md](../../rules/frontend.md) audit, or when clear. Otherwise (2+ models), ask <=1 `ask_question` (<=5 options).
5. **Rule Mesh** (load 0-1 specialist on demand):
   - **Specs/UX**: [prompt-enhancer](../prompt-enhancer/SKILL.md), [spec-driven-delivery](../spec-driven-delivery/SKILL.md), [product-ux-vocabulary.md](references/product-ux-vocabulary.md).
   - **Core**: [frontend.md](../../rules/frontend.md), [UI_Always.md](../../rules/UI_Always.md), [MOTION.md](../../rules/MOTION.md), [seo-audit](../seo-audit/SKILL.md).
   - **Specialists**: [design-taste-frontend](../design-taste-frontend/SKILL.md), [extract-taste](../extract-taste/SKILL.md), [be-delusional](../be-delusional/SKILL.md), [motionsites-web-builder](../motionsites-web-builder/SKILL.md) + [interaction-catalog.md](../../resources/creative-libraries/interaction-catalog.md), [scrollytelling](../scrollytelling/SKILL.md), [3d-web-experience](../3d-web-experience/SKILL.md), [anti-ai-slop](../anti-ai-slop/SKILL.md) (`designer-craft-gate.cjs`), [impeccable](../impeccable/SKILL.md), [unslop](../unslop/SKILL.md), [avoid-ai-writing](../avoid-ai-writing/SKILL.md), [web-accessibility](../web-accessibility/SKILL.md), [playwright-skill](../playwright-skill/SKILL.md), [agent-browser](../agent-browser/SKILL.md).
<!-- edition-agy-only-start -->
   - **AGY Media**: 2.5D/3D parallax, WebGL2 relighting, scroll morphs, and brownfield slots via [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md), [nano-banana-parallax](../nano-banana-parallax/SKILL.md), [nano-banana-assets](../nano-banana-assets/SKILL.md).
<!-- edition-agy-only-end -->
6. **1-Director, Media & Anti-Slop**:
   - **1 Director Only**: One creative director per task; do not co-direct one page with both `design-taste-frontend` and `impeccable`. `impeccable` leads bold bespoke concepts, dashboards, and `Operate`/`Read` app UI; `design-taste-frontend` leads calm editorial and fast-turnaround `Persuade`/`Experience` landing pages; `unslop` handles brownfield redlines (`starting-existing`) only, not greenfield.
   - **Media**: Real Unsplash/Pexels/CDN photos (`photos.mjs`) with dimensions (`CLS=0`), `object-fit: cover`, scrims (`>=4.5:1` body / `>=3.0:1` display; Track A textless un-scrimmed), or `imagegen-frontend-web`. No placeholder URLs or UI emojis (domain SVG, `16/20px`, `1.5px` stroke, `aria-hidden="true"`).
<!-- edition-agy-only-start -->
   - **AGY Art-Directed**: NB3 stills, RGBA cutouts, and parallax plates allowed under [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md) with pixel contrast QA.
<!-- edition-agy-only-end -->
   - **Anti-Slop & Copy**: Via [anti-ai-slop](../anti-ai-slop/SKILL.md), [impeccable](../impeccable/SKILL.md) (`craft-floor.md`), [avoid-ai-writing](../avoid-ai-writing/SKILL.md): ban eyebrow pills, fake macOS heroes, icon-tile stacks, ghost cards, `border-left` stripes, nested cards (`>1` depth), symmetrical 3-card rows, empty Bento cells, dashboard serifs, colored/italic single-word headline spans, `bg-clip-text`, purple/indigo or `#10B981`-on-slate slop. Use Arabic numerals, real data (`$14,892.40`), zero Tier 1A buzzwords, heading/button em dashes, header emojis, or `"Jane Doe"`/`"Acme Corp"`/`"99.9%"`.

## 5-Phase Frontend Pipeline

1. **Direction & IA ([frontend.md](../../rules/frontend.md))**: Classify surface (Landing, Dashboard, Marketing, Admin, Storefront, PWA). Pick Track (`A`|`B`|`C`), Mode (`Persuade`|`Operate`|`Read`|`Experience`), and 1 director. Seed `./DESIGN.md` via `start.mjs deal` (`--arm-gate` A; `--no-gate` B/C) or [extract-taste](../extract-taste/SKILL.md) (single/`Ref A + Ref B`). Pick an anti-50/50 hero (no `100vh` on dashboards/docs/tools), plan 3-5 mechanics in `scratch/variant-lab.html`, and map routes + loop (`Discover -> Configure -> Commit -> Confirm`).
2. **P0-P3 Catalog**: P0 core views/loop (build first), P1 search/filters/settings, P2 admin/tables/exports, P3 motion/shortcuts/drag-drop.
3. **Tokens, Breathing, Motion & States**:
   - **Layout & Surfaces ([UI_Always.md](../../rules/UI_Always.md))**: `:root` from `./DESIGN.md` (tinted neutrals); `100dvh` (`100svh` Track A), `scrollbar-gutter: stable`, `overflow-x: clip`, `min-width: 0`, header `<80px`, fixed-header padding `calc(var(--header-height,4rem) + var(--space-lg,1.5rem))`, controls `4-6px` < containers `12-16px`, concentric `R_inner=Math.max(0,R_outer-Padding)`. Keep `>=35-45%` open canvas on marketing/editorial sections, desktop section rhythm `clamp(5rem, 10vh, 9rem)`, unboxed typographic bands over bordered card grids, `1` focal subject/viewport, and OKLCH perceptual elevation/surface steps with `1px` hairline luminance borders instead of heavy drop shadows. Dashboards: 1 metric source (`<=3` pts/card, `85%` at `0` clicks).
   - **Motion ([MOTION.md](../../rules/MOTION.md))**: 1 track/easing/reveal (Track A `motion.md`, no GSAP/Lenis; Track B `motion/react` `"use client"` leaves + GSAP/Lenis + `@bsmnt/scrollytelling`; Track C `<=150ms`). Budget: `1 Signature + 2-4 Quiet Supports (<=1 heavy)` at real-time `60fps` laptop target. Emil Kowalski 4 motion laws: (1) `0 ms` instant high-frequency/keyboard controls (`Cmd/Ctrl+K`, menus, tabs; zero entrance animation), (2) `<=20px` animated `filter: blur()`, (3) `will-change` last resort only, (4) interruptible transitions (do not lock controls mid-animation). GPU-only `transform`/`opacity`/`clip-path`, no uniform fade-ups, surgical `prefers-reduced-motion` (no `*` wipe).
   - **States & Forms**: 8 control states (`Default`, `Hover`, `Focus-Visible`, `Active`, `Disabled`, `Loading`, `Error`, `Success`) + 5 view states (`Success`, `Failure`, `Empty`, `Loading`, `403`); `<label for="id">`, `type="button"`, `:user-invalid`, safe DOM, disabled in-flight submits.
4. **Journeys, QA & Cold Critique**: Primary, error-recovery, empty, `403` flows. Audit `320/375/768/1280/1440px` + `1366x768` (`>=44px` touch, `>=16px` inputs), WCAG 2.2 AA, SEO. Gates: `impeccable detect`, 32-check `designer-craft-gate.cjs --phase stop`, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` (if armed), warm CDP `playwright-skill` + `agent-browser`. Cold 2-Round Visual Critique (skip Fast Path): Pass 1 draft -> render `375px` & `1440px` PNGs + short interaction motion clip/keyframe strip -> hand only renders + `DESIGN.md` (zero builder prose) to fresh critic -> fix worst defects -> blind A/B keeping revision only if it wins (`2 rounds max`).
5. **Synthesize**: Write Sections 1-4 to `./PRODUCT.md`; emit Section 5 as the standalone Master Prompt.

## Output Layout

````markdown
# Frontend Architecture & UI Spec: [Product]

## 1. Surface, Direction & Routes
- **Surface & Stack**: [Landing|Dashboard|Storefront|Admin|PWA] | [Stack]
- **Direction**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, 1 Director `[impeccable|design-taste-frontend|brownfield unslop]`, `./DESIGN.md`, Hero `[anti-50/50]`, Lab `[mechanic]`
- **Routes**: `/` -> [Home], `/[route]` -> [View]

## 2. Page & Component Matrix (P0-P3)
| Tier | View | Components | Interactions & 5 View States |
|---|---|---|---|
| **P0** | [Core] | ... | Loop + Success/Failure/Empty/Loading/403 |
| **P1-P3** | [Secondary] | ... | Filters, tables, exports, shortcuts, motion |

## 3. States & 5-Viewport Matrix
| Viewport | Layout & Clearance | Touch, Input & Contrast |
|---|---|---|
| `320/375px` | 1-col, `overflow-x: clip`, `>=16px` inputs | `>=44px` touch, drawer nav, `16-32px` drift |
| `768px` | 2-col asymmetric, collapsible rail | FLIP orientation transitions |
| `1280/1440px` | Full asymmetric, header `<80px`, `<=3` sizes | Full nav, `<=4px` pull (Track B) |
| `1366x768` | Short-laptop fold & media overlay check | `>=4.5:1` / `>=3.0:1` over scrims |

## 4. Journeys, A11y, SEO & Gates
- **Flows**: Primary, Error, Empty, `403`. **A11y/SEO**: WCAG 2.2 AA, `<label for>`, `type="button"`, `seo-audit`.
- **Gates**: `impeccable detect`, `designer-craft-gate.cjs`, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, warm CDP (`--viewports 5 --touch-targets --a11y`), Cold 2-Round Critique + motion clip (`375/1440px`).

---

## 5. AI-Feedable Frontend Master Prompt

```markdown
Build a production-ready frontend for [Product].

### Stack, Track & Roadmap
- **Stack**: [Next.js App Router+React 19+TS+Tailwind+shadcn/ui+Motion/GSAP | Vite+React] + native APIs (avoid vanilla HTML/CSS/JS).
- **Direction**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, 1 Director `[impeccable|design-taste-frontend|brownfield unslop]` (do not co-direct), `./DESIGN.md` in `:root`, anti-50/50 hero, `scratch/variant-lab.html`.
- **Roadmap**: **P0** [Core loop] | **P1** [Search/filters] | **P2** [Admin/tables] | **P3** [Motion/shortcuts]

### Craft, Media, Motion & QA Contract
- **Layout & Copy**: `UI_Always.md` + `anti-ai-slop` + `avoid-ai-writing`: `<80px` header, concentric radii, `100dvh`/`100svh`, `>=35-45%` open canvas, `clamp(5rem, 10vh, 9rem)` rhythm, unboxed bands, `1` focal subject/viewport, OKLCH elevation + `1px` hairline borders, Arabic numerals, zero slop/Tier 1A/heading em dashes.
- **Media**: Real photos (`photos.mjs`, `CLS=0`, scrims `>=4.5:1`/`>=3.0:1`) or `imagegen-frontend-web`; domain SVGs.
- **Motion & States**: `MOTION.md` budget `1 Signature + 2-4 Quiet Supports (<=1 heavy)` at `60fps` laptop target; Emil Kowalski 4 laws (`0 ms` high-freq controls, `<=20px` blur, `will-change` last resort, interruptible); GPU-only, surgical `prefers-reduced-motion`, 8 control + 5 view states, WCAG 2.2 AA, `seo-audit`.
- **QA & Critique**: `impeccable detect`, `32-check designer-craft-gate.cjs --phase stop`, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, warm CDP `playwright-skill`+`agent-browser` (`320/375/768/1280/1440px`+`1366x768`), Cold 2-Round Critique (`375/1440px` PNGs + motion clip + `DESIGN.md` only, blind A/B, keep winner, 2 rounds max; skip Fast Path).
```
````
