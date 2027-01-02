# Install this skills repository

This is the shared installation entry point for all editions. It applies to requests such as "INSTALL THIS SKILLS REPO HERE", "install this repo here", or "set up these skills".

## Ask two sequential questions before setup

When installing into another workspace, ask these two questions in order and wait for each answer before copying files, installing dependencies, enabling hooks, or changing instructions. Do not choose a default based on the assistant being used. An `@install.md` reference alone selects neither an edition nor a hook mode.

### Question 1: Select edition

If the user has not already specified the edition for this installation, ask:

> Which edition would you like to install: **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`)?

Wait for the answer. If the user already specified "for AGY", "for Antigravity", "for Gemini", "for Codex", "for GPT", "for Claude", or "for Claude Code", reuse that choice without asking Question 1 again.

- **AGY (`AGY / GEMINI`)** installs `.agents/`, mode-compiled `AGENTS.md`, and `skills-lock.json` for Antigravity / Gemini.
- **CODEX (`GPT / CODEX`)** installs `.codex/` and mode-compiled `AGENTS.md` for a supported local Codex client (CLI/IDE/desktop; a model name alone does not give web ChatGPT filesystem installation; see [Codex edition guide](.codex/README.md#use-the-installed-edition)).
- **CLAUDE (`ANTHROPIC / CLAUDE CODE`)** installs `.claude/` (`skills/`, `agents/`, `commands/`, `rules/`, `resources/` in Designer mode, `scripts/`) and mode-compiled `CLAUDE.md` for Anthropic Claude Code (`claude`).

### Question 2: Select hook mode

After the edition is resolved, if the user has not already specified the hook mode, ask:

> Which hook mode would you like to install: **HARNESS MODE** (pure engineering harness: Harness hooks via `harness-hook.cjs` / `agy-hook-runner.cjs`, `.git/hooks/pre-commit` receipt gate, engineering rules/skills, 10 lean agents, and Harness `AGENTS.md`/`CLAUDE.md`; no Impeccable/`design-taste-frontend`/`designer-craft-gate.cjs` hooks) or **DESIGNER MODE** (pure creative UI/UX design: Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, and `avoid-ai-writing` hooks via `designer-hook.cjs` / `agy-hook-runner.cjs`, plus `swarm-stop-guard.cjs` on AGY and `SubagentStop` `swarm-subagent-guard.cjs` on Claude, Designer rules/skills/`creative-libraries`, 6 lean agents, and Designer `AGENTS.md`/`CLAUDE.md`; zero Harness/backend/pentest hooks or `.git/hooks/pre-commit`)?

Wait for the answer before running installation. Modes are partitioned cleanly via [tools/modes.json](tools/modes.json) (`--mode normal` is accepted as a backward-compatible alias for `--mode designer`):

- **HARNESS MODE (`--mode harness`)**: Pure engineering harness:
  - **Hooks**: Harness-only lifecycle hooks from `hooks.example.json` (`SessionStart` Active Memory Brief via `agy-hook-runner.cjs memory-brief` / `memory-brief.cjs`, `PreToolUse` scope sensor via `harness.mjs sensor check-file`, `PostToolUse` scope sensor + `harness-code-gate.cjs`, and `Stop` receipt check + `harness-code-gate.cjs`, routed through cross-platform `harness-hook.cjs` on Codex/Claude and `agy-hook-runner.cjs` `harness-post-edit-bundle`/`harness-stop-bundle` on AGY, plus `swarm-stop-guard.cjs` on AGY and `SubagentStop` `swarm-subagent-guard.cjs` on Claude) and chains `.git/hooks/pre-commit` when `.git` is present. Zero Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, or `avoid-ai-writing` hooks.
  - **Agents (`10` lean subagents)**: `6` shared (`explorer`, `architect`, `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner`) + `4` Harness-only (`security-auditor`, `skeptic`, `tdd-guide`, `penetration-tester`).
  - **Skills & Rules**: `53` skills (`56` in Codex including `$swarm`, `$backend`, `$security`; `21` shared + `32` Harness-only including `learn`, `continuous-agent-loop`, and `penetrating-and-testing`) and `4` ongoing engineering rules (`5` incl. `install.md`: `backend.md`, `security.md`, `learned-invariants.md`, plus shared `swarm.md`). Zero `creative-libraries`.
  - **Policy & Commands**: Full Harness `AGENTS.md`/`CLAUDE.md` (with 6-Stage Self-Improving Harness Lifecycle) and `12` Claude commands (`4` shared + `8` Harness-only). This is the default for non-interactive CI flags when `--mode` is omitted.
- **DESIGNER MODE (`--mode designer`, alias `--mode normal`)**: Pure creative UI/UX web design:
  - **Hooks**: Designer-only hooks from `hooks.impeccable.example.json` (`impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend` `gate.mjs`, and `avoid-ai-writing` `avoid-ai-writing-gate.js`, routed through cross-platform `designer-hook.cjs` on Codex/Claude and `agy-hook-runner.cjs` `craft-gate-edit-bundle`/`craft-gate-stop-bundle` on AGY, plus `swarm-stop-guard.cjs` on AGY and `SubagentStop` `swarm-subagent-guard.cjs` on Claude). Zero `harness.mjs`, `harness-code-gate.cjs`, `harness-hook.cjs`, `SessionStart`, `PreToolUse`, or `.git/hooks/pre-commit` hooks.
  - **Agents (`6` lean subagents)**: `explorer`, `architect`, `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner`.
  - **Skills, Rules & Resources**: `46` cross-edition skills (`48` in AGY including `nano-banana-assets` & `nano-banana-parallax`; `50` in Codex including `$swarm`, `$frontend`, `$ui-always`, `$motion`; `21` shared + `25` Designer-only including `starting-brandnew`, `starting-existing`, `seo-audit`, plus shared `firecrawl-local`), creative rules (`4` ongoing / `5` incl. `install.md`: `frontend.md`, `UI_Always.md`, `MOTION.md`, plus shared `swarm.md`), and `resources/creative-libraries/` (`interaction-catalog.md`, Lenis, GSAP). Zero backend, pentest, Harness, or `learned-invariants.md` files.
  - **Policy & Commands**: Designer `AGENTS.md`/`CLAUDE.md` (`.codex/AGENTS.designer.md` / `.claude/CLAUDE.designer.md` with 4-Stage Creative Web Delivery Loop) and `7` Claude commands (`4` shared + `3` Designer-only: `/frontend`, `/ui-always`, `/motion`).
- **Photo Library (`--photos full|lite|none`)**: Designer installs copy the bundled photographs into the target. `full` (default) is `537` files, about `66 MB`; `lite` keeps one size of each selected frame, `246` files, about `17 MB`; `none` skips them. On `--resume`, photos are opt-in: pass `--photos full|lite` to add or upgrade them. A tier already chosen for the project is kept.
- **No Hooks Opt-Out (`--no-hooks`)**: Skips active `hooks.json` / `.claude/settings.json` hook installation and disables `.git/hooks/pre-commit`.

## Identify the source and target

Record the absolute target project path when the user says "here", before changing directories or fetching the source. Keep the source checkout separate from the target project. Read this guide from the source checkout; run installed workflow setup from the target.

Inspect existing `.agents/`, `.codex/`, `.claude/`, `AGENTS.md`, and `CLAUDE.md` files before writing. Preserve existing user instructions and skills. If destinations conflict, stage the selected edition separately and review the merge. Do not install multiple editions over the same paths or delete the source repository as cleanup.

## Unified root installer (`install.mjs`)

From the source checkout, run the unified entrypoint interactively in a TTY (prompts sequentially for Question 1, Question 2, and target directory) or pass explicit flags (Node.js 20+ and npm required):

```powershell
# Interactive TTY (asks Edition -> Mode -> Target)
node install.mjs

