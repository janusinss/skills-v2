---
description: Run adversarial security and silent-failure audit using @security-auditor and @code-reviewer
---
Run a defensive audit on recent changes. Pass the full diff and changed file paths in both reviewers' prompts because neither @security-auditor nor @code-reviewer has shell access. First, invoke @security-auditor to check for injection, auth, and OWASP vulnerabilities. Then invoke @code-reviewer for a silent-failure pass (applying [.claude/skills/code-review-checklist/references/silent-failures.md](.claude/skills/code-review-checklist/references/silent-failures.md)) to catch swallowed errors and missing telemetry.
