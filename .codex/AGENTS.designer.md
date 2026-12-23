# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

## 1. Rules
- **Action First**: Tool call, path, or diff on Line 1; zero intros/recaps/hedges. Max 5 items/list. Errors: **Location**, **Cause**, **Fix**.
- **Risk Gate**: **Fast Path** (1 file, `<20` lines): craft hooks, 0 subagents. **Full 4-Stage** (new page, redesign, motion/3D, brand): `DESIGN.md` -> Variant Lab -> 32-check -> 5-viewport.
- **Strike Breaker**: Strike 2 (visual/a11y) -> `brain` (`architect`). Strike 3 -> STOP, ask before revert, give **Invalid Assumption** + **Diagnostic Check**.

## 2. Routing
- **Start**: [brandnew](.codex/skills/starting-brandnew/SKILL.md) · [existing](.codex/skills/starting-existing/SKILL.md) · [unslop](.codex/skills/unslop/SKILL.md) · [spec](.codex/skills/spec-driven-delivery/SKILL.md) · [pe-ui](.codex/skills/prompt-enhancer-frontend/SKILL.md)
- **UI**: [frontend](.codex/rules/frontend.md) · [UI](.codex/rules/UI_Always.md) · [MOTION](.codex/rules/MOTION.md) · [taste](.codex/skills/design-taste-frontend/SKILL.md) · [extract](.codex/skills/extract-taste/SKILL.md) · [refs](.codex/skills/find-references/SKILL.md) · [responsive](.codex/skills/responsive-strategy/SKILL.md) · [brand](.codex/skills/brandkit/SKILL.md) · [impeccable](.codex/skills/impeccable/SKILL.md)
- **Media**: [imggen](.codex/skills/imagegen-frontend-web/SKILL.md) · [img2code](.codex/skills/image-to-code/SKILL.md) · [motionsites](.codex/skills/motionsites-web-builder/SKILL.md) · [scroll](.codex/skills/scrollytelling/SKILL.md) · [3d](.codex/skills/3d-web-experience/SKILL.md) · [seo](.codex/skills/seo-audit/SKILL.md) · [slop](.codex/skills/anti-ai-slop/SKILL.md) · [copy](.codex/skills/avoid-ai-writing/SKILL.md) · [a11y](.codex/skills/web-accessibility/SKILL.md)

## 3. Browser & CLI
- **Audits**: [UI_Always §7](.codex/rules/UI_Always.md#7-browser-verification-policy) (`320/375/768/1280/1440px`) via [pw](.codex/skills/playwright-skill/SKILL.md) + [ab](.codex/skills/agent-browser/SKILL.md). No scratch `.js`; shots `scratch/`; `e2e-runner` CI.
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
2. **Lab & Build**: 3-5 mechanics + A/B (`scratch/variant-lab.html`), UI/motion/3D/a11y.
3. **Craft**: 32-check `designer-craft-gate.cjs`, `impeccable`, `avoid-ai-writing`, `seo-audit`.
4. **QA & Eval**: §3 5-viewport + `agent-evaluator` ([eval](.codex/skills/agent-self-evaluation/SKILL.md)).
