# skills-v2 Evaluation & Audit Remediation Benchmark

Reproducible before-and-after metrics across remediation phases for `janusinss/skills-v2` through **v2.3.0**.

---

## 1. Target Metrics (Before vs. After)

| Metric | Baseline (Pre-Remediation) | Target | `v2.0.0` | Current (`v2.3.0`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Fresh-clone installs (`2 automated editions x 6 profiles` + modes) | Claude: `0 / 6` (failed on missing GSAP `dist/`); Codex: `minimal` only | `12 / 12` in CI (+ AGY target-copy + `designer` mode) | `12 / 12` verified on Ubuntu + Windows in CI | `12 / 12` in CI + `harness` & `designer` modes (`codex`, `claude`, `agy` target-copy) | **PASS** |
| Skills with recorded provenance (`provenance.json`) | `24 / 118` (`103` unknown) | `100%` (`0` unknown, `0` orphans) | `118 / 118` (`0` unknown) | `81 / 81` top-level (`87` discoverable; Codex `82` / `88` with `+$swarm`; `0` unknown; `0 / 81` orphans) | **PASS** |
| Root `LICENSE` + `THIRD_PARTY_NOTICES.md` | Missing | Present & scoped | `LICENSE` (MIT) + `THIRD_PARTY_NOTICES.md` | `LICENSE` (MIT) + `THIRD_PARTY_NOTICES.md` (`81` skills, 22 linked GitHub sources) | **PASS** |
| Tracked binaries (`impeccable.exe`) | `3` copies (~59 MB total) | `0` | `0` (`**/impeccable/scripts/bin/` gitignored) | `0` (`**/impeccable/scripts/bin/` gitignored) | **PASS** |
| CI status & speed on `main` | No CI workflows | Green multi-OS CI + unified `check-all.mjs` | Green (`verify` x4, `commits`, `secrets`, `drift`) | Dedicated `source-checks` (`SKILLS_NO_CACHE=1 node tools/check-all.mjs` + `engine-smoke`) + multi-OS `verify` (`harness` + `designer` + AGY) | **PASS** |
| Unified validator runtime (`node tools/check-all.mjs`) | 6 separate serial processes (~19.5 s cold) | Single-pass cached runner | 6 separate commands | `~500 ms` warm cache / `~11 s` cold (`SKILLS_NO_CACHE=1`), `0` errors across 6 checks | **PASS** |
| Lean subagent roster | 32 overlapping agent definitions | `<= 10` skills-first agents | 32 agents | `10` Harness / `6` Designer lean agents (`10`/`6` Codex TOMLs + Claude/AGY `.md`) | **PASS** |
| Cross-edition hook coverage | `.agents/hooks.json` active by default; broken Codex hooks | Mode-isolated cross-platform hooks | Opt-in example templates | `12 / 12` Harness hooks + `20 / 20` Designer hooks (`harness-hook.cjs`, `designer-hook.cjs`, `designer-craft-gate.cjs`, `agy-hook-runner.cjs`) | **PASS** |
| Descriptions with explicit trigger language | `29 / 118` | `100%` (`noTrigger: 0`) | `118 / 118` (`noTrigger: 0`) | `81 / 81` (`noTrigger: 0`) | **PASS** |
| Skills over 500 lines (`SKILL.md`) | `18 / 118` (up to 1,401 lines) | `0` | `0 / 118` (`tooLong: 0`; 18 split into `references/`) | `0 / 81` (`tooLong: 0`) | **PASS** |
| Warm Playwright daemon (`v2.3.0` Turbo) | Cold Chromium launch per check (~3-5 s each) | Single warm CDP daemon + fast flags | Cold per-script launch | Warm `--daemon` CDP reuse (`~0.3-0.8 s` per check), `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax` | **PASS** |

---

## 2. Historical `v2.0.0` Remediation Baseline by Finding (`F-01` to `F-23`)

> [!NOTE]
> The table below preserves the historical `v2.0.0` audit remediation log (`118`-skill baseline) for traceability. See [CHANGELOG.md](../CHANGELOG.md) for `v2.1.0` through `v2.3.0` changes.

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

## 3. Reproducible Verification Commands

Run from a fresh clone of `https://github.com/janusinss/skills-v2.git`:

```bash
npm --prefix tools/codex ci --ignore-scripts --no-audit --no-fund
node tools/check-all.mjs                    # unified 6-check runner (~500 ms warm cache)
SKILLS_NO_CACHE=1 node tools/check-all.mjs  # cold uncached run (matches CI)
```
