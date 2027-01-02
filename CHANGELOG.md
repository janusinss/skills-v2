# Changelog

All notable changes are recorded here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [2.5.0] - 2027-01-02

### Added
- Added free, CLI-first `firecrawl-local` (`FIRECRAWL_CLOUD=off`, zero cloud fallbacks) to `skills.shared` across `.agents/`, `.claude/`, and `.codex/` (`80` top-level AGY / `78` Claude Code / `84` Codex skills, `0` orphans), linked in `.agents/rules/backend.md` and `.agents/rules/frontend.md`, plus the 4-state `--with-firecrawl` installer flow (`tools/lib/firecrawl-install.mjs`) and offline MCP setup in `INSTALL.md`.
- Added Designer skills `find-references` (`ibelick/skills@301548b6`, MIT) and `responsive-strategy` (`batuhankarasakal/Skills@63f63a8a`, MIT), plus bundled Designer photo library installation across AGY, Claude Code, and Codex (`tools/photo-library.mjs`, `--photos full|lite|none`, opt-in `--resume`, dry-run preview, and deliverable-only picker counts).
- Migrated 5 rules to standalone skills (`13 -> 8` rules): converted `starting-brandnew`, `starting-existing`, and `penetrating-and-testing` to MIT skills, merged `seo.md` into `seo-audit`, and consolidated `nano-banana.md` into AGY-only `engine-router-and-qa.md`.
- Extracted shared parser libraries `tools/lib/markdown-comments.mjs` and `tools/lib/gitignore-merge.mjs` wired across Claude and Codex builders, and added `12` test suites (`71` unit, regression, invariant, and seeded 600-case property tests in `tools/tests/*.test.mjs`) wired into `tools/check-all.mjs` and CI.
- Added fail-closed `tools/check-orphans.mjs` (pairwise disjoint `tools/modes.json` bucket checks and 100% disk bijection) and cross-edition `agy-dart` / `.agents/` / `.toml` leak guards in `tools/{claude,codex}/validate.mjs`.

### Changed
- Migrated Claude Code agents, swarm rules, and policies to Opus (`low`/`medium` workers; coordinator inherits effort) + Haiku (`low`, `explorer.md` only), lifting the `model: opus` ban while banning `model: sonnet` and worker `effort: high|max` in `tools/claude/lib.mjs`.
- Anchored Claude Code hook commands to `"${CLAUDE_PROJECT_DIR}/.claude/scripts/..."`, dropped deprecated Advisor routing, added Claude 5.6 Turn-0 cyber/verification guardrails, and resolved `/doctor` prompt-audit findings.
- Widened Designer visual range (code-drawn SVG, Canvas, and 3D ranked alongside photography in `code-drawn-visuals.md`), split heavy `SKILL.md` files (`unslop`, `brandkit`, `3d-web-experience`, `image-to-code`, `ui-styling`, `tailwind-patterns`, `prompt-enhancer-frontend`, `seo-audit`, `content-creator`, and 7 Harness/Shared skills) via progressive disclosure, and synced upstream `impeccable` and `agent-browser` updates.
- Accelerated inner-loop tooling and installers in pure Node 22: deferred missing-key eviction with `ctimeMs` stat-tuple v4 and worker-thread `prewarmRepoPassAsync` in `tools/hash-cache.mjs`, bounded parallel file/photo I/O and read-free `--dry-run` in `install.mjs` and `tools/photo-library.mjs`, worker-thread test sharding in `tools/check-all.mjs`, and bounded concurrent staging with quiet-phase micro-benchmark isolation in `tools/verify-modes.mjs` (`62/62`).
- Preserved all 6 compiled policy byte caps with zero cross-edition leaks (`AGY(harness)` `2,817 / 3,072 B`, `AGY(designer)` `3,561 / 3,584 B`, `CLAUDE.md` `3,697 / 4,096 B`, `CLAUDE.designer.md` `3,994 / 4,096 B`, `.codex/AGENTS.md` `3,727 / 4,096 B`, `.codex/AGENTS.designer.md` `3,482 / 4,096 B`).

