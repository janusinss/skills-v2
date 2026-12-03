---
description: Grade task delivery against 5-axis quality rubric using @agent-evaluator
---
Invoke the @agent-evaluator subagent to evaluate task delivery across accuracy, completeness, clarity, actionability, and conciseness.
- In Harness Mode, include `harness.mjs surface check --edition claude` and use `harness.mjs ab prepare|resolve` for blinded candidate comparisons.
- In Designer Mode, include `designer-craft-gate.cjs` and 5-viewport `UI_Always.md` visual verification evidence.
