# Agent Skills & Workspace Configurations

<!-- generated:counts -->
A curated collection of **74 top-level AI agent skills** (72 cross-edition + 2 AGY-only), 10 specialized subagents, 13 architectural rules (12 cross-edition + 1 AGY-only) and 19 Claude Code slash commands, with multi-profile installers across three editions: **AGY / Gemini**, **GPT / Codex** and **Anthropic / Claude Code**.
<!-- /generated:counts -->

---

## 📁 Repository Structure

```text
├── .agents/               # Antigravity / Gemini edition (skills, agents, rules, hooks, resources)
├── .codex/                # OpenAI / Codex edition (skills, rules, resources, agents)
├── .claude/               # Anthropic / Claude Code edition (skills, agents, commands, rules, resources, scripts)
├── tools/
│   ├── codex/             # Codex build, validation, export, and installation tools
│   └── claude/            # Claude Code build, validation, export, and installation tools
├── AGENTS.md              # Universal agent policy: ADHD Mode, local rules, and browser verification
├── CLAUDE.md              # Claude Code workspace memory (synchronized from AGENTS.md)
├── INSTALL.md             # Shared installer router for all three editions
├── skills-lock.json       # Upstream dependency lockfile (managed by `npx skills`)
├── provenance.json        # Per-skill source, license, modified note and content hash
├── LICENSE                # MIT (original material only); see THIRD_PARTY_NOTICES.md
├── CONTRIBUTING.md        # Workflow: edit .agents/, rebuild, run the CI checks
└── .gitignore             # Root ignore rules
```

---

## 🚀 Quick Install & Setup

### Automated (AI Agent)

Ask your coding assistant:
> "Install this skills repo here: https://github.com/janusinss/skills-v2. Read its INSTALL.md first."

The agent reads [INSTALL.md](INSTALL.md), asks **Question 1** (edition: **AGY** / **CODEX** / **CLAUDE**) and **Question 2** (hook mode: **HARNESS MODE** vs **DESIGNER MODE**, or `--no-hooks` opt-out), and installs the matching mode-pure bundle partitioned via [tools/modes.json](tools/modes.json):

- **HARNESS MODE (`--mode harness`)**: Pure engineering harness with `51` cross-edition skills (`55` in Codex including `$swarm`, `$backend`, `$security`, `$pentest`), `10` lean subagents, engineering rules (`backend`, `security`, `penetrating-and-testing`, `learned-invariants`, `swarm`), Harness-only lifecycle hooks (`SessionStart` Active Memory Brief on AGY/Claude, `PreToolUse` scope sensor, `PostToolUse` scope sensor + `harness-code-gate.cjs`, `Stop` receipt check + `harness-code-gate.cjs` via cross-platform `harness-hook.cjs` on Codex/Claude and `agy-hook-runner.cjs` `harness-post-edit-bundle`/`harness-stop-bundle` on AGY, plus `.git/hooks/pre-commit`), and `13` Claude commands. Zero Impeccable, `design-taste-frontend`, `designer-craft-gate.cjs`, `avoid-ai-writing`, or `creative-libraries` files.
- **DESIGNER MODE (`--mode designer`)**: Pure creative UI/UX web design with `41` cross-edition skills (`43` in AGY including `nano-banana-assets` & `nano-banana-parallax`; `48` in Codex including `$swarm`, `$frontend`, `$ui-always`, `$motion`, `$seo`, `$starting-brandnew`, `$starting-existing`), `6` lean subagents, creative rules (`starting-brandnew`, `starting-existing`, `frontend`, `UI_Always`, `MOTION`, `seo`, `swarm`, plus AGY-only `nano-banana`), `resources/creative-libraries/`, Designer-only hooks via cross-platform `designer-hook.cjs` on Codex/Claude and `agy-hook-runner.cjs` on AGY (`impeccable`, `designer-craft-gate.cjs`, `design-taste-frontend`, `avoid-ai-writing`, plus swarm guards), and `10` Claude commands. Zero `SessionStart`/`PreToolUse`, `.git/hooks/pre-commit`, backend, pentest, or Harness files.

