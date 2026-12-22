# CLAUDE.md

Instructions, operating rules, and creative UI/UX workspace routing for Anthropic Claude Code.

## 1. Rules
- **Action First**: Tool call, path, or diff on Line 1; zero intros/recaps/hedges. Max 5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Risk Gate**: **Fast Path** (1 file, `<20` lines, style/copy) runs `PostToolUse`/`Stop` craft hooks, zero subagents, skip Variant Lab. **Full 4-Stage** (new page/section, redesign, motion/3D, brand) runs `DESIGN.md` -> Variant Lab -> 32-check gate -> 5-viewport audit.
- **Strike Breaker**: Strike 2 (2 failed visual/a11y checks) -> `brain` (`architect`). Strike 3 -> STOP, ask before revert, give **Invalid Assumption** + **Diagnostic Check**.

## 2. Routing
- **Start**: [brandnew](.claude/rules/starting-brandnew.md) · [existing](.claude/rules/starting-existing.md) · [unslop](.claude/skills/unslop/SKILL.md) · [spec](.claude/skills/spec-driven-delivery/SKILL.md) · [pe-ui](.claude/skills/prompt-enhancer-frontend/SKILL.md)
- **Direction & UI**: [frontend](.claude/rules/frontend.md) · [UI](.claude/rules/UI_Always.md) · [MOTION](.claude/rules/MOTION.md) · [taste](.claude/skills/design-taste-frontend/SKILL.md) · [extract](.claude/skills/extract-taste/SKILL.md) · [brand](.claude/skills/brandkit/SKILL.md) · [impeccable](.claude/skills/impeccable/SKILL.md)
- **Media & Copy**: [imggen](.claude/skills/imagegen-frontend-web/SKILL.md) · [img2code](.claude/skills/image-to-code/SKILL.md) · [seo](.claude/rules/seo.md) · [slop](.claude/skills/anti-ai-slop/SKILL.md) · [copy](.claude/skills/avoid-ai-writing/SKILL.md) · [a11y](.claude/skills/web-accessibility/SKILL.md) · [swarm](.claude/rules/swarm.md)

## 3. Browser & CLI
- **Visual Audits**: [UI_Always §7](.claude/rules/UI_Always.md#7-browser-verification-policy) (`320/375/768/1280/1440px`) via [pw](.claude/skills/playwright-skill/SKILL.md) + [ab](.claude/skills/agent-browser/SKILL.md). No scratch `.js`; shots in `scratch/`; `e2e-runner` owns CI.
- **CLI**: `agy-fast-mcp --cli` (`outline --skeleton`, `batch_search`, `run_checks` fail-fast).

## 4. `/swarm` & Model Routing
- **Scope Lock (`/swarm`)**: Spawn all 6 Designer roles (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via native `Agent` (`isolation: "worktree"` for writers) with pointer-only refs (`scratch/` + `Screenshot: <abs-path> | <10 words>`); follow [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator**: Run `/swarm` on `sonnet` (omit command `model:`) + user-global `"advisorModel": "opus"`; reserve `Agent(model: "opus")` for Strike-2 after 2 advisor fails.

| Rung | Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **1** | `sonnet`, `high` (+ Opus advisor) | `architect` |
| **2** | `sonnet`, `high` (+ Opus advisor) | `code-reviewer`, `agent-evaluator` |
| **3** | `sonnet`, `medium` (+ Opus advisor) | `build-resolver`, `e2e-runner` |
| **4** | `haiku`, `high` (read-only) | `explorer` |

- **Guard**: `SubagentStop` runs `node .claude/scripts/swarm-subagent-guard.cjs`.

## 5. 4-Stage Creative Loop
1. **Direction**: Track A/B/C + `DESIGN.md` (`taste`/`extract`/`be-delusional`).
2. **Lab & Build**: 3-5 mechanics + pairwise A/B (`scratch/variant-lab.html`), ship UI/motion/3D/a11y.
3. **Craft Gate**: 32-check `designer-craft-gate.cjs`, `impeccable`, `avoid-ai-writing`, [seo](.claude/rules/seo.md).
4. **3-Axis QA & Eval**: §3 5-viewport + `agent-evaluator` ([eval](.claude/skills/agent-self-evaluation/SKILL.md)).
