---
name: "firecrawl-local"
description: "CLI-first local Markdown scraping, site mapping, documentation crawling, and local PDF/Office document parsing with zero API keys or cloud fallbacks. Use when extracting clean Markdown or links from public URLs or local documents without interactive browser control."
license: "MIT"
---

# Firecrawl Local (CLI-First, Free-Only)

Extract clean Markdown, link inventories, and parsed local documents using the local `firecrawl-local` CLI. Every invocation stays strictly offline from paid APIs by locking `FIRECRAWL_CLOUD=off`.

## Runtime Rules

- Set `FIRECRAWL_CLOUD=off` on every command so requests do not fall back to credit-gated endpoints or require API keys.
- Avoid running `firecrawl-local init` automatically; it can write `FIRECRAWL_CLOUD=auto` into `~/.claude.json` and register always-on MCP schemas that add Turn-0 token overhead.
- Prefer direct CLI calls over MCP server registration.
- When only raw HTTP fetching is needed (static docs, feeds, local text-based files), set `FIRECRAWL_LOCAL_BROWSER=never` to skip browser startup.
- When JavaScript rendering is required for a public page, point `FIRECRAWL_CHROME_PATH` at an existing system Chrome or Chromium binary to avoid extra browser downloads.

## Tool Boundaries

Use `firecrawl-local` for:
- Fast Markdown scraping of public documentation pages and articles.
- Site URL discovery and mapping before targeted reads.
- Bounded documentation crawling into structured Markdown files.
- Local PDF and Office document parsing (`docx`, `pptx`, `xlsx`, etc.) into Markdown.
- Designer intake supporting `extract-taste`, `competitor-alternatives`, and `seo-audit` (clean page copy, link inventories, and site structure discovery).

Use `extract-taste` with `agent-browser` or `playwright-skill` instead for:
- Visual, layout, and CSS reverse-engineering of live pages.
- Screenshots and visual verification across viewports.
- Clicking, typing, form submission, and multi-step UI flows.
- Authenticated sessions, cookies, and interactive browser debugging.

Use `search_web`, `find-references`, or `deep-research` instead for web search and visual reference discovery.

Skip Firecrawl Cloud-only features: do not call `search`, `json`, `summary`, `Interact`, `Agent`, or `Alexandria`.

## CLI Commands (Windows PowerShell)

```powershell
# Single page to Markdown (HTTP-only, no browser launch)
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local scrape "https://docs.example.com/guide" --markdown

# Single page with Markdown and extracted links
$env:FIRECRAWL_CLOUD="off"; firecrawl-local scrape "https://docs.example.com/guide" --format markdown,links

# JavaScript-rendered page reusing system Chrome/Chromium
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; firecrawl-local scrape "https://app.example.com/docs" --markdown

# Local PDF or Office document parsing
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local scrape "./docs/architecture.pdf" --markdown
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local scrape "./docs/spec.docx" --markdown

# Map URLs across a documentation site
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local map "https://docs.example.com"

# Crawl documentation pages with bounded depth/limit
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local crawl "https://docs.example.com/reference" --format markdown,links --limit 25

# Batch-scrape an explicit list of known URLs
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local batch-scrape "https://docs.example.com/a" "https://docs.example.com/b" --format markdown,links
```

## CLI Commands (POSIX: bash / zsh / sh)

```bash
# Single page to Markdown (HTTP-only, no browser launch)
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local scrape "https://docs.example.com/guide" --markdown

# Single page with Markdown and extracted links
FIRECRAWL_CLOUD=off firecrawl-local scrape "https://docs.example.com/guide" --format markdown,links

# JavaScript-rendered page reusing system Chrome/Chromium
FIRECRAWL_CLOUD=off FIRECRAWL_CHROME_PATH="/usr/bin/chromium" firecrawl-local scrape "https://app.example.com/docs" --markdown

# Local PDF or Office document parsing
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local scrape "./docs/architecture.pdf" --markdown
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local scrape "./docs/spec.docx" --markdown

# Map URLs across a documentation site
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local map "https://docs.example.com"

# Crawl documentation pages with bounded depth/limit
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local crawl "https://docs.example.com/reference" --format markdown,links --limit 25

# Batch-scrape an explicit list of known URLs
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local batch-scrape "https://docs.example.com/a" "https://docs.example.com/b" --format markdown,links
```

## Recommended Workflow

1. **Discover URLs first**: run `map` with `FIRECRAWL_LOCAL_BROWSER=never` to inspect available documentation routes without crawling irrelevant sections.
2. **Fetch targeted pages**: use `scrape --markdown` or `batch-scrape --format markdown,links` for only the pages needed for the current task.
3. **Parse local files directly**: pass local PDF or Office paths to `scrape --markdown` instead of ad-hoc binary parsing scripts.
4. **Escalate to browser automation only for UI interaction**: switch to `agent-browser` or `playwright-skill` if a task needs screenshots, clicks, form input, or login state.
5. **Confirm flag support on the installed version**: if the local binary reports an unknown option, run `FIRECRAWL_CLOUD=off firecrawl-local --help` (or `$env:FIRECRAWL_CLOUD="off"; firecrawl-local --help` in PowerShell) to check exact syntax before retrying.
