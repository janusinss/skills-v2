---
name: motionsites-web-builder
description: "Build cinematic sites from 59 MIT motion/WebGL recipes or prompts. Use for high-craft pages."
license: MIT
metadata:
  author: MotionSites
  origin: motionsites-ai
  version: "1.0.0"
---

# MotionSites Web Builder

Build cinematic, studio-grade landing pages, hero stages, interactive showcases, and executable prompts for external builders using the **59 MIT-licensed motion/WebGL recipes** in [references/techniques/INDEX.md](references/techniques/INDEX.md) and exact visual craft ratios in [references/craft.md](references/craft.md).

## Workflow

### 1. Read the Brief (Decide, Don't Interrogate)
Lock four decisions upfront in one line; ask only when essential facts (such as the real brand name) are missing:
- **Subject & Visitor:** The product/brand and the visitor the viewport must win over.
- **Mood in 3 Words:** e.g., `"calm, obsidian, tactile"` or `"sunlit, editorial, warm"`.
- **Target Output & Stack:**
  - **Existing project:** Build inside the project's stack and conventions.
  - **Greenfield (default):** **Modern React 19 + TypeScript + Tailwind CSS v4** (Vite or Next.js App Router per `frontend.md` — never vanilla HTML/CSS/JS unless explicitly requested).
  - **Standalone HTML (on request only):** Single self-contained `index.html` with inline CSS/JS and pinned CDN libraries.
  - **Prompt-only / external builder:** Deliver a full numerical spec using [references/spec-template.md](references/spec-template.md) adapted via [references/builders.md](references/builders.md).
- **Scope:** Full hero by default; full multi-section landing page when requested.

### 2. Lock 1 Signature + 2–4 Quiet Supporting Techniques
Great pages commit to **one memorable signature** rather than stacking competing gimmicks.

- **Optional Live MCP Reference:** Alongside the free 59-recipe MIT library and [extract-taste](../extract-taste/SKILL.md), if `MotionSites MCP` (`find_designs`, `get_prompt`, `find_backgrounds`) or `Details MCP` is connected, query it for structural or micro-interaction inspiration and state the reference in one line.
- **59-Recipe MIT Library ([references/techniques/INDEX.md](references/techniques/INDEX.md)):**
  1. Choose **1 signature technique** (the single moment someone would screenshot or remember, e.g., interactive full-bleed scene switcher, cursor/scroll-scrubbed video, 3D GLB hero, shader backdrop, sticky cinematic stage, or giant display type behind a cutout).
  2. Pair it with **2–4 quiet supporting techniques** that serve the subject (e.g., a masked entrance, an edge-blend scrim, a material finish). Italic accent words, mono micro-labels, numbered indices, and glass pill navs are common AI tells ([anti-ai-slop](../anti-ai-slop/SKILL.md)); use them only when the brief asks.
  3. **Strict Budget:** Allow **at most 1 `heavy` technique per page** (`INDEX.md` cost ratings: `light`, `medium`, `heavy`). Never stack competing pointer/scroll gimmicks (e.g., spotlight + magnetic pull + multi-layer parallax) in the same viewport.
- **Variant Lab (`scratch/variant-lab.html` or isolated dev route):** When the page's signature moment is still open, prototype the real contenders as **structurally distinct working mechanics** (different choreography/layout, never color swaps) wired to `./DESIGN.md` tokens with a live switcher and `prefers-reduced-motion` toggle. Preview/compare in browser, refine the winner, and integrate **only** the winner into the app.
- **Concrete Craft Calibration ([references/craft.md](references/craft.md)):** Apply exact numerical ratios for display scale (`clamp()`), tight headline tracking (`-0.02em` to `-0.05em`), contrast tiers (`100 / 80 / 60 / 40`), spacing rhythm, and surface finishes. Seed `./DESIGN.md` tokens via `start.mjs deal` ([design-taste-frontend](../design-taste-frontend/SKILL.md)) or [extract-taste](../extract-taste/SKILL.md) before UI edits.

### 3. Choose Media by Subject
Choose media before locking text coordinates so copy sits in a genuine calm zone. Details and generation formulas live in [references/assets.md](references/assets.md):

- **User Assets:** Real product photography, footage, logos, or GLB files provided by the user.
<!-- edition-agy-only-start -->
- **Nano Banana 3 (AGY Preferred Creative Generation):**
  - Full-bleed 2.5D/3D multi-plane worlds: route to [nano-banana-parallax](../nano-banana-parallax/SKILL.md) (`0`-credit Google Flow `2K / High / x2` + `#FF00FF` `chroma-to-rgba`, or `GEMINI_API_KEY` native `4K` RGBA).
  - Zero-refactor visual upgrades inside an existing design system: route to [nano-banana-assets](../nano-banana-assets/SKILL.md).
