---
trigger: model_decision
description: AGY-only /swarm and Orchestrator routing: Carbon High, Neon XHigh, or opt-in Hydrogen XHigh coordinator lock (workers capped to Hydrogen High), 4-rung pinning, zero Argon.
---

# Swarm Orchestration & Model Routing (AGY Only)

Apply for `/swarm`, `Orchestrator` vs `/swarm`, and spawns/switches. Excluded via `isBundleExcluded` (`tools/claude|codex/lib.mjs`); Claude/Codex ship native `swarm.md`.

## 1. Coordinator Lock & Quota Pool
- **Single-Session**: Outside `/swarm`, prefer `Orchestrator (Carbon)` (`gemini-pro-orchestrator`), fallback `Orchestrator (Neon)` (`gemini-pro-orchestrator-neon`). Never use `Orchestrator (*)` in `/swarm` (breaks prompt cache).
- **Inspect & Pool**: Call `swarm{action:"models", all:true}` + `swarm{action:"status"}` at start. All Gemini 4, `gemini-3.8-flash-*`, `gemini-pro-orchestrator*`, and `gemini-4-argon-*` share one `Gemini Models` (`5h` + `Weekly`) pool (`carbon-high` heaviest, `neon-*` moderate, `hydrogen-*` lightest); only Claude/GPT use a separate pool.
- **Coordinator Lock**: Keep `gemini-4-carbon-high`, `gemini-4-neon-xhigh` (Standard), or user-selected `gemini-4-hydrogen-xhigh` (Hydrogen Mode -> §2 cap). Redirect disallowed coordinators immediately via `swarm{action:"model", model:"<target>"}` (omit `name` or `"coordinator"`): Priority 1 `gemini-4-carbon-high`, Priority 2 `gemini-4-neon-xhigh` (if Carbon unavailable). `gemini-4-hydrogen-xhigh` is UI opt-in only; no 4th coordinator.

## 2. Worker Pinning, Bans & Quota Stop
Pass explicit `model:` on coordinator `swarm{action:"add"}` (same-rung worker helpers may omit `model:`).

**Hydrogen Mode Override (`gemini-4-hydrogen-xhigh`)**: Supersedes 4-Rung; pin all non-monitor workers strictly to `gemini-4-hydrogen-high` (never inherit `hydrogen-xhigh` or escalate to Carbon/Neon). Keep planning, Strike-2 re-architecture, and final verification on the coordinator.

**Standard 4-Rung Pinning (`gemini-4-carbon-high` / `gemini-4-neon-xhigh`)**:
- **Rung 1 (`brain` Architects)**: `architect` -> `gemini-4-carbon-high` or `gemini-4-neon-xhigh` ONLY.
- **Rung 2 (Complex `builder` + `brain` Review & Security)**:
  - Complex `builder`: `tdd-guide`, `penetration-tester`, complex multi-file refactors, multi-package `build-resolver`.
  - `brain` Review & Security: `qa-verifier`, `code-reviewer`, `agent-evaluator`, `skeptic`, `security-auditor`.
  - Default `gemini-4-neon-high`; escalate to `gemini-4-carbon-high` for auth/crypto/exploit surfaces, `security-auditor`, high-stakes `skeptic`, or Strike-2 failures.
- **Rung 3 (Routine `builder`)**: Routine `build-resolver`, `e2e-runner`, single-module refactors -> `gemini-4-neon-medium` (`gemini-4-hydrogen-high` only for trivial lint/dead-code).
- **Rung 4 (`reflex`)**: `explorer`, mechanical slices, docs/config sync, test runners -> `gemini-4-hydrogen-high` ONLY.

**Bans, Role Caps & Quota Stop**:
- **Banned Everywhere**: `gemini-4-argon-*`, `gemini-pro-orchestrator-argon` (zero Argon), `gemini-pro-orchestrator*` (in `/swarm`), `gemini-4-carbon-medium/low`, `gemini-4-neon-low`, `gemini-4-hydrogen-low`, `gemini-3.8-flash-*`, `claude-*`, `gpt-oss-*`.
- **Role Caps**: Coordinator excludes banned + `gemini-4-neon-high`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-medium`. `gemini-4-hydrogen-xhigh`: opt-in coordinator only (never worker). `gemini-4-hydrogen-medium`: `monitor` (`swarm_monitor`) ONLY (never coding; never `hydrogen-high` for `monitor`). `gemini-4-neon-xhigh`: Standard coordinator/Rung 1 only; `gemini-4-carbon-high`: never Rung 3/4.
- **Quota Hard Stop**: At `0%` on `Gemini Models` (`5h`/`Weekly`), stop and report; never switch to Argon, Flash, or non-Gemini unasked.

## 3. Briefs, Specialists & Subagents
- **Implementers**: Direct coordinator `brief` (owned files, edits, checks); skip `.agents/agents/<role>.md`.
- **Reviewers**: Attach `.agents/agents/<role>.md` selectively for dedicated reviewers, auditors, or skeptics: [code-reviewer.md](../agents/code-reviewer.md), [agent-evaluator.md](../agents/agent-evaluator.md), or [architect.md](../agents/architect.md) (plus `skeptic.md` and `security-auditor.md` in Harness Mode).
- **Worker `invoke_subagent`**: Always `Model: "inherit"`; never `"flash"`, `"flash_lite"`, or escalating Rung 3/4 / Hydrogen-mode workers to `"pro"`.

## 4. Waits, Monitor, Anti-Spam & Stop Guard
- **Wait & `monitor`**: Default `swarm_wait{since: <last_seq>, mentions_only: false}` for `<= 3` workers (no `monitor`). Use `mentions_only: true` + `monitor` (`gemini-4-hydrogen-medium`) only for peer-to-peer handoffs or `>= 4`-worker waves.
- **Anti-Spam**: Reuse live/dormant `monitor`. Brief: `read_board{since: <wave_start_seq>}` (no `since: 0`), cron `*/6 * * * *`, `MaxIterations: 12`, kill cron on `[done]` or zero workers (no re-arm). Post `@<monitor> resume` after restarts only if `mentions_only: true` is active.
- **Closure & Guard**: Check `status` + `read_board`, post `[done] <summary>`, `kill` workers + `monitor`. [swarm-stop-guard.cjs](../scripts/swarm-stop-guard.cjs) returns `{"decision":"continue"}` on open workers lacking `[done]`/`kill`/`swarm_wait`, or `mentions_only: true` without an active `monitor`.
