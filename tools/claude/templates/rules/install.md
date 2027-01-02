# One-time Claude Code installation and cleanup

Use when **CLAUDE** (`ANTHROPIC / CLAUDE CODE`) is chosen or installing this repo into another workspace. If unspecified, ask sequentially and wait for each answer:

1. **Question 1 (Edition)**: "Install **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?"
2. **Question 2 (Hook Mode)**: "**HARNESS MODE** (engineering rules/skills, 10 agents, 12 commands, Harness `CLAUDE.md`, `SessionStart` Memory Brief, `PreToolUse`/`PostToolUse` sensor, `Stop` receipt check, `SubagentStop` guard, `.git/hooks/pre-commit`; zero Impeccable/`design-taste-frontend`/`avoid-ai-writing` hooks) or **DESIGNER MODE** (creative UI/UX rules/skills/`creative-libraries`, 6 agents, 7 commands, Designer `CLAUDE.md`, `PostToolUse`/`Stop` Impeccable + `design-taste-frontend` + `avoid-ai-writing`, `SubagentStop` guard; zero `SessionStart`/`PreToolUse`/Harness hooks or `.git/hooks/pre-commit`)?"

Reuse explicit choices (existing-install dep setup needs no re-asking). For **AGY**/**CODEX**, follow `INSTALL.md` (or `node install.mjs` in TTY). Once **CLAUDE** + mode are chosen, execute automatically in this request (host/network approvals still apply; keep source and target separate).

## Run the one-time installer

Requires Node.js 20+ and npm. Run from source checkout (`--mode normal` aliases `designer`; omitted `--mode` prompts in TTY, defaults to `harness` in non-TTY/CI):

```powershell
node install.mjs --edition claude --mode <harness|designer> --target "C:/Projects/my-project" --profile all
# Direct:
node tools/claude/install.mjs --target "C:/Projects/my-project" --profile all --mode <harness|designer>
```

**Flags**: `--photos full|lite|none` (Designer photo tier), `--with-firecrawl` (optional offline CLI), `--dry-run` (preview with zero writes), `--no-hooks` (disables active hooks; `includeHooks = true` default), `--resume` (retry/repair), `--help`; smaller named profile only when requested (intersected with mode).

Phases in order:

1. **Copy, Settings & `.gitignore`**: Copies mode-filtered bundle (`modes.json`) into `.claude/` (`skills/`, `agents/`, `commands/`, `rules/`, `resources/`, `scripts/`), root `CLAUDE.md` (`CLAUDE.md` or `CLAUDE.designer.md`), hook template (`hooks.example.json` or `hooks.impeccable.example.json`), active `.claude/hooks.json` (unless `--no-hooks`), and `.claude/claude-install.json` (`mode`, `hookSet`). With hooks enabled, merges selected hooks (retaining `SubagentStop` `swarm-subagent-guard.cjs` in both modes) + non-destructive `"outputStyle": "Concise"` into `.claude/settings.json` (preserving user settings; re-applied on `--resume`). Creates/merges `.gitignore` from `project.gitignore` (`/.claude/*`, `!/.claude/rules/`, `!/.claude/agents/`, `!/.claude/commands/`, `/CLAUDE.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`, plus OS/secrets/editor/dep/test/cache/runtime rules, preserving exception order). Refuses existing payload files and symlinks.
2. **Playwright, `agent-browser` & Designer Engine**: In `.claude/skills/playwright-skill`, runs `npm ci --no-audit --no-fund --prefer-offline`, checks Playwright's bundled Chromium first, installs Chromium (`node node_modules/playwright/cli.js install chromium`) when absent (offline fallback records `system-browser-fallback` with a repair hint), verifies inline for `PLAYWRIGHT_VERIFIED_OK` (zero test files), checks `agent-browser --version` + `agent-browser doctor --offline --quick --json` (non-fatal install if missing), and logs both in `.claude/claude-install.json` (skipped if profile omits both). In **DESIGNER MODE**, pre-warms the `impeccable` native engine (`engine-probe`, non-fatal offline).
3. **Git Pre-Commit Gate**: In **HARNESS MODE** (hooks enabled, `.git` present), installs or non-destructively chains `.git/hooks/pre-commit` via `.claude/skills/continuous-agent-loop/scripts/harness.mjs` (delegating non-`sh` Python/Node hooks via `pre-commit.pre-harness`). Skipped in **DESIGNER MODE** or `--no-hooks`.
4. **Target-Only Cleanup**: Deletes only target `.claude/rules/install.md`, updates `.claude/claude-install.json` (`mode`, `hooks`, `gitHook`, `playwright`, `agentBrowser`), keeps source intact.

## Recovery, Safety & Completion

- **`--resume`**: Keep target `install.md` on failure; retry with `node tools/claude/install.mjs --target "C:/Projects/my-project" --resume` (enforces mode/profile consistency; repairs `.gitignore` without reinstalling deps/browsers).
- **Safety**: On integrity failure use a fresh checkout. Never run `npm ci` for conversion tooling, converters, source validation, or submodule init during install; never rename folders or edit hashes. `export.mjs` is copy-only staging.
- **Report**: Edition, mode, absolute target, hooks (`.claude/hooks.json`, `.claude/settings.json`, `.git/hooks/pre-commit`), dep/browser results, removed rule. Discovery: `/skill-name`, `@agent-name`, `/plan`, `/review`, `/eval`, `/swarm` (+ `/tdd`, `/audit`, `/contract`, `/verify`, `/flywheel`, `/learn`, `/backend`, `/security` commands & `/penetrating-and-testing` skill in Harness; `/frontend`, `/ui-always`, `/motion` commands & `/starting-brandnew`, `/starting-existing`, `/seo-audit` skills in Designer). Preserve user config/global policy; no global Claude instructions or external accounts.