| Edition | Payload | Target Instructions |
| :--- | :--- | :--- |
| **GPT / CODEX** | Mode-filtered `.codex/` bundle + verified v2.3.0 Turbo Playwright (`--daemon`, `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax`) & `agent-browser` | `AGENTS.md` (Harness) or `.codex/AGENTS.designer.md` (Designer), configured with `.codex/` paths (`<= 8 KB`) |
| **AGY / GEMINI** | Mode-filtered `.agents/` tree + `skills-lock.json` | Compiled `AGENTS.md` (Harness or Designer without Section 5 Harness, configured with `.agents/` paths) |
| **ANTHROPIC / CLAUDE CODE** | Mode-filtered `.claude/` bundle (`skills/`, `agents/`, `commands/`, `rules/`, `resources/` in Designer, `scripts/`) | `CLAUDE.md` (Harness) or `.claude/CLAUDE.designer.md` (Designer), configured with `.claude/` paths (`<= 8 KB`) |

---

### Manual Setup

From a cloned checkout of this repository, use the unified `node install.mjs` entrypoint (interactive prompts in a TTY, or explicit flags) or run an edition installer directly:

```powershell
# Interactive unified installer (prompts for Edition, Hook Mode, and Target)
node install.mjs

# Unified non-interactive installs across all three editions (--mode harness|designer)
node install.mjs --edition agy --mode harness --target "C:/Projects/my-project"
node install.mjs --edition codex --mode designer --target "C:/Projects/my-project" --profile all
node install.mjs --edition claude --mode harness --target "C:/Projects/my-project" --profile all

# Direct edition installers (--mode defaults to harness in non-TTY/CI; pass --no-hooks to disable hooks)
node tools/codex/install.mjs --target "C:/Projects/my-project" --profile all --mode harness
node tools/claude/install.mjs --target "C:/Projects/my-project" --profile all --mode designer
```

### Installation Profiles

Both the Codex and Claude Code installers accept `--profile <name>` to install targeted subsets intersected with the selected mode (`--mode harness` or `--mode designer`; Codex automatically appends `$swarm`, adding `+1` skill per profile):

<!-- generated:profiles -->
| Profile | Skills | Contents |
| :--- | :---: | :--- |
| **`all`** | 72 | Every skill, rule and subagent. |
| **`minimal`** | 27 | `concise-planning`, `spec-driven-delivery`, `deep-research`, `systematic-debugging`, `code-review-checklist`, +22 more |
| **`frontend`** | 47 | `concise-planning`, `spec-driven-delivery`, `deep-research`, `systematic-debugging`, `code-review-checklist`, +42 more |
| **`backend`** | 42 | `concise-planning`, `spec-driven-delivery`, `deep-research`, `systematic-debugging`, `code-review-checklist`, +37 more |
| **`security`** | 20 | `concise-planning`, `spec-driven-delivery`, `deep-research`, `systematic-debugging`, `code-review-checklist`, +15 more |
| **`fullstack`** | 68 | `concise-planning`, `spec-driven-delivery`, `deep-research`, `systematic-debugging`, `code-review-checklist`, +63 more |
<!-- /generated:profiles -->

---

## 🤖 Specialized Subagents (`.agents/agents/`, `.codex/agents/`, `.claude/agents/`)

Domain-specific subagents configured for background task delegation:

