---
trigger: model_decision
description: Technical SEO, content architecture, programmatic SEO, competitor comparison pages, and Core Web Vitals discoverability standards. Activate when auditing SEO, writing marketing/editorial copy, or building search-indexed pages.
---

# SEO & Search Discoverability (`seo.md`)

Apply on search-indexed marketing, docs, editorial, programmatic, and storefront routes (skip private app views).

## Skills (Lazy-On-Demand)
Open `0–1` skill only when needed: [seo-audit](../skills/seo-audit/SKILL.md) · [programmatic-seo](../skills/programmatic-seo/SKILL.md) · [competitor-alternatives](../skills/competitor-alternatives/SKILL.md) · [content-creator](../skills/content-creator/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md)

## 1. Technical SEO & Crawlability
- **Metadata & Lang:** Ship a unique `<title>` (`50–60` chars), `<meta name="description">` (`140–160` chars), and `<html lang="...">` on every indexable route.
- **Outline & Canonicals:** Use one `<h1>` matching primary intent with logical `<h2>`/`<h3>` levels and a self-referencing `<link rel="canonical">`.
- **Crawl Health:** Keep `robots.txt` and XML `sitemap.xml` limited to live `200` canonical URLs; eliminate redirect chains and soft-404s.

## 2. Structured Data & Social Previews
- **JSON-LD (`schema.org`):** Emit valid `Organization`, `WebSite`, `Article`, `Product`, `SoftwareApplication`, `FAQPage`, or `BreadcrumbList` matching visible on-page facts; never mark up hidden claims.
- **Social Cards:** Set Open Graph (`og:title`, `og:description`, `og:image`, `og:url`, `og:type`) and Twitter/X (`twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`) with absolute HTTPS URLs.

## 3. Programmatic & Comparison Pages
- **Unique Route Value:** Deliver distinct data or workflow value per route; ban thin doorway clones and swapped filler.
- **Comparisons & Filters:** Use honest, dated feature matrices on competitor pages; consolidate faceted filters and pagination via canonicals or `noindex, follow`.

## 4. Core Web Vitals & Indexable Rendering
- **Pre-Rendered HTML:** Serve SSR, SSG, or pre-rendered HTML for indexed routes rather than an empty client shell.
- **LCP & CLS:** Prioritize the hero LCP asset (`fetchpriority="high"`), set explicit `width`/`height` or `aspect-ratio` (`CLS = 0`), and defer non-critical third-party scripts.

## 5. Human Copy & Audit
- Run `avoid-ai-writing-gate.js` on copy; ban keyword stuffing. Verify via [seo-audit](../skills/seo-audit/SKILL.md) and [UI_Always.md](./UI_Always.md#7-browser-verification-policy).
