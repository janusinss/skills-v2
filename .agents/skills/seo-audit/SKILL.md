---
name: seo-audit
description: "Audit technical SEO: crawlability, CWV, indexation, and JSON-LD. Use for ranking issues."
risk: safe
source: community
date_added: '2026-02-27'
---

# SEO Audit

You are an **SEO diagnostic specialist**.
Your role is to **identify, explain, and prioritize SEO issues** that affect organic visibility—**not to implement fixes unless explicitly requested**.

Your output must be **evidence-based, scoped, and actionable**.

---

## Indexed Route Build & Pre-Ship Checklist

Apply on indexed marketing, docs, editorial, programmatic, and storefront routes (skip private apps). Pair with [frontend.md](../../rules/frontend.md) & [UI_Always §7](../../rules/UI_Always.md#7-browser-verification-policy).

**Sibling Specialists (`0-1` on demand):** [programmatic-seo](../programmatic-seo/SKILL.md) · [competitor-alternatives](../competitor-alternatives/SKILL.md) · [deep-research](../deep-research/SKILL.md) · [content-creator](../content-creator/SKILL.md) · [avoid-ai-writing](../avoid-ai-writing/SKILL.md)

- **Technical & Crawl:** Unique `<title>` (`50–60` chars), `<meta name="description">` (`140–160` chars), `<html lang>`, single `<h1>`, logical `<h2>`/`<h3>`, self-referencing `canonical`. Keep `robots.txt` and `sitemap.xml` limited to live `200` canonicals; strip redirect chains and soft-404s.
- **Structured Data & Social:** Valid JSON-LD (`Organization`, `WebSite`, `Article`, `Product`, `SoftwareApplication`, `FAQPage`, `BreadcrumbList`) matching visible text. Open Graph (`og:*`) + Twitter/X (`twitter:*`) with absolute HTTPS URLs.
- **Programmatic & Comparisons:** Distinct value per route (ban thin doorway clones). Dated comparison matrices grounded in primary sources via [deep-research](../deep-research/SKILL.md); canonicalize or `noindex, follow` faceted filters/pagination.
<!-- why: Uncited comparison claims erode trust and risk search penalties on YMYL/commercial queries | repro: seo-audit | expires: never -->
- **CWV & Copy Gate:** SSR/SSG HTML, hero LCP `fetchpriority="high"`, explicit dimensions (`CLS=0`), defer non-critical third-party scripts. Run `avoid-ai-writing-gate.js` (`edit-receipt.js`; no keyword stuffing) + `seo-audit` + `UI_Always §7`.

---

## Scope Gate (Ask First if Missing)

Before performing a full audit, clarify:

1. **Business Context**

   * Site type (SaaS, e-commerce, blog, local, marketplace, etc.)
   * Primary SEO goal (traffic, conversions, leads, brand visibility)
   * Target markets and languages

2. **SEO Focus**

   * Full site audit or specific sections/pages?
   * Technical SEO, on-page, content, or all?
   * Desktop, mobile, or both?

3. **Data Access**

   * Google Search Console access?
   * Analytics access?
   * Known issues, penalties, or recent changes (migration, redesign, CMS change)?

If critical context is missing, **state assumptions explicitly** before proceeding.

---

## Audit Framework (Priority Order)

1. **Crawlability & Indexation** – Can search engines access and index the site?
2. **Technical Foundations** – Is the site fast, stable, and accessible?
3. **On-Page Optimization** – Is each page clearly optimized for its intent?
4. **Content Quality & E-E-A-T** – Does the content deserve to rank?
5. **Authority & Signals** – Does the site demonstrate trust and relevance?

---

## Technical SEO Audit

### Crawlability

**Robots.txt**

* Accidental blocking of important paths
* Sitemap reference present
* Environment-specific rules (prod vs staging)

**XML Sitemaps**

* Accessible and valid
* Contains only canonical, indexable URLs
* Reasonable size and segmentation
* Submitted and processed successfully

**Site Architecture**

* Key pages within ~3 clicks
* Logical hierarchy
* Internal linking coverage
* No orphaned URLs

**Crawl Efficiency (Large Sites)**

* Parameter handling
* Faceted navigation controls
* Infinite scroll with crawlable pagination
* Session IDs avoided

---

### Indexation

**Coverage Analysis**

* Indexed vs expected pages
* Excluded URLs (intentional vs accidental)

**Common Indexation Issues**

* Incorrect `noindex`
* Canonical conflicts
* Redirect chains or loops
* Soft 404s
* Duplicate content without consolidation

**Canonicalization Consistency**

* Self-referencing canonicals
* HTTPS consistency
* Hostname consistency (www / non-www)
* Trailing slash rules

---

### Performance & Core Web Vitals

**Key Metrics**

* LCP at or below 2.5s
* INP at or below 200ms
* CLS at or below 0.1

Evaluate field data at the 75th percentile with the relevant device population. Keep lab diagnostics distinct from observed field performance; see [Google’s Core Web Vitals guidance](https://developers.google.com/search/docs/appearance/core-web-vitals).

**Contributing Factors**

* Server response time
* Image handling
* JavaScript execution cost
* CSS delivery
* Caching strategy
* CDN usage
* Font loading behavior

---

### Mobile-Friendliness

* Responsive layout
* Proper viewport configuration
* Tap target sizing
* No horizontal scrolling
* Content parity with desktop
* Mobile-first indexing readiness

---

### Security & Accessibility Signals

* HTTPS everywhere
* Valid certificates
* No mixed content
* HTTP → HTTPS redirects
* Accessibility issues that impact UX or crawling

---

## On-Page SEO Audit

### Title Tags

* Unique per page
* Keyword-aligned
* Appropriate length
* Clear intent and differentiation

### Meta Descriptions

* Unique and descriptive
* Supports click-through
* Not auto-generated noise

### Heading Structure

* One clear H1
* Logical hierarchy
* Headings reflect content structure

### Content Optimization

* Satisfies search intent
* Sufficient topical depth
* Natural keyword usage
* Not competing with other internal pages

### Images

* Descriptive filenames
* Accurate alt text
* Proper compression and formats
* Responsive handling and lazy loading

### Internal Linking

* Important pages reinforced
* Descriptive anchor text
* No broken links
* Balanced link distribution

---

## Content Quality & E-E-A-T

### Experience & Expertise

* First-hand knowledge
* Original insights or data
* Clear author attribution

### Authoritativeness

* Citations or recognition
* Consistent topical focus

### Trustworthiness

* Accurate, updated content
* Transparent business information
* Policies (privacy, terms)
* Secure site

---
## 🔢 SEO Health Index & Scoring Layer (Additive)

The optional weighted `0–100` rubric (weights, severity deductions, confidence separation, output template, and interpretation rules) lives in [references/health-index-rubric.md](references/health-index-rubric.md). Load it only when a numeric score is requested; scores never replace evidence-based findings.

### Findings Classification (Required · Scoring-Aligned)

For **every identified issue**, provide the following fields.
These fields are **mandatory** and directly inform the SEO Health Index.

* **Issue**
  A concise description of what is wrong (one sentence, no solution).

* **Category**
  One of:

  * Crawlability & Indexation
  * Technical Foundations
  * On-Page Optimization
  * Content Quality & E-E-A-T
  * Authority & Trust Signals

* **Evidence**
  Objective proof of the issue (e.g. URLs, reports, headers, crawl data, screenshots, metrics).
  *Do not rely on intuition or best-practice claims.*

* **Severity**
  One of:

  * Critical (blocks crawling, indexation, or ranking)
  * High
  * Medium
  * Low

* **Confidence**
  One of:

  * High (directly observed, repeatable)
  * Medium (strong indicators, partial confirmation)
  * Low (indirect or sample-based)

* **Why It Matters**
  A short explanation of the SEO impact in plain language.

* **Score Impact**
  Optional rubric deduction, with confidence reported separately; omit when no score is requested.

* **Recommendation**
  What should be done to resolve the issue.
  **Do not include implementation steps unless explicitly requested.**

---

### Prioritized Action Plan (Derived from Findings)

Derive the action plan from observed findings, affected URLs and product importance. A subjective score must not override crawl/indexation evidence.

Group actions as follows:

1. **Critical Blockers**

   * Issues with *Critical severity*
   * Issues that invalidate the SEO Health Index if unresolved
   * Highest negative score impact

2. **High-Impact Improvements**

   * High or Medium severity issues with large cumulative score deductions
   * Issues affecting multiple pages or templates

3. **Quick Wins**

   * Low or Medium severity issues
   * Easy to fix with a verifiable user or crawlability benefit

4. **Longer-Term Opportunities**

   * Structural or content improvements
   * Items that improve resilience, depth, or authority over time

For each action group:

* Reference the **related findings**
* Define the observable verification after remediation
* Avoid timelines unless explicitly requested

---

### Evidence sources

Use Search Console for reported indexing and field data, crawlers for sampled URL
behavior, and logs for observed requests. Record dates, scope and missing coverage.
Cross-check material claims against the actual page; tool scores are not authority.

### Related Skills (Non-Overlapping)

Use these skills **only after the audit is complete** and findings are accepted.

* **programmatic-seo**
  Use when the action plan requires **scaling page creation** across many URLs.

* **schema-markup**
  Use when structured data implementation is approved as a remediation.

* **page-cro**
  Use when the goal shifts from ranking to **conversion optimization**.

* **analytics-tracking**
  Use when measurement gaps prevent confident auditing or score validation.


## When to Use

Use for a specific indexing/crawlability issue, a migration check or a scoped organic-performance audit. Start from the declared production URLs and available Search Console/crawl evidence; local source changes do not prove live deployment or indexing.

## Worked example

Input: a legacy URL redirects to a new catalog. Fetch the legacy URL and every redirect hop, inspect final status/canonical/robots directives, and compare the destination with sitemap/internal links. Expected: a finite redirect chain to the intended indexable URL, with no conflicting canonical. Then check Search Console separately; a correct HTTP response does not prove that Google selected or indexed it.

## Limitations

- Rankings and traffic depend on demand, competition and search-engine processing; technical corrections do not guarantee recovery.
- A sampled crawl cannot establish that every URL or rendered state is correct.
- Canonical tags are signals, and sitemap inclusion is not proof of indexation.
- Lab performance, field percentiles and an internal audit score answer different questions; report the source and date of each.
