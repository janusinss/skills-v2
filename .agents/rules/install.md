---
trigger: manual
description: Install this skills repo (AGY, CODEX, or CLAUDE; HARNESS or DESIGNER mode) via node install.mjs, or run the AGY manual fallback and target cleanup.
---

# One-Time Workspace Setup & Self-Destruct Rule

## 1. Edition & Mode
Per `INSTALL.md`, ask Q1 (**AGY**, **CODEX**, **CLAUDE**) then Q2 (**HARNESS** or **DESIGNER**; `--mode normal` = `designer`) unless stated. Never infer edition; keep source and target distinct.

## 2. Automated Install (`install.mjs`)
Run from source checkout (or `node install.mjs`); skip `tools/check-all.mjs` and converters:
- **AGY:** `node install.mjs --edition agy --mode <harness|designer> --target <absolute-project-path>`
- **CODEX:** Read `.codex/rules/install.md`; run `node install.mjs --edition codex --mode <harness|designer> --target <absolute-project-path> --profile all`
- **CLAUDE:** Read `.claude/rules/install.md`; run `node install.mjs --edition claude --mode <harness|designer> --target <absolute-project-path> --profile all`

Flags: `--photos full|lite|none`, `--with-firecrawl`, `--dry-run`, `--no-hooks`, `--resume`, `--help`. AGY writes `.agents/agy-install.json` and runs §3 Steps 1-5 (`tools/modes.json`).

## 3. AGY Manual Fallback (No `install.mjs` / No `--resume`)
1. **Copy & `.gitignore`**: Copy mode-filtered `.agents/` (no `evals/`/`*.test.*`), `skills-lock.json`, `AGENTS.md` (before `<!-- source-repository-only -->`, stripping opposite `<!-- mode-*-start/end -->` and Designer Harness agents in `rules/swarm.md`). Merge 10 `.gitignore` entries: `/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`, `/taste/*/source.*`, `/references/`.
2. **Playwright, Chromium & Designer Engine**: Local `npm ci` (never `-g`); check Playwright's bundled Chromium first and run `install chromium` when absent (do not skip just because Edge/Chrome exists; offline fallback records `system-browser-fallback` with a repair hint). In Designer mode, pre-warm `impeccable engine-probe` (non-fatal offline).
   - **PowerShell:** `Push-Location .agents\skills\playwright-skill; npm ci --no-audit --no-fund --prefer-offline; Pop-Location`
   - **Bash:** `(cd .agents/skills/playwright-skill && npm ci --no-audit --no-fund --prefer-offline)`
   - **Chromium:** `node .agents/skills/playwright-skill/node_modules/playwright/cli.js install chromium`
3. **Hooks (If `hooks.json` Absent)**:
   - **HARNESS:** Copy `.agents/hooks.example.json` -> `.agents/hooks.json`; chain `.git/hooks/pre-commit` (`harness.mjs pre-commit-check`, or `install-git-hook` if absent).
   - **DESIGNER:** Copy `.agents/hooks.impeccable.example.json` -> `.agents/hooks.json` (Impeccable, `designer-craft-gate.cjs`, `design-taste-frontend`, `avoid-ai-writing`, `swarm-stop-guard.cjs`; skip Harness/pre-commit).
4. **Verify**:
   ```sh
   node .agents/skills/playwright-skill/run.js -e "const browser = await helpers.launchBrowser('chromium', { headless: true }); try { const page = await browser.newPage(); console.log('PLAYWRIGHT_VERIFIED_OK'); } finally { await browser.close(); }"
   agent-browser --version
   agent-browser doctor --offline --quick --json
   ```
5. **Cleanup**: After `PLAYWRIGHT_VERIFIED_OK`, delete only target `.agents/rules/install.md` (`Remove-Item -LiteralPath '.agents/rules/install.md'` / `rm -f .agents/rules/install.md`; never touch source) and report status.
