---
trigger: manual
description: Install this skills repository (AGY, CODEX, or CLAUDE; HARNESS or DESIGNER mode) via node install.mjs, or run the AGY manual fallback and target cleanup.
---

# One-Time Workspace Setup & Self-Destruct Installation Rule

## 1. Edition & Hook Mode Selection

Follow `INSTALL.md` to ask Question 1 (**AGY**, **CODEX**, or **CLAUDE**) and Question 2 (**HARNESS MODE** or **DESIGNER MODE**; `--mode normal` aliases `designer`) sequentially unless already specified. Never infer the edition from the active assistant; keep source and target paths distinct.

## 2. Canonical Automated Install (`install.mjs`)

Run from the source checkout (or `node install.mjs` in a TTY). Do not run source validation (`tools/check-all.mjs`), converters, or `npm ci` for conversion tooling during target installation:

- **AGY / GEMINI:** `node install.mjs --edition agy --mode <harness|designer> --target <absolute-project-path>`
- **GPT / CODEX:** Read `.codex/rules/install.md`; run `node install.mjs --edition codex --mode <harness|designer> --target <absolute-project-path> --profile all`
- **ANTHROPIC / CLAUDE CODE:** Read `.claude/rules/install.md`; run `node install.mjs --edition claude --mode <harness|designer> --target <absolute-project-path> --profile all`

Flags: `--no-hooks` disables hooks; `--resume` finishes an interrupted run. For AGY, `install.mjs` filters `.agents/` via `tools/modes.json` (dropping opposite-mode files, `evals/`, `*.test.*`), compiles mode-filtered `AGENTS.md` (retaining Designer §5 in Designer mode and stripping Harness-only agents from `rules/swarm.md`), writes `.agents/agy-install.json`, merges `.gitignore`, sets up Playwright/`agent-browser`, chains `.git/hooks/pre-commit` in Harness mode, and deletes only the target's `.agents/rules/install.md`.

## 3. AGY Manual-Copy Fallback (Only Without `install.mjs`)

Manual copies omit `.agents/agy-install.json`, so `--resume` is unavailable.

1. **Copy & `.gitignore`**: Copy mode-filtered `.agents/` (`tools/modes.json`, excluding opposite-mode items, `evals/`, `*.test.*`), `skills-lock.json`, and `AGENTS.md` (before `<!-- source-repository-only -->`, stripping only the opposite `<!-- mode-*-start/end -->` block per `formatAgyPolicy`; Designer keeps §5 Creative Loop and strips Harness-only agents from `rules/swarm.md`). Merge root `.gitignore` + 8 AGY entries: `/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`.
2. **Playwright & Browser**: Install locally via `npm ci` (never `npm install -g playwright`). Run Step 4 first to reuse an existing browser; download Chromium only on failure:
   - **PowerShell:** `Push-Location .agents\skills\playwright-skill; npm ci --no-audit --no-fund --prefer-offline; Pop-Location`
   - **Bash:** `(cd .agents/skills/playwright-skill && npm ci --no-audit --no-fund --prefer-offline)`
   - **Chromium fallback:** `node .agents/skills/playwright-skill/node_modules/playwright/cli.js install chromium`
3. **Hooks (Only If `.agents/hooks.json` Absent)**:
   - **HARNESS MODE:** Copy `.agents/hooks.example.json` to `.agents/hooks.json`. If `.git` exists, chain `.git/hooks/pre-commit` non-destructively (append `harness.mjs pre-commit-check` when present; run `harness.mjs install-git-hook` only when absent).
   - **DESIGNER MODE:** Copy `.agents/hooks.impeccable.example.json` to `.agents/hooks.json` (Impeccable, `design-taste-frontend`, `avoid-ai-writing`, `swarm-stop-guard.cjs`; skip Harness hooks and `.git/hooks/pre-commit`).
4. **Zero-Scratch Verification** (identical on PowerShell and Bash):
   ```sh
   node .agents/skills/playwright-skill/run.js -e "const browser = await helpers.launchBrowser('chromium', { headless: true }); try { const page = await browser.newPage(); console.log('PLAYWRIGHT_VERIFIED_OK'); } finally { await browser.close(); }"
   agent-browser --version
   agent-browser doctor --offline --quick --json
   ```
5. **Target-Only Cleanup & Report**: Once `PLAYWRIGHT_VERIFIED_OK` prints, delete only target `.agents/rules/install.md` (`Remove-Item -LiteralPath '.agents/rules/install.md'` / `rm -f .agents/rules/install.md`; never touch source checkout). Report edition, mode, target path, browser/hook status, and removed files.