# Non-interactive flags across editions and modes
node install.mjs --edition agy --mode harness --target "C:/Projects/my-project"
node install.mjs --edition agy --mode designer --target "C:/Projects/my-project"
node install.mjs --edition codex --mode harness --target "C:/Projects/my-project" --profile all
node install.mjs --edition codex --mode designer --target "C:/Projects/my-project" --profile all
node install.mjs --edition claude --mode harness --target "C:/Projects/my-project" --profile all
node install.mjs --edition claude --mode designer --target "C:/Projects/my-project" --profile all
```

Supported flags: `--edition agy|codex|claude`, `--mode harness|designer` (`normal` alias supported), `--target <absolute-dir>`, `--profile <name>` (Codex/Claude), `--photos full|lite|none` (Designer mode), `--no-hooks`, `--dry-run`, `--resume`, `--with-firecrawl`, `--help`. All three installers (`install.mjs`, `tools/codex/install.mjs`, `tools/claude/install.mjs`) support `--help`.

## GPT / CODEX

After **CODEX** and the mode are selected, automatically read and execute the source checkout's [.codex/rules/install.md](.codex/rules/install.md) within the same request. Do not wait for a separate `@install.md` prompt. Run from the source checkout with the recorded absolute target path:

```powershell
# Harness mode (default when --mode is omitted in non-TTY/CI)
node tools/codex/install.mjs --target "C:/Projects/my-project" --profile all --mode harness

