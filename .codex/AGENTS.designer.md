# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

## 1. Rules
- **Action First**: Tool call, path, or diff on Line 1; zero intros/recaps/hedges. Max 5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Risk Gate**: **Fast Path** (1 file, `<20` lines, style/copy) runs `PostToolUse`/`Stop` craft hooks, zero subagents, skip Variant Lab. **Full 4-Stage** (new page/section, redesign, motion/3D, brand) runs `DESIGN.md` -> Variant Lab -> 32-check gate -> 5-viewport audit.
- **Strike Breaker**: Strike 2 (2 failed visual/a11y checks) -> `brain` (`architect`). Strike 3 -> STOP, ask before revert, give **Invalid Assumption** + **Diagnostic Check**.

## 2. Routing
- **Start**: [brandnew](.codex/rules/starting-brandnew.md) · [existing](.codex/rules/starting-existing.md) · [unslop](.codex/skills/unslop/SKILL.md) · [spec](.codex/skills/spec-driven-delivery/SKILL.md) · [pe-ui](.codex/skills/prompt-enhancer-frontend/SKILL.md)
- **Direction & UI**: [frontend](.codex/rules/frontend.md) · [UI](.codex/rules/UI_Always.md) · [MOTION](.codex/rules/MOTION.md) · [taste](.codex/skills/design-taste-frontend/SKILL.md) · [extract](.codex/skills/extract-taste/SKILL.md) · [brand](.codex/skills/brandkit/SKILL.md) · [impeccable](.codex/skills/impeccable/SKILL.md)
- **Media & Copy**: [imggen](.codex/skills/imagegen-frontend-web/SKILL.md) · [img2code](.codex/skills/image-to-code/SKILL.md) · [seo](.codex/rules/seo.md) · [slop](.codex/skills/anti-ai-slop/SKILL.md) · [copy](.codex/skills/avoid-ai-writing/SKILL.md) · [a11y](.codex/skills/web-accessibility/SKILL.md) · [swarm](.codex/rules/swarm.md)

## 3. Browser & CLI
- **Visual Audits**: [UI_Always §7](.codex/rules/UI_Always.md#7-browser-verification-policy) (`320/375/768/1280/1440px`) via [pw](.codex/skills/playwright-skill/SKILL.md) + [ab](.codex/skills/agent-browser/SKILL.md). No scratch `.js`; shots in `scratch/`; `e2e-runner` owns CI.
- **CLI**: `agy-fast-mcp --cli` (`outline --skeleton`, `batch_search`, `run_checks` fail-fast).

## 4. `/swarm` & Model Routing
- **Scope Lock (`$swarm`)**: Spawn all 6 Designer roles (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) from `.codex/agents/<role>.toml` (`fork_turns: "none"`, `wait` `30000ms`) with pointer-only refs (`scratch/` + `Screenshot: <abs-path> | <10 words>`); follow [.codex/rules/swarm.md](.codex/rules/swarm.md).
- **Coordinator**: Preserve user-selected `gpt-6.2-astra` or `gpt-6.2-sol` (`xhigh`/`max`); never auto-escalate.

| Rung | Model / Effort / Sandbox | Agents ([.codex/agents/](.codex/agents)) |
| :--- | :--- | :--- |
| **1** | `gpt-6.2-sol` (`high`/`xhigh`), `read-only` | `architect` |
| **2** | `gpt-6.2-sol` (`high`), `read-only` | `code-reviewer`, `agent-evaluator` |
| **3** | `gpt-6.2-sol` (`medium`), `workspace-write` | `build-resolver`, `e2e-runner` |
| **4** | `gpt-6.2-sol` (`medium`), `read-only` | `explorer` |

## 5. 4-Stage Creative Loop
1. **Direction**: Track A/B/C + `DESIGN.md` (`taste`/`extract`/`be-delusional`).
2. **Lab & Build**: 3-5 mechanics + pairwise A/B (`scratch/variant-lab.html`), ship UI/motion/3D/a11y.
3. **Craft Gate**: 32-check `designer-craft-gate.cjs`, `impeccable`, `avoid-ai-writing`, [seo](.codex/rules/seo.md).
4. **3-Axis QA & Eval**: §3 5-viewport + `agent-evaluator` ([eval](.codex/skills/agent-self-evaluation/SKILL.md)).
