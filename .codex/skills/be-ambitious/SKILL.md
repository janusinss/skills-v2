---
name: "be-ambitious"
description: "Turn a task or prompt into a deeper version of itself by naming expert moves, rawest primary sources, specific methods, and an external check. Use when raising the bar or deepening a prompt without expanding scope."
license: "MIT"
---

# Be ambitious

Adapted from Felix Rieseberg (Anthropic):

> I want a deeper version of this task, not a bigger one. Before rewriting it:
> (1) say what a top professional in this field would do here that I'm not
> asking for; (2) name the rawest material they would start from instead of
> what has already been digested for me; (3) name the specific methods and
> tools they would use; (4) say what, other than you or me, would show the
> result is right. Then rewrite my prompt to ask for exactly that.

## Input

The task is whatever follows `/be-ambitious` or `$be-ambitious` (else the user's most recent request in this conversation; if none, ask in one line and stop).

## Deeper, not bigger

Keep the user's goal and scope. Depth means a higher standard for the same outcome: rawer sources, sharper methods, and real verification. Do not add deliverables, features, or side quests; drop any suggestion that enlarges the job rather than deepening it.

## Steps

Name the field first (e.g., "SRE incident response", "clinical pharmacology"), then answer all four questions concretely—name the actual artifact or tool, not the category:

1. **What a top professional would do that wasn't asked for.** Two or three moves separating expert work from competent work here (e.g., stating the decision served, checking base rates, reproducing before fixing, writing the counter-argument).
2. **The rawest material.** Primary sources instead of summaries: the dataset over the chart, the filing over the article, logs and source over the bug report, the methods section over the abstract. State where it lives if known. For multi-angle surveys, competitive landscapes, or unfamiliar primary docs, invoke [deep-research](../deep-research/SKILL.md) before rewriting or executing.
3. **Specific methods and tools.** Named techniques, instruments, libraries, commands, or frameworks, and why each fits.
4. **What, other than the user or the model, would show it is right.** An external check—test suite, benchmark, reproduction, ground-truth dataset, measurement, domain reviewer, or real user behavior—with explicit pass and fail criteria.

**Workspace Grounding:** When deepening software tasks here, wire Step 4 to concrete workspace verifiers—**Harness Mode**: `harness.mjs verify run`, unit/integration suites, or Strix PoC scans; **Designer Mode**: `designer-craft-gate.cjs`, `playwright-skill`, and `agent-browser`.

If you lack domain knowledge to answer accurately, say so instead of inventing a source or tool.

## Rewrite

Output the rewritten prompt in one fenced block the user can copy, in the user's voice. Ask for exactly what the four answers specify: start from the raw material, apply the named methods, and finish with the external check and its pass criterion.

Stop after the rewrite. Offer in one line to run it now; do not start until the user confirms.
