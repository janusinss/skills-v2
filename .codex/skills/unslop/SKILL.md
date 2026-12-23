---
name: "unslop"
description: "Redline AI-looking UI in 9 passes with URL snapshots and RTL. Use to fix existing screens."
license: "CC-BY-4.0"
metadata:
  author: "Damir Sokolovsky"
  x: "https://x.com/heydamir"
  site: "https://heydamir.design/unslop"
---

# Unslop

unslop was created by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), who started the Unslopping series on X. It is licensed under CC BY 4.0, so keep this credit in any copy or adaptation.

> **Workspace Integration *(CC BY 4.0 adaptation note: frontmatter description condensed, this integration note added, and `SKILL.md` split verbatim into `references/` for progressive disclosure in `skills-v2`; upstream methodology, references, and scripts unchanged)*:** Keep [anti-ai-slop](../anti-ai-slop/SKILL.md) and [avoid-ai-writing](../avoid-ai-writing/SKILL.md) automated gates active alongside these passes. Apply Pass 9 (restrained motion) to `Operate`/`Read` dashboards and vibecoded cleanup; on `Experience` showcases, defer choreography to [MOTION.md](../../rules/MOTION.md) + `interaction-catalog.md`. Follow [design-taste-frontend](../design-taste-frontend/SKILL.md) real-photo defaults unless the user approves AI hero generation per [references/visuals.md](references/visuals.md).

Vibecoded UI fails in the same predictable ways. Every surface glows, every label has an emoji, spacing is whatever the model typed that day, and the copy shouts. Unslopping fixes the craft and keeps the product. The features, content and order of sections stay. What changes is that every size, color, word and image becomes deliberate.

Removing slop is only half the job. A screen that is clean but could belong to any product is the next template. Every run ends with a screen that only this product could have.

The difference between slop and craft is where the richness goes. Slop spreads color and effects over the chrome, the backgrounds, buttons, borders and labels. Craft keeps the chrome quiet and puts the richness into one or two moments of content that people remember, like a rendered object, a beautiful chart or an image from the product's world.

Work like a designer doing a redline pass, one layer at a time, across the whole screen.

## What good looks like

- **One bright element.** Each screen has one polished thing that carries the color and the craft, a rendered object, a painted scene or a rich chart. Everything around it is quiet, so it reads instantly.
- **Quiet chrome.** Navigation, buttons and text use the tinted neutrals and one accent. Nothing glows, nothing competes with the bright element.
- **A clear idea.** You can say in one sentence what the visual shows and why it belongs to this product.
- **Text on calm space.** The headline sits on a part of the image or layout that was left empty for it, short and specific, with one primary and one secondary action and nothing stacked under them.
- **Real product, real material.** Previews look like the real app with plausible data, and objects look like real things with weight, light and shadow.

Which visual styles tend to work, and which fail, is in [references/visuals.md](references/visuals.md). Finished examples to learn from are in [references/refs.md](references/refs.md), and code treatments like drawing an image in glyphs are in [references/effects.md](references/effects.md).

## Progressive disclosure

Read only the references needed for the current step. All upstream sections live verbatim under `references/`.

| File | Contents | Load when |
|---|---|---|
| [references/workflow.md](references/workflow.md) | Run it (`scripts/snapshot.mjs`), Direction, Do not, Checklist | Start of every run and final check |
| [references/passes-1-to-5.md](references/passes-1-to-5.md) | Passes 1–5: Spacing, Color, Icons, Copy, Type | Executing first five redline passes |
| [references/passes-6-to-9.md](references/passes-6-to-9.md) | Passes 6–9: Layout, Details, Visuals, Motion | Executing final four redline passes |
| [references/story-video.md](references/story-video.md) | Story video (`scripts/story.mjs`) and redline morphing | User asks for a shareable story video |
| [references/signs.md](references/signs.md) | Slop audit catalog | Step 2 audit |
| [references/tokens.md](references/tokens.md) | Exact neutral ramps, type, spacing, and motion values | Selecting concrete values in any pass |
| [references/rtl.md](references/rtl.md) | Arabic, Persian, Urdu, and Hebrew layout rules | Screen is or should be RTL |
| [references/cjk.md](references/cjk.md) | Korean, Japanese, and Chinese typography rules | Screen is Korean, Japanese, or Chinese |
| [references/visuals.md](references/visuals.md) | Visual style selection, prompt recipe, and placement | Pass 8 (Visuals) or hero image prompts |
| [references/refs.md](references/refs.md) | Finished reference screenshots and qualities | Before Pass 8 (Visuals) |
| [references/effects.md](references/effects.md) | Code treatments (glyph/engraving renders) | Applying procedural visual effects |
