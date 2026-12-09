# AGENTS.md

Instructions, operating rules, and workspace routing for OpenAI Codex.

---

## 1. Operating Rules (ADHD Mode & Action-First Execution)

- **Lead with Action**: Command, path, diff, or tool call on Line 1. Zero intros or prompt restatement.
- **Numbered Bounded Steps**: Atomic steps (one verb per step; ban "and then", "afterward", "while").
- **Tool Autonomy**: Run tool calls directly; never ask permission or tell the user to run commands.
- **Concrete Time & Scale**: Use concrete units ("~10 min", "2 files"); ban vague qualifiers.
- **Visible Wins & Neutral Errors**: Show verification commands/results; report errors strictly as **Location**, **Cause**, and **Fix**.
- **Cap Lists to 5 Items**: At most 5 items per group in user-facing output.
- **2-Strike / 3-Strike Breaker**:
  - **Strike 2**: After 2 failed visual, browser, or layout/a11y checks on the same issue, escalate `builder` -> `brain` (`architect`).
  - **Strike 3**: After 3 failures, STOP editing; ask before reverting. Output strictly: (1) **Invalid Assumption** (1 sentence) and (2) **Diagnostic Check** (1 question or A/B choice).
- **Zero-Filler Blacklist**: Ban openers ("Sure!", "Great question", "Let me...", "I'll...", "Certainly"), closers ("Hope this helps!", "Happy coding!"), diff recaps, and hedges ("perhaps", "might").

---

## 2. Mandatory Workspace Rule Routing

Read and apply the matching workspace rule before selecting generic skills:

| Surface / Task | Mandatory Rule / Skill |
| --- | --- |
| Brand New Creative Web App | [.codex/rules/starting-brandnew.md](.codex/rules/starting-brandnew.md) |
| Existing App / Redesign / Polish | [.codex/rules/starting-existing.md](.codex/rules/starting-existing.md) + [nano-banana-assets](.codex/skills/nano-banana-assets/SKILL.md) |
| Active UI & Visual Direction | [.codex/rules/frontend.md](.codex/rules/frontend.md) ([design-taste-frontend](.codex/skills/design-taste-frontend/SKILL.md) + [impeccable](.codex/skills/impeccable/SKILL.md)) |
| Layout, Responsive & CSS Hygiene | [.codex/rules/UI_Always.md](.codex/rules/UI_Always.md) |
| Native Web APIs & Accessibility | [modern-web-guidance](.codex/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.codex/skills/web-accessibility/SKILL.md) |
| Motion, Physics, Scroll & 3D | [.codex/rules/MOTION.md](.codex/rules/MOTION.md) + [interaction-catalog.md](.codex/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.codex/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.codex/skills/3d-web-experience/SKILL.md) + [scrollytelling](.codex/skills/scrollytelling/SKILL.md) + [nano-banana-parallax](.codex/skills/nano-banana-parallax/SKILL.md) |
| Anti-AI-Slop & Editorial Copy | [anti-ai-slop](.codex/skills/anti-ai-slop/SKILL.md) + [unslop](.codex/skills/unslop/SKILL.md) + [avoid-ai-writing](.codex/skills/avoid-ai-writing/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.codex/rules/swarm.md](.codex/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Visual, Responsive & Interactive Audits**: Follow [UI_Always.md](.codex/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.codex/skills/playwright-skill/SKILL.md) (turbo `--audit --no-screenshots --viewports 5`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.codex/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.

---

## 4. Subagents & Skills-First Cognitive Routing

- **Skills-First & Multi-Agent V2 (`$swarm`)**: Default to Skills for creative workflows; spawn lean specialists from `.codex/agents/<role>.toml` (`[features.multi_agent_v2]` in `.codex/config.toml`) with `fork_turns: "none"` and native parent `wait` (`default_wait_timeout_ms = 30000`). Follow [.codex/rules/swarm.md](.codex/rules/swarm.md) and `$swarm` for parallel waves.
- **Coordinator**: Preserve user-selected `gpt-6.2-astra` (`xhigh`/`max`) or `gpt-6.2-sol` (`xhigh`/`max`) in UI/config; never auto-escalate.

| Rung / Tier | GPT / Codex Routing | Agents ([.codex/agents/](.codex/agents)) |
| :--- | :--- | :--- |
| **Rung 1** (`brain` architect) | `gpt-6.2-sol` (`high`; `xhigh` for complex layouts/architecture), `read-only` (`model_tier: reasoning`) | `architect` |
| **Rung 2** (`brain` reviewers) | `gpt-6.2-sol` (`high`), `read-only` (`model_tier: reasoning`) | `code-reviewer`, `agent-evaluator` |
| **Rung 3** (`builder`) | `gpt-6.2-sol` (`medium`), `workspace-write` (`model_tier: codex`) | `build-resolver`, `e2e-runner` |
| **Rung 4** (`reflex` recon) | `gpt-6.2-sol` (`medium`), `read-only` (`model_tier: mini`) | `explorer` (fast read-only recon; never plans or edits) |

- **Creative Triggers**: `explorer` (`>= 3` files) -> `architect` + `frontend.md` / `MOTION.md` (direction & layout architecture) -> build + `build-resolver` -> visual/a11y browser audit + `code-reviewer` / `agent-evaluator` (before delivery).

---

## 5. 4-Stage Creative Web Delivery Loop

For creative web apps, landing pages, redesigns, and interactive experiences:

1. **Direction & Brand**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via [design-taste-frontend](.codex/skills/design-taste-frontend/SKILL.md), [extract-taste](.codex/skills/extract-taste/SKILL.md), and [spec-driven-delivery](.codex/skills/spec-driven-delivery/SKILL.md).
2. **Tokenized Build & Motion**: Build UI, motion, and a11y via [.codex/rules/frontend.md](.codex/rules/frontend.md), [.codex/rules/MOTION.md](.codex/rules/MOTION.md), [interaction-catalog.md](.codex/resources/creative-libraries/interaction-catalog.md), [motionsites-web-builder](.codex/skills/motionsites-web-builder/SKILL.md), [3d-web-experience](.codex/skills/3d-web-experience/SKILL.md), [nano-banana-parallax](.codex/skills/nano-banana-parallax/SKILL.md), [nano-banana-assets](.codex/skills/nano-banana-assets/SKILL.md), and [web-accessibility](.codex/skills/web-accessibility/SKILL.md).
3. **Craft Gate & Polish**: Run the 24-check `designer-craft-gate.cjs`, [anti-ai-slop](.codex/skills/anti-ai-slop/SKILL.md), [impeccable](.codex/skills/impeccable/SKILL.md), [unslop](.codex/skills/unslop/SKILL.md), and [avoid-ai-writing](.codex/skills/avoid-ai-writing/SKILL.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, touch targets, reduced-motion, and a11y via [playwright-skill](.codex/skills/playwright-skill/SKILL.md) + [agent-browser](.codex/skills/agent-browser/SKILL.md), then score with `agent-evaluator`.
