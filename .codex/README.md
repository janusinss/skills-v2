# GPT / Codex edition

This is the active Codex edition of the skills collection, stored in `.codex/`. The original AGY / Gemini skill payload remains in `.agents/`. The shared [INSTALL.md](../INSTALL.md) asks which edition and hook mode to install when the user has not specified them.

Codex CLI 0.159.2 was verified to discover the converted cross-edition manifests in `.codex/skills/`, and the full Codex catalog includes `103` discoverable manifests (`72` cross-edition skills across both modes, `10` Codex rule/swarm wrappers, and `21` nested skills under `avoid-ai-writing/skills/` and `design-taste-frontend/`). Root [AGENTS.md](../AGENTS.md) is compiled into pure mode-specific policies under an `8 KB` (`8,192`-byte) always-on budget enforced by `tools/codex/validate.mjs`: [AGENTS.md](AGENTS.md) for Harness mode and [AGENTS.designer.md](AGENTS.designer.md) for Designer mode. Source-only instructions below `<!-- source-repository-only -->` retain installation routing and maintenance guidance. Both edition catalogs are visible in this source collection; root instructions prefer the converted manifest when names match. The original `.agents/` files remain available for AGY / Gemini. Restart Codex to reload project instructions.

For other projects, the exporter partitions assets via [tools/modes.json](../tools/modes.json) (`.codex/modes.json` in the built bundle), installs the selected mode into `.codex/`, and copies either [AGENTS.md](AGENTS.md) (Harness mode) or [AGENTS.designer.md](AGENTS.designer.md) (Designer mode) to the target's root `AGENTS.md`. The builder generates both files from the policy sections before `<!-- source-repository-only -->` in root `AGENTS.md`, stripping the opposite `<!-- mode-*-start/end -->` blocks; source installation and maintenance instructions are excluded, and there is no separate instruction template. Only the selected converted edition and mode are copied. OpenAI's current guide also documents `.agents/skills/` for shared skill discovery. Check the installed catalog in the actual target client. See [OpenAI's skills guide](https://learn.chatgpt.com/docs/build-skills).

## What is included

- **Skills (`82` top-level / `103` discoverable manifests total)**: `72` cross-edition skills + `10` Codex rule/swarm wrappers + `21` nested manifests (`6` under `avoid-ai-writing/skills/` + `15` under `design-taste-frontend/`). Partitioned cleanly at install time via `modes.json`:
  - **HARNESS MODE**: `55` top-level skills (`20` shared + `31` Harness-only including `$learn` and `$continuous-agent-loop`, plus `$swarm`, `$backend`, `$security`, `$pentest`).
  - **DESIGNER MODE**: `48` top-level skills (`20` shared + `21` Designer-only, plus `$swarm`, `$frontend`, `$ui-always`, `$motion`, `$seo`, `$starting-brandnew`, `$starting-existing`), `69` discoverable manifests with nested `avoid-ai-writing/skills/` and `design-taste-frontend/` skills.
- **Lean `10`-agent roster (`.codex/agents/*.toml` + `.md`)**: Consolidated from 32 roles to `10` skills-first agents with GPT-6.2 Astra/Sol 4-rung routing and Codex-native `model_tier`, `reasoning_effort`, and `sandbox_mode` metadata:
  - **HARNESS MODE (`10` agents)**: `6` shared (`explorer`, `architect`, `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner`) + `4` Harness-only (`security-auditor`, `skeptic`, `tdd-guide`, `penetration-tester`).
  - **DESIGNER MODE (`6` agents)**: `explorer`, `architect`, `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner`.
- **Mode-pure rules & resources**: `2` shared rules (`install.md` pre-cleanup, `swarm.md`, swapped to `swarm.designer.md` in Designer mode), `4` Harness-only rules (`backend.md`, `learned-invariants.md`, `penetrating-and-testing.md`, `security.md`; `5` ongoing / `6` incl. `install.md`), and `6` Designer-only rules (`MOTION.md`, `UI_Always.md`, `frontend.md`, `seo.md`, `starting-brandnew.md`, `starting-existing.md`; `7` ongoing / `8` incl. `install.md`). `creative-libraries/` under `.codex/resources/` is exported in Designer mode only.
- **Mode-pure hooks, scripts & config**: `.codex/config.example.toml` (created or non-destructively merged into `.codex/config.toml` with `[features.multi_agent_v2]`), `.codex/scripts/harness-hook.cjs` (Harness-only) and `.codex/scripts/designer-hook.cjs` (Designer-only, dispatching `impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing`), `.codex/hooks.example.json` (Harness-only), `.codex/hooks.impeccable.example.json` (Designer-only), active `.codex/hooks.json` (unless `--no-hooks` is passed), profile selection, and file hashes for the generated edition. Two additional manifests sharing the name `avoid-ai-writing` are preserved as `REFERENCE.md` files, with their local callers updated.

See [CONVERSION_REVIEW.md](CONVERSION_REVIEW.md) for the historical Oct 2026 conversion audit baseline. Run `node tools/codex/audit.mjs` to inspect the source inventory in the terminal.

## Install into a separate project

For a prompt such as "install this skills repo here", follow the repository's [installation guide](../INSTALL.md) and ask two sequential questions before installation:

1. **Question 1: Edition**: Select **AGY** (`AGY / GEMINI`), **CODEX** (`GPT / CODEX`), or **CLAUDE** (`ANTHROPIC / CLAUDE CODE`).
2. **Question 2: Hook mode**: Select **HARNESS MODE** (pure engineering harness: Harness hooks via `.codex/scripts/harness-hook.cjs`, `.git/hooks/pre-commit` receipt gate, engineering rules/skills, `10` lean agents, and Harness `AGENTS.md`; zero Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, `avoid-ai-writing` hooks, or `creative-libraries`) or **DESIGNER MODE** (pure creative UI/UX design: Impeccable, `designer-craft-gate.cjs`, `design-taste-frontend`, and `avoid-ai-writing` hooks via `.codex/scripts/designer-hook.cjs` from `hooks.impeccable.example.json`, Designer rules/skills/`creative-libraries`, `6` lean agents, and Designer `AGENTS.md`; zero Harness hooks or `.git/hooks/pre-commit` gate).

The commands below apply after the **CODEX** choice. Automatically read and execute [rules/install.md](rules/install.md) after that choice. Run the unified or Codex-specific installer from the source checkout with Node.js 20 or newer and npm (or run `node install.mjs` interactively in a TTY). Replace the example target with your actual project path:

```powershell
# Unified entrypoint (supports --edition agy|codex|claude and --mode harness|designer)
node install.mjs --edition codex --mode harness --target "C:/Projects/my-codex-project" --profile all
node install.mjs --edition codex --mode designer --target "C:/Projects/my-codex-project" --profile all

# Or invoke the Codex installer directly (--mode defaults to harness in non-TTY/CI; --mode normal aliases designer)
node tools/codex/install.mjs --target "C:/Projects/my-codex-project" --profile all --mode harness
```

The installer copies mode-filtered assets for the selected mode: root `AGENTS.md` (`AGENTS.md` in Harness mode or `AGENTS.designer.md` in Designer mode), `.codex/skills/`, `.codex/rules/` (swapping `swarm.designer.md` as `swarm.md` in Designer mode), `.codex/agents/` (`10` in Harness mode; `6` in Designer mode), `.codex/scripts/` (`harness-hook.cjs` in Harness mode; `designer-hook.cjs` in Designer mode), `.codex/resources/` (`creative-libraries/` in Designer mode only), `.codex/config.example.toml`, and the mode-matched hook template (`.codex/hooks.example.json` in Harness mode; `.codex/hooks.impeccable.example.json` in Designer mode), and creates or non-destructively merges `.codex/config.toml` (`[features.multi_agent_v2]`, preserving existing user settings). It creates a root `.gitignore`, or merges missing rules from [project.gitignore](project.gitignore) while preserving existing contents. The defaults include the supplied OS, secrets, editor, dependency, test, cache, agent-runtime, and audit rules, plus `/.codex/*`, `!/.codex/rules/`, `!/.codex/agents/`, `/AGENTS.md`, `/scratch/`, `/.impeccable/`, `/.harness/`, and `/.agent_worktrees/`. Environment example/template and VS Code exceptions remain after their exclusions. The builder generates these defaults from the collection's root `.gitignore` plus the local Codex entries. It checks every generated payload file against the prebuilt manifest, with LF/CRLF equivalence for UTF-8 text and exact hashes for binary files. `.gitattributes` also pins release text to LF. Installed hashes describe payload bytes; shared `.gitignore` entries are recorded separately so project edits remain valid.

When the selected profile includes `playwright-skill` or `agent-browser`, it installs local dependencies with `npm ci --no-audit --no-fund --prefer-offline`, installs Chromium with the local Playwright CLI, verifies the installed v2.3.0 Turbo runner (`--daemon`, `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax`) with a real headless browser, and checks or installs the `agent-browser` CLI (`agent-browser --version` and `agent-browser doctor --offline --quick --json`) and its browser runtime non-fatally. The included lockfile pins Playwright, and cached packages and browsers are reused when available. After successful setup, it deletes only the target's `.codex/rules/install.md` and records the remaining files, selected mode, and browser verification status in `.codex/codex-install.json`. The source rule remains available. Profiles without `playwright-skill` and `agent-browser` skip this phase and record that fact. Add `--dry-run` for a preview with no copying, dependency installation, or deletion.

Failed setup keeps the installed rule. Retry from the source checkout with `node tools/codex/install.mjs --target <absolute-project-path> --resume`; the installer verifies the existing files and resumes setup. For a completed installation, this command creates or updates `.gitignore` without rerunning dependency or browser setup. `--dry-run` previews ignore-file changes without writing them. The installed `AGENTS.md` handles the one-time rule's absence; later dependency repairs use the relevant skill's setup instructions.

The exporter refuses existing payload files, symlink destinations, and installation over this collection; an existing `.gitignore` is merged safely. Merge existing instructions manually or export into an empty staging directory first. Do not rename or rewrite the installed payload afterward.

No global configuration, global npm packages, model settings, or API accounts are installed by default. Active project hooks (`.codex/hooks.json`) are created per selected mode from `.codex/hooks.example.json` in Harness mode or `.codex/hooks.impeccable.example.json` in Designer mode, unless `--no-hooks` is passed; the non-destructive `.git/hooks/pre-commit` receipt gate (when `.git` exists) is enabled in Harness mode and skipped in Designer mode or when `--no-hooks` is passed. Chromium uses Playwright's normal browser cache. Keep `tools/codex/` alongside this edition when using the automated installer. `export.mjs` remains a copy-only staging command and does not run dependency setup or remove the installation rule.

Do not run the converter, conversion-tool dependency setup, source auditing, or AGY submodule initialization during normal installation. `.codex/` contains the complete committed release even when the original AGY source submodule is empty in a clone. Integrity failures should be reported and resolved with a fresh complete release rather than changing hashes or rebuilding at install time.

## Choose a profile

Profiles select which top-level folders are considered before intersecting with the selected mode (`harness` or `designer`). Their nested resources come with them. These are exporter profiles, rather than settings in Codex's `config.toml`.

| Profile | Purpose |
| --- | --- |
| `all` | Full mode-filtered catalog (`82` top-level / `103` discoverable manifests across both modes: `55` in Harness mode, `48` top-level / `69` discoverable in Designer mode) |
| `minimal` | Core planning, spec-driven delivery, debugging, code review, linting, self-evaluation, and browser verification |
| `frontend` | UI, design, accessibility, React, Next.js, performance profiling, and browser verification |
| `backend` | APIs, persistence, languages, architecture, profiling, and backend checks |
| `security` | Security review, Strix, authentication, and verification |
| `fullstack` | Union of `frontend` and `backend` intersected with the active mode |

The initial skill catalog has a context-dependent size budget. Large profiles can still have descriptions shortened or skills omitted; selecting a profile does not guarantee that every skill appears in every host's initial prompt. Other installed user or plugin skills also contribute. Use `minimal` to begin with a small collection, or choose the domain relevant to your work. Rules may link to skills outside a selected profile; the root instructions explain how to handle a missing dependency. See [OpenAI's skills guide](https://learn.chatgpt.com/docs/build-skills).

## Use the installed edition

Open the target project in Codex, or launch the Codex CLI from that project root. Check `/skills` in the CLI/IDE and try an explicit request such as:

```text
Use $playwright-skill to verify the main user journey of this local application.
```

For a client that supports local skills and `@` selection, choose the installed skill through its skill menu. The current OpenAI guide describes standalone skills for the desktop app and Codex CLI/IDE, and plugins for broader distribution. A GPT model name alone does not provide local filesystem or shell access. This folder is not an automatically installed custom GPT or web ChatGPT plugin. See [OpenAI's skills guide](https://learn.chatgpt.com/docs/build-skills).

The one-time installer sets up Playwright and verifies the `agent-browser` CLI for profiles that include `playwright-skill` or `agent-browser`. Set up Strix, Impeccable, connectors, and hosted providers when their workflows require them. Existing scripts that call Gemini still use their real Gemini API configuration. The changed `playwright-skill` runner resolves its installed location, avoids this author's hardcoded machine path, supports v2.3.0 Turbo flags (`--daemon`, `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax`), and reports a missing dependency instead of silently running npm installation during normal workflow execution.

## Automatic hooks

Active project hooks (`.codex/hooks.json`) are created per selected mode unless `--no-hooks` is passed:
- **HARNESS MODE**: activates `.codex/hooks.example.json` routed via cross-platform `.codex/scripts/harness-hook.cjs` (`PreToolUse` `sensor` -> `harness.mjs sensor check-file`, `PostToolUse` `sensor` + `code-gate-edit` -> `harness-code-gate.cjs`, plus `Stop` `verify` -> `harness.mjs verify status-check --hook codex` + `code-gate-stop` -> `harness-code-gate.cjs`) and enables `.git/hooks/pre-commit`. Zero Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, or `avoid-ai-writing` hooks.
- **DESIGNER MODE**: activates `.codex/hooks.impeccable.example.json` routed via cross-platform `.codex/scripts/designer-hook.cjs` (`PostToolUse` `impeccable` + `craft-gate-edit` via `designer-craft-gate.cjs`, plus `Stop` `impeccable`, `craft-gate-stop`, `design-taste-frontend` `gate.mjs`, and `avoid-ai-writing`) and skips `.git/hooks/pre-commit`. Zero `PreToolUse`, `harness-hook.cjs`, or `harness.mjs` hooks.

By comparison, AGY uses its native `hooks.md` schema (`SessionStart` Active Memory Brief in Harness mode only, plus `agy-hook-runner.cjs` and `swarm-stop-guard.cjs`), and Claude routes through `.claude/scripts/harness-hook.cjs` / `.claude/scripts/designer-hook.cjs`, merging `SessionStart` in Harness mode plus `SubagentStop` (`swarm-subagent-guard.cjs`) across both modes. Review the exact hook definitions in Codex and verify the Impeccable dependency when using Designer mode hooks; its launcher may download an engine on first use. See [OpenAI's hook documentation](https://learn.chatgpt.com/docs/hooks).

## Validate and maintain

```powershell
npm ci --prefix tools/codex --ignore-scripts --no-audit --no-fund
node tools/codex/audit.mjs
node tools/codex/build.mjs
node tools/check-all.mjs                    # unified 6-check runner (~500 ms warm cache)
SKILLS_NO_CACHE=1 node tools/check-all.mjs  # cold uncached run (matches CI)
node tools/codex/validate.mjs --source      # targeted Codex-only source check
```

These are maintainer commands and require the full original source, including its checked-out nested repository, plus the pinned `yaml` package. `validate.mjs` checks the bundle by default (including the `8 KB` / `8,192`-byte `AGENTS.md` and `AGENTS.designer.md` size cap, `modes.json` alignment, bidirectional cross-mode leak checks, and zero retired agent references); `--source` also checks the original source snapshot. Source validation is deliberately separate from installation, so missing original submodules do not block a prebuilt export.

Edit root `AGENTS.md` for the Codex policy; edit conversion logic or rule templates in `tools/codex/` for other converted guidance, then rebuild. The builder refuses to overwrite a manually edited generated file. `profiles.json`, this README, and the review are maintained directly. The original updater lockfile is not copied to targets: its hashes describe upstream skills and do not represent these converted files.

Validation covers parsed frontmatter, naming, metadata, unique skill names, local instruction/reference links, generated-file hashes, `8 KB` policy size limits, `.codex/agents/*.toml` schema, `.codex/config.example.toml` Multi-Agent V2 settings, mode purity across Harness and Designer builds, and preservation of the original source. Parsing, metadata normalization, deterministic generation, overwrite protection, profile selection, and full native exports were tested during conversion. Live model routing and the 103 individual tool workflows have not been exercised; verify the relevant workflow in its target host after installation.
