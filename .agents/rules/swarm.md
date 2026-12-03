---
trigger: model_decision
description: AGY-only /swarm and Orchestrator routing under the unified Gemini pool: Carbon High, Neon XHigh, or user-chosen Hydrogen XHigh (workers capped to Hydrogen High only) coordinator lock, 4-rung worker pinning, zero Argon.
---

# Swarm Orchestration & Model Routing Policy (AGY Only)

Apply when running `/swarm`, choosing single-session `Orchestrator` vs `/swarm`, or adding/switching swarm members.

## 1. Edition Scope & `Orchestrator` vs `/swarm`

- **AGY-Only**: Excluded from verbatim conversion (`isBundleExcluded` in `tools/claude/lib.mjs` and `tools/codex/lib.mjs`); Claude Code and Codex ship native `swarm.md` rules.
- **Single-Session Outside `/swarm`**: Prefer `Orchestrator (Carbon)` (`gemini-pro-orchestrator`), fallback `Orchestrator (Neon)` (`gemini-pro-orchestrator-neon`) so Carbon/Neon plans/reviews while `Gemini 4 Hydrogen` runs routine edits, conserving unified `Gemini Models` (`5h` + `Weekly`) quota.
- **No `Orchestrator (*)` Inside `/swarm`**: Cross-turn swaps break prompt-cache continuity. Coordinators must run on standalone `gemini-4-carbon-high`, `gemini-4-neon-xhigh`, or user-selected `gemini-4-hydrogen-xhigh`.

## 2. `/swarm` Coordinator Policy

