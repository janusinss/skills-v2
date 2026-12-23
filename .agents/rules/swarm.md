---
trigger: model_decision
description: AGY-only /swarm & Orchestrator routing: Neon High/XHigh or opt-in Helium XHigh coordinator lock, calibrated 5-rung Neon+Helium pinning, pointer-only board, Turn-0 diet, zero Carbon/Hydrogen.
---

# Swarm Orchestration & Model Routing (AGY Only)

Apply for `/swarm`, `Orchestrator` vs `/swarm`, and spawns/switches. Excluded via `isBundleExcluded` (`tools/claude|codex/lib.mjs`); Claude/Codex ship native `swarm.md`.

## 1. Orchestrator Triage, Coordinator Lock & Quota Pool
- **Triage**: Everyday 1-agent work -> `Orchestrator (Neon)` (`gemini-pro-orchestrator-neon`; set AGY Settings Executor = `Gemini Helium`). `1-2` file lookups -> direct reads (no worker). Hard single-surface bug -> `/boost`. Multi-angle primary-source surveys -> `deep-research` parallel tracks. Deterministic `>= 5`-doc map-reduce/scraping -> `run_workflow` (zero shared-board broadcast tax). Broad parallel edits/verifiers -> `/swarm` (never `Orchestrator` or top-level `invoke_subagent` inside `/swarm`, breaks prompt cache).
<!-- why: Orchestrator or invoke_subagent spawns inside /swarm fork outside the swarm board, breaking KV prompt cache and swarm-stop-guard.cjs visibility | repro: node .agents/scripts/swarm-stop-guard.cjs | expires: never -->
- **Inspect & Pool**: Call `swarm{action:"models", all:true}` + `swarm{action:"status"}` at start. All live Gemini models (`neon-*`, `helium-*`, `carbon-*`, `hydrogen-*`, `gemini-pro-orchestrator*`) share one `Gemini Models` (`5h` + `Weekly`) pool (`neon-*` = `$3/$15` 2x input weight; `helium-*` = `$1.50/$7.50` half input weight, 2x speed, 54% fewer repeat reads); only Claude `5.5` uses a separate pool.
- **Coordinator Lock**: Keep `gemini-4-neon-high` (default Lead) or `gemini-4-neon-xhigh` (Standard high-stakes) or user-selected `gemini-helium-xhigh` (Helium Mode -> §2 cap). Redirect any disallowed coordinator immediately via `swarm{action:"model", model:"gemini-4-neon-high"}` (omit `name` or `"coordinator"`). `gemini-helium-xhigh` is UI opt-in only.

## 2. Calibrated 5-Rung Worker Pinning, Bans & Quota Stop
Pass explicit `model:` on coordinator `swarm{action:"add"}` (same-rung worker helpers may omit `model:`). Default routine builders and Swarm implementation workers to `gemini-helium-high` (avoids `gemini-helium-xhigh` 1.6x output-token overhead); default Lead/Brain reviewers to `gemini-4-neon-high`; reserve `gemini-4-neon-xhigh` and `gemini-helium-xhigh` strictly for Strike-2 escalations and high-stakes security/architecture/complex multi-file builds.
<!-- why: Over-pinning routine workers to gemini-helium-xhigh adds ~1.6x output tokens with zero quality lift on scoped edits | repro: node tools/verify-modes.mjs | expires: when Helium pricing or output ratios change -->

**Helium Mode Override (`gemini-helium-xhigh`)**: Supersedes 5-Rung; pin coding/UI/E2E/deep-recon workers to `gemini-helium-high` and read-only/research/scraping/`monitor` workers to `gemini-helium-medium` (never inherit `gemini-helium-xhigh` onto workers or escalate to Neon). Keep planning, Strike-2 re-architecture, and final verification on the coordinator.

**Standard 5-Rung Pinning**:
- **Rung 1 (`brain` Architects)**: `architect`, Strike-2 re-architecture -> default `gemini-4-neon-high`; escalate to `gemini-4-neon-xhigh` for high-stakes architecture or Strike-2 escalations.
- **Rung 2 (High-Risk `builder` + `brain` Review & Security)**:
  - High-Risk `builder`: `tdd-guide`, `penetration-tester`, core state/auth/crypto/concurrency logic.
  - `brain` Review & Security: `code-reviewer`, `agent-evaluator`, `skeptic`, `security-auditor`.
  - Default `gemini-4-neon-high`; escalate to `gemini-4-neon-xhigh` for auth/crypto/exploit surfaces, `security-auditor`, high-stakes `skeptic`, or Strike-2 failures.
- **Rung 3 (Complex `builder` & Strike-2 Escalation)**: Complex multi-file refactors, complex 3D/motion/multi-section UI builds, stubborn E2E auth/flake debugging, or Strike-2 implementation escalations -> `gemini-helium-xhigh`.
- **Rung 4 (Default `builder`, Swarm Workers & Standard E2E)**: Routine feature/UI/component/docs/config edits, `build-resolver`, `e2e-runner` (Playwright/`agent-browser` suites, 5-viewport audits, `--repeat-each=5`), deep cross-file `explorer` call-graph tracing -> `gemini-helium-high`.
- **Rung 5 (Ultra-Fast Read-Only, Research & Monitor)**: Parallel fan-out (`>= 3` targets) read-only file sweeps, quick `explorer` lookups, deep-research web/doc tracks (browser subagent only when live/auth pages need rendering), scraping/extraction, log triage, and `swarm_monitor` -> `gemini-helium-medium` (never writes app code; never spawn for `1-2` file lookups).

