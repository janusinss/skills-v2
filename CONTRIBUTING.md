# Contributing

## Source of truth

- `.agents/` is the source tree. Edit skills, subagents and rules there.
- `.codex/` and `.claude/` are **generated** and committed so a clone can install without a build step. Never edit them by hand.
- Skills have a per-skill record in [provenance.json](provenance.json). Vendored skills keep their upstream license (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

## Setup

```bash
cd tools/codex && npm ci --ignore-scripts --no-audit --no-fund   # provides the yaml dependency used by all tools
```

## Change workflow

1. Edit under `.agents/` (or `tools/`, including cross-platform hook dispatchers under `tools/{codex,claude}/templates/scripts/{harness-hook,designer-hook}.cjs`, `designer-craft-gate.cjs`, and v2.3.0 Turbo `playwright-skill` flags `--daemon`, `--viewports 5`, `--no-screenshots`, `--format png-fast`, `--batch`, `--ax`).
2. Rebuild and regenerate:
   ```bash
   node tools/codex/build.mjs
   node tools/claude/build.mjs
   node tools/provenance.mjs --write
   node tools/readme-sync.mjs --write
   ```
3. Run the unified verification pass and post-update empirical mode gate (warm `check-all.mjs` cache ~500 ms; set `SKILLS_NO_CACHE=1` for a cold uncached run matching CI):
   ```bash
   node tools/check-all.mjs
   SKILLS_NO_CACHE=1 node tools/check-all.mjs
   node tools/verify-modes.mjs                  # empirical Harness + Designer gate (AGY, Claude, Codex)
   node tools/verify-modes.mjs --with-browser   # include live browser, motion, and UI checks
   ```
   Individual checks (`tools/codex/validate.mjs --source`, `tools/claude/validate.mjs --source`, `tools/provenance.mjs --check`, `tools/readme-sync.mjs --check`, `tools/scan-skills.mjs`, `tools/lint-skills.mjs`) remain available for targeted runs.
4. Commit the source change **and** the regenerated bundles together. CI rebuilds and fails on any difference.

## Skill rules (enforced by `tools/lint-skills.mjs`)

- `description`: 80 to 300 characters and say when to use the skill ("Use when ...").
- `SKILL.md`: 500 lines or fewer; move detail into `references/` files.
- Existing violations are listed in `tools/lint-baseline.json`. New or worse violations fail CI. After fixing a skill, refresh with `node tools/lint-skills.mjs --write-baseline`.
- No remote-execution patterns (`curl ... | bash`, `npx -y` without a version). Reviewed exceptions go in `tools/scan-allowlist.json`.

## Commit messages

Conventional commits: `type(scope)?: summary`. Types: `feat fix docs chore refactor test ci perf style build revert`. CI checks only new commits (`node tools/check-commits.mjs <base>..<head>`).

## Releases

Tag with semver (`v0.1.0`) and add a section to [CHANGELOG.md](CHANGELOG.md). Install from a tag or commit SHA rather than the default branch.

## Security

See [SECURITY.md](SECURITY.md). Do not open public issues for vulnerabilities.