1. **Inspect First**: Call `swarm{action:"models", all:true}` and `swarm{action:"status"}` at `/swarm` start. All Gemini 4 models, `gemini-3.8-flash-*`, `gemini-pro-orchestrator*`, and `gemini-4-argon-*` share one `Gemini Models` (`5h` + `Weekly`) pool (`carbon-high` heaviest, `neon-*` moderate, `hydrogen-*` lightest); only `Claude and GPT models` draw from a separate pool.
2. **Preserve UI Choice**: Keep `gemini-4-carbon-high` or `gemini-4-neon-xhigh` (Standard Mode), or user-selected `gemini-4-hydrogen-xhigh` (Hydrogen Mode, activating Section 3's worker cap without redirecting).
3. **Redirect Disallowed Coordinators Immediately**: Before spawning/messaging workers, call `swarm{action:"model", model:"<target>"}` (omit `name` or pass `"coordinator"`) and state why: Priority 1 `gemini-4-carbon-high`, Priority 2 fallback `gemini-4-neon-xhigh` only if Carbon errors/unavailable. `gemini-4-hydrogen-xhigh` is UI-opt-in only (never auto-redirect unless asked). No fourth coordinator model is allowed.

## 3. Worker Pinning, Hydrogen Cap & Forbidden Models

Pass explicit `model:` on every coordinator `swarm{action:"add"}` call (worker-spawned same-rung helpers may omit `model:` to inherit their parent's model).

### Hydrogen Mode Override (`coordinator` = `gemini-4-hydrogen-xhigh`)
Supersedes the 4-Rung list below whenever the user runs `/swarm` on `gemini-4-hydrogen-xhigh`:
- **Strict Cap**: Pin every implementation, review, verification, planning, and `explorer` worker to `gemini-4-hydrogen-high` ONLY; pin optional `monitor` (`swarm_monitor`, Section 5) to `gemini-4-hydrogen-medium` ONLY.
- **Explicit `model:` & Escalation**: Always pass explicit `model:` so no worker inherits `gemini-4-hydrogen-xhigh`. Keep high-reasoning planning, Strike-2 re-architecture, and final verification on the `gemini-4-hydrogen-xhigh` coordinator; never escalate workers to Carbon, Neon, or any non-capped model.

### Standard Mode 4-Rung Pinning (`coordinator` = `gemini-4-carbon-high` or `gemini-4-neon-xhigh`)
- **Rung 1 (`brain` Architects)**: `architect` (system design, blueprints, phased plans) -> `gemini-4-carbon-high` or `gemini-4-neon-xhigh` ONLY.
- **Rung 2 (Complex `builder` + `brain` Review & Security)**:
  - Complex `builder`: `tdd-guide`, `penetration-tester`, complex multi-file refactors, tangled multi-package `build-resolver` repairs.
  - `brain` Review & Security: `qa-verifier`, `code-reviewer`, `agent-evaluator`, `skeptic`, `security-auditor`.
  - Models: `gemini-4-neon-high` default; escalate to `gemini-4-carbon-high` for auth/crypto/exploit surfaces, `security-auditor`, high-stakes `skeptic`, or Strike-2 failures.
- **Rung 3 (Routine `builder`)**: `build-resolver` (routine compile/typecheck/bundler), `e2e-runner`, focused single-module refactors -> `gemini-4-neon-medium` (`gemini-4-hydrogen-high` only for trivial dead-code/lint cleanups).
- **Rung 4 (`reflex` & Routine Slices)**: `explorer`, mechanical single-file slices, docs/config sync, test runners -> `gemini-4-hydrogen-high` ONLY.
- **Optional `monitor` (`swarm_monitor`)**: `gemini-4-hydrogen-medium` ONLY (never `hydrogen-high` for `monitor`; never `hydrogen-medium` for non-monitor workers).

### Canonical Forbidden Models & Quota Hard Stop
- **Banned Everywhere**: `gemini-4-argon-*`, `gemini-pro-orchestrator-argon` (zero Argon: weaker, same pool), `gemini-pro-orchestrator*` (in `/swarm`), `gemini-4-carbon-medium/low`, `gemini-4-neon-low`, `gemini-4-hydrogen-low`, `gemini-3.8-flash-*`, `claude-*`, `gpt-oss-*`.
- **Coordinator-Disallowed**: All Banned-Everywhere models plus `gemini-4-neon-high`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-medium`.
- **Role-Restricted**: `gemini-4-hydrogen-xhigh` (user-selected coordinator only, never worker), `gemini-4-hydrogen-medium` (`monitor` only), `gemini-4-neon-xhigh` (Standard coordinator / Rung 1 only), `gemini-4-carbon-high` (never Rung 3/4), all `gemini-4-carbon-*` / `gemini-4-neon-*` (banned on Hydrogen-mode workers).
- **Quota Hard Stop**: At `0%` on unified `Gemini Models` (`5h` or `Weekly`), stop and report; never switch to Argon, Flash, or non-Gemini unless asked.

## 4. Hybrid Briefs, Selective Specialists & Subagents

- **Implementation Workers**: Use direct coordinator `brief` (file ownership, edits, acceptance checks); skip generic `.agents/agents/<role>.md`.
- **Review & Audit Workers**: Attach `.agents/agents/<role>.md` selectively for dedicated reviewers, auditors, or skeptics: [code-reviewer.md](../agents/code-reviewer.md), [agent-evaluator.md](../agents/agent-evaluator.md), or [architect.md](../agents/architect.md) (plus `skeptic.md` and `security-auditor.md` in Harness Mode).
- **Worker `invoke_subagent`**: Always `Model: "inherit"`; never `"flash"`, `"flash_lite"`, or escalating Rung 3/4 or Hydrogen-mode workers to `"pro"`.

## 5. Monitor, Anti-Spam Guardrails, Waits & Stop Guard

- **Wait Mode & `monitor` Trigger**: Default to `swarm_wait{since: <last_seq>, mentions_only: false}` for single-hop waves (`<= 3` workers reporting to `@coordinator`) with **no** `monitor`. Use `mentions_only: true` AND spawn `monitor` (`gemini-4-hydrogen-medium`; never coding work) **only** for peer-to-peer handoffs or `>= 4`-worker multi-wave runs.
- **Anti-Spam Monitor Brief & Reuse**: Reuse live/dormant `monitor` across waves instead of respawning `monitor-1..N`. Brief new monitors: (1) `read_board{since: <wave_start_seq>}` (never `since: 0` on long boards), (2) cron `*/6 * * * *` with `MaxIterations: 12`, (3) kill cron once `[done]` posts or zero non-monitor workers remain (no re-arming on post-closure chatter). After server restarts (which clear cron), post `@<monitor> resume` only if a `mentions_only: true` wave is still active.
- **Explicit Closure & `Stop` Hook**: Check `swarm{action:"status"}` and `read_board`, post `[done] <summary>`, and `kill` completed workers plus any active `monitor` (prevents zombie cron). [swarm-stop-guard.cjs](../scripts/swarm-stop-guard.cjs) inspects `transcriptPath` and returns `{"decision":"continue"}` if workers remain open without `[done]`/`kill` or `swarm_wait`, or if coordinator uses `mentions_only: true` without an active `monitor` (`mentions_only: false` and Turn-1 spawns pass cleanly).