<!-- generated:agents -->
| Subagent | Role |
| :--- | :--- |
| **`agent-evaluator`** | Evaluates agent output against 5-axis quality rubric (accuracy, completeness, clarity, actionability, conciseness). |
| **`architect`** | Unified software architect and implementation planner for system design, codebase pattern analysis, trade-off evaluation, and phased execution blueprints. |
| **`build-resolver`** | Unified build, typecheck, bundler, migration, and linker error resolution specialist across TypeScript, React/Next.js/Vite, Go, Rust, Python/Django, C++/CMake, and PyTorch. |
| **`code-reviewer`** | Cold-context read-only code review specialist covering correctness, security, maintainability, stack idioms, and silent failure hunting. |
| **`e2e-runner`** | End-to-end testing specialist using Playwright Test for persistent committed CI E2E suites paired with Vercel Agent Browser for flow discovery. |
| **`explorer`** | Fast Reflex-tier reconnaissance subagent for rapid file discovery, symbol localization, and call-site mapping. |
| **`penetration-tester`** | Specialist subagent for dynamic security testing, Strix vulnerability validation, exploit PoC verification, and automated security test suites based on penetrating-and-testing.md. |
| **`security-auditor`** | Specialist subagent for conducting adversarial pre-commit security audits, vulnerability detection, and exploit defense reviews based on security.md. |
| **`skeptic`** | Cold-Context Adversarial Skeptic for independent pre-merge verification. |
| **`tdd-guide`** | Test-Driven Development specialist enforcing write-tests-first methodology. |
<!-- /generated:agents -->

### Claude Code Slash Commands (`.claude/commands/`)

Claude Code exports `4` shared commands in both modes, `9` Harness-only commands (`13` total in Harness mode), and `6` Designer-only commands (`10` total in Designer mode) — `19` commands total:

- **Shared (`4`, Harness & Designer)**:
  - `/plan <task>`: Invoke `@architect` for atomic implementation planning and trade-off blueprints.
  - `/review`: Invoke `@code-reviewer` for cold-context correctness, stack idiom, and silent-failure checks.
  - `/eval`: Invoke `@agent-evaluator` to grade delivery quality on a 1-5 scale against unmodified baselines.
  - `/swarm <task>`: Run a non-CLI parallel Agent swarm (VS Code / Desktop) with worktree isolation and Advisor-First Sonnet/Haiku + Opus advisor routing (no `model:` frontmatter; Strike-2 `opus` escalation; `10` agents in Harness, `6` in Designer).
- **Harness-only (`9`)**:
  - `/contract <task>`: Initialize a pre-flight task contract and adaptive worktree via `explorer`, `architect`, and `harness.mjs`.
  - `/tdd <task>`: Invoke `@tdd-guide` to author failing tests before writing code.
  - `/audit`: Invoke `@security-auditor` and `@code-reviewer` (silent-failure pass) for defense-in-depth audits.
  - `/verify <task>`: Run deterministic receipt verification (`harness.mjs`) and cold-context `@skeptic` evaluation (`EVIDENCE_BOUNDARY`).
  - `/flywheel <task>`: Record a root-cause invariant (`--cue`) into the Calibrated Dual-Store Memory Flywheel and checkpoint progress.
  - `/learn <insight>`: Run bidirectional self-improvement (stage `exemplar` or `regression` lessons, replay-gate promotions, graduate recurring domains into skills).
  - `/backend`, `/security`, `/pentest`: Load the corresponding Harness workspace rule.
- **Designer-only (`6`)**:
  - `/frontend`, `/ui-always`, `/motion`, `/seo`, `/starting-brandnew`, `/starting-existing`: Load the corresponding Designer workspace rule.

---

## 📋 Workspace Rules (`.agents/rules/`, `.codex/rules/`, `.claude/rules/`)

13 architectural rules partitioned via `tools/modes.json` (`2` shared + `4` Harness-only + `6` Designer-only + `1` AGY-only; Designer mode swaps `swarm.md` for `swarm.designer.md` without Harness-only agent names):