<!-- edition-agy-only-end -->
- **Live MotionSites MCP (`find_backgrounds`):** When connected, pick edge-matched ambient footage with a clear negative-space text zone.
- **Real Photographs:** `photos.mjs` from [design-taste-frontend](../design-taste-frontend/SKILL.md) for places, people, food, and goods.
- **Code-Drawn Visuals:** SVG, Canvas, CSS, or R3F/shaders for diagrams, data, product geometry, materials, and abstract scenes. This is a first choice for those subjects, not a last resort: see [code-drawn-visuals.md](../3d-web-experience/references/code-drawn-visuals.md) and [3d-and-webgl.md](references/techniques/3d-and-webgl.md).

Never invent media URLs, never use placeholder boxes or `lorem-picsum`, and never reuse external brand names or recognisable trademarks.

### 4. Build With Guardrails
Translate the selected recipes into the project's component stack while enforcing workspace craft laws:
- **Zero White Flash:** Set `html, body { background: var(--bg); color: var(--fg); }` as the first CSS rule, matching the hero media's edge colour.
- **Anti-Slop & Copy ([anti-ai-slop](../anti-ai-slop/SKILL.md)):** Real brand copy (short headline with a point of view, verb-led CTA, zero lorem ipsum, zero emoji icons — use inline SVG or Lucide), max 2 font families, one accent hue used intentionally, and no generic SaaS eyebrow pills or fake terminal frames.
- **Motion Hygiene (`MOTION.md`):** Animate compositor-safe properties (`transform`, `opacity`, `clip-path`, composited `filter`) only; gate progressive reveals behind a JS-ready class so content never traps at `opacity: 0`; honor `prefers-reduced-motion: reduce` with component-scoped resets (never a universal `*` wipe); respect Track A/B/C boundaries and React 19 / GSAP cleanup (`gsap.context()` / `ctx.revert()`, `useReducedMotion()`).
- **Accessibility & Responsiveness:** Semantic landmarks, real `<title>`, explicit `alt` text (`alt=""` for decorative media), visible `:focus-visible` rings, `100dvh` framing, re-aimed mobile `object-position`, and `>= 44px` tap targets.

### 5. Visual QA & Bounded Fix Loop
Verify the rendered page in a real browser via [playwright-skill](../playwright-skill/SKILL.md) and score it against [references/review.md](references/review.md):
1. Run `--audit --viewports 5 --screenshots scratch --format png-fast` (`320/375/768/1280/1440px`) and inspect the desktop and mobile screenshots in `scratch/` plus the JSON audit report.
2. Fix every **blocking** defect immediately (console errors, failed requests, broken media, horizontal overflow, white initial flash, low text contrast `< 4.5:1`, missing display fonts, clipped layout, or placeholder copy).
3. Fix the **two weakest** craft rubric scores using concrete numbers (e.g., type `clamp()`, tracking, scrim opacity, `object-position`), then re-capture once.
4. If browser capture is unavailable, state that plainly instead of claiming visual verification.

### 6. Prompt-Only / External Builder Mode
When the user asks for a build prompt for **Lovable, Bolt, v0, Cursor, Claude Code, Manus, Kimi, or Google AI Studio**:
1. Fill out [references/spec-template.md](references/spec-template.md) with exact breakpoints, token hex/HSL values, motion timings (`delay`, `duration`, easing, `from -> to`), verified media URLs<!-- edition-agy-only-start --> or Nano Banana 3 slot specs<!-- edition-agy-only-end -->, and verbatim copy.
2. Format the stack opening and constraints using [references/builders.md](references/builders.md).
3. Run the self-consistency check in `spec-template.md` and the rubric in `references/review.md` before delivering.

## Reference Index
- [references/techniques/INDEX.md](references/techniques/INDEX.md) — 59 MIT recipes across 7 category files (`video-and-media`, `surfaces-and-buttons`, `type-and-text-motion`, `depth-and-interaction`, `scroll`, `layout-and-ui`, `3d-and-webgl`).
- [references/craft.md](references/craft.md) — Numerical taste rules for typography, colour, spacing, light, motion, and copy.
- [references/assets.md](references/assets.md) — Media hierarchy, placement rules, keyframe/video generation formulas, and `ffmpeg` web-prep recipes.
- [references/review.md](references/review.md) — Blocking QA checks, 10-point craft rubric (target `>= 8` avg, none `< 7`), and bounded fix loop.
- [references/spec-template.md](references/spec-template.md) — Exact numerical specification skeleton for prompt-only deliverables.
- [references/builders.md](references/builders.md) — Stack adaptations for Lovable, Bolt, v0, Cursor, Manus, Kimi, and Google AI Studio.
- [LICENSE](LICENSE) — MIT license notice (Copyright © 2026 MotionSites; proprietary `examples/` and `media/` folders excluded).
