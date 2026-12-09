---
name: anti-ai-slop
description: "Enforce always-on anti-slop guardrails and automated gates across UI structure, palettes, type, motion, and copy. Use when designing or auditing web and mobile UIs; for 9-pass existing-screen redlining, live URL snapshots, or RTL cleanup use unslop."
license: MIT
---

# Anti-AI-Slop Standards

Eliminate visual, structural, chromatic, typographic, motion, and copywriting clichés across web and mobile UIs unless explicitly overridden. Pair with [UI_Always.md](../../rules/UI_Always.md), [MOTION.md](../../rules/MOTION.md), [impeccable](../impeccable/SKILL.md), [design-taste-frontend](../design-taste-frontend/SKILL.md), and [avoid-ai-writing](../avoid-ai-writing/SKILL.md) (use [unslop](../unslop/SKILL.md) for 9-pass redlining of existing screens, live URLs, or RTL). Mechanical slop, banned fonts, `>2` font families, `<13px` micro-text, pure B/W tokens, `<br><em>` splits, unbalanced display headings (`text-wrap: balance`), decorative `01`/`02`/Roman prefixes, scroll-`setState`, a11y, motion, and placeholders are enforced automatically by the **32-check `designer-craft-gate.cjs`** (`PostToolUse` + `Stop`).

## 1. Structural & Compositional Taste
- **No Centered Hero + Fake macOS Terminal Formula:** Reject eyebrow pill + centered `H1` + twin buttons + fake traffic-light window. Lead with asymmetric or artifact-led heroes showing real UI (delete kickers/eyebrows).
- **No Ghost Cards or Reflexive Glassmorphism:** Never pair a `1px` border with a wide diffused shadow (pick one). Reserve `backdrop-blur` for floating fixed navbars or modals, never static cards, tables, or dashboards.
- **No Icon-Tile Stacks, Faux Grids, or Empty Bento Fillers:** Never stack boxed icons above headings (`rule-icon-tile-stack`), skip decorative gridlines/radial halos, cap container nesting at 1 level, and never pad Bento grids with filler cells.
- **Asymmetric Rhythm & Differentiated Radii:** Replace uniform 3-column feature rows with asymmetric splits or editorial cadence unless tabular data requires uniform cells; apply concentric radius math ([UI_Always.md](../../rules/UI_Always.md)).
- **No Badge/Chip Clutter or Hero Bottom KPI Strips:** Ban decorative status pills, category chips, or fake `"LIVE"` dots; use pills only for interactive filters or real live state. Never bolt a `3–4` column KPI/spec strip to the bottom of a hero.

## 2. Color, Typography & Media Judgment
- **Tinted Neutrals & Second-Order Slop Avoidance:** Tint darks (`#121215`), light canvases (`#F8FAFC`), and muted text toward the brand hue via `:root` tokens matching `DESIGN.md` (`--canvas`, `--surface`, `--ink`, `--muted`, `--accent`, `--border`). Reject reflexive beige/cream + rust/terracotta on unrelated tech/SaaS briefs (honor warm clay/earth tones when the subject itself is ceramics, pottery, coffee, or earth craft), and skip italic `Instrument Serif` fallback palettes unless brief-mandated.
- **Dashboard & Headline Restraint:** No serif type in software dashboards; never wrap a single headline word in a colored, gradient, or italic serif `<span>`. Use sentence case for UI labels/table headers (ban tracked-out `ALL CAPS` micro-labels).
- **Ban "The Lucide Five" Filler Icons:** Never reflexively spray `Sparkles`, `Zap`, `Shield`, `Check`, or `BarChart3` across feature blocks; omit icons when type carries hierarchy or pick domain-specific SVGs (`16px`/`20px`, `1.5px` stroke).
- **Authentic Photography Only:** Use real Unsplash, Pexels, or verified CDN photos with `object-fit: cover` and contrast scrims where text overlays media ([frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)).

## 3. Motion & Scroll Restraint
Pair with [MOTION.md](../../rules/MOTION.md):
- **No Uniform Scroll Fade-Ups:** Keep prose immediately visible for fast scrollers and gate any reveal behind JS-ready progressive enhancement.
- **No Unrequested Continuous Marquees:** Skip auto-scrolling logo walls, ticker tapes, and infinite decorative loops unless requested.

## 4. Editorial Copy & Organic Domain Data
Pair with [avoid-ai-writing](../avoid-ai-writing/SKILL.md):
- **Benefit-Led Headings & Hero Copy Cap:** Never lead sections with raw spec titles — open headings with a visitor benefit paired with a concrete fact; keep hero supporting copy `<= 25` words.
- **Ban Machine Vocabulary, Intensifiers & Mood Words:** Cut `delve`, `tapestry`, `realm`, `paradigm`, `embark`, `testament to`, `robust`, `comprehensive`, `cutting-edge`, `leverage`, `meticulous`, `seamless`, `game-changer`, `vibrant`, `thriving`, `deep dive`, `unpack`, `intricacies`, `ever-evolving`, `actionable`, `impactful`, `synergy`, `at its core`, `truly`, `genuinely`, `quite frankly`, `worth noting`, `worth your time`, and atmospheric filler (`quiet`, `quietly`, `unhurried`, `whisper`, `honest`) unless literally required.
- **Direct Phrasing & Organic Metrics:** Replace em dashes (`—`/`--`) in headings/buttons with periods; ban `"It's not X — it's Y"` tropes and countdown reveals; use Arabic numerals (`3 steps`, `10x`). Replace round vanity stats (`"99.99%"`, `"10k+ users"`) with realistic domain variance (`$14,892.40`, `+12.4%`, `47.2%`).

## 5. Automated Anti-Slop Gates
Resolve all findings in one bounded pass (precedence per [frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)):

| Gate | Scope & Command |
| --- | --- |
| **Designer Craft Gate (32 checks)** | Always (`PostToolUse` + `Stop`): `node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop` |
| **Impeccable Detector** | Always: `.agents/skills/impeccable/scripts/impeccable detect <path>` (Windows: `impeccable.cmd`) |
| **Avoid-AI-Writing Gate** | Always: `node .agents/skills/avoid-ai-writing/bin/avoid-ai-writing-gate.js --context marketing --threshold 6 <files...>` |
| **Tasteskill `gate.mjs`** | Track A static sites **only** (`.taste-skill/build.json` armed; never dashboards): `node .agents/skills/design-taste-frontend/scripts/gate.mjs <target>` |

Finish with the 5-viewport (`320/375/768/1280/1440px`) browser check per [UI_Always.md](../../rules/UI_Always.md#7-browser-verification-policy).