| Rule | Mode / Trigger | Scope & Key Guardrails |
| :--- | :---: | :--- |
| [`UI_Always.md`](.agents/rules/UI_Always.md) | Designer (Always-on UI) | Header clearance, zero horizontal overflow, 44px tap targets, 8-state interactive primitives, Playwright + `agent-browser` audits. |
| [`MOTION.md`](.agents/rules/MOTION.md) | Designer (UI Motion) | Spring physics, composite-only (`transform`/`opacity`), rest invariant, reduced-motion fallback, 103-pattern `interaction-catalog.md`. |
| [`frontend.md`](.agents/rules/frontend.md) | Designer (UI Components) | `design-taste-frontend` primary visual/typography/palette director, `impeccable` layout/craft-floor, `modern-web-guidance` Baseline APIs, Archetypes A/B, anti-slop gates. |
| [`seo.md`](.agents/rules/seo.md) | Designer (Indexed Pages) | Technical SEO, metadata, JSON-LD, Open Graph, programmatic/comparison routes, and Core Web Vitals. |
| [`starting-brandnew.md`](.agents/rules/starting-brandnew.md) | Designer (Greenfield) | Conflict pre-check, `motionsites-web-builder` (59 cinematic motion/UI recipes + craft rubric), `spec-driven-delivery` planning, component scaffolding. |
| [`starting-existing.md`](.agents/rules/starting-existing.md) | Designer (Redesign) | Design token extraction, `unslop` 9-pass redlining (live URLs & RTL), `web-accessibility` checks, non-breaking redesign. |
| [`nano-banana.md`](.agents/rules/nano-banana.md) | Designer, AGY-only (Media) | Nano Banana 3 & Google Flow pipeline for 2.5D/3D parallax, WebGL2 relighting, morph holds, and brownfield slots. |
| [`backend.md`](.agents/rules/backend.md) | Harness (Data Layer) | Backend Skill Dispatch Matrix, service/repository layers, connection pooling, `archify` ERDs, transactions. |
| [`security.md`](.agents/rules/security.md) | Harness (Auth & APIs) | 8 defensive hardening phases (Phases 0–7), Argon2id/bcrypt, CSRF tokens, strict CORS, error suppression. |
| [`penetrating-and-testing.md`](.agents/rules/penetrating-and-testing.md) | Harness (Pentest & QA) | Strix autonomous exploit verification with PoCs, `vulnerabilities.json` remediation, 8-state UI + Empty/403 & `agent-browser` flows. |
| [`learned-invariants.md`](.agents/rules/learned-invariants.md) | Harness (Memory Flywheel) | Dual-polarity (`regression` + `exemplar`) flywheel, `SessionStart` brief (`--cue` scoring), `flywheel test`/`prune`/`--graduate`, and `/learn` (`$learn`). |
| [`swarm.md`](.agents/rules/swarm.md) | Shared (`/swarm` / `$swarm`) | Edition-native parallel orchestration: AGY Gemini pool (5-rung Neon XHigh/High + Helium XHigh/High/Medium, or opt-in Helium XHigh capped to Helium High/Medium; `swarm-stop-guard.cjs`), Claude Code parallel Agent worktrees (Advisor-First Sonnet/Haiku + Opus advisor, `SubagentStop` `swarm-subagent-guard.cjs`), and Codex Multi-Agent V2 (GPT-6.2 Astra/Sol, `.codex/agents/*.toml`, `.codex/config.toml`). |
| [`install.md`](.agents/rules/install.md) | Shared (Onboarding) | Interactive setup router (AGY / Codex / Claude + HARNESS MODE / DESIGNER MODE; removed from target after setup). |

---

## 🛠️ Included Skill Domains (74 Skills)

