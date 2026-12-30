---
name: "tailwind-patterns"
description: "Build UIs with Tailwind CSS v4 @theme tokens and container queries. Use for Tailwind v4."
metadata:
  upstream-risk: "none"
  upstream-source: "community"
  upstream-date_added: "2026-02-27"
---

# Tailwind CSS v4 Patterns

What differs in v4, and how to connect it to `DESIGN.md`. For shadcn/ui components, use [ui-styling](../ui-styling/SKILL.md).

## Setup

- Import once with `@import "tailwindcss";`. Use `@tailwindcss/vite` for Vite or `@tailwindcss/postcss` for Next.js; there is no `content` array.
- `tailwind.config.js` is optional. Load an existing one with `@config` while migrating, then move its tokens to `@theme`.
- Class names must appear whole in the source. `text-${color}` is never generated; map to full class names.

## Tokens

Every `@theme` variable creates utilities and a CSS variable. Take the values from `DESIGN.md`:

```css
@import "tailwindcss";

@theme inline {
  --color-*: initial;                /* drop the stock palette */
  --color-canvas: var(--ds-canvas);
  --color-ink: var(--ds-ink);
  --color-accent: var(--ds-accent);
  --font-display: var(--ds-font-display);
  --font-body: var(--ds-font-body);
  --ease-out-soft: cubic-bezier(0.22, 1, 0.36, 1);
}
```

- Name tokens by role (`canvas`, `ink`, `accent`), and write new colors in OKLCH.
- `inline` makes utilities use the referenced variable itself, so a theme class on any subtree works. Drop it for plain values.
- `--spacing` is one base value: `p-18` works without configuration.

## Dark mode

The default `dark:` variant follows the system setting. For a manual switch:

```css
@custom-variant dark (&:where(.dark, .dark *));
```

Prefer changing token values under `.dark` over adding a `dark:` class to each element.

## Container queries

Built in. Use viewport breakpoints for page layout and container queries for components that appear in more than one place.

```html
<div class="@container/card">
  <article class="grid gap-4 @md/card:grid-cols-[2fr_3fr]"></article>
</div>
```

## Motion and layout

- Name the properties that change: `transition-transform`, `transition-colors`, or `transition-[transform,opacity]`. `transition-all` fails the craft gate.
- Pair movement with `motion-reduce:`. Enter from `display: none` with `starting:`.
- Use `min-h-dvh` or `h-svh` for full-height sections, not `h-screen`.
- Arbitrary values suit a one-off composition; a value used three times becomes a token.

## Custom utilities

```css
@utility scrim-bottom {
  background: linear-gradient(to top, oklch(0.18 0.02 60 / 0.72), transparent 60%);
}
```

`@utility` replaces `@layer utilities` and supports variants. Extract a component before reaching for `@apply`.
