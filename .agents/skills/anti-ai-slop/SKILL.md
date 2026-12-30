---
name: anti-ai-slop
description: "Enforce anti-slop UI gates on palette, type, motion, and copy. Use for audits; redline with unslop."
license: MIT
---

# Anti-AI-Slop Standards

Eliminate visual, structural, chromatic, typographic, motion, and copy cliches across web and mobile UIs unless overridden. Pair with [UI_Always.md](../../rules/UI_Always.md), [MOTION.md](../../rules/MOTION.md), [impeccable](../impeccable/SKILL.md), [design-taste-frontend](../design-taste-frontend/SKILL.md), and [avoid-ai-writing](../avoid-ai-writing/SKILL.md) (use [unslop](../unslop/SKILL.md) for 9-pass redlining, live URLs, or RTL). Mechanical slop, banned fonts, `>2` families, `<13px` micro-text, pure B/W tokens, `<br><em>` splits, unbalanced display headings (`text-wrap: balance`), decorative `01`/`02`/Roman prefixes, scroll-`setState`, a11y, motion, and placeholders are caught automatically by the **32-check `designer-craft-gate.cjs`** (`PostToolUse` + `Stop`).

## 1. Structural & Compositional Taste
- **No Centered Hero + Fake macOS Terminal:** Reject eyebrow pill + centered `H1` + twin buttons + fake traffic-light window; compose the hero from the subject: a real artifact, photograph, drawing, or working UI (delete kickers/eyebrows).
- **No Ghost Cards or Reflexive Glassmorphism:** Never pair a `1px` border with a diffused shadow (pick one). Reserve `backdrop-blur` for floating fixed navbars/modals, never static cards, tables, or dashboards.
- **No Icon-Tile Stacks, Faux Grids, or Empty Bento Fillers:** Never stack boxed icons above headings (`rule-icon-tile-stack`), skip decorative gridlines/radial halos, cap container nesting at 1 level, and never pad Bento grids with filler cells.
- **Asymmetric Rhythm & Differentiated Radii:** Replace uniform 3-column feature rows with asymmetric splits or editorial cadence unless tabular data requires uniform cells; apply concentric radius math ([UI_Always.md](../../rules/UI_Always.md)).
- **No Badge/Chip Clutter or Hero Bottom KPI Strips:** Ban decorative status pills, category chips, or fake `"LIVE"` dots (use pills only for interactive filters or real live state). Never bolt a `3-4` column KPI strip to a hero bottom.

## 2. Color, Typography & Media Judgment
- **Tinted Neutrals & Second-Order Slop:** Tint darks (`#121215`), light canvases (`#F8FAFC`), and muted text toward the brand hue via `:root` tokens matching `DESIGN.md` (`--canvas`, `--surface`, `--ink`, `--muted`, `--accent`, `--border`). Reject reflexive beige/cream + terracotta on unrelated tech/SaaS briefs (honor warm clay/earth tones for ceramics, pottery, coffee, or earth craft), and skip italic `Instrument Serif` fallback palettes unless brief-mandated.
- **Dashboard & Headline Restraint:** No serif type in software dashboards; never wrap a single headline word in a colored, gradient, or italic serif `<span>`. Use sentence case for UI labels/table headers (ban tracked `ALL CAPS` micro-labels).
- **Ban "The Lucide Five" Filler Icons:** Never spray `Sparkles`, `Zap`, `Shield`, `Check`, or `BarChart3` across features; omit icons when type carries hierarchy or pick domain SVGs (`16px`/`20px`, `1.5px` stroke).
- **Authentic Media:** Match the medium to the subject ([frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)): verified photos for real places, people, food, and goods; code-drawn SVG, Canvas, or 3D for diagrams, data, form, and material ([code-drawn-visuals.md](../3d-web-experience/references/code-drawn-visuals.md)). Reject placeholders, watermarks, generic AI images, and SVG imitations of photographs<!-- edition-agy-only-start -->. For art-directed 2.5D/3D scenes, RGBA cutouts, or hero relighting on AGY, route via [engine-router-and-qa.md](../nano-banana-parallax/references/engine-router-and-qa.md) ([nano-banana-parallax](../nano-banana-parallax/SKILL.md) greenfield; [nano-banana-assets](../nano-banana-assets/SKILL.md) brownfield)<!-- edition-agy-only-end -->.

## 3. Motion & Scroll Restraint
Pair with [MOTION.md](../../rules/MOTION.md):
- **No Uniform Scroll Fade-Ups:** Keep prose immediately visible for fast scrollers; gate any reveal behind JS-ready progressive enhancement.
- **No Unrequested Continuous Marquees:** Skip auto-scrolling logo walls, ticker tapes, and infinite loops unless requested.

## 4. Editorial Copy & Organic Domain Data
Pair with [avoid-ai-writing](../avoid-ai-writing/SKILL.md):
- **Benefit-Led Headings & Hero Cap:** Open headings with visitor benefit + concrete fact rather than raw spec titles; keep hero copy `<= 25` words.
- **Ban Machine Vocabulary & Mood Filler:** Cut `delve`, `tapestry`, `realm`, `paradigm`, `embark`, `testament to`, `robust`, `comprehensive`, `cutting-edge`, `leverage`, `meticulous`, `seamless`, `game-changer`, `vibrant`, `thriving`, `deep dive`, `unpack`, `intricacies`, `ever-evolving`, `actionable`, `impactful`, `synergy`, `at its core`, `truly`, `genuinely`, `quite frankly`, `worth noting`, `worth your time`, and atmospheric filler (`quiet`, `quietly`, `unhurried`, `whisper`, `honest`) unless literally required.
- **Direct Phrasing & Organic Metrics:** Replace em dashes (`—`/`--`) in headings/buttons with periods; ban `"It's not X — it's Y"` and countdown reveals; use Arabic numerals (`3 steps`, `10x`) and realistic variance (`$14,892.40`, `+12.4%`, `47.2%`) instead of `"99.99%"` / `"10k+"`.

## 5. Automated Anti-Slop Gates
Hooks run these for you. Act on what they report, and run one by hand only where hooks are off. Resolve findings in one bounded pass (precedence per [frontend.md](../../rules/frontend.md#conflict-tie-breaker-table)):

| Gate | Scope & Command |
| --- | --- |
| **Designer Craft Gate (32 checks)** | `PostToolUse` + `Stop`: `node .agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs --phase stop` |
| **Impeccable Detector** | `PostToolUse` + `Stop`: `.agents/skills/impeccable/scripts/impeccable detect <path>` (Win: `impeccable.cmd`) |
| **Avoid-AI-Writing Gate** | `Stop`: `node .agents/skills/avoid-ai-writing/bin/avoid-ai-writing-gate.js --context marketing --threshold 6 <files...>` |
| **Tasteskill `gate.mjs`** | Track A static sites **only** (`.taste-skill/build.json` armed; never dashboards): `node .agents/skills/design-taste-frontend/scripts/gate.mjs <target>` |

Finish with the 5-viewport (`320/375/768/1280/1440px`) browser check per [UI_Always.md](../../rules/UI_Always.md#7-browser-verification-policy).
