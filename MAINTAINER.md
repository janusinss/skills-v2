# MAINTAINER.md

Source-repository instructions for installing, editing, and rebuilding this collection across AGY, Codex, and Claude Code. Stripped from installed `AGENTS.md` / `CLAUDE.md`.

## Installation

For `"INSTALL THIS SKILLS REPO HERE"`, read [INSTALL.md](INSTALL.md) and ask in order (skip if specified):

1. **Question 1: Select edition**:
   > Which edition would you like to install: **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?
   Wait for the answer.
2. **Question 2: Select hook mode**:
   > Which hook mode would you like to install: **HARNESS MODE** (engineering harness: Harness hooks, `.git/hooks/pre-commit`, 10 agents, Harness policy) or **DESIGNER MODE** (creative UI/UX: `impeccable`/`designer-craft-gate.cjs`/`design-taste-frontend`/`avoid-ai-writing` hooks, 6 agents, Designer policy; no Harness hooks/`pre-commit`)?
   Wait for the answer.

Record `<abs-path>` first, or run `node install.mjs` in a TTY. Flags: `--mode <harness|designer>` (`normal` -> `designer`; non-TTY defaults to `harness`), `--profile all` (Codex/Claude), `--no-hooks`, `--resume`. Installs strip source-only/opposite-mode blocks, chain `pre-commit` in Harness only, update `.gitignore`, and verify Playwright:

- **AGY**: `node install.mjs --edition agy --mode <harness|designer> --target <abs-path>`: mode `.agents/` (10/6 agents; AGY-only NB3 in Designer), `agy-hook-runner.cjs` + `swarm-stop-guard.cjs`, 10 `.gitignore` entries (`/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`, `/taste/*/source.*`, `/references/`). Manual: [.agents/rules/install.md](.agents/rules/install.md).
- **Codex**: `node install.mjs --edition codex --mode <harness|designer> --target <abs-path> --profile all`: mode `.codex/` (10/6 `.toml` agents, `$swarm` + `$rule` wrappers, `harness-hook.cjs`/`designer-hook.cjs`), `.codex/config.toml` (`[features.multi_agent_v2]`). Manual: [.codex/rules/install.md](.codex/rules/install.md).
- **Claude**: `node install.mjs --edition claude --mode <harness|designer> --target <abs-path> --profile all`: mode `.claude/` (10/6 `@agent`, `/skill`, custom + `/rule` commands, `harness-hook.cjs`/`designer-hook.cjs` + `SubagentStop` `swarm-subagent-guard.cjs` into `.claude/settings.json`), `CLAUDE.md`. Manual: [.claude/rules/install.md](.claude/rules/install.md).

## Maintaining This Source Collection

Edit root [AGENTS.md](AGENTS.md) directly (compiles `.codex/AGENTS*.md`, `CLAUDE.md`, `.claude/CLAUDE*.md`). Edit builders in `tools/codex/` and `tools/claude/`; maintain `.codex/README.md`, `.codex/CONVERSION_REVIEW.md`, `.codex/profiles.json`, and `tools/claude/profiles.json` directly.

Rebuild and run the empirical gate (46-fixture Designer + 25-fixture Harness corpus, space-path hooks, `harness.mjs` v2, `start.mjs`, mode isolation):

```bash
node tools/provenance.mjs --write
node tools/codex/build.mjs
node tools/claude/build.mjs
node tools/readme-sync.mjs --write
node tools/verify-modes.mjs # --with-browser for UI/motion/browser edits
node tools/check-all.mjs # --no-cache for cold runs
```
