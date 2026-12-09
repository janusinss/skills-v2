---
name: anti-ai-slop
description: "Enforce always-on anti-slop guardrails and automated gates across UI structure, palettes, type, motion, and copy. Use when designing or auditing web and mobile UIs; for 9-pass existing-screen redlining, live URL snapshots, or RTL cleanup use unslop."
license: MIT
---

# Anti-AI-Slop Standards

Eliminate visual, structural, chromatic, typographic, motion, and copywriting clichés across web and mobile interfaces unless explicitly overridden. Pair with [UI_Always.md](../../rules/UI_Always.md), [MOTION.md](../../rules/MOTION.md), [impeccable](../impeccable/SKILL.md), [design-taste-frontend](../design-taste-frontend/SKILL.md), and [avoid-ai-writing](../avoid-ai-writing/SKILL.md) (for 9-pass redlining of existing screens, live URLs, or RTL, use [unslop](../unslop/SKILL.md)). Mechanical slop, a11y, motion, and placeholder patterns are enforced automatically by the 24-check `designer-craft-gate.cjs` (`PostToolUse` + `Stop`).

---

## 1. Structural & Compositional Taste

Reject generic LLM scaffolding in favor of purposeful, asymmetric, artifact-led composition:

- **No Centered Hero + Fake macOS Terminal Formula:** Never default to eyebrow badge + centered `H1` + two centered buttons + fake macOS traffic-light window. Lead with asymmetric or artifact-led heroes showing real functional UI (delete kickers/eyebrow pills and let the headline carry its own weight).
- **No Ghost Cards:** Never pair a `1px` hairline border with a wide diffused drop shadow (`box-shadow: 0 20px 25px ...`). Pick either a crisp border OR a subtle directional elevation shadow.
- **No Reflexive Glassmorphism on Static Data:** Never apply `backdrop-blur` to static content cards, tables, or dashboards over color blobs; use opaque surface tokens and reserve glass for floating fixed navbars or modals.
- **No Icon-Tile Stacks or Decorative Grid/Halo Backdrops:** Never stack a boxed icon centered above a card heading (`rule-icon-tile-stack`), and skip faux-developer gridlines or radial halos unless building an interactive canvas/map.
- **Max 1-Level Container Depth & No Empty Bento Fillers:** Never nest bordered boxes inside bordered cards or pad Bento grids with empty filler cells; maintain genuine visual diversity and 1:1 artifact mapping.
- **Asymmetric Rhythm & Differentiated Radii:** Replace uniform 3-column feature card rows with asymmetric splits or editorial cadence unless tabular data requires uniform cells. Differentiate control radii (`4px`–`6px`) from outer containers (`12px`–`16px`) via concentric radius math ([UI_Always.md](../../rules/UI_Always.md)).

---

## 2. Color & Visual DNA

- **Tinted Neutrals & Second-Order Slop Avoidance:** Tint darks (`#121215`), light canvases (`#F8FAFC`), and muted text toward the brand hue. Beyond banning first-order purple/violet gradients and emerald-on-dark-slate (caught by `designer-craft-gate.cjs`), avoid reflexive fallback themes such as unprompted cream/terracotta palettes or italic `Instrument Serif` clichés.
- **Committed `:root` Tokens:** Map every surface through CSS custom properties matching `DESIGN.md`: `--canvas`, `--surface`, `--ink`, `--muted`, `--accent`, `--border`.

---

## 3. Typography, Iconography & Photography

- **No Serif Type in Software Dashboards:** Pair a deliberate UI sans-serif with tabular monospace (`tabular-nums`) for SaaS/admin data.
- **No Single-Word Headline Spans:** Never wrap an isolated word inside a headline in a colored, gradient, or italic serif `<span>`.
- **Ban "The Lucide Five" Filler Icons:** Never reflexively spray `Sparkles`, `Zap`, `Shield`, `Check`, or `BarChart3` across feature blocks. Omit icons when typography carries hierarchy, or select domain-specific Lucide/Phosphor SVGs (`16px`/`20px`, `1.5px` stroke).
- **Authentic Photography Only (Zero AI Generation Unless Requested):** Populate hero/showcase/product slots with real Unsplash, Pexels, or verified CDN photography using `object-fit: cover` and contrast scrims where text overlays imagery ([frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)).

