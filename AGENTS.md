# AGENTS.md

<!-- edition-subtitle-start -->
Operating rules and routing for Antigravity (AGY / Gemini).
<!-- edition-subtitle-end -->

## 1. Rules
- **Action First**: Tool/path/diff Line 1; no intros/recaps/hedges. <=5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Batching**: Batch independent reads, searches, and checks in 1 parallel tool turn; use outlines + bounded line ranges over full files<!-- edition-agy-only-start --> via `read_slices`<!-- edition-agy-only-end -->.
<!-- why: Verbose plans inflate Turn-0 context and dilute instruction adherence | repro: node tools/verify-modes.mjs | expires: never -->
<!-- mode-harness-start -->
- **Risk Gate**: **Fast** (1 file, `<20` lines, low risk): `PostToolUse`/`Stop` CPU hooks, 0 subagents. **Full 6-Stage** (`>=3` modules, auth/sec/DB migration, Strike-1 fail): contract->receipt->cold `skeptic`.
- **State/Breaker**: Read [learned-invariants.md](.agents/rules/learned-invariants.md)+`.harness/PROGRESS.md` on Full Path; `/learn`+`checkpoint`. Strike 2->`brain` (`architect`). Strike 3->STOP, ask before revert, give **Invalid Assumption**+**Diagnostic Check**.
<!-- why: Running 6-stage ceremony on trivial 1-file edits wastes tokens and latency | repro: node .agents/skills/continuous-agent-loop/scripts/harness.mjs verify status-check | expires: never -->
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Risk Gate**: **Fast** (1 file, `<20` lines): craft hooks, 0 subagents. **Full 4-Stage** (new page/redesign/motion/3D/brand): `DESIGN.md`->Lab->32-check->5-viewport.
- **Strike Breaker**: Strike 2 (visual/a11y)->`brain` (`architect`). Strike 3->STOP, ask before revert, give **Invalid Assumption**+**Diagnostic Check**.
<!-- why: Running full Variant Lab and 5-viewport audits on trivial 1-file tweaks wastes tokens and latency | repro: node tools/verify-modes.mjs | expires: never -->
<!-- mode-designer-end -->

## 2. Routing
<!-- mode-harness-start -->
- **Plan**: [spec](.agents/skills/spec-driven-delivery/SKILL.md) · [plan](.agents/skills/concise-planning/SKILL.md) · [research](.agents/skills/deep-research/SKILL.md)
- **Domain**: [backend](.agents/rules/backend.md) · [security](.agents/rules/security.md) · [pentest](.agents/skills/penetrating-and-testing/SKILL.md) · [invariants](.agents/rules/learned-invariants.md) · [learn](.agents/skills/learn/SKILL.md) · [swarm](.agents/rules/swarm.md)
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Start**: [brandnew](.agents/skills/starting-brandnew/SKILL.md) · [existing](.agents/skills/starting-existing/SKILL.md) · [unslop](.agents/skills/unslop/SKILL.md) · [spec](.agents/skills/spec-driven-delivery/SKILL.md) · [pe-ui](.agents/skills/prompt-enhancer-frontend/SKILL.md)
- **UI**: [frontend](.agents/rules/frontend.md) · [UI](.agents/rules/UI_Always.md) · [MOTION](.agents/rules/MOTION.md) · [taste](.agents/skills/design-taste-frontend/SKILL.md) · [extract](.agents/skills/extract-taste/SKILL.md) · [refs](.agents/skills/find-references/SKILL.md) · [responsive](.agents/skills/responsive-strategy/SKILL.md) · [brand](.agents/skills/brandkit/SKILL.md) · [impeccable](.agents/skills/impeccable/SKILL.md)
- **Media**: [imggen](.agents/skills/imagegen-frontend-web/SKILL.md) · [img2code](.agents/skills/image-to-code/SKILL.md) · [motionsites](.agents/skills/motionsites-web-builder/SKILL.md) · [scroll](.agents/skills/scrollytelling/SKILL.md) · [3d](.agents/skills/3d-web-experience/SKILL.md) · [seo](.agents/skills/seo-audit/SKILL.md) · [slop](.agents/skills/anti-ai-slop/SKILL.md) · [copy](.agents/skills/avoid-ai-writing/SKILL.md) · [a11y](.agents/skills/web-accessibility/SKILL.md)
<!-- edition-agy-only-start -->
- **NB3**: [router](.agents/skills/nano-banana-parallax/references/engine-router-and-qa.md) · [parallax](.agents/skills/nano-banana-parallax/SKILL.md) · [assets](.agents/skills/nano-banana-assets/SKILL.md)
<!-- edition-agy-only-end -->
<!-- mode-designer-end -->

