# skills-v2 Evaluation & Audit Remediation Benchmark

Reproducible before-and-after metrics across remediation phases for `janusinss/skills-v2` through **v2.4.0**.

---

## 1. Target Metrics (Before vs. After)

| Metric | Baseline (Pre-Remediation) | Target | `v2.0.0` | Current (`v2.4.0`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Fresh-clone installs (`2 automated editions x 6 profiles` + modes) | Claude: `0 / 6` (failed on missing GSAP `dist/`); Codex: `minimal` only | `12 / 12` in CI (+ AGY target-copy + `designer` mode) | `12 / 12` verified on Ubuntu + Windows in CI | `12 / 12` in CI + `harness` & `designer` modes (`codex`, `claude`, `agy` target-copy) | **PASS** |
| Skills with recorded provenance (`provenance.json`) | `24 / 118` (`103` unknown) | `100%` (`0` unknown, `0` orphans) | `118 / 118` (`0` unknown) | `81 / 81` top-level (`87` discoverable; Codex `82` / `88` with `+$swarm`; `0` unknown; `0 / 81` orphans) | **PASS** |
| Root `LICENSE` + `THIRD_PARTY_NOTICES.md` | Missing | Present & scoped | `LICENSE` (MIT) + `THIRD_PARTY_NOTICES.md` | `LICENSE` (MIT) + `THIRD_PARTY_NOTICES.md` (`81` skills, 22 linked GitHub sources) | **PASS** |
| Tracked binaries (`impeccable.exe`) | `3` copies (~59 MB total) | `0` | `0` (`**/impeccable/scripts/bin/` gitignored) | `0` (`**/impeccable/scripts/bin/` gitignored) | **PASS** |
| CI status & speed on `main` | No CI workflows | Green multi-OS CI + unified `check-all.mjs` | Green (`verify` x4, `commits`, `secrets`, `drift`) | Dedicated `source-checks` (`SKILLS_NO_CACHE=1 node tools/check-all.mjs` + `engine-smoke`) + multi-OS `verify` (`harness` + `designer` + AGY) | **PASS** |
| Unified validator runtime (`node tools/check-all.mjs`) | 6 separate serial processes (~19.5 s cold) | Single-pass cached runner | 6 separate commands | `~500 ms` warm cache / `~11 s` cold (`SKILLS_NO_CACHE=1`), `0` errors across 6 checks | **PASS** |
| Lean subagent roster | 32 overlapping agent definitions | `<= 10` skills-first agents | 32 agents | `10` Harness / `6` Designer lean agents (`10`/`6` Codex TOMLs + Claude/AGY `.md`) | **PASS** |
| Cross-edition hook coverage | `.agents/hooks.json` active by default; broken Codex hooks | Mode-isolated cross-platform hooks | Opt-in example templates | Harness (`harness-hook.cjs`, `harness-code-gate.cjs`, `agy-hook-runner.cjs`) + Designer (`designer-hook.cjs`, `designer-craft-gate.cjs`, `agy-hook-runner.cjs`) | **PASS** |
| Descriptions with explicit trigger language | `29 / 118` | `100%` (`noTrigger: 0`) | `118 / 118` (`noTrigger: 0`) | `81 / 81` (`noTrigger: 0`) | **PASS** |
| Skills over 500 lines (`SKILL.md`) | `18 / 118` (up to 1,401 lines) | `0` | `0 / 118` (`tooLong: 0`; 18 split into `references/`) | `0 / 81` (`tooLong: 0`) | **PASS** |
| Warm Playwright daemon (`v2.3.0` Turbo) | Cold Chromium launch per check (~3-5 s each) | Single warm CDP daemon + fast flags | Cold per-script launch | Warm `--daemon` CDP reuse (`~0.3-0.8 s` per check), `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax` | **PASS** |
| Executable deterministic gates (`v2.4.0`) | Prose-only checklists (0 Harness code checks; 11 Designer checks) | Zero-FP static gates wired into hooks | None | `harness-code-gate.cjs`: `13` checks (`13/13` recall, `0/451` FP); `designer-craft-gate.cjs`: `24` checks (`24/24` recall, `0/8` FP) | **PASS** |
| Always-on context budget (`v2.4.0` prune) | `161,876 B` across root, rules, agents, and `anti-ai-slop` | Remove dead/restated prose; keep high-signal rules | Unpruned | `125,603 B` (`-36,273 B` / `-22.4%`, `0 / 81` orphans) | **PASS** |

---

## 2. `v2.4.0` Empirical Context Audit, Executable Enforcement & Blinded A/B/C Ablation

### 2.1 Step 1 Context Inventory (Pre-Prune Baseline)

| Mode | Compiled Root | Shipped Rules | Agents | Skills Payload | Extra Resources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Harness Mode** | `7.4 KB` | `5` rules (`32.4 KB`) | `10` agents (`68.4 KB`, incl. `9,920 B` of 10x copy-pasted Prompt Defense boilerplate) | `58` skills (`2,155.9 KB` total; `500.8 KB` `SKILL.md`) | None |
| **Designer Mode** | `7.0 KB` | `6` shipped (`41.2 KB`; `5` designer-only `33.8 KB`) | `6` agents (`43.6 KB`) | `45` skills (`6,361.0 KB` total; `515.5 KB` `SKILL.md`) | `interaction-catalog.md` (`25.1 KB`) |

### 2.2 Step 2 & Step 4 Executable Enforcement Gates

| Gate Script | Mode & Hook Wiring | Checks | Recall | Clean / Repo FP | Latency |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.agents/skills/continuous-agent-loop/scripts/harness-code-gate.cjs` | Harness Mode only (`PostToolUse` + `Stop` across AGY, Claude, Codex) | `13` (new) | `13/13` + `5/5` sub-variants | `0/8` clean; `0/451` across `.agents/` | `11.6 ms` in-process / `54.7 ms` CLI |
| `.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs` | Designer Mode (`PostToolUse` + `Stop` across AGY, Claude, Codex) | `24` (`11 -> 24`) | `24/24` + `9/9` sub-variants | `0/8` clean | `22.0 ms` in-process / `57.3 ms` CLI |

Recurring ablation failures converted directly into executable checks:

- **Harness (`harness-code-gate.cjs`)**: `missing-security-headers` (`3/3` C), `unsafe-req-destroy-on-data` (`5/9`), `unsafe-ssrf-fetch-or-date-rollover` (`7/9`).
- **Designer (`designer-craft-gate.cjs`)**: `scroll-reveal-opacity-trap` (`9/9`), `unguarded-smooth-scroll` (`3/9`), `example-email-or-svg-stretch` (`3/9`), `missing-tabular-nums-readout` (`2/3` C), plus tightened `nuclear-reduced-motion` (`4/9`) and undersized `<a>` touch targets (`3/3` C).

### 2.3 Step 3 Blinded 18-Replicate A/B/C Ablation

**Protocol**: `2` real tasks x `3` conditions x `3` isolated clean-git replicates on `gemini-4-hydrogen-high` (`0/18` parent-repo leaks). Scoring combined `60 pts` of automated stress/Playwright probes with `40 pts` from a cold-context separate judge (`gemini-4-carbon-high`) reviewing stripped anonymous `Cand-1..9` bundles and `18` rendered screenshots (`0` key leaks across judge reads). Pre-registered prune rule: drop the larger text set unless `median(larger) >= median(smaller) + 2.0`.

#### Harness Mode: Multi-tenant Invoice Checkout & Webhook Service

| Condition | Context Size | Auto (`60 pts`) | Judge (`40 pts`) | Replicate Totals | Median | Mean | Avg Time | Avg Fresh Tokens |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A** (Full rules) | `100,738 B` | `[60, 60, 60]` (med `60`) | `[32, 35, 36]` (med `35`) | `[92, 95, 96]` | **95.0** | `94.33` | `170s` | `126,487` |
| **B** (Over-pruned) | `4,124 B` | `[60, 60, 60]` (med `60`) | `[24, 27, 25]` (med `25`) | `[84, 87, 85]` | **85.0** | `85.33` | `120s` | `103,513` |
| **C** (Minimal root) | `388 B` | `[55, 55, 55]` (med `55`) | `[29, 31, 28]` (med `29`) | `[84, 86, 83]` | **84.0** | `84.33` | `156s` | `105,006` |

- **Verdict**: `A (95.0)` beat `B (85.0)` by `+10.0` and `C (84.0)` by `+11.0`. Replicates `h-a-1 (92)` and `h-a-2 (95)` opened `0` skills (`code-review-checklist`, `top-web-vulnerabilities`, and `swarm.md` were opened `0/3`), showing that full `security.md` + `backend.md` domain judgment rules (DNS/redirect SSRF, `404` anti-enumeration, CSP/CORS, constant-time auth) drove the lift while over-pruned `B` induced checklist tunnel-vision.

#### Designer Mode: "Klangwerk" Architectural Acoustic-Panel Studio + Room Calculator

| Condition | Context Size | Auto (`60 pts`) | Judge (`40 pts`) | Replicate Totals | Median | Mean | Avg Time | Avg Fresh Tokens |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A** (Full rules) | `127,743 B` | `[60, 60, 55]` (med `60`) | `[33, 29, 30]` (med `30`) | `[93, 89, 85]` | **89.0** | `89.00` | `157s` | `134,542` |
| **B** (Pruned rules, 0 skills) | `4,185 B` | `[60, 60, 60]` (med `60`) | `[25, 32, 24]` (med `25`) | `[85, 92, 84]` | **85.0** | `87.00` | `124s` | `100,389` |
| **C** (Minimal root) | `373 B` | `[50, 50, 45]` (med `50`) | `[26, 27, 28]` (med `27`) | `[76, 77, 73]` | **76.0** | `75.33` | `127s` | `105,212` |

- **Verdict**: `B (85.0)` beat `C (76.0)` by `+9.0` and `A (89.0)` beat `B (85.0)` by `+4.0`. Low skill pull rates occurred on `starting-existing.md` (`0/3`), `starting-brandnew.md` (`1/3`), and `unslop` (`1/3`). All `3/3` A replicates were docked for copying `MOTION.md`'s `*:not([data-m-loop])` universal wipe and `.example` emails.

### 2.4 Step 4 Prune & Hardening Applied

- Removed **`-36,273 B` (`-22.4%`: `161,876 -> 125,603 B`)** of dead and restated prose across `AGENTS.md` (`-2,061 B`), `9` rules (`-7,896 B`), `10` agents (`-21,092 B` / `-30.8%`), and `anti-ai-slop/SKILL.md` (`-5,224 B` / `-44.4%`) while retaining 100% of winning high-signal domain judgment rules and `0/81` orphans.
- Fixed `MOTION.md` reduced-motion CSS by replacing the universal `*:not([data-m-loop])` wipe with component-scoped `.m-enter`/`[data-reveal]` selectors, `html { scroll-behavior: auto; }`, and JS-gated reveals.

---

## 3. Historical `v2.0.0` Remediation Baseline by Finding (`F-01` to `F-23`)

> [!NOTE]
> The table below preserves the historical `v2.0.0` audit remediation log (`118`-skill baseline) for traceability. See [CHANGELOG.md](../CHANGELOG.md) for `v2.1.0` through `v2.4.0` changes.

| ID | Severity | Finding | Resolution |
| :--- | :--- | :--- | :--- |
| **F-01** | Blocker | Unanchored `dist/` and `build/` in `.gitignore` dropped 77 `.claude` and 76 `.agents` files | Anchored `/dist/` and `/build/` in `.gitignore`; committed all 153 files |
| **F-02** | High | `tools/claude/validate.mjs --source` failed on `README.MD` snapshot circularity | Removed `README.MD` from `snapshotSource()` in `tools/codex/lib.mjs` and `tools/claude/lib.mjs` |
| **F-03** | High | No root `LICENSE` file | Added MIT `LICENSE` (original repo code) and `THIRD_PARTY_NOTICES.md` |
| **F-04** | High | No GitHub Actions CI | Added `.github/workflows/ci.yml` (SHA-pinned actions, Ubuntu + Windows, 6 profiles, drift, commits, secrets) |
| **F-05** | High | Broken `.agents/skills/avoid-ai-writing` gitlink | Removed orphan submodule gitlink and vendored all 584 files directly |
| **F-06** | High | `skills-lock.json` covered only 24 skills | Added `provenance.json` + `tools/provenance.mjs` covering all 118 top-level skills (`unknownSource: 0`) |
| **F-07** | High | 3 copies of 20 MB `impeccable.exe` tracked in git | Removed all 3 binaries (`git rm`) and ignored `**/impeccable/scripts/bin/` |
| **F-08** | Medium | `yaml` dependency missing from `tools/claude/package.json` | Declared `"yaml": "2.9.0"` in `tools/claude/package.json` |
| **F-09** | Medium | `.agents/hooks.json` active by default; broken `.codex/hooks.json` | Renamed to `.agents/hooks.example.json` and removed `.codex/hooks.json` |
| **F-10** | Medium | Catalog description budget >24,896 chars; 69 skills lacked triggers | Rewrote all 118 descriptions (`18,788` chars in `.agents`, `118/118` with trigger wording, `0` outside `80..300` chars) |
| **F-11** | Medium | Triplicated `evals/` and `*.test.js` across `.codex` and `.claude` | Excluded `evals/` and `*.test.js` from bundle builders (`isBundleExcluded`) |
| **F-12** | Medium | Overlapping skill clusters had ambiguous triggers | Added explicit scope-boundary routing (`"Use for X; for Y use Z"`) across all 5 overlapping clusters |
| **F-13** | Medium | 18 `SKILL.md` files exceeded 500 lines | Split all 18 skills verbatim into `<445`-line `SKILL.md` + linked `references/*.md` files |
| **F-14** | Medium | Circuit breaker rule implied discarding uncommitted work | Updated `AGENTS.md` and `CLAUDE.md` to `"STOP modifying code. Ask before reverting anything; never discard uncommitted work."` |
| **F-15** | Low | `minimal` profile copied 27 MB of `resources/creative-libraries` | Updated `tools/codex/export.mjs` to copy `resources/` subdirectories only when referenced or on `--profile all` |
| **F-16** | Low | Stale counts and missing 19 agents in `README.MD` | Added `tools/readme-sync.mjs` to generate counts, profile table, and subagent table from manifests |
| **F-17** | Low | `THIRD_PARTY_NOTICES.md` missing | Created `THIRD_PARTY_NOTICES.md` documenting all 18 upstream sources and vendored licenses |
| **F-18** | Low | `playwright-skill/run.js` ran `npm install` implicitly at runtime | Removed runtime `npm install`; fails fast with explicit setup instructions |
| **F-19** | Low | No `.gitattributes` line-ending policy | Added `.gitattributes` enforcing `* text=auto eol=lf` (`*.bat`/`*.cmd` as `crlf`) |
| **F-20** | Low | `tools/codex` dependency install step undocumented | Documented in `CONTRIBUTING.md` and automated in `.github/workflows/ci.yml` |
| **F-21** | Low | Missing `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md` | Added `CONTRIBUTING.md`, `CHANGELOG.md`, and `SECURITY.md` |
| **F-22** | Low | Inconsistent commit history | Added `tools/check-commits.mjs` enforcing Conventional Commits on new pushes and PRs |
| **F-23** | Low | No static scanner for remote-execution patterns in skills | Added `tools/scan-skills.mjs` + `tools/scan-allowlist.json` enforced in CI |

---

## 4. Reproducible Verification Commands

Run from a fresh clone of `https://github.com/janusinss/skills-v2.git`:

```bash
npm --prefix tools/codex ci --ignore-scripts --no-audit --no-fund
node tools/check-all.mjs                    # unified 6-check runner (~500 ms warm cache)
SKILLS_NO_CACHE=1 node tools/check-all.mjs  # cold uncached run (matches CI)
node tools/verify-modes.mjs                 # empirical Harness + Designer mode verification gate
```
