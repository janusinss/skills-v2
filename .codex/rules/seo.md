> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.


# SEO & Search Discoverability (`seo.md`)

Apply on indexed marketing, docs, editorial, programmatic, and storefront routes (skip private apps). Pair with [frontend.md](frontend.md) & [UI_Always.md](UI_Always.md#7-browser-verification-policy).

## Lazy Skills (`0–1` on demand)
[seo-audit](../skills/seo-audit/SKILL.md) · [programmatic-seo](../skills/programmatic-seo/SKILL.md) · [competitor-alternatives](../skills/competitor-alternatives/SKILL.md) · [deep-research](../skills/deep-research/SKILL.md) · [content-creator](../skills/content-creator/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md)

## 1. Technical SEO & Crawlability
- **Metadata & Lang:** Unique `<title>` (`50–60` chars), `<meta name="description">` (`140–160` chars), `<html lang="...">`.
- **Outline & Canonicals:** Single `<h1>` for primary intent, logical `<h2>`/`<h3>`, self-referencing `<link rel="canonical">`.
- **Crawl Health:** Limit `robots.txt` and `sitemap.xml` to live `200` canonicals; remove redirect chains and soft-404s.

## 2. Structured Data & Social Cards
- **JSON-LD (`schema.org`):** Valid `Organization`, `WebSite`, `Article`, `Product`, `SoftwareApplication`, `FAQPage`, or `BreadcrumbList` matching visible facts.
- **Social:** Open Graph (`og:title`, `og:description`, `og:image`, `og:url`, `og:type`) + Twitter/X (`twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`) with absolute HTTPS URLs.

## 3. Programmatic & Comparisons
- Distinct data/workflow value per route; ban thin doorway clones.
- Honest, dated comparison matrices grounded in primary sources via [deep-research](../skills/deep-research/SKILL.md) (pricing, specs, dates); handle faceted filters/pagination via canonicals or `noindex, follow`.

## 4. Core Web Vitals & Copy Gate
- **Rendering:** Pre-rendered SSR/SSG HTML, hero LCP `fetchpriority="high"`, explicit `width`/`height` or `aspect-ratio` (`CLS = 0`), defer non-critical third-party scripts.
- **Copy & Audit:** Run `avoid-ai-writing-gate.js` (`avoid-ai-writing` v3.42.0 `--voice-profile` + `scripts/edit-receipt.js`; no keyword stuffing); verify via `seo-audit` + `UI_Always.md#7-browser-verification-policy`.
