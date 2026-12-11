---
name: "learn"
description: "Capture verified winning playbooks (exemplars) and root-cause guardrails (regressions) into the Harness Mode 3-tier memory flywheel with replay gates and decay pruning. Use when running /learn or persisting Harness lessons."
license: "MIT"
---

# Bidirectional Self-Improvement (`/learn`)

Harness Mode workflow for capturing verified winning playbooks (`exemplar`) and root-cause guardrails (`regression`) without bloating root policy files. Pairs [learned-invariants.md](../../rules/learned-invariants.md) with `continuous-agent-loop` (`node .codex/skills/continuous-agent-loop/scripts/harness.mjs`) and [agent-self-evaluation](../agent-self-evaluation/SKILL.md).

## Core Guards
- **Evidence Only**: Extract lessons from raw `.harness/receipts/<task_id>.json`, `git diff`, test logs, Skeptic JSON, `evaluate.py --json`, or explicit user corrections—never chat recaps.
- **Zero Auto-Bloat**: Never append reflections to `AGENTS.md` or `CLAUDE.md`; stage locally and promote via gates.
- **Dual Polarity & Repo Scope**: Record both `regression` (failure guardrail) and `exemplar` (verified winning pattern / `>= 4.5/5` outcome). Keep project lessons and `project-*` skills local to target repos.

## 4-Step Harness Flywheel Loop

### Step 1: Diagnose from Raw Evidence
1. Inspect raw receipts, `git diff`, test logs, Skeptic JSON, `evaluate.py --json`, or explicit user corrections.
2. Classify polarity: **`regression`** (failure, Skeptic rejection, or `<= 2/5` gap -> root cause + single-sentence guardrail) or **`exemplar`** (verified win, `verified_exemplars`, or `>= 4.5/5` delivery -> why it worked + reusable playbook).
3. Attach a deterministic `repro` command (unit test, linter, or verifier) whenever possible.

### Step 2: Stage & Vote Locally
```bash
harness.mjs flywheel record \
  --kind <regression|exemplar> \
  --source <user|skeptic|verify|evaluator|swarm> \
  --domain <domain> \
  --scope-type <invariant|domain> \
  --attribution <verified|isolated|confounded> \
  --cue "<trigger situation (>= 12 chars) matched against diff/status/untracked files>" \
  --cause "<root cause or verified win>" \
  --rule "<single-sentence concrete guardrail or playbook (>= 20 chars)>" \
  --repro "<optional verification command>"
```
- **Cue, Scope & Attribution**: Concrete `--cue` (`>= 12` chars) boosts `harness.mjs memory brief` matches (`+60` weight across diff, untracked text files, and active contract paths). Use `--scope-type invariant` for process/hook rules vs `domain` for subject rules; mark ambiguous multi-edit findings `--attribution confounded` so they stay staged.
- **Feedback & Auto-Demotion**: Vote from real outcomes; any promoted entry with `harmful > helpful` is immediately demoted and removed from [learned-invariants.md](../../rules/learned-invariants.md):
  ```bash
  harness.mjs flywheel feedback --id <id> --vote <helpful|harmful>
  ```

### Step 3: Gate Before Promotion
`harness.mjs flywheel promote` enforces admission gates and a hard `24,000 B` (`<= 24 KB`) cap on [learned-invariants.md](../../rules/learned-invariants.md):
1. Run the replay gate when `repro_cmd` exists (`last_test_status: PASS|FAIL`; sets `last_verified` on `PASS`):
   ```bash
   harness.mjs flywheel test --id <id>
   ```
2. Promote once `cue >= 12` chars, `rule >= 20` chars, `attribution !== "confounded"`, `harmful <= helpful`, and replay passes (without `repro_cmd`, pass `--force-manual --evidence "<citation>"` after user approval):
   ```bash
   harness.mjs flywheel promote --id <id>
   harness.mjs flywheel promote --id <id> --force-manual --evidence "<receipt/diff/user citation>"
   ```
   - `regression` -> **Section 3** (`Promoted Project Invariants`, soft cap `<= 20`).
   - `exemplar` -> **Section 4** (`Promoted Positive Exemplars`, soft cap `<= 8`).

### Step 4: Graduate, Validate & Prune
```bash
harness.mjs flywheel digest --graduate <domain>   # >= 3 verified hits or learned-invariants near 12 KB -> project-<domain>/SKILL.md
harness.mjs surface check                         # policy <= 8 KB, learned-invariants <= 24 KB, hooks/scripts/JSONL
harness.mjs flywheel prune                        # expire stale 1-hit staged or net-harmful entries
```

## Automated Handoffs
- **Cold-Context Skeptic**: `harness.mjs stamp-skeptic --task <id> --from-json -` logs Strike-2/3 state and auto-stages `proposed_flywheel_rule` (`regression`) and `verified_exemplars` (`exemplar`).
- **Self-Evaluation**: `harness.mjs eval ingest --from-json -` stages `<= 2/5` gaps as `regression` and `>= 4.5/5` deliveries as `exemplar`.

## Checklist
- [ ] Raw evidence cited with accurate polarity, `--cue`, `--scope-type`, and `--attribution`.
- [ ] `AGENTS.md` / `CLAUDE.md` untouched; replay gate or manual evidence passed within `<= 20` / `<= 8` / `<= 24 KB` caps.
- [ ] `surface check`, `digest --graduate`, and `flywheel prune` run when thresholds trigger.
