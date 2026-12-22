---
trigger: model_decision
description: Technical SEO, metadata, JSON-LD, Open Graph, programmatic/comparison routes, and Core Web Vitals. Activate for indexed pages.
---

# SEO (`seo.md`)

Apply on indexed marketing, docs, editorial, programmatic, and storefront routes (skip private apps). Pair with [frontend.md](./frontend.md) & [UI_Always §7](./UI_Always.md#7-browser-verification-policy).

## Lazy Skills (`0-1` on demand)
[seo-audit](../skills/seo-audit/SKILL.md) · [programmatic-seo](../skills/programmatic-seo/SKILL.md) · [competitor-alternatives](../skills/competitor-alternatives/SKILL.md) · [deep-research](../skills/deep-research/SKILL.md) · [content-creator](../skills/content-creator/SKILL.md) · [avoid-ai-writing](../skills/avoid-ai-writing/SKILL.md)

## 1. Technical & Crawl
- Unique `<title>` (`50–60` chars), `<meta name="description">` (`140–160` chars), `<html lang>`, single `<h1>`, logical `<h2>`/`<h3>`, self-referencing `canonical`.
- Keep `robots.txt` and `sitemap.xml` limited to live `200` canonicals; strip redirect chains and soft-404s.

## 2. Structured Data & Social
- Valid JSON-LD (`Organization`, `WebSite`, `Article`, `Product`, `SoftwareApplication`, `FAQPage`, `BreadcrumbList`) matching visible text.
- Open Graph (`og:*`) + Twitter/X (`twitter:*`) with absolute HTTPS URLs.

## 3. Programmatic & Comparisons
- Distinct value per route (ban thin doorway clones). Dated comparison matrices grounded in primary sources via [deep-research](../skills/deep-research/SKILL.md); canonicalize or `noindex, follow` faceted filters/pagination.
<!-- why: Uncited comparison claims erode trust and risk search penalties on YMYL/commercial queries | repro: seo-audit | expires: never -->

## 4. CWV & Copy Gate
- SSR/SSG HTML, hero LCP `fetchpriority="high"`, explicit dimensions (`CLS=0`), defer non-critical third-party scripts.
- Run `avoid-ai-writing-gate.js` (`edit-receipt.js`; no keyword stuffing) + `seo-audit` + `UI_Always §7`.
