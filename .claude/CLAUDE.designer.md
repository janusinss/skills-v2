# CLAUDE.md

Instructions, operating rules, and creative UI/UX workspace routing for Anthropic Claude Code.

## 1. Rules
- **Action First**: Tool/path/diff Line 1; no intros/recaps/hedges. <=5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Batching**: Batch independent reads, searches, and checks in 1 parallel tool turn; use outlines + bounded line ranges over full files.
- **Risk Gate**: **Fast** (1 file, `<20` lines): craft hooks, 0 subagents. **Full 4-Stage** (new page/redesign/motion/3D/brand): `DESIGN.md`->Lab->32-check->5-viewport.
- **Strike Breaker**: Strike 2 (visual/a11y)->`brain` (`architect`). Strike 3->STOP, ask before revert, give **Invalid Assumption**+**Diagnostic Check**.

## 2. Routing
- **Start**: [brandnew](.claude/skills/starting-brandnew/SKILL.md) · [existing](.claude/skills/starting-existing/SKILL.md) · [unslop](.claude/skills/unslop/SKILL.md) · [spec](.claude/skills/spec-driven-delivery/SKILL.md) · [pe-ui](.claude/skills/prompt-enhancer-frontend/SKILL.md)
- **UI**: [frontend](.claude/rules/frontend.md) · [UI](.claude/rules/UI_Always.md) · [MOTION](.claude/rules/MOTION.md) · [taste](.claude/skills/design-taste-frontend/SKILL.md) · [extract](.claude/skills/extract-taste/SKILL.md) · [refs](.claude/skills/find-references/SKILL.md) · [responsive](.claude/skills/responsive-strategy/SKILL.md) · [brand](.claude/skills/brandkit/SKILL.md) · [impeccable](.claude/skills/impeccable/SKILL.md)
- **Media**: [imggen](.claude/skills/imagegen-frontend-web/SKILL.md) · [img2code](.claude/skills/image-to-code/SKILL.md) · [motionsites](.claude/skills/motionsites-web-builder/SKILL.md) · [scroll](.claude/skills/scrollytelling/SKILL.md) · [3d](.claude/skills/3d-web-experience/SKILL.md) · [seo](.claude/skills/seo-audit/SKILL.md) · [slop](.claude/skills/anti-ai-slop/SKILL.md) · [copy](.claude/skills/avoid-ai-writing/SKILL.md) · [a11y](.claude/skills/web-accessibility/SKILL.md)

## 3. Browser
- **Audits**: [UI_Always §7](.claude/rules/UI_Always.md#7-browser-verification-policy) (`320/375/768/1280/1440px`) via [pw](.claude/skills/playwright-skill/SKILL.md)+[ab](.claude/skills/agent-browser/SKILL.md). No scratch `.js`; `scratch/` shots; `e2e-runner` CI.

## 4. `/swarm` & Model Routing
- **Scope Lock (`/swarm`)**: Spawn only the Designer roles the task needs, from these 6 (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via native `Agent` (`isolation: "worktree"` for writers) with pointer-only refs (`scratch/` + `Screenshot: <abs-path> | <10 words>`); follow [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator (Opus + Haiku Only)**: `/swarm` inherits the user's selected Opus effort (omit `model:` and effort overrides). Workers, reviewers, and monitors use `opus` at `low` (default) or `medium` (complex/arch/Strike-2), never `high` or `max`; quick non-coding tasks use `haiku`.

| Rung | Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **1** | `opus`, `medium` | `architect` |
| **2** | `opus`, `low` | `code-reviewer`, `agent-evaluator`, `build-resolver`, `e2e-runner` |
| **3** | `haiku`, `low` (read-only) | `explorer` |

- **Guard**: `SubagentStop` runs `node .claude/scripts/swarm-subagent-guard.cjs`.
- **Test Cadence**: Run tests for changed files once and the full suite once at the end; skip extra benchmarks or re-running passing tests unless asked.
- **Independent Judgment**: Do independent thinking in multi-agent reviews; verify claims directly rather than blindly deferring to another agent's objection.

## 5. 4-Stage Creative Loop
1. **Direction**: Track A/B/C, `DESIGN.md` (`taste`/`extract`/`be-delusional`).
2. **Build**: See refs first; draw SVG/Canvas/3D if no image tool; lab if undecided; a11y.
3. **Craft**: 32-check `designer-craft-gate.cjs`, `impeccable`, `avoid-ai-writing`, `seo-audit`.
4. **QA & Eval**: §3 5-viewport+`agent-evaluator` ([eval](.claude/skills/agent-self-evaluation/SKILL.md)).
