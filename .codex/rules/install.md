# One-time Codex installation and cleanup

Use when **CODEX** (`GPT / CODEX`) is chosen or installing this repo into another workspace. If unspecified, ask sequentially and wait for each answer:

1. **Question 1 (Edition)**: "Install **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?"
2. **Question 2 (Hook Mode)**: "**HARNESS MODE** (engineering rules/skills with `$swarm`/`$learn`, 10 `.codex/agents/*.toml`, Harness `AGENTS.md`, Harness hooks, `.git/hooks/pre-commit`; zero Impeccable/`design-taste-frontend` hooks) or **DESIGNER MODE** (creative UI/UX rules/skills with `$swarm`/`creative-libraries`, 6 `.codex/agents/*.toml`, Designer `AGENTS.md`, Impeccable + `design-taste-frontend` + `avoid-ai-writing` hooks; zero Harness hooks or `.git/hooks/pre-commit`)?"

Reuse explicit choices (existing-install dep setup needs no re-asking). For **AGY**/**CLAUDE**, follow `INSTALL.md` or `node install.mjs --edition <agy|claude> --mode <harness|designer> --target "<abs-path>"`. Once **CODEX** + mode are chosen, execute automatically in this request (host/network approvals still apply; keep source and target separate).

## Run the one-time installer

Requires Node.js 20+ and npm. Run from source checkout (`--mode normal` aliases `designer`; omitted `--mode` prompts in TTY, defaults to `harness` in non-TTY/CI):

```powershell
node install.mjs --edition codex --mode <harness|designer> --target "C:/Projects/my-project" --profile all
# Direct:
node tools/codex/install.mjs --target "C:/Projects/my-project" --profile all --mode <harness|designer>
```

**Flags**: `--photos full|lite|none` (Designer photo tier), `--with-firecrawl` (optional offline CLI), `--dry-run` (preview with zero writes or `.gitignore`/`.codex/config.toml` edits), `--no-hooks` (disables active hooks; `includeHooks = true` default), `--resume` (retry/repair), `--help`; smaller named profile only when requested.

Phases in order:

1. **Copy, Config & `.gitignore`**: Copies mode-filtered bundle into `.codex/` (skills with `$swarm` and Harness `$learn`, rules, Designer `creative-libraries`, GPT-6.2 Astra/Sol `.codex/agents/*.toml`, `.codex/config.example.toml`), root `AGENTS.md` (`AGENTS.md` or `AGENTS.designer.md`), hook template (`hooks.example.json` or `hooks.impeccable.example.json`), active `.codex/hooks.json` (unless `--no-hooks`), and `.codex/codex-install.json` (`mode`, `hookSet`). Creates/merges `.codex/config.toml` (`[features.multi_agent_v2]`) non-destructively. Creates/merges `.gitignore` from `project.gitignore` (`/.codex/*`, `!/.codex/rules/`, `!/.codex/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`, plus OS/secrets/editor/dep/test/cache/runtime rules, preserving exception order). Refuses existing payload files and symlinks.
2. **Playwright, `agent-browser` & Designer Engine**: In `.codex/skills/playwright-skill`, runs `npm ci --no-audit --no-fund --prefer-offline`, checks Playwright's bundled Chromium first, and installs Chromium (`node node_modules/playwright/cli.js install chromium`) when absent (offline fallback records `system-browser-fallback` with a repair hint). Checks `agent-browser --version` + `agent-browser doctor --offline --quick --json` (non-fatal install if missing). Skipped if profile omits both. In **DESIGNER MODE**, pre-warms the `impeccable` native engine (`engine-probe`, non-fatal offline).
3. **Git Pre-Commit Gate**: In **HARNESS MODE** (hooks enabled, `.git` present), installs or non-destructively chains `.git/hooks/pre-commit` via `.codex/skills/continuous-agent-loop/scripts/harness.mjs` (delegating non-`sh` Python/Node hooks via `pre-commit.pre-harness`). Skipped in **DESIGNER MODE** or `--no-hooks`.
4. **Inline Verification**: Runs Playwright inline (headless Chromium title check) requiring `PLAYWRIGHT_VERIFIED_OK` with zero test files; logs `playwright` and `agentBrowser` in `.codex/codex-install.json`.
5. **Target-Only Cleanup**: Deletes only target `.codex/rules/install.md`, updates `.codex/codex-install.json` (`mode`, `hooks`), keeps source intact.

## Recovery, Safety & Completion

- **`--resume`**: Keep target `install.md` on failure; retry with `node tools/codex/install.mjs --target "C:/Projects/my-project" --resume` (enforces mode/profile consistency; repairs `.gitignore` without reinstalling deps/browsers).
- **Safety**: On integrity failure use a fresh checkout. Never run `npm ci` for conversion tooling, converters, source validation, submodule init, or AGY bootstrapper during install; never rename folders or edit hashes. `export.mjs` is copy-only staging.
- **Report**: Edition, mode, absolute target, hooks (`.codex/hooks.json`, `.git/hooks/pre-commit`), dep/browser results, removed rule, Codex discovery (`/skills`; AGY / Gemini may run this installer for Codex). Preserve user config/global policy; no global Codex instructions or external accounts. Local filesystem discovery covers Codex CLI/IDE/desktop; ChatGPT web needs a supported skill/plugin mechanism (uploading files alone is not installation).
