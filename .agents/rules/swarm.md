---
trigger: model_decision
description: AGY-only /swarm & Orchestrator routing: Neon XHigh or opt-in Helium XHigh coordinator lock, 5-rung Neon+Helium pinning, pointer-only board, fork/share/pane, zero Carbon/Hydrogen.
---

# Swarm Orchestration & Model Routing (AGY Only)

Apply for `/swarm`, `Orchestrator` vs `/swarm`, and spawns/switches. Excluded via `isBundleExcluded` (`tools/claude|codex/lib.mjs`); Claude/Codex ship native `swarm.md`.

## 1. Orchestrator Triage, Coordinator Lock & Quota Pool
- **Triage**: Everyday 1-agent work -> `Orchestrator (Neon)` (`gemini-pro-orchestrator-neon`; set AGY Settings Executor = `Gemini Helium`). `1-2` file lookups -> direct reads (no worker). Hard single-surface bug -> `/boost`. Multi-angle primary-source surveys -> `deep-research` parallel tracks. Deterministic `>= 5`-doc map-reduce/scraping -> `run_workflow` (zero shared-board broadcast tax). Broad parallel edits/verifiers -> `/swarm` (never `Orchestrator` inside `/swarm`, breaks prompt cache).
- **Inspect & Pool**: Call `swarm{action:"models", all:true}` + `swarm{action:"status"}` at start. All live Gemini models (`neon-*`, `helium-*`, `carbon-*`, `hydrogen-*`, `gemini-pro-orchestrator*`) share one `Gemini Models` (`5h` + `Weekly`) pool (`neon-*` = `$3/$15` 2x input weight; `helium-*` = `$1.50/$7.50` half input weight, 2x speed, 54% fewer repeat reads); only Claude `5.5` uses a separate pool.
- **Coordinator Lock**: Keep `gemini-4-neon-xhigh` (Standard) or user-selected `gemini-helium-xhigh` (Helium Mode -> §2 cap). Redirect any disallowed coordinator immediately via `swarm{action:"model", model:"gemini-4-neon-xhigh"}` (omit `name` or `"coordinator"`). `gemini-helium-xhigh` is UI opt-in only; no 3rd coordinator.

## 2. 5-Rung Worker Pinning, Bans & Quota Stop
Pass explicit `model:` on coordinator `swarm{action:"add"}` (same-rung worker helpers may omit `model:`). Default implementation/UI/docs/refactor workers to Helium (R3–R4); reserve Neon R2 strictly for reviewers/auditors and high-risk core logic (prevents 96% Neon-High over-pinning).

**Helium Mode Override (`gemini-helium-xhigh`)**: Supersedes 5-Rung; pin coding/UI/E2E/deep-recon workers to `gemini-helium-high` and read-only/research/scraping/`monitor` workers to `gemini-helium-medium` (never inherit `gemini-helium-xhigh` onto workers or escalate to Neon). Keep planning, Strike-2 re-architecture, and final verification on the coordinator.

**Standard 5-Rung Pinning (`gemini-4-neon-xhigh`)**:
- **Rung 1 (`brain` Architects)**: `architect`, Strike-2 re-architecture -> `gemini-4-neon-xhigh` ONLY.
- **Rung 2 (High-Risk `builder` + `brain` Review & Security)**:
  - High-Risk `builder`: `tdd-guide`, `penetration-tester`, core state/auth/crypto/concurrency logic.
  - `brain` Review & Security: `code-reviewer`, `agent-evaluator`, `skeptic`, `security-auditor`.
  - Default `gemini-4-neon-high`; escalate to `gemini-4-neon-xhigh` for auth/crypto/exploit surfaces, `security-auditor`, high-stakes `skeptic`, or Strike-2 failures.
- **Rung 3 (Routine `builder` & UI Builds)**: Multi-file feature edits, Designer Mode UI/component builds (`1,755` WebDev Arena), routine `build-resolver`, repo-wide bug hunts (`18.9%` SWE-sweep), stubborn E2E auth/flake debugging -> `gemini-helium-xhigh`.
- **Rung 4 (Fast Execution & Standard E2E)**: `e2e-runner` (Playwright/`agent-browser` suites, 5-viewport audits, `--repeat-each=5`), single-file/mechanical edits, docs/config sync, test/lint runners, deep cross-file `explorer` call-graph tracing -> `gemini-helium-high`.
- **Rung 5 (Ultra-Fast Read-Only, Research & Monitor)**: Parallel fan-out (`>= 3` targets) read-only file sweeps, quick `explorer` lookups, deep-research web/doc research tracks (browser subagent only when live/auth pages need rendering), scraping/extraction, log triage, and `swarm_monitor` -> `gemini-helium-medium` (never writes app code; never spawn for `1-2` file lookups).

