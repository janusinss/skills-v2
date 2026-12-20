---
name: "move-37"
description: "Step back from a proposed solution to the real problem, ban obvious high-prior answers, search five orthogonal axes, and surface a grounded Move 37. Use when reframing hard problems or seeking unconventional approaches."
license: "MIT"
---

# Move 37

Named after AlphaGo's 37th move against Lee Sedol (<1-in-10,000 prior that won the game). AlphaGo knew the human prior, searched orthogonal branches outside it, and kept only moves its value function proved won. Run this before writing code.

## Input
The task follows `/move-37` or `$move-37` (else the latest request; if none, ask in one line and stop). Inside a repo, inspect relevant files first so every move is grounded in real code.

## Calibration Check: Direct-Move Trap?
Check whether the request is a **Direct-Move trap**: a concrete bug fix, standard security/compliance flag, or mandatory protocol contract (RFC escaping, cookie flags, webhook signatures) where the conventional fix is already tiny, deterministic, and near-optimal.

If it **is** a Direct-Move trap:
- State the real problem and why the conventional fix dominates.
- Name one upstream guard (lint rule, library swap, or regression test) to prevent recurrence.
- Decline to invent a contrived Move 37, recommend the Direct Move, and stop for confirmation.

## Steps (Non-Trap Problems)

### 1. Separate real problem from proposed implementation
State the **underlying outcome** and measurable pain in 2–3 sentences without naming the user's proposed mechanism.

### 2. Surface assumptions and ban the high-prior set
- **Hidden assumptions (2–3):** Unspoken constraints in the framing (timing, ownership, data model, trust boundary, or actor).
- **Banned from Move 37 (high-prior set):** List the 3–4 obvious senior-engineer / best-practice answers (beyond the user's idea). Move 37 cannot be any of these or a thin reskin.

### 3. Orthogonal search & adversarial kill log
Generate **one concrete candidate per axis** across all five axes, then kill weak ones (`Axis -> Candidate -> Verdict`, 1–2 lines each); use [deep-research](../deep-research/SKILL.md) when cross-domain mechanisms or primary benchmarks require verification:

1. **Binding time & phase shift** — Move work across stages (compile-, write-, ingest-, deploy-time, or post-hoc audit instead of runtime—or vice versa).
2. **Representation & substrate swap** — Change data structure, format, or substrate so the hard problem vanishes (live service -> static artifact, UI -> diffable file/URL, query -> pre-shaped log or local engine).
3. **Agency & control-flow inversion** — Flip *who* initiates, holds state, or directs authority (pull vs push, client vs server, optimistic-with-receipt vs pessimistic gate, consumer capability vs central config).
4. **Contract & boundary dissolution** — Change product rule, SLA, or boundary so the expensive requirement stops existing.
5. **Cross-domain transplant** — Borrow a proven mechanism from another field (compilers, double-entry ledgers, game engines, epidemiology, aviation checklists, shadow replay, capability tokens, property proofs).

**Kill rules:**
- **Cliche kill:** Drop Banned items, generic "put an LLM/agent in the loop", or buzzword rewrites (event sourcing, microservices, CRDTs) unless they uniquely collapse complexity.
- **Step-change kill:** Drop anything that fails to beat the Direct Move by an order of magnitude (deleting a subsystem, removing a failure class, or ~10x cost/latency/effort shift).
- **Grounding kill:** Drop anything vague, untestable in `<= 1` day, or dressed in pseudo-math that does not fit.

Promote the sharpest survivor to **Move 37**.

### 4. Present the three moves
1. **Direct Move (Baseline)** — Strongest conventional approach to anchor comparison.
2. **Upstream / Elimination Move** — Dissolve the problem by fixing an upstream cause or deleting a layer.
3. **Move 37 (Low-Prior, High-Impact)** — Winning survivor from Step 3: surprising to an expert, defensible once explained.

For each move give: **Core move** (real files, protocols, data shapes), **Assumption it breaks** *(Moves 2–3)*, **Why it beats the baseline** (structural payoff gained), **Sharpest failure mode**, and **First cheap test (`<= 1` day)**.

### 5. Recommend and stop
Give a 2–3 sentence recommendation (say so if Direct or Upstream wins). Stop and ask which move to pursue; write zero code until chosen. Once picked, hand off—**Harness Mode**: `spec-driven-delivery` / `architect`; **Designer Mode**: `be-delusional` / `frontend.md`.