| Domain | Count | Key Skills |
| :--- | :---: | :--- |
| **🎨 Frontend & UI/UX** | 19 | `anti-ai-slop`, `brandkit`, `chrome-extensions`, `design-taste-frontend`, `extract-taste`, `image-to-code`, `imagegen-frontend-web`, `impeccable`, `modern-web-guidance`, `motionsites-web-builder`, `nextjs-app-router-patterns`, `nextjs-best-practices`, `react-best-practices`, `react-patterns`, `tailwind-patterns`, `typescript-expert`, `ui-styling`, `unslop`, `web-accessibility` |
| **⚙️ Backend, APIs & Persistence** | 12 | `api-patterns`, `architecture-patterns`, `async-python-patterns`, `backend-dev-guidelines`, `database-design`, `django-pro`, `fastapi-templates`, `go-concurrency-patterns`, `mcp-builder`, `nodejs-best-practices`, `postgres-best-practices`, `python-patterns` |
| **🔒 Security & Pentesting** | 7 | `api-security-best-practices`, `auth-implementation-patterns`, `ci-security-scanning-with-strix`, `fix-security-vulnerabilities-with-strix`, `penetration-testing-with-strix`, `security-audit`, `top-web-vulnerabilities` |
| **🧪 Testing, Browser & QA** | 7 | `agent-browser`, `e2e-testing-patterns`, `lint-and-validate`, `playwright-skill`, `python-testing-patterns`, `systematic-debugging`, `test-driven-development` |
| **📈 SEO, Content & Product Specs** | 13 | `seo-audit`, `programmatic-seo`, `competitor-alternatives`, `content-creator`, `deep-research`, `avoid-ai-writing`, `be-ambitious`, `be-delusional`, `move-37`, `prompt-enhancer`, `prompt-enhancer-backend`, `prompt-enhancer-frontend`, `spec-driven-delivery` |
| **🎮 Creative, Motion, 3D & Diagrams** | 5 | `3d-web-experience`, `archify`, `nano-banana-assets`, `nano-banana-parallax`, `scrollytelling` |
| **🛠️ Core Engineering, Ops & Harness** | 11 | `agent-self-evaluation`, `architecture-decision-records`, `code-review-checklist`, `concise-planning`, `continuous-agent-loop`, `docker-expert`, `git-pushing`, `learn`, `observability-engineer`, `performance-profiling`, `untangle-codebase` |

---

## 🔄 Maintenance & Rebuilding

```powershell
# Rebuild & validate both editions in one pass
node tools/codex/build.mjs
node tools/claude/build.mjs
node tools/check-all.mjs                    # unified 6-check runner (~500 ms warm cache)
SKILLS_NO_CACHE=1 node tools/check-all.mjs  # cold uncached run (exact CI command)
node tools/verify-modes.mjs                 # empirical Harness + Designer mode gate (AGY, Claude, Codex)
node tools/verify-modes.mjs --with-browser  # include live browser, motion, and UI checks

# Update target workspace .gitignore or re-verify installation
node tools/codex/install.mjs --target "C:/Projects/my-project" --resume
node tools/claude/install.mjs --target "C:/Projects/my-project" --resume

# Individual repository checks (also aggregated by tools/check-all.mjs)
node tools/codex/validate.mjs --source
node tools/claude/validate.mjs --source
node tools/lint-skills.mjs        # description length/trigger wording, SKILL.md <= 500 lines (baseline-gated)
node tools/scan-skills.mjs        # remote-execution patterns
node tools/provenance.mjs --check # per-skill source/license/hash record
node tools/readme-sync.mjs --check
```

Skills with a non-null `modified` in [provenance.json](provenance.json) diverge from upstream. Do not run `npx skills update` on them without reviewing the diff.

---

## ⚙️ Target Project `.gitignore`

The automated installers merge project rules into the target's `.gitignore` while un-ignoring executable rules, subagents, and commands:

- **Codex**: Ignores `/.codex/*` while preserving `!/.codex/rules/` and `!/.codex/agents/`.
- **Claude Code**: Ignores `/.claude/*` while preserving `!/.claude/rules/`, `!/.claude/agents/`, and `!/.claude/commands/`.
- **Antigravity**: Ignores `/.agents/*` while preserving `!/.agents/rules/` and `!/.agents/agents/`.

---

## ⚖️ License & Provenance

Original material is MIT-licensed ([LICENSE](LICENSE)). Vendored third-party skills keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [provenance.json](provenance.json). Run `node tools/provenance.mjs --check` to verify.