### Fixed
- Fixed `tools/tests/hash-cache-prune.test.mjs` sandbox subprocesses inheriting `SKILLS_NO_CACHE=1` in CI, which previously skipped writing `.cache/repo-hash-cache.json` inside temp sandboxes.
- Fixed `56` craft-gate-failing code samples across Designer skill docs, switched `tools/lint-skills.mjs` to check all `.agents/skills/*` including AGY-only skills, joined `\`-continued shell lines in `tools/scan-skills.mjs`, and replaced raw `includes()` orphan checks with fence-safe `runOrphanSkillCheck()`.
- Fixed `.agents/skills/lint-and-validate/scripts/lint_runner.py` overwriting `"node"` with `"python"` on polyglot repositories, closed `20` cross-mode Codex/Claude seam leaks (`.toml` `.agents/` paths, stale README counts, Codex model leaks), and switched manifest digest checks in `tools/{claude,codex}/validate.mjs` to `crypto.timingSafeEqual`.

## [2.4.1] - 2026-12-06

### Added
- Imported `extract-taste` from `ibelick/skills` (`MIT`, commit `aa3806d9`, `0` npm deps) strictly into **DESIGNER MODE** (`skills.designerOnly` in `tools/modes.json`, `frontend` profile in `.codex/profiles.json` & `tools/claude/profiles.json`, bringing the catalog to `82` top-level skills across `.agents/` and `.claude/`, and `83` top-level / `89` discoverable in `.codex/`), routed as Path 3 ("Reference Extraction") across `.agents/rules/frontend.md`, `starting-brandnew.md`, and `starting-existing.md` (`taste/<slug>/` specimen canvas -> `./DESIGN.md`).
- Added live `extract-taste/measure.mjs site` verification (`h1` + CSS vars, `< 15s`) to Gate 4 and strict Harness exclusion / Designer inclusion / `taste/` gate-ignore checks to Gates 2–3 in `tools/verify-modes.mjs`, plus `.github/workflows/ci.yml` syntax checks for `measure.mjs` and `canvas/canvas.js`.

### Changed
- Upgraded `.agents/skills/extract-taste/measure.mjs` (`0` npm deps): fixed the `25.8s` dangling `timeout()` timer bug, added modern Playwright `chrome-win64` / `chromium_headless_shell` discovery, added `--cdp <url>` / `PW_CDP_URL` warm-daemon reuse and single-session `image()`, added `--wait <ms>` smart-wait (`document.fonts.ready` + 2x rAF), and fixed hero `<h1>`/`<h2>` recall on dense sites (`linear.app`), CSS-spec multi-property transitions, 4-corner radii, and `body` fill accounting — accelerating local `site` `35.9s -> 3.56s` (`10.1x`; `--cdp` `3.30s`), `image` `2.04s -> 0.89s` (`--cdp` `285 ms`), and `check` `36.3s -> 5.90s` (`6.2x`).
- Pruned `extract-taste/SKILL.md` from `13,839 B` to `7,501 B` (`-45.8%`, `243`-char frontmatter description), removed broken `create-canvas` link and `AGENTS.md` edit prompt, bridged output to `./DESIGN.md`, ignored `taste/` in `designer-craft-gate.cjs`, and added `/taste/*/source.*` to managed `.gitignore` templates across AGY, Claude Code, and Codex.

### Fixed
- Invoked `.agents/skills/impeccable/scripts/impeccable` via `sh` on POSIX across `agy-hook-runner.cjs`, Claude/Codex `designer-hook.cjs`, and `tools/verify-modes.mjs` with `100755` (`+x`) mode and a single-shot `engine-probe` pre-warm before parallel Gate 3 fan-out (`ci / source-checks` 8/8 green on `ubuntu-latest`).

## [2.4.0] - 2026-12-05

### Added
- Added `.agents/skills/continuous-agent-loop/scripts/harness-code-gate.cjs` with `13` deterministic 0%-FP static checks (`13/13` recall + `5/5` sub-variants, `0/8` clean FP, `0/451` FP across `.agents/`, `11.6 ms` in-process / `54.7 ms` CLI), wired into `PostToolUse` + `Stop` hooks across AGY, Claude Code, and Codex (Harness Mode only), converting recurring ablation failures (`missing-security-headers` `3/3` C, `unsafe-req-destroy-on-data` `5/9`, `unsafe-ssrf-fetch-or-date-rollover` `7/9`) into executable checks.
- Recorded the `v2.4.0` empirical context inventory and blinded 18-replicate A/B/C ablation scorecard in [docs/EVALUATION.md](docs/EVALUATION.md) (`2` tasks x `3` conditions x `3` isolated clean-git replicates on `gemini-4-hydrogen-high`; `0/18` parent-repo leaks; `60 pts` automated stress/Playwright probes + `40 pts` cold-context `gemini-4-carbon-high` judge on stripped `Cand-1..9` bundles + `18` rendered screenshots; `0` key leaks; pre-registered `+2.0` median retention rule):
  - **Harness Mode** (Multi-tenant Invoice Checkout & Webhook Service): `A` (`100,738 B`) med `95.0` (mean `94.33`, `170s`, `126,487` fresh tok) vs `B` (`4,124 B`) med `85.0` (mean `85.33`, `120s`, `103,513` fresh tok) vs `C` (`388 B`) med `84.0` (mean `84.33`, `156s`, `105,006` fresh tok); `A` beat `B` by `+10.0` and `C` by `+11.0`, with `h-a-1 (92)` and `h-a-2 (95)` opening `0` skills (`code-review-checklist`, `top-web-vulnerabilities`, `swarm.md` `0/3`), showing full `security.md` + `backend.md` judgment rules drove the lift.
  - **Designer Mode** ("Klangwerk" Architectural Acoustic-Panel Studio + Room Calculator): `A` (`127,743 B`) med `89.0` (mean `89.00`, `157s`, `134,542` fresh tok) vs `B` (`4,185 B`, 0 skills) med `85.0` (mean `87.00`, `124s`, `100,389` fresh tok) vs `C` (`373 B`) med `76.0` (mean `75.33`, `127s`, `105,212` fresh tok); `B` beat `C` by `+9.0` and `A` beat `B` by `+4.0`.

### Changed
- Upgraded `.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs` from `11` to `24` deterministic 0%-FP checks (`24/24` recall + `9/9` sub-variants, `0/8` clean FP, `22.0 ms` in-process / `57.3 ms` CLI), converting recurring ablation failures (`scroll-reveal-opacity-trap` `9/9`, `unguarded-smooth-scroll` `3/9`, `example-email-or-svg-stretch` `3/9`, `missing-tabular-nums-readout` `2/3` C) and tightening `nuclear-reduced-motion` (`4/9`) plus undersized `<a>` touch targets (`3/3` C).
- Pruned `-36,273 B` (`-22.4%`: `161,876 -> 125,603 B`) of dead and restated prose across `AGENTS.md` (`-2,061 B`), `9` rules (`-7,896 B`), `10` agents (`-21,092 B` / `-30.8%`, removing `9,920 B` of 10x copy-pasted Prompt Defense boilerplate), and `anti-ai-slop/SKILL.md` (`-5,224 B` / `-44.4%`) while retaining 100% of winning high-signal domain judgment rules and `0/81` orphans.

### Fixed
- Replaced the universal `*:not([data-m-loop])` reduced-motion wipe in `.agents/rules/MOTION.md` (which caused all `3/3` Designer A replicates to be docked during blinded evaluation) with component-scoped `.m-enter`/`[data-reveal]` rules, `html { scroll-behavior: auto; }`, and JS-gated reveals.

## [2.3.1] - 2026-12-05

### Added
- Imported 3 MIT-licensed shared skills from `DannyMac180/skills` (`6ac2463d`, routed in both Harness `backend.md` and Designer `frontend.md`, bringing the catalog to `81` top-level skills across `.agents/` and `.claude/`, and `82` top-level / `88` discoverable in `.codex/`): `move-37` (orthogonal problem reframing and adversarial kill log), `be-delusional` (10x–100x leap rewriter with hard invariants and proof bars), and `be-ambitious` (prompt deepener).
- Added 3 on-demand domain vocabulary reference tables (`0` always-on tokens): `prompt-enhancer-frontend/references/product-ux-vocabulary.md` (`65/65` product/UX terms), `prompt-enhancer-backend/references/systems-correctness-vocabulary.md` (`19/19` distributed correctness terms), and `3d-web-experience/references/realtime-graphics-vocabulary.md` (`32/32` WebGL/WebGPU graphics terms).
- Added `tools/verify-modes.mjs`, a repeatable empirical verification gate for both Harness Mode and Designer Mode across AGY, Claude Code, and Codex (covering source checks, 16-fixture slop and false-positive recall, Windows space-path hooks, `harness.mjs` v2 lifecycle, `start.mjs` safety, strict mode isolation, and optional `--with-browser` checks), wired into `.github/workflows/ci.yml` and maintenance docs.

### Changed
- Added surgical `frequency-gated motion`, `interruptible animation`, and `transform-origin` spatial continuity rules to `.agents/rules/MOTION.md`, and added an explicit `vacuously true` test/assertion ban plus `liveness`, `idempotency`, and `determinism` checks to `.agents/agents/skeptic.md` and `.agents/agents/tdd-guide.md`.

## [2.3.0] - 2026-12-03

### Added
- Idle-timed persistent warm Chromium daemon (`.agents/skills/playwright-skill/lib/daemon.js`) with 5-slot pooled contexts, token-authenticated localhost JSON-RPC, shared `chrome-headless-shell` CDP endpoint (`--daemon start|stop|status|cdp`), multi-step `--batch` runner, and direct CDP `Accessibility.getFullAXTree` (`--ax`) compact `@eN` snapshots.
- Shared incremental hash/stat cache (`tools/hash-cache.mjs` backed by git-ignored `.cache/repo-hash-cache.json`, bypassable via `SKILLS_NO_CACHE=1`) and single-pass unified repo validator (`tools/check-all.mjs`).

### Changed
- Upgraded `playwright-skill` (`run.js`, `lib/helpers.js`, `SKILL.md`) to eliminate double-Node spawning, replace dual-Chrome `--a11y` spawning with single-pass in-page WCAG/axe auditing, fix `--session` URL resolution order before port scans, parallelize TCP `--detect-url`, fan out 5-viewport (`320–1440px`) CDP `optimizeForSpeed: true` lossless PNG/JPEG captures, and support `--no-screenshots`, `--viewports`, `--format`, `--wait-until`, `--block-third-party`, `--block-media`, and `--animations-disabled`.
- Upgraded `agent-browser` (`SKILL.md`), `UI_Always.md` §7, `penetrating-and-testing.md`, `AGENTS.md` §3, `e2e-testing-patterns`, and `e2e-runner.md` with `AGENT_BROWSER_NO_VERSION_CHECK=1`, shared `--daemon cdp` single-browser handoff, `batch --bail --json`, `snapshot -i --delta`, `--state` auth reuse, worker-scoped API `storageState`, `fullyParallel: true`, `chromium-headless-shell`, `routeFromHAR`, `animations: 'disabled'`, `--only-changed`, and `blob` sharding.
- Accelerated `tools/{codex,claude}/{build,validate,export,install}.mjs`, `install.mjs`, `tools/{provenance,scan-skills,lint-skills}.mjs`, `harness.mjs` (pure-`fs` `.git` walk-up, open-stdin stall elimination, opt-in `verify run --parallel`), and `designer-craft-gate.cjs` (open-stdin stall elimination, pure-`fs` `.git` walk-up).
- Audited and empirically optimized all 11 rules and Claude/Codex rule templates (`-34.1 KB` / `-28.6%` across source + template files, `0` em-dashes, `0` tier-1 AI words): deleted stale `tools/codex/templates/rules/{frontend,UI_Always}.md` overrides to eliminate Codex Designer drift permanently, fixed `penetrating-and-testing.md` `$diffBase` and `install.md` accuracy bugs, routed all `14` unrouted Harness/Shared skills (`0/78` unrouted skills repo-wide), wired v2.3.0 `--batch`/`--ax`/`verify run --parallel`/`ab prepare|resolve`/`flywheel record` flags, and compressed `.agents/rules/swarm.md` (`-29.3%`) and Claude/Codex `install.md` (`-45.4%`/`-46.6%`).

## [2.2.1] - 2026-12-02

### Changed
- Surgically synced 12 upstream skills while preserving all local hook contracts, tuned frontmatter descriptions, and custom blend patches:
  - `impeccable` (`pbakaus/impeccable` -> `b5394650`, CLI `4.13.0`, engine `0.1.34`, Windows backslash fix `#1462`, `impeccable shot`, motion reviewer) preserving `design-taste-frontend` palette routing.
  - `avoid-ai-writing` (`conorbronsdon/avoid-ai-writing` -> `d2c789e2`, `v3.41.0`, expanded detector patterns + ReDoS fix, excluding `corpus/` bloat) verified at `0` false positives under `--threshold 6`.
  - `agent-browser` (`vercel-labs/agent-browser` -> `1db5fe0e`, `v0.45.0`, Firefox WebDriver BiDi, WebMCP, BFCache refs, iframe scoping, WS origin hardening) merged from `skill-data/core/` while preserving all 16 local `references/`/`templates/` and the `playwright-skill` CDP handoff.
  - `ui-ux-pro-max`, `design`, `design-system`, and `ui-styling` (`nextlevelbuilder/ui-ux-pro-max-skill` -> `a242a3ed`, `preview.py`, DTCG/CSS token export, PySide6/Qt stack, Windows UTF-8 script fixes, WCAG contrast & validator fixes) preserving `.agents/skills/` paths, `design/references/social-photos-design.md`, and excluding `canvas-fonts/*.ttf`.
  - `typescript-expert`, `python-testing-patterns`, `database-design`, and `lint-and-validate` (`sickn33/antigravity-awesome-skills` -> `03be34ae`), plus `modern-web-guidance` (`GoogleChrome/modern-web-guidance` `v1.0.3` -> `9eb7c288`, preserving `## Scope Guardrail` and backfilling the missing commit pin for both `modern-web-guidance` and `chrome-extensions`).

## [2.2.0] - 2026-12-01

### Added
- True **Harness Mode** vs **Designer Mode** separation across AGY, Claude Code, and Codex via [tools/modes.json](tools/modes.json) (`55` Harness / `42` Designer skills in AGY & Claude; `56` / `43` in Codex including `$swarm`; `10` Harness / `6` Designer lean agents; `10` Harness / `4` Designer Claude commands; `creative-libraries/` Designer-only).
- Three original MIT skills bringing the catalog to `78` top-level skills across `.agents/` and `.claude/` (`79` top-level / `85` discoverable manifests in `.codex/` including `$swarm`):
  - `spec-driven-delivery` (zero-dependency `clarify`/`analyze`/`converge` stages and brownfield extraction, inspired by `github/spec-kit` [MIT], avoiding Claude Code `#3185` `context: fork` stalls).
  - `web-accessibility` (WCAG 2.2 AA/AAA, ARIA, keyboard/focus, contrast, touch targets, native SwiftUI/Compose parity, and ADR-ACC template).
  - `performance-profiling` (Core Web Vitals budgets, CPU/bundle profiling, DB/network query optimization, and heap leak triage).
- Three distilled reference guides replacing retired specialist agents: `code-review-checklist/references/stack-reviews.md`, `code-review-checklist/references/silent-failures.md`, and `systematic-debugging/references/build-troubleshooting.md`.
- Zero-dependency `google-research/harness2` (Apache-2.0, arXiv:2610.14224) patterns: `--cue` situational triggers on `harness.mjs flywheel record` (scoring `+45` against git status/diff tokens in `memory brief`), `EVIDENCE_BOUNDARY` + unmodified-baseline A/B framing in `skeptic` and `agent-evaluator`, and an `8 KB` (`8,192`-byte) policy cap in `tools/codex/validate.mjs` and `tools/claude/validate.mjs`.
- Bidirectional `/learn` skill (`learn`, `original`, MIT) in Harness Mode (AGY `/learn`, Claude `/learn`, Codex `$learn`), capturing `regression` anti-patterns and `exemplar` playbooks with ACE `helpful`/`harmful` counters.
- Non-CLI parallel swarm support across Claude Code (`/swarm` command in `.claude/commands/swarm.md`, `.claude/rules/swarm.md`, `SubagentStop` hook `.claude/scripts/swarm-subagent-guard.cjs`, and Advisor-First Sonnet/Haiku + Opus advisor routing) and OpenAI Codex (`$swarm` skill in `.codex/skills/swarm/` across both modes, `.codex/rules/swarm.md`, `.codex/agents/*.toml` manifests, `.codex/config.toml` Multi-Agent V2 merge, and GPT-6.2 Astra/Sol 4-rung routing).
- `modern-web-guidance`, `chrome-extensions`, and `unslop` (`heydamir/unslop`, CC-BY-4.0 — 9-pass UI redlining, live URL snapshots, RTL rules) skills.
- Cross-platform `.agents/scripts/agy-hook-runner.cjs` and Harness-only `SessionStart` Active Memory Brief (`harness.mjs memory brief --max-bytes 600`) across AGY and Claude Code.
- Worktree-scoped active contracts (`.harness/worktree-tasks/<hash>.json`), `diff_sha256` freshness check in `verify status-check`, programmatic `consecutive_failures` Strike-2/3 counters (`[STRIKE 2]` / `[STRIKE 3]`), Skeptic JSON (`stamp-skeptic --from-json`) & Evaluator JSON (`evaluate.py --json` + `eval ingest --from-json`) ingestion, `flywheel digest --graduate` skill scaffolder (`project-<domain>/SKILL.md` + bullet pruning), `flywheel test` replay, `flywheel prune` (Jaccard dedup + decay), and orchestration telemetry (`telemetry record` / `telemetry summary` in `.harness/evals/orchestration-metrics.jsonl`).
- 15-category, 103-pattern `interaction-catalog.md` under `.agents/resources/creative-libraries/`, synced to `.codex/resources/` and `.claude/resources/` in Designer Mode.
- `tools/claude/templates/rules/install.md` rule template and mode-filtered `.claude/resources/` export in `tools/claude/export.mjs`.

### Changed
- Consolidated subagents from `32` -> `10` lean skills-first roles (`explorer`, `architect`, `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner`, plus Harness-only `security-auditor`, `skeptic`, `tdd-guide`, `penetration-tester`) and deleted the `23` retired agent files from `.agents/agents/`, `.claude/agents/`, and `.codex/agents/`.
- Compiled dual-mode `AGENTS.md` and `CLAUDE.md` templates under `8 KB` (`<= 8,192` bytes) via `<!-- mode-harness-start/end -->` and `<!-- mode-designer-start/end -->` blocks in root `AGENTS.md`.
- Purified lifecycle hooks per mode across all three editions:
  - **HARNESS MODE**: removed Impeccable, `design-taste-frontend`, and `avoid-ai-writing` from `hooks.example.json` (leaving pure `harness.mjs` + swarm guard hooks and `.git/hooks/pre-commit`).
  - **DESIGNER MODE**: removed `SessionStart`, `PreToolUse`, `harness.mjs`, and `.git/hooks/pre-commit` from `hooks.impeccable.example.json` (leaving `impeccable`, `design-taste-frontend`, `avoid-ai-writing`, and swarm guard hooks).
- Rewrote `.agents/hooks.example.json` and `.agents/hooks.impeccable.example.json` to AGY's native `hooks.md` schema (top-level named hook map, `edit_file|write_file` matchers, flat `SessionStart`/`Stop` arrays, zero `commandWindows`).
- Unified Gemini pool routing in `.agents/rules/swarm.md` (Carbon High / Neon XHigh coordinator lock, plus user-chosen Hydrogen XHigh coordinator mode capping all workers strictly to Hydrogen High only; 4-rung worker pinning, zero Argon) and wired conditional orchestration telemetry into `swarm-stop-guard.cjs`.
- Refactored `.agents/rules/frontend.md` with `design-taste-frontend` as primary visual, typography, and palette director and `impeccable` for layout and craft-floor audits, paired with `MOTION.md` and `interaction-catalog.md`.
- Migrated Claude hook templates to the native Claude Code hook schema (removed `commandWindows`).
- Migrated Claude Code subagents and `/swarm` to Pure Advisor-First routing (`sonnet` for Rungs 1–3 and `haiku` for `explorer` in frontmatter defaults, omitted `model:` in `.claude/commands/swarm.md` to protect prompt caching, user-global `advisorModel: "opus"` pairing, Strike-2 `Agent(model: "opus")` escalation, and non-destructive `"outputStyle": "Concise"` default in installed `.claude/settings.json`).

### Fixed
- Hardened DESIGNER MODE empirically across AGY, Claude Code, and Codex: refactored `.agents/rules/MOTION.md` into a 3-Track Motion Authority Router (Track A `design-taste-frontend/references/motion.md`, Track B custom React 19 `motion/react` / GSAP / Lenis, Track C `Operate`/`Read` tactile-only) with a surgical `prefers-reduced-motion: reduce` stylesheet preserving Track A `[data-m-loop]` `--m-still` frame freezes; added a 5-row Conflict Tie-Breaker Table and routed all 23/23 `designerOnly` skills in `.agents/rules/frontend.md`; fixed Designer §5 stage order in `AGENTS.md`; added `--no-gate`, `--arm-gate`, and JS-framework auto-skip to `.agents/skills/design-taste-frontend/scripts/start.mjs`; created zero-dependency `.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs` (11 deterministic UI/motion/a11y/CSS/copy slop checks); fixed Windows space-path `cmd.exe` quoting and AGY `write_file`/`edit_file` schema normalization in `.agents/scripts/agy-hook-runner.cjs`; and replaced POSIX `[ ! -f ... ]` / inline `node -e` hooks with cross-platform `.claude/scripts/designer-hook.cjs` and `.codex/scripts/designer-hook.cjs`.
- Hardened HARNESS MODE across `harness.mjs` and Claude Code hooks with 7 runtime/security fixes (case-insensitive protected globs and Windows path matching, Claude `NotebookEdit` `notebook_path` tracking, worktree-to-main escape blocking with post-`APPROVE` merge tamper checks and task-pointer cleanup, `files_sha256` fallback after `git add`, idempotent `checkpoint` deduplication, non-destructive `install-git-hook` chaining, and `telemetry` `blocked` outcomes plus unhealthy-rule diagnostics) and 5 `harness2` upgrades (evidence-gated `flywheel promote` with a hard 24 KB invariant cap and instant harmful auto-demotion, cold-context sanitizer with `EVIDENCE_BOUNDARY` tripwires and `diff_sha256` stamp binding, anonymous baseline-inclusive `ab prepare|resolve` selection, precision-gated cue retrieval with untracked file indexing in `memory brief`, and `surface check` plus cross-platform `.claude/scripts/harness-hook.cjs`).
- Added bidirectional cross-mode and retired-agent leak validation across policies, rules, `swarm.designer.md`, hooks, and `--target` installs in `tools/codex/validate.mjs` and `tools/claude/validate.mjs`, replacing legacy `security.designer.md` with `swarm.designer.md` in Designer exports.
- Eliminated AGY `/swarm` monitor quota spam: pinned optional `monitor` (`swarm_monitor`) strictly to `gemini-4-hydrogen-medium`, updated `.agents/scripts/swarm-stop-guard.cjs` to require `monitor` only on `swarm_wait{mentions_only: true}` peer-to-peer handoffs (not Turn-1 spawns or `mentions_only: false` waves), and added anti-spam monitor brief overrides (`since: <wave_start_seq>`, `*/6 * * * *`, `MaxIterations: 12`, and `kill` on final teardown).
- Fixed `tools/codex/export.mjs` and `tools/claude/export.mjs` profile filtering to intersect cleanly with mode-allowed skills and eliminate edition path leaks.
- Excluded `evals/` directories and `*.test.*` files from AGY installs in `install.mjs`.

## [2.1.0] - 2026-11-14

### Added
- `untangle-codebase` (`caldoai/skills`, MIT) for structural codebase untangling and refactoring, plus dedicated `.agents/skills/untangle-codebase/LICENSE`.
- `agent-browser` (`vercel-labs/agent-browser`, Apache-2.0) for token-efficient `@eN` accessibility-tree browser automation, paired with upgraded `playwright-skill` (`--audit`, `--detect-url`, `helpers.auditLayout()`, and `helpers.agentBrowser()`).
- Extracted `anti-ai-slop` (`original`, MIT) into a standalone skill consolidating all visual, structural, palette, typography, motion, copywriting, and automated gate standards.
- Unified root installer (`install.mjs`) with sequential two-question flow (Edition: `AGY` / `CODEX` / `CLAUDE` + Hook Mode: `HARNESS MODE` vs `DESIGNER MODE`, plus `--no-hooks`), mode-specific `AGENTS.designer.md` / `CLAUDE.designer.md`, and `hooks.impeccable.example.json`.
- AGY-only `/swarm` orchestration and model routing rule (`.agents/rules/swarm.md`), excluded from `.codex/` and `.claude/` bundles.

### Changed
- Curated the skill catalog from 117 to 71 top-level skills (77 discoverable manifests), preserving SEO skills, `mcp-builder`, `git-pushing`, `archify`, and `untangle-codebase`.
- Integrated `archify` and `untangle-codebase` across workspace rules, subagents, `AGENTS.md`, and installer profiles, and updated `awesome-design-md` references to `84+` brand design systems.
- Centralized the Frontend Skill Dispatch Matrix, Design Synthesis & Design Read contract, and Standard Layout Archetypes (`Archetype A` / `Archetype B`) in `frontend.md` (and `tools/codex/templates/rules/frontend.md`), deduplicating rules (`-82` lines across rules) and reconciling `penetrating-and-testing.md` with the 8 interactive states + `Empty`/`403` + `agent-browser` workflow.
- Pruned empty bundle subdirectories in `tools/codex/build.mjs` and `tools/claude/build.mjs` (`0` empty dirs in `.codex/skills/` and `.claude/skills/`).

### Fixed
- Updated `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `.codex/README.md`, and `README.MD` (including `## ⚖️ License & Provenance`, `.gitignore` rules, and unified install instructions).
- Replaced dead `brand` and `imagegen-frontend-mobile` cross-references inside `design` and `imagegen-frontend-web`.

