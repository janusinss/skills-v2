---
name: prompt-enhancer-frontend
description: "Expand UI ideas into component, journey, and a11y specs. Use for frontend-only specs."
---

# Prompt Enhancer: Frontend & UX

Turns a UI or product concept into a Designer-Mode `./PRODUCT.md` spec (routes, component taxonomy, tokens, motion, a11y, copy) and copy-ready Master Prompt.

## Core Directives

1. **Zero Fluff**: Lead with the UI spec and build contract. Use `->` or `→` for flows (never LaTeX).
2. **Modern Frontend Stack Default**: Unless locked, default to Next.js App Router (React 19 + TS + Tailwind + shadcn/ui + Motion / `@bsmnt/scrollytelling` + GSAP), Vite + React + TS + Tailwind, Astro, or SvelteKit. Prefer native APIs via [modern-web-guidance](../modern-web-guidance/SKILL.md) (`<dialog>`, `popover`, anchors, View Transitions, Scroll-Driven CSS). Never default to vanilla HTML/CSS/JS unless requested.
3. **Full Surface Coverage (P0-P3)**: Enumerate every route, modal, drawer, toast, empty state, skeleton, error boundary, and `403` screen without "etc." truncation. Build P0 first; keep clean boundaries for P1-P3.
4. **Disambiguation**: Skip questions after [starting-brandnew](../starting-brandnew/SKILL.md), [starting-existing](../starting-existing/SKILL.md), or [frontend.md](../../rules/frontend.md) discovery/audit, or when the brief is clear. Standalone on an ambiguous prompt (2+ distinct models), ask at most 1 `ask_question` (<=5 options).
5. **Designer Rule Mesh & Routing** (load 0-1 specialist on demand):
   - **Full-Stack & Spec Audits**: [prompt-enhancer](../prompt-enhancer/SKILL.md), [spec-driven-delivery](../spec-driven-delivery/SKILL.md).
   - **UX Vocabulary**: Load [references/product-ux-vocabulary.md](references/product-ux-vocabulary.md) for exact latency, motion, navigation, error-tolerance, copy, and UI-systems contracts.
   - **Core Rules**: [frontend.md](../../rules/frontend.md) (Track A/B/C, Conflict Table, `start.mjs deal`, Variant Lab, `extract-taste` Remix, anti-50/50 heroes), [UI_Always.md](../../rules/UI_Always.md) (shell, `<80px` header, concentric radii, 8 states, `320/375/768/1280/1440px` + `1366x768` warm CDP QA), [MOTION.md](../../rules/MOTION.md) (3-Track router, `@bsmnt/scrollytelling` + GSAP, GPU hygiene, surgical reduced-motion), [seo-audit](../seo-audit/SKILL.md) (metadata, JSON-LD, OG, CWV).
   - **Specialists**: [design-taste-frontend](../design-taste-frontend/SKILL.md), [extract-taste](../extract-taste/SKILL.md), [be-delusional](../be-delusional/SKILL.md), [motionsites-web-builder](../motionsites-web-builder/SKILL.md) + [interaction-catalog.md](../../resources/creative-libraries/interaction-catalog.md), [scrollytelling](../scrollytelling/SKILL.md), [3d-web-experience](../3d-web-experience/SKILL.md), [anti-ai-slop](../anti-ai-slop/SKILL.md) (**32-check `designer-craft-gate.cjs`**), [impeccable](../impeccable/SKILL.md), [unslop](../unslop/SKILL.md), [avoid-ai-writing](../avoid-ai-writing/SKILL.md), [web-accessibility](../web-accessibility/SKILL.md), [playwright-skill](../playwright-skill/SKILL.md), [agent-browser](../agent-browser/SKILL.md).
<!-- edition-agy-only-start -->
   - **AGY Visual Media Pipeline**: Route 2.5D/3D parallax planes, WebGL2 relighting, scroll morph holds, and brownfield slots through [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md), [nano-banana-parallax](../nano-banana-parallax/SKILL.md), and [nano-banana-assets](../nano-banana-assets/SKILL.md).