**Bans, Role Caps & Quota Stop** (live AGY catalog only):
- **Banned Everywhere**: `gemini-4-carbon-*`, `gemini-pro-orchestrator` (`Orchestrator (Carbon)`), `gemini-4-hydrogen-*`, `gemini-pro-orchestrator-neon` (in `/swarm`), `gemini-4-neon-medium`, `gemini-4-neon-low`, `gemini-helium-low`, `claude-opus-5-5-*`, `claude-sonnet-5-5-*`.
- **Role Caps**: Coordinator excludes all banned + `gemini-helium-high`, `gemini-helium-medium`. `gemini-helium-medium`: Rung 5 read-only/research/scraping/`monitor` only. `gemini-4-neon-xhigh` and `gemini-helium-xhigh`: Strike-2 escalations and high-stakes security/architecture/complex multi-file builds only.
- **Quota Hard Stop**: At `0%` on `Gemini Models` (`5h`/`Weekly`), stop and report; never switch to Carbon, Hydrogen, or Claude unasked.

## 3. Context Hygiene, Turn-0 Diet & Native Primitives
- **Pointer-Only Board (Kill `O(N^2)` Bloat)**: Every post is read by all workers. Write long findings/specs once to `scratch/<topic>.md` or `.harness/context/`, post a 3-5 line pointer (`path:lines` + pass/fail, visuals as `Screenshot: <abs-path> | <10 words>`), and cite prior posts strictly by `#seq` (`@verifier check #12`).
- **Turn-0 Skill-List Diet**: Scoped worker briefs list ONLY exact owned paths + `0-1` required skill. Workers skip reading unrelated skills or rules to preserve KV-cache prefix stability and avoid Turn-0 bloat.
<!-- why: Reading unused skills/rules in Turn 0 bloats every subsequent turn and invalidates shared prefix caching | repro: inspect transcript Turn-0 tool calls | expires: never -->
- **Worker Batching & Native Tools**: AGY strips MCP plugins from workers; workers batch independent `read_file`, search, and check calls in parallel tool turns and read bounded line ranges (`StartLine`/`EndLine`) rather than serial `run_command` probes or duplicate full-file reads.
<!-- why: Parallelizing native tool calls and bounding line ranges cuts serial turn chains and duplicate read_file overhead without MCP plugins | repro: inspect worker transcript parallel tool batches | expires: never -->
- **Native Primitives**: Use `fork:"<member>"` when a follow-up builder needs an explorer/investigator's warm context; `workspace:"share"` for colliding writers (land/merge before `kill`); `tasks:[...]` for 1-call sharded sweeps; load `swarm_pane` to write `.system_generated/swarm/plan.json` and flag Designer Mode visuals via `Screenshot: <abs-path> | <10 words>`.
- **Implementers vs Reviewers**: Drive implementers via concise scoped `brief` (skip `.agents/agents/<role>.md`). Attach `.agents/agents/<role>.md` selectively for dedicated reviewers, auditors, or skeptics: [code-reviewer.md](../agents/code-reviewer.md), [agent-evaluator.md](../agents/agent-evaluator.md), or [architect.md](../agents/architect.md) (plus `skeptic.md` and `security-auditor.md` in Harness Mode).
- **No `invoke_subagent` Inside `/swarm`**: Scope Lock — all `/swarm` roles (including Designer's `explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) and worker helpers must spawn via `swarm{action:"add"}` (never `invoke_subagent` or `Orchestrator`; invisible to `swarm-stop-guard.cjs` and `swarm{action:"status"}`). Outside `/swarm` only, `invoke_subagent` must pass `Model: "inherit"` (never `"flash"`, `"flash_lite"`, or escalating Helium-rung workers to `"pro"`).
<!-- why: Worker invoke_subagent created an untracked side-channel bypassing swarm-stop-guard.cjs and breaking KV prompt caching | repro: node .agents/scripts/swarm-stop-guard.cjs | expires: never -->

## 4. Waits, Monitor, Anti-Spam & Stop Guard
- **Wait & `monitor`**: Default `swarm_wait{since: <last_seq>, mentions_only: false}` for `<= 3` workers (no `monitor`). Use `mentions_only: true` + `monitor` (`gemini-helium-medium`) only for peer-to-peer handoffs or `>= 4`-worker waves.
- **Anti-Spam**: Reuse live/dormant `monitor`. Brief: `read_board{since: <wave_start_seq>}` (no `since: 0`), cron `*/6 * * * *`, `MaxIterations: 12`, kill cron on `[done]` or zero workers (no re-arm). Post `@<monitor> resume` after restarts only if `mentions_only: true` is active.
- **Closure & Guard**: Check `status` + `read_board`, post `[done] <summary>`, `kill` workers + `monitor`. [swarm-stop-guard.cjs](../scripts/swarm-stop-guard.cjs) returns `{"decision":"continue"}` on open workers lacking `[done]`/`kill`/`swarm_wait`, or `mentions_only: true` without an active `monitor`.