## [2.0.0] - 2026-11-06

### Fixed
- Claude Code installer failed on a fresh clone: generic `dist/` and `build/` ignore rules dropped 77 `.claude` and 76 `.agents` bundle files. Rules are now anchored (`/dist/`, `/build/`) and all 153 files are committed.
- `.agents/skills/avoid-ai-writing` was an empty submodule gitlink; its 584 files are now vendored directly.
- `tools/claude` now declares its `"yaml": "2.9.0"` dependency in `tools/claude/package.json`.
- `playwright-skill` no longer runs `npm install` at runtime; it exits with explicit setup instructions instead.
- Removed a stray `.codex/hooks.json` that pointed at `.agents/` paths.
- Fixed circular `snapshotSource()` hash drift when running `tools/readme-sync.mjs --write`.
- Circuit Breaker rule in `AGENTS.md` and `CLAUDE.md` now instructs agents to stop and ask before reverting, and never discard uncommitted work.

### Added
- Root `LICENSE` (MIT, original material only), `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `CONTRIBUTING.md`, and `docs/EVALUATION.md`.
- `provenance.json`: upstream source, license, modification status, and SHA-256 content hash for all 118 top-level skills (`tools/provenance.mjs`, `unknownSource: 0`).
- CI workflow (`.github/workflows/ci.yml`) with 40-char SHA-pinned actions, validators, provenance check, skill scanner, skill linter, README sync check, conventional commit check, `gitleaks` (`.gitleaks.toml`), 6-profile Ubuntu + Windows install matrix, and rebuild-and-diff drift gate.
- Weekly/manual upstream drift workflow (`.github/workflows/upstream-drift.yml`).
- `tools/scan-skills.mjs` (remote-execution pattern scanner) and `tools/lint-skills.mjs` (description length, trigger wording, and `<=500`-line `SKILL.md` enforcement with `0` baseline exceptions).
- `tools/readme-sync.mjs`: README counts, profile table, and 30-agent table are generated deterministically.
- Repository-wide `.gitattributes` (`* text=auto eol=lf`).

### Changed
- Hooks are opt-in across all editions: `.agents/hooks.json` renamed to `.agents/hooks.example.json`.
- All 118 top-level skill descriptions rewritten to 80–300 chars with explicit trigger wording (`noTrigger: 0`) and scope boundaries across overlapping clusters; total description budget reduced from `27,250` to `18,788` chars in `.agents` (`<20,000` in all three editions).
- All 18 skills previously exceeding 500 lines split verbatim into `<445`-line `SKILL.md` entry points plus linked `references/*.md` files (`tooLong: 0`).
- Generated bundles (`.codex/` and `.claude/`) exclude `evals/` directories and `*.test.js` files. Codex exports `resources/` subdirectories only when referenced by selected skills or on `--profile all` (reducing `minimal` install size from 27 MB to 0.7 MB).

### Removed
- Committed 20 MB `impeccable.exe` binaries (all 3 copies removed and `**/impeccable/scripts/bin/` gitignored).