# Designer mode (pure creative UI/UX hooks, rules, skills, creative-libraries, 6 agents, Designer AGENTS.md)
node tools/codex/install.mjs --target "C:/Projects/my-project" --profile all --mode designer
```

Running `node tools/codex/install.mjs` directly in an interactive TTY without `--mode` prompts for HARNESS MODE vs DESIGNER MODE (non-TTY/CI invocations default to `harness` without blocking).

The installer verifies and copies the mode-filtered committed bundle (`84` top-level / `105` discoverable manifests across the full Codex catalog under `--profile all`: `78` cross-edition + `6` Codex rule/swarm wrappers + `21` nested), creating:
- `.codex/skills/`: `56` skills in Harness mode (`21` shared + `32` Harness-only + `$swarm`, `$backend`, `$security`) or `50` top-level / `71` discoverable in Designer mode (`21` shared + `25` Designer-only + `$swarm`, `$frontend`, `$ui-always`, `$motion`), intersected with any smaller named `--profile`.
- `.codex/rules/`: Mode-filtered rules (including `.codex/rules/swarm.md`; Designer mode exports `swarm.designer.md` as `swarm.md` without Harness-only agent names).
- `.codex/agents/`: `.md` plus lean native `.codex/agents/*.toml` role profiles (`10` in Harness mode, `6` in Designer mode).
- `.codex/resources/`: `creative-libraries/` in Designer mode only (omitted in Harness mode).
- `.codex/scripts/`: Mode-matched cross-platform hook dispatcher (`.codex/scripts/harness-hook.cjs` in Harness mode; `.codex/scripts/designer-hook.cjs` in Designer mode).
- `.codex/config.example.toml`, `.codex/config.toml` (created or non-destructively merged with `[features.multi_agent_v2]`), mode-matched hook template (`.codex/hooks.example.json` in `harness` mode; `.codex/hooks.impeccable.example.json` in `designer` mode), active `.codex/hooks.json` (unless `--no-hooks` is passed), `.codex/codex-install.json` (recording `mode` and `hookSet`), and mode-specific root `AGENTS.md` (`.codex/AGENTS.md` in `harness` mode or `.codex/AGENTS.designer.md` in `designer` mode, both within the `8 KB` budget).

It creates or merges the root `.gitignore` using [.codex/project.gitignore](.codex/project.gitignore) (preserving existing rules and exception ordering). In `harness` mode (with hooks enabled), both the installers (`install.mjs`, `tools/{codex,claude}/install.mjs`) and `harness.mjs install-git-hook` chain existing `.git/hooks/pre-commit` hooks non-destructively before running `harness.mjs pre-commit-check` when `.git` exists (delegating non-`sh` Python/Node hooks via `pre-commit.pre-harness`); in `designer` mode, `.git/hooks/pre-commit` is skipped. It then runs local v2.3.0 Turbo Playwright (`--daemon`, `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax`), checks for Playwright's own bundled Chromium first and runs `playwright install chromium` when absent (instead of silently skipping via system Edge/Chrome; offline fallback records `system-browser-fallback` with a repair hint), verifies the runner headlessly, pre-warms the `impeccable` native engine in Designer mode (non-fatal offline), checks or installs the `agent-browser` CLI and its browser runtime non-fatally, and deletes only the target's `.codex/rules/install.md`.

Paths are already correct; do not rename folders or rewrite files or hashes afterward. Existing payload files and symlink destinations are refused; an existing `.gitignore` is merged. Add `--dry-run` only when a preview is needed. Use a smaller named profile only when requested. If setup or verification fails, retry with `node tools/codex/install.mjs --target <absolute-project-path> --resume` (mode/profile consistency is enforced if `--mode` or `--profile` is passed on `--resume`).

Standard installation does not need conversion-tool dependencies (`npm ci` in `tools/codex`), `build.mjs`, source auditing, source-snapshot validation, submodule initialization, or the AGY bootstrapper. `tools/codex/export.mjs` remains available for copy-only staging; use `install.mjs` or `tools/codex/install.mjs` to complete an installation request.

AGY / Gemini can perform this installation for a Codex target. Open the target in Codex and confirm `/skills` discovery afterward. See [.codex/README.md](.codex/README.md) for profiles, dependencies, and hooks.

## AGY / GEMINI

After **AGY** and the mode are selected, run the unified installer from the source checkout:

```powershell
# Harness mode
node install.mjs --edition agy --mode harness --target "C:/Projects/my-project"

# Designer mode (pure creative UI/UX hooks, rules, skills, creative-libraries, 6 agents, Designer AGENTS.md)
node install.mjs --edition agy --mode designer --target "C:/Projects/my-project"
```

This copies mode-filtered `.agents/` (excluding `evals/`, `*.test.*`, opposite-mode skills/rules/agents/resources, and the opposite hook template), mode-compiled root `AGENTS.md` (compiled before `<!-- source-repository-only -->` with opposite `<!-- mode-*-start/end -->` blocks stripped), and `skills-lock.json`. It activates `.agents/hooks.json` using AGY's native `hooks.md` schema:
- **HARNESS MODE**: copies `.agents/hooks.example.json` (`SessionStart` `agy-hook-runner.cjs memory-brief`, `PreToolUse` `harness.mjs sensor check-file --hook antigravity`, `PostToolUse` `agy-hook-runner.cjs harness-post-edit-bundle` running `sensor check-file` + `harness-code-gate.cjs`, and flat `Stop` with `swarm-stop-guard.cjs` + `agy-hook-runner.cjs harness-stop-bundle` running `verify status-check` + `harness-code-gate.cjs`) and installs/chains `.git/hooks/pre-commit` when `.git` is present.
- **DESIGNER MODE**: copies `.agents/hooks.impeccable.example.json` (`PostToolUse` `agy-hook-runner.cjs craft-gate-edit-bundle` running `impeccable` + `designer-craft-gate.cjs`, and flat `Stop` `agy-hook-runner.cjs craft-gate-stop-bundle` running `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, `avoid-ai-writing`, and `swarm-stop-guard.cjs`; zero `SessionStart`, `PreToolUse`, `harness.mjs`, `harness-code-gate.cjs`, or `.git/hooks/pre-commit`).

It also creates/merges `.gitignore` (`/.agents/*`, `!/.agents/rules/`, `!/.agents/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, `/.agent_worktrees/`), sets up `playwright-skill` dependencies, checks for Playwright's bundled Chromium first and runs `playwright install chromium` when absent (offline fallback records `system-browser-fallback` with a repair hint), verifies Playwright headlessly, pre-warms the `impeccable` native engine in Designer mode (non-fatal offline), checks or installs `agent-browser` CLI and its browser runtime non-fatally, and removes only the target's `.agents/rules/install.md` on completion. AGY-only `nano-banana-parallax/scripts/` has optional runtime npm dependencies (`@google/genai`, `playwright`, `sharp`) installed on demand rather than during core setup.

If performing a manual copy instead, copy the mode-appropriate `.agents/` files, compiled `AGENTS.md` (before `<!-- source-repository-only -->`), and `skills-lock.json` into the target after checking for conflicts, then follow the target's `.agents/rules/install.md` for your chosen mode.

Confirm the selected host sees the installed skills and workspace policy. Report the edition, selected mode, target path, and checks that actually ran.

## ANTHROPIC / CLAUDE CODE

After **CLAUDE** and the mode are selected, run the automated installer from the source checkout:

```powershell
# Harness mode (default when --mode is omitted in non-TTY/CI)
node tools/claude/install.mjs --target "C:/Projects/my-project" --profile all --mode harness

# Designer mode (pure creative UI/UX hooks, rules, skills, creative-libraries, 6 agents, Designer CLAUDE.md)
node tools/claude/install.mjs --target "C:/Projects/my-project" --profile all --mode designer
```

Running `node tools/claude/install.mjs` directly in an interactive TTY without `--mode` prompts for HARNESS MODE vs DESIGNER MODE (non-TTY/CI invocations default to `harness` without blocking).

The installer verifies and copies the mode-filtered committed bundle into the target workspace:
- `.claude/skills/`: Mode-filtered skills (`53` in Harness mode; `46` in Designer mode), discoverable via `/skill-name` inside Claude Code.
- `.claude/agents/`: Lean subagents (`10` in Harness mode; `6` in Designer mode) with native Claude tools (`Read`, `Write`, `Edit`, `Bash`, `Grep`, `Glob`) and Opus + Haiku model defaults (`opus` at `low`/`medium` for workers, reviewers, and monitors; `haiku` at `low` for `explorer` and quick non-coding tasks; coordinator inherits user Opus effort).
- `.claude/commands/`: `4` shared commands (`/swarm`, `/plan`, `/review`, `/eval`) in both modes, plus `8` Harness-only commands (`/contract`, `/tdd`, `/audit`, `/verify`, `/flywheel`, `/learn`, `/backend`, `/security`) and `3` Designer-only commands (`/frontend`, `/ui-always`, `/motion`) = `12` total in Harness mode, `7` in Designer mode (`starting-brandnew`, `starting-existing`, `penetrating-and-testing`, and `seo-audit` are invoked as skills).
- `.claude/rules/`: Mode-filtered workspace rules (`4` ongoing / `5` incl. `install.md` in Harness mode; `4` ongoing / `5` incl. `install.md` in Designer mode, with `swarm.designer.md` exported as `swarm.md`).
- `.claude/resources/`: Creative libraries and reference catalogs (`creative-libraries/`, including `interaction-catalog.md`) in Designer mode only.
- `.claude/scripts/`: Cross-platform hook helper scripts (`.claude/scripts/swarm-subagent-guard.cjs` in both modes; `.claude/scripts/harness-hook.cjs` and `.claude/scripts/memory-brief.cjs` in Harness mode only; `.claude/scripts/designer-hook.cjs` in Designer mode only).
- `.claude/hooks.json` & `.claude/settings.json`:
  - In **HARNESS MODE**: copies `.claude/hooks.example.json` to `.claude/hooks.json` (`SessionStart` Active Memory Brief, `PreToolUse` scope sensor, `PostToolUse` scope sensor + `harness-code-gate.cjs`, `Stop` receipt check + `harness-code-gate.cjs` via `.claude/scripts/harness-hook.cjs`, `SubagentStop` `swarm-subagent-guard.cjs`), merges those hooks into `.claude/settings.json` (preserving existing settings), and installs/chains `.git/hooks/pre-commit` when `.git` is present.
  - In **DESIGNER MODE**: copies `.claude/hooks.impeccable.example.json` to `.claude/hooks.json` (`PostToolUse` Impeccable + `designer-craft-gate.cjs` via `.claude/scripts/designer-hook.cjs`, `Stop` Impeccable + `designer-craft-gate.cjs` + `design-taste-frontend` + `avoid-ai-writing` via `.claude/scripts/designer-hook.cjs`, `SubagentStop` `swarm-subagent-guard.cjs`; zero `SessionStart`, `PreToolUse`, or Harness hooks), merges **only** `hooks.impeccable.example.json` into `.claude/settings.json`, and skips `.git/hooks/pre-commit`.
  - Pass `--no-hooks` to skip all hook activation.
  - Personal preferences (`model`, `env`, `statusLine`, `modelSettings`) belong in user-global `~/.claude/settings.json` and remain untouched; project `.claude/settings.json` merges hooks non-destructively and sets `"outputStyle": "Concise"` by default unless `outputStyle` is already configured.
- `CLAUDE.md`: Root configuration and memory loaded on every Claude Code session (`CLAUDE.md` in `harness` mode; `.claude/CLAUDE.designer.md` in `designer` mode, both within the `8 KB` policy budget).

It creates or merges the root `.gitignore` using `.claude/project.gitignore`, protecting `.claude/*` while preserving rules, agents, commands, and `CLAUDE.md`. Mode (`harness` or `designer`) and `hookSet` are recorded in `.claude/claude-install.json`. When the profile includes `playwright-skill` or `agent-browser`, it installs local Playwright dependencies, checks for Playwright's bundled Chromium first and runs `playwright install chromium` when absent (offline fallback records `system-browser-fallback` with a repair hint), verifies headless browser execution, pre-warms the `impeccable` native engine in Designer mode (non-fatal offline), and checks or installs the `agent-browser` CLI and its browser runtime non-fatally. On failure, retry with `--resume` to complete setup without re-copying existing files.

Open Claude Code (`claude`) in the target project to verify skill and command discovery.

## Firecrawl Local (100% Free / Offline-Safe)

The optional `firecrawl-local` CLI powers the `firecrawl-local` skill for Markdown scraping, site mapping, bounded crawling, and local PDF/Office parsing with zero API keys and zero cloud fallbacks.

### Prerequisite check

```powershell
# Windows PowerShell
firecrawl-local --version
cargo --version
where.exe cl.exe gcc clang cc
```

```bash
# POSIX (bash / zsh / sh)
firecrawl-local --version
cargo --version
which gcc clang cc
```

### Smart idempotent installer (`--with-firecrawl`)

Pass `--with-firecrawl` to `install.mjs`, `tools/codex/install.mjs`, or `tools/claude/install.mjs`. Normal installs without `--with-firecrawl` spawn zero extra child processes.

```powershell
node install.mjs --edition agy --mode harness --target "C:/Projects/my-project" --with-firecrawl
node tools/codex/install.mjs --target "C:/Projects/my-project" --profile all --mode harness --with-firecrawl
node tools/claude/install.mjs --target "C:/Projects/my-project" --profile all --mode harness --with-firecrawl
```

The installer evaluates a pure 4-state decision (`planFirecrawlInstall`):
- **`skip-installed`**: `firecrawl-local --version` already succeeds on `PATH` — skips reinstall.
- **`warn-path`**: binary exists in `%USERPROFILE%\.cargo\bin\firecrawl-local.exe` (Windows) or `$HOME/.cargo/bin/firecrawl-local` (POSIX) — skips rebuild and prints the exact `PATH` fix.
- **`install-cargo`**: `--with-firecrawl` is set and both `cargo` and a C linker (`cl.exe`, `gcc`, `clang`, or `cc`) are available — runs `cargo install firecrawl-local --locked`.
- **`skip-missing-prereqs`**: not requested or missing `cargo`/C linker — prints concise manual commands and **never fails** core installation or auto-downloads Visual Studio Build Tools.

The installer **never** runs `firecrawl-local init` automatically (which can write `FIRECRAWL_CLOUD=auto` to `~/.claude.json` and register always-on MCP schemas).

### Free / offline CLI usage & toggles

```powershell
# Windows PowerShell — HTTP-only (no browser launch)
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_LOCAL_BROWSER="never"; firecrawl-local scrape "https://docs.example.com" --markdown

# Windows PowerShell — reuse system Chrome/Chromium for JS-rendered pages
$env:FIRECRAWL_CLOUD="off"; $env:FIRECRAWL_CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; firecrawl-local scrape "https://app.example.com/docs" --markdown
```

```bash
# POSIX — HTTP-only (no browser launch)
FIRECRAWL_CLOUD=off FIRECRAWL_LOCAL_BROWSER=never firecrawl-local scrape "https://docs.example.com" --markdown

# POSIX — reuse system Chrome/Chromium for JS-rendered pages
FIRECRAWL_CLOUD=off FIRECRAWL_CHROME_PATH="/usr/bin/chromium" firecrawl-local scrape "https://app.example.com/docs" --markdown
```

### Optional manual MCP snippet (CLI-first recommended)

Prefer direct CLI calls to avoid Turn-0 MCP schema token overhead. If you explicitly want MCP integration, add it manually with `FIRECRAWL_CLOUD` locked to `"off"`:

```json
{
  "mcpServers": {
    "firecrawl-local": {
      "command": "firecrawl-local",
      "args": ["mcp"],
      "env": {
        "FIRECRAWL_CLOUD": "off"
      }
    }
  }
}
```

## Codex instruction files

Codex's default global custom instructions file is `~/.codex/AGENTS.md`, or `%USERPROFILE%\.codex\AGENTS.md` on Windows. If `CODEX_HOME` is configured, use `AGENTS.md` inside that directory instead. A nonempty `AGENTS.override.md` in the same directory takes precedence over `AGENTS.md`.

Project instructions use `AGENTS.md` in the project root, with more specific instructions in subdirectories. Keep global preferences general; this installer writes project instructions and does not create or overwrite global policy. See [OpenAI's AGENTS.md guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md).