## 3. Browser<!-- edition-agy-only-start --> & MCP<!-- edition-agy-only-end -->
<!-- mode-harness-start -->
- **Warm CDP**: [pw](.agents/skills/playwright-skill/SKILL.md) (`--daemon cdp --audit --no-screenshots`) + [ab](.agents/skills/agent-browser/SKILL.md) (`--cdp`). No scratch `.js`; artifacts in `scratch/`; `e2e-runner` owns CI.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
- **Audits**: [UI_Always §7](.agents/rules/UI_Always.md#7-browser-verification-policy) (`320/375/768/1280/1440px`) via [pw](.agents/skills/playwright-skill/SKILL.md)+[ab](.agents/skills/agent-browser/SKILL.md). No scratch `.js`; `scratch/` shots; `e2e-runner` CI.
<!-- mode-designer-end -->
<!-- edition-agy-only-start -->
- **MCP**: `agy-dart` (`batch_search`, `outline`, bounded `read_slices` line ranges, `run_checks` fail-fast, `ctx_execute`).
<!-- why: Cuts 26% single-tool turn chains and 27-34% duplicate read_file calls | repro: agy-dart MCP tool check | expires: never -->
<!-- edition-agy-only-end -->

## 4. `/swarm` & Model Routing
<!-- edition-routing-start -->
- **Scope Lock**: In `/swarm`, spawn via `swarm{action:"add"}` + refs (`scratch/`/`.harness/context/`+`#seq`); no `invoke_subagent`/`Orchestrator`. Outside, `invoke_subagent{Model:"inherit"}` only. See [swarm.md](.agents/rules/swarm.md).
<!-- why: Top-level invoke_subagent or Orchestrator spawns inside /swarm break KV prompt caching and bypass swarm-stop-guard.cjs | repro: node .agents/scripts/swarm-stop-guard.cjs | expires: never -->

<!-- mode-harness-start -->
| Tier | Default->Esc | Agents |
|---|---|---|
| `reflex` | `gemini-helium-medium` | `explorer` |
| `builder` | `gemini-helium-high`->`gemini-helium-xhigh` (Strike-2/complex) / `gemini-4-neon-high` (auth/sec) | `tdd-guide`, `build-resolver`, `e2e-runner`, `penetration-tester` |
| `brain` | `gemini-4-neon-high`->`gemini-4-neon-xhigh` (arch/sec/Strike-2) | `architect`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator` |
<!-- mode-harness-end -->
<!-- mode-designer-start -->
| Tier | Default->Esc | Agents |
|---|---|---|
| `reflex` | `gemini-helium-medium` | `explorer` |
| `builder` | `gemini-helium-high`->`gemini-helium-xhigh` (3D/motion/multi/Strike-2) | `build-resolver`, `e2e-runner` |
| `brain` | `gemini-4-neon-high`->`gemini-4-neon-xhigh` (arch/Strike-2) | `architect`, `code-reviewer`, `agent-evaluator` |
<!-- mode-designer-end -->
<!-- edition-routing-end -->

<!-- mode-harness-start -->
## 5. 6-Stage Harness
Via [continuous-agent-loop](.agents/skills/continuous-agent-loop/SKILL.md) (`harness.mjs`):
1. `contract init` (+ `worktree spawn`).
2. Edit/TDD (`sensor check-file`).
3. `verify run` + 16-check `harness-code-gate.cjs` (`diff_sha256`).
4. Cold `skeptic-packet` -> `skeptic` -> `stamp-skeptic`.
5. §3 E2E + [eval](.agents/skills/agent-self-evaluation/SKILL.md).
6. `/learn`, `digest`, `checkpoint`.
<!-- mode-harness-end -->
<!-- mode-designer-start -->
## 5. 4-Stage Creative Loop
1. **Direction**: Track A/B/C, `DESIGN.md` (`taste`/`extract`/`be-delusional`).
2. **Build**: See refs first; draw SVG/Canvas/3D if no image tool; lab if undecided; a11y<!-- edition-agy-only-start -->+NB3<!-- edition-agy-only-end -->.
3. **Craft**: 32-check `designer-craft-gate.cjs`, `impeccable`, `avoid-ai-writing`, `seo-audit`.
4. **QA & Eval**: §3 5-viewport+`agent-evaluator` ([eval](.agents/skills/agent-self-evaluation/SKILL.md)).
<!-- mode-designer-end -->

<!-- source-repository-only -->

Source-only (stripped on install). Use `.agents/` (AGY), `.codex/` (Codex), or `.claude/` (Claude Code).
For `"INSTALL THIS SKILLS REPO HERE"`, read [MAINTAINER.md](MAINTAINER.md) and [INSTALL.md](INSTALL.md).
Maintainer edition builds and verification gates live in [MAINTAINER.md](MAINTAINER.md).
