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
   - **Media**: Follow the media row in [frontend.md](../../rules/frontend.md): supplied assets, real photographs, a connected image tool, or code-drawn visuals ([code-drawn-visuals.md](../3d-web-experience/references/code-drawn-visuals.md)), chosen by subject. Name the medium for each key visual.
<!-- edition-agy-only-start -->
   - **AGY Art-Directed**: NB3 stills, RGBA cutouts, and parallax plates allowed under [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md) with pixel contrast QA.
<!-- edition-agy-only-end -->
   - **Anti-Slop & Copy**: Apply [anti-ai-slop](../anti-ai-slop/SKILL.md) and [avoid-ai-writing](../avoid-ai-writing/SKILL.md); the spec links them instead of repeating their lists. Write real domain copy and data.

## 5-Phase Frontend Pipeline

1. **Direction & IA ([frontend.md](../../rules/frontend.md))**: Classify surface (Landing, Dashboard, Marketing, Admin, Storefront, PWA). Pick Track (`A`|`B`|`C`), Mode (`Persuade`|`Operate`|`Read`|`Experience`), and 1 director. Seed `./DESIGN.md` via `start.mjs deal` (`--arm-gate` A; `--no-gate` B/C) or [extract-taste](../extract-taste/SKILL.md) (single/`Ref A + Ref B`). Compose the hero from the subject, plan a variant lab only if the signature is still open, and map routes + loop (`Discover -> Configure -> Commit -> Confirm`).
2. **P0-P3 Catalog**: P0 core views/loop (build first), P1 search/filters/settings, P2 admin/tables/exports, P3 motion/shortcuts/drag-drop.
3. **Tokens, Motion & States**: Put values in `./DESIGN.md` and map them to `:root`. Layout and surfaces follow [UI_Always.md](../../rules/UI_Always.md); track, budget, and motion laws follow [MOTION.md](../../rules/MOTION.md). For each P0 component, list its control states and the 5 view states (`Success`, `Failure`, `Empty`, `Loading`, `403`).
4. **Journeys, QA & Critique**: Write primary, error-recovery, empty, and `403` flows. Verification and the cold visual loop follow [UI_Always §7](../../rules/UI_Always.md#7-browser-verification-policy); add only checks specific to this product.
5. **Synthesize**: Write Sections 1-4 to `./PRODUCT.md`; emit Section 5 as the standalone Master Prompt.

## Output Layout

````markdown
# Frontend Architecture & UI Spec: [Product]

## 1. Surface, Direction & Routes
- **Surface & Stack**: [Landing|Dashboard|Storefront|Admin|PWA] | [Stack]
- **Direction**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, 1 Director `[impeccable|design-taste-frontend|brownfield unslop]`, `./DESIGN.md`, Hero `[composition]`, Signature `[idea]`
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
- **Direction**: Track `[A|B|C]`, Mode `[Persuade|Operate|Read|Experience]`, 1 Director `[impeccable|design-taste-frontend|brownfield unslop]` (do not co-direct), `./DESIGN.md` in `:root`, hero composed from the subject.
- **Roadmap**: **P0** [Core loop] | **P1** [Search/filters] | **P2** [Admin/tables] | **P3** [Motion/shortcuts]

### Direction
- **Subject and visitor**: [who this is for and what they must grasp in the first screen]
- **One memorable idea**: [the visual or interaction, and why it belongs to this product]
- **Media**: [per key visual: supplied asset | photograph | image tool | code-drawn SVG/Canvas/3D]
- **Tokens**: [colors, type, spacing, radii, light direction from DESIGN.md]

### Requirements
- **Layout**: works at `320/375/768/1280/1440px` and `1366x768` with no horizontal overflow; the narrow layout is composed, not just stacked.
- **States**: every P0 control and view state listed above.
- **Motion**: [signature + quiet supports], `60fps` on a laptop, interruptible, with a finished reduced-motion version.
- **Access**: WCAG 2.2 AA, labels, visible focus, full keyboard use, `>=44px` touch targets.
- **Copy**: [real headlines, labels, and data; no placeholders]
- **Check your work**: look at rendered screenshots at `375px` and `1440px`, fix the weakest region, then look again.
```
````