**Bans, Role Caps & Quota Stop** (live AGY catalog only):
- **Banned Everywhere**: `gemini-4-carbon-*`, `gemini-pro-orchestrator` (`Orchestrator (Carbon)`), `gemini-4-hydrogen-*`, `gemini-pro-orchestrator-neon` (in `/swarm`), `gemini-4-neon-medium`, `gemini-4-neon-low`, `gemini-helium-low`, `claude-opus-5-5-*`, `claude-sonnet-5-5-*`.
- **Role Caps**: Coordinator excludes all banned + `gemini-4-neon-high`, `gemini-helium-high`, `gemini-helium-medium`. `gemini-helium-medium`: Rung 5 read-only/research/scraping/`monitor` only. `gemini-4-neon-xhigh`: Standard coordinator, Rung 1, and Rung 2 high-stakes escalation only.
- **Quota Hard Stop**: At `0%` on `Gemini Models` (`5h`/`Weekly`), stop and report; never switch to Carbon, Hydrogen, or Claude unasked.

## 3. Context Hygiene, Native Primitives & Specialists
- **Pointer-Only Board (Kill `O(N^2)` Bloat)**: Every post is read by all workers. Write long findings/specs once to `scratch/<topic>.md` or `.harness/context/`, post a 3–5 line pointer (`path:lines` + pass/fail), and cite prior posts strictly by `#seq` (`@verifier check #12`) — skip external note plugins (e.g., Obsidian) for swarm working state.
- **Worker CLI Fast-Path**: AGY strips MCP plugins from workers; when `agy-fast-mcp` is on `PATH`, direct worker briefs to batch multi-file reads, searches, skeletons, edits, and checks via `agy-fast-mcp --cli <search|outline --skeleton|slice|edit|check>` instead of serial `run_command` probes.
- **Native Primitives**: Use `fork:"<member>"` when a follow-up builder needs an explorer/investigator's warm context; `workspace:"share"` for colliding writers (land/merge before `kill`); `tasks:[...]` for 1-call sharded sweeps; load `swarm_pane` to write `.system_generated/swarm/plan.json` and flag Designer Mode visuals via `Screenshot: <abs-path> | <10 words>`.
- **Implementers vs Reviewers**: Drive implementers via concise scoped `brief` (skip `.agents/agents/<role>.md`). Attach `.agents/agents/<role>.md` selectively for dedicated reviewers, auditors, or skeptics: [code-reviewer.md](../agents/code-reviewer.md), [agent-evaluator.md](../agents/agent-evaluator.md), or [architect.md](../agents/architect.md) (plus `skeptic.md` and `security-auditor.md` in Harness Mode).
- **Worker `invoke_subagent`**: Always `Model: "inherit"` for custom agents; never `"flash"`, `"flash_lite"`, or escalating Helium-rung/Helium-mode workers to `"pro"`.

## 4. Waits, Monitor, Anti-Spam & Stop Guard
- **Wait & `monitor`**: Default `swarm_wait{since: <last_seq>, mentions_only: false}` for `<= 3` workers (no `monitor`). Use `mentions_only: true` + `monitor` (`gemini-helium-medium`) only for peer-to-peer handoffs or `>= 4`-worker waves.
- **Anti-Spam**: Reuse live/dormant `monitor`. Brief: `read_board{since: <wave_start_seq>}` (no `since: 0`), cron `*/6 * * * *`, `MaxIterations: 12`, kill cron on `[done]` or zero workers (no re-arm). Post `@<monitor> resume` after restarts only if `mentions_only: true` is active.
- **Closure & Guard**: Check `status` + `read_board`, post `[done] <summary>`, `kill` workers + `monitor`. [swarm-stop-guard.cjs](../scripts/swarm-stop-guard.cjs) returns `{"decision":"continue"}` on open workers lacking `[done]`/`kill`/`swarm_wait`, or `mentions_only: true` without an active `monitor`.