---

## 4. Motion & Scroll Restraint

Pair with [MOTION.md](../../rules/MOTION.md):

- **No Uniform Section Scroll Fade-Ups:** Never wrap every section in identical scroll-triggered fade-up entrances; keep prose immediately visible for fast scrollers and gate any reveal state behind JS-ready progressive enhancement so sections never trap blank.
- **No Unrequested Continuous Marquees:** Skip auto-scrolling logo walls, ticker tapes, and infinite decorative loops unless explicitly requested.

---

## 5. Editorial Copy & Organic Domain Data

Pair with [avoid-ai-writing](../avoid-ai-writing/SKILL.md):

- **Ban Machine Vocabulary & Hollow Intensifiers:** Cut `delve`, `tapestry`, `realm`, `paradigm`, `embark`, `testament to`, `robust`, `comprehensive`, `cutting-edge`, `leverage`, `meticulous`, `seamless`, `game-changer`, `vibrant`, `thriving`, `deep dive`, `unpack`, `intricacies`, `ever-evolving`, `actionable`, `impactful`, `synergy`, `at its core`, plus `truly`, `genuinely`, `quite frankly`, `worth noting`, `worth your time`.
- **Direct Phrasing & Numerals:** Replace em dashes (`—`/`--`) in headings/buttons with periods or direct phrasing; ban `"It's not X — it's Y"` tropes and countdown reveals; use Arabic numerals (`3 steps`, `10x`, `2 days`).
- **Organic Metrics:** Replace round vanity stats (`"99.99%"`, `"10k+ users"`, `"100%"`) and synthetic personas/brands with realistic domain numbers showing natural variance (`$14,892.40`, `+12.4%`, `47.2%`).
<!-- edition-agy-only-start -->

### Gemini-4 Anti-Quirk Guardrails (AGY)

- **No Beige/Cream + Rust/Terracotta Artisanal Reflex or Pure `#000000`/`#ffffff` Tokens:** Reject reflexive warm-beige/cream paired with rust/terracotta unless brief-mandated, and ban pure `#000000` / `#ffffff` surface or ink tokens (always tint toward the brand hue).
- **No `<br><em>` Italic Headline Splits or Raw-Spec Headings:** Never split headings with `<br><em>` italic line flourishes, and never lead sections with raw spec titles — open every heading with a visitor benefit paired with a concrete fact.
- **No Non-Interactive Badge/Chip Clutter:** Ban decorative status pills, category chips, or eyebrow badges above headings or inside cards; use pills only for interactive filters or genuine live state.
- **Hero Copy Cap & Zero Bottom KPI Strips:** On hero-led pages, keep supporting copy `<= 25` words and never bolt a `3–4` column KPI/spec/metadata strip to the bottom of the hero.
- **Sentence-Case Labels & Zero Decorative Numbering:** Use sentence case for UI labels and table headers (ban tracked-out `ALL CAPS` micro-labels), and omit decorative `01`/`02`/Roman heading prefixes or fake `"LIVE"` status dots unless steps are a genuine sequence.
- **Ban Overused AI Mood Words:** Cut atmospheric filler words (`quiet`, `quietly`, `unhurried`, `whisper`, `honest`) from headlines and body copy unless literally required by the subject.
<!-- edition-agy-only-end -->

---

## 6. Automated Anti-Slop Gates

Resolve all findings in one bounded pass (precedence per [frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)):

| Gate | Scope & Command |
| --- | --- |
| **Designer Craft Gate (24 checks)** | Always (`PostToolUse` + `Stop`): `node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop` |
| **Impeccable Detector** | Always: `.agents/skills/impeccable/scripts/impeccable detect <path>` (Windows: `impeccable.cmd`) |
| **Avoid-AI-Writing Gate** | Always: `node .agents/skills/avoid-ai-writing/bin/avoid-ai-writing-gate.js --context marketing --threshold 6 <files...>` |
| **Tasteskill `gate.mjs`** | Track A static sites **only** (`.taste-skill/build.json` armed; never dashboards): `node .agents/skills/design-taste-frontend/scripts/gate.mjs <target>` |

Finish with the 5-viewport (`320/375/768/1280/1440px`) browser check per [UI_Always.md](../../rules/UI_Always.md#7-browser-verification-policy).
