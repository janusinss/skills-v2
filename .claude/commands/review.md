---
description: Review code quality, stack conventions, and silent failures using @code-reviewer
---
Invoke @code-reviewer to review code quality, stack conventions, and silent failures on recent changes. Pass the full diff, changed file paths, and any gate/verification results in @code-reviewer's prompt because @code-reviewer has no shell access.
- In Harness Mode, also verify `harness.mjs surface check --edition claude` and active contract receipts.
- In Designer Mode, also cross-check `designer-craft-gate.cjs`, `impeccable detect`, and `avoid-ai-writing-gate.js` findings.
