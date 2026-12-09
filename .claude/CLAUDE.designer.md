# CLAUDE.md

Instructions, operating rules, and creative UI/UX workspace routing for Anthropic Claude Code.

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
| Brand New Creative Web App | [.claude/rules/starting-brandnew.md](.claude/rules/starting-brandnew.md) |
| Existing App / Redesign / Polish | [.claude/rules/starting-existing.md](.claude/rules/starting-existing.md) + [nano-banana-assets](.claude/skills/nano-banana-assets/SKILL.md) |
| Active UI & Visual Direction | [.claude/rules/frontend.md](.claude/rules/frontend.md) ([design-taste-frontend](.claude/skills/design-taste-frontend/SKILL.md) + [impeccable](.claude/skills/impeccable/SKILL.md)) |
| Layout, Responsive & CSS Hygiene | [.claude/rules/UI_Always.md](.claude/rules/UI_Always.md) |
| Native Web APIs & Accessibility | [modern-web-guidance](.claude/skills/modern-web-guidance/SKILL.md) + [web-accessibility](.claude/skills/web-accessibility/SKILL.md) |
| Motion, Physics, Scroll & 3D | [.claude/rules/MOTION.md](.claude/rules/MOTION.md) + [interaction-catalog.md](.claude/resources/creative-libraries/interaction-catalog.md) + [motionsites-web-builder](.claude/skills/motionsites-web-builder/SKILL.md) + [3d-web-experience](.claude/skills/3d-web-experience/SKILL.md) + [scrollytelling](.claude/skills/scrollytelling/SKILL.md) + [nano-banana-parallax](.claude/skills/nano-banana-parallax/SKILL.md) |
| Anti-AI-Slop & Editorial Copy | [anti-ai-slop](.claude/skills/anti-ai-slop/SKILL.md) + [unslop](.claude/skills/unslop/SKILL.md) + [avoid-ai-writing](.claude/skills/avoid-ai-writing/SKILL.md) |
| Parallel Multi-Agent / Swarm | [.claude/rules/swarm.md](.claude/rules/swarm.md) |

---

## 3. Browser Verification Policy

- **Visual, Responsive & Interactive Audits**: Follow [UI_Always.md](.claude/rules/UI_Always.md#7-browser-verification-policy) with [playwright-skill](.claude/skills/playwright-skill/SKILL.md) (turbo `--audit --no-screenshots --viewports 5`; final `--screenshots scratch --format png-fast` at `320/375/768/1280/1440px`, keeping fonts/images) and [agent-browser](.claude/skills/agent-browser/SKILL.md) (`--cdp`, `batch --bail --json`, `snapshot -i --delta`). Zero scratch `.js`; screenshots in `scratch/`.

---

## 4. Subagents & Skills-First Cognitive Routing

- **Skills-First & Advisor-First Routing**: Default to Skills for creative direction and craft checklists; delegate specialized work to [.claude/agents/](.claude/agents/) via `@<agent>` or slash commands (`/swarm`, `/plan`, `/review`, `/eval`), or coordinate parallel `Agent` subagents (`isolation: "worktree"` for writers) via `/swarm` per [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator (UI Lead)**: Run `/swarm` on `sonnet` (preserving user UI effort; omit command `model:` frontmatter to protect prompt cache) with user-global `"advisorModel": "opus"` in `~/.claude/settings.json`. Zero `model: opus` frontmatter; reserve `Agent(model: "opus")` strictly for Strike-2 escalations after Opus advisor fails twice.

| Rung | Claude Code Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **Rung 1** *(Architects)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `architect` |
| **Rung 2** *(Review & Evaluation)* | `model: sonnet`, `effort: high` (+ Opus advisor) | `code-reviewer`, `agent-evaluator` |
| **Rung 3** *(Routine Builders)* | `model: sonnet`, `effort: medium` (+ Opus advisor) | `build-resolver`, `e2e-runner` |
| **Rung 4** *(Recon)* | `model: haiku`, `effort: high` | `explorer` (fast read-only recon; never plans or edits) |

- **Closure Guard**: Native `SubagentStop` hook (`node .claude/scripts/swarm-subagent-guard.cjs`) verifies every subagent reports modified files or verified findings before closing.
- **Creative Triggers**: `@explorer` (`>= 3` files) -> `@architect` + `frontend.md` / `MOTION.md` (direction & layout architecture) -> build + `@build-resolver` -> visual/a11y browser audit + `@code-reviewer` / `@agent-evaluator` (before delivery).

---

## 5. 4-Stage Creative Web Delivery Loop

For creative web apps, landing pages, redesigns, and interactive experiences:

1. **Direction & Brand**: Pick Track A/B/C, identity, type, and `DESIGN.md` tokens via [design-taste-frontend](.claude/skills/design-taste-frontend/SKILL.md), [extract-taste](.claude/skills/extract-taste/SKILL.md), and [spec-driven-delivery](.claude/skills/spec-driven-delivery/SKILL.md).
2. **Tokenized Build & Motion**: Build UI, motion, and a11y via [.claude/rules/frontend.md](.claude/rules/frontend.md), [.claude/rules/MOTION.md](.claude/rules/MOTION.md), [interaction-catalog.md](.claude/resources/creative-libraries/interaction-catalog.md), [motionsites-web-builder](.claude/skills/motionsites-web-builder/SKILL.md), [3d-web-experience](.claude/skills/3d-web-experience/SKILL.md), [nano-banana-parallax](.claude/skills/nano-banana-parallax/SKILL.md), [nano-banana-assets](.claude/skills/nano-banana-assets/SKILL.md), and [web-accessibility](.claude/skills/web-accessibility/SKILL.md).
3. **Craft Gate & Polish**: Run the 24-check `designer-craft-gate.cjs`, [anti-ai-slop](.claude/skills/anti-ai-slop/SKILL.md), [impeccable](.claude/skills/impeccable/SKILL.md), [unslop](.claude/skills/unslop/SKILL.md), and [avoid-ai-writing](.claude/skills/avoid-ai-writing/SKILL.md).
4. **Visual Audit & Eval**: Verify `320/375/768/1280/1440px` layouts, touch targets, reduced-motion, and a11y via [playwright-skill](.claude/skills/playwright-skill/SKILL.md) + [agent-browser](.claude/skills/agent-browser/SKILL.md), then score with `agent-evaluator`.