<!-- edition-agy-only-end -->
6. **Media, Anti-Slop & Copy Policy**:
   - **Media (`frontend.md` Conflict Table #2)**: Real Unsplash/Pexels/CDN photography (`photos.mjs`) with explicit `width`/`height` or `aspect-ratio` (`CLS = 0`), `object-fit: cover`, and contrast scrims (`>=4.5:1` body / `>=3.0:1` display; Track A textless un-scrimmed), or `imagegen-frontend-web`. Ban unverified placeholder/slop URLs and raw Unicode emojis as UI icons (use domain SVG icons, `16px`/`20px`, `1.5px` stroke, `aria-hidden="true"`).
<!-- edition-agy-only-start -->
   - **AGY Art-Directed Media**: Art-directed NB3 stills, RGBA cutouts, and parallax plates are permitted under [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md) with pixel contrast QA.
<!-- edition-agy-only-end -->
   - **Anti-Slop & Copy**: Enforce [anti-ai-slop](../anti-ai-slop/SKILL.md), [impeccable](../impeccable/SKILL.md) (`craft-floor.md`), and [avoid-ai-writing](../avoid-ai-writing/SKILL.md): ban eyebrow pills/kickers, fake macOS heroes, icon-tile stacks/"Lucide Five" filler, ghost cards, `border-left` stripes, nested cards (`>1` depth), symmetrical 3-card rows, empty Bento cells, dashboard serifs, single-word colored/italic serif headline spans, `bg-clip-text`, and purple/indigo or `#10B981`-on-slate slop. Use Arabic numerals, realistic domain data (`$14,892.40`), zero Tier 1A buzzwords, zero em dashes in headings/buttons, zero header emojis, and zero `"Jane Doe"`/`"Acme Corp"`/`"99.9%"` placeholders.

## 5-Phase Frontend Pipeline

1. **Track, Direction & IA ([frontend.md](../../rules/frontend.md))**: Classify surface (Landing, Dashboard, Marketing, Admin, Storefront, PWA). Pick Track (`A`|`B`|`C`) and [impeccable](../impeccable/SKILL.md) Mode (`Persuade`|`Operate`|`Read`|`Experience`). Seed `./DESIGN.md` via `start.mjs deal` (`--arm-gate` A; `--no-gate` B/C) or [extract-taste](../extract-taste/SKILL.md) (single or `Ref A + Ref B` Remix). Pick an anti-50/50 hero (zero `100vh` heroes on dashboards/docs/tools), plan 3-5 Variant Lab mechanics in `scratch/variant-lab.html` ([motionsites-web-builder](../motionsites-web-builder/SKILL.md)), and map routes + loop (`Discover -> Configure -> Commit -> Confirm`).
2. **Page & Component Catalog (P0-P3)**: P0 Core Views & Loop (build first), P1 Search/Filters/Settings, P2 Admin/Tables/Exports, P3 Motion/Shortcuts/Drag-Drop.
3. **Tokens, Geometry, Motion & States**:
   - **Layout ([UI_Always.md](../../rules/UI_Always.md))**: Bind `./DESIGN.md` to `:root` (tinted neutrals); `100dvh` (`100svh` Track A) shell, `scrollbar-gutter: stable`, `overflow-x: clip`, `min-width: 0`, header `<80px`, fixed-header hero top padding `calc(var(--header-height, 4rem) + var(--space-lg, 1.5rem))`, controls `4-6px` < containers `12-16px`, concentric radii `R_inner = Math.max(0, R_outer - Padding)`. Dashboards: Single Source of Metric Truth (`<=3` points/card, `85%` flows at `0` clicks).
   - **Motion ([MOTION.md](../../rules/MOTION.md))**: 1 track, 1 easing grammar, 1 reveal idiom per page (Track A `motion.md` zero GSAP/Lenis; Track B `motion/react` `"use client"` leaf islands + GSAP/Lenis + `@bsmnt/scrollytelling`; Track C `<=150ms` micro-feedback). GPU-only `transform`/`opacity`/`clip-path`, zero uniform section fade-ups, surgical `@media (prefers-reduced-motion: reduce)` reset (zero `*` wipe).
   - **States & Forms**: All 8 control states (`Default`, `Hover`, `Focus-Visible`, `Active`, `Disabled`, `Loading`, `Error`, `Success`) + 5 view states (`Success`, `Failure`, `Empty`, `Loading`, `403`); `<label for="id">`, `type="button"`, `:user-invalid`, safe DOM rendering, disabled in-flight submits.
4. **Journeys, 5-Viewport QA, A11y & SEO**: Primary, error-recovery, empty, and `403` flows. Audit `320/375/768/1280/1440px` + `1366x768` (`>=44x44px` mobile targets, `>=16px` inputs). Enforce WCAG 2.2 AA ([web-accessibility](../web-accessibility/SKILL.md)) and [seo-audit](../seo-audit/SKILL.md) on indexed routes. Gate: `impeccable detect`, **32-check `designer-craft-gate.cjs --phase stop`**, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, Track A `gate.mjs` (if armed), warm CDP [playwright-skill](../playwright-skill/SKILL.md) + [agent-browser](../agent-browser/SKILL.md).
5. **Synthesize**: Write Sections 1-4 to `./PRODUCT.md` and emit Section 5 as the standalone Master Prompt.

## Output Layout

````markdown
# Frontend Architecture & UI Spec: [Product]

## 1. Surface, Direction & Routes
- **Surface & Stack**: [Landing | Dashboard | Storefront | Admin | PWA] | [Next.js App Router (React 19 + TS + Tailwind + shadcn/ui + Motion / `@bsmnt/scrollytelling` + GSAP) | Vite + React | Astro | SvelteKit]
- **Direction (`frontend.md`)**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, `./DESIGN.md`, Hero `[anti-50/50]`, Variant Lab `[signature mechanic]`
- **Routes**: `/` -> [Home], `/[route]` -> [View]

## 2. Page & Component Matrix (P0-P3)
| Tier | View | Components | Interactions & 5 View States |
|---|---|---|---|
| **P0** | [Core View] | ... | Atomic loop + Success/Failure/Empty/Loading/403 |
| **P1-P3** | [Secondary/Admin/Polish] | ... | Filters, tables, exports, shortcuts, motion |

## 3. States & 5-Viewport Matrix
| Viewport | Layout & Clearance | Touch, Input & Contrast |
|---|---|---|
| `320px`/`375px` | Single-column, `overflow-x: clip`, `>=16px` inputs | `>=44x44px` targets, drawer nav, `16-32px` drift |
| `768px` | 2-column asymmetric split, collapsible rail | FLIP orientation transitions |
| `1280px`/`1440px` | Full asymmetric layout, header `<80px`, `<=3` body sizes | Full nav, `<=4px` pull (Track B only) |
| `1366x768` | Short-laptop fold & text-over-media check | `>=4.5:1` body / `>=3.0:1` display over scrims |

## 4. Journeys, A11y, SEO & Gates
- **Flows**: Primary, Error Recovery, Empty, `403`. **A11y/SEO**: WCAG 2.2 AA, `<label for>`, `type="button"`, `seo-audit`.
- **Gates**: `impeccable detect`, `32-check designer-craft-gate.cjs`, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, warm CDP `playwright-skill` + `agent-browser` (`--viewports 5 --touch-targets --a11y`).

---

## 5. AI-Feedable Frontend Master Prompt

```markdown
Build a production-ready frontend for [Product Name / Type].

### Stack, Track & Roadmap
- **Stack (Never Vanilla HTML/CSS/JS)**: [Next.js App Router + React 19 + TS + Tailwind + shadcn/ui + Motion / `@bsmnt/scrollytelling` + GSAP | Vite + React] + native APIs (`<dialog>`, `popover`, anchors, View Transitions)
- **Direction (`frontend.md`)**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, `./DESIGN.md` in `:root`, anti-50/50 hero, Variant Lab (`scratch/variant-lab.html`)
- **Build P0 First (Preserve Boundaries for P1-P3)**:
  - **P0**: [All core views & loop] | **P1**: [Search/filters] | **P2**: [Admin/tables] | **P3**: [Signature motion/shortcuts]

### Craft, Media, Motion & QA Contract
- **Layout, Anti-Slop & Copy**: Enforce `UI_Always.md`, `anti-ai-slop`, `impeccable`, and `avoid-ai-writing` (`<80px` header, concentric radii `R_inner = Math.max(0, R_outer - Padding)`, `100dvh`/`100svh` shell, Single Source of Metric Truth, zero slop layouts/palettes, Arabic numerals, zero Tier 1A buzzwords or heading em dashes).
- **Media**: Real Unsplash/Pexels/CDN photography (`photos.mjs`) with explicit dimensions (`CLS = 0`), `object-fit: cover`, contrast scrims (`>=4.5:1`/`>=3.0:1`; Track A textless un-scrimmed), or `imagegen-frontend-web`; zero placeholder URLs; domain SVG icons.
- **Motion, States, A11y & QA**: Follow `MOTION.md` (1 track, GPU-only, zero uniform section fade-ups, surgical `prefers-reduced-motion` reset), all 8 control + 5 view states, WCAG 2.2 AA, and `seo-audit` on indexed routes. Verify with `impeccable detect`, `32-check designer-craft-gate.cjs --phase stop`, `copy-lint.mjs`, `avoid-ai-writing-gate.js`, and warm CDP `playwright-skill` + `agent-browser` at `320/375/768/1280/1440px` + `1366x768`.
```
````
