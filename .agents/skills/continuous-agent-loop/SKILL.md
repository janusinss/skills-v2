---
name: continuous-agent-loop
description: "Run autonomous agent loops with gates, checkpoints, and ACE memory. Use for multi-step loops."
metadata:
  origin: ECC
---

# Continuous Agent Loop (Self-Improving 6-Stage Harness)

This skill orchestrates the **Compounding Self-Improving Agent Harness** using the zero-dependency CLI at `.agents/skills/continuous-agent-loop/scripts/harness.mjs`. Every non-trivial task progresses through six deterministic gates with worktree-scoped pointers, live diff-freshness verification, Strike-2/3 escalation, and a dual-polarity ACE memory flywheel.

---

## 1. Architecture & Runtime State Layout

All runtime state lives inside the git-ignored `.harness/` directory. Stage 6 routes curated guardrails and positive exemplars through `.agents/rules/learned-invariants.md` and graduates recurring clusters into on-demand `.agents/skills/project-<domain>/SKILL.md` (using `.codex/` or `.claude/` in those editions):

```text
<workspace-root>/
├── .harness/                                # Git-ignored runtime state
│   ├── contracts/<task_id>.json             # Stage 1: Pre-flight task contract (allowed_paths, acceptance_commands)
│   ├── worktree-tasks/<hash>.json           # Worktree-scoped active task pointer (parallel swarm safe)
│   ├── worktrees/<task_id>/                 # Stage 2: Ephemeral git worktree (branch agent/<task_id>)
│   ├── receipts/<task_id>.json              # Stage 4: Verifier output + diff_sha256 + Strike counter + Skeptic stamp
│   ├── context/<task_id>-brief.json         # Stage 5: Sanitized cold packet (contract + raw git_diff + stripped receipt)
│   ├── ab/<task_id>/                        # Anonymous A/B selection (selector/candidates/{A,B,...}.md, id-map.json, selection.json)
│   ├── evals/regressions.jsonl              # Stage 6 (Tier 1): Negative failure ledger & repro commands
│   ├── evals/exemplars.jsonl                # Stage 6 (Tier 1): Verified positive playbooks & evidence commands
│   ├── evals/orchestration-metrics.jsonl    # Run telemetry (strikes, rework, stalls, scope blocks)
│   └── PROGRESS.md                          # Cross-session compaction ledger (checkpoints + failed hypotheses)
├── .agents/rules/learned-invariants.md      # Stage 6 (Tier 2): Promoted invariants (<=20), exemplars (<=8), staged
└── .agents/skills/project-<domain>/SKILL.md # Stage 6 (Tier 3): Graduated on-demand domain skills
```

---

## 2. The 6-Stage Self-Improving Lifecycle

```text
[SessionStart Memory Brief] --> [1. Contract Init] --> [2. Adaptive Worktree] --> [3. Scoped Builder + Sensor]
                                                                                           |
[6. Dual-Polarity Flywheel & Checkpoint] <-- [5. Cold-Context Skeptic] <-- [4. Deterministic Verify Receipt]
```

### Stage 1: Pre-Flight Contract (`contract init`)
Lock file scope (`allowed_paths`), acceptance commands (`acceptance_commands`), turn budget, and isolation mode before editing code:

```bash
node .agents/skills/continuous-agent-loop/scripts/harness.mjs contract init \
  --task feat-auth-rate-limit \
  --allow "src/auth/**,tests/auth/**" \
  --cmd "npm test,npm run typecheck" \
  --max-turns 15 \
  --mode adaptive
```

- Stores active task pointers per git worktree in `.harness/worktree-tasks/<hash>.json` (with `.harness/active-task.json` fallback for single-worktree setups) so parallel swarm shards never clobber one another.
- **Modes**: `adaptive` (default; single-file under 20 lines in-tree, multi-file in worktree), `worktree` (strict isolation), `in-tree` (in-place with scope enforcement).

### Stage 2: Adaptive Worktree Isolation (`worktree spawn|merge|abort`)
Isolate multi-file or parallel builder mutations on branch `agent/<task_id>`:

```bash
node .agents/skills/continuous-agent-loop/scripts/harness.mjs worktree spawn --task feat-auth-rate-limit
node .agents/skills/continuous-agent-loop/scripts/harness.mjs worktree merge --task feat-auth-rate-limit
node .agents/skills/continuous-agent-loop/scripts/harness.mjs worktree abort --task feat-auth-rate-limit
```

- `worktree merge` re-verifies live `diff_sha256`/`files_sha256`, `allowed_paths`, and protected paths before committing/merging. Both `merge` and `abort` remove the worktree's `.harness/worktree-tasks/<hash>.json` pointer.

### Stage 3: Builder Execution & Boundary Sensor (`sensor check-file`)
During implementation, the `PreToolUse` / `PostToolUse` hook runs `sensor check-file` in `<50ms`:

```bash
node .agents/skills/continuous-agent-loop/scripts/harness.mjs sensor check-file --file src/auth/limiter.ts --task feat-auth-rate-limit
node .agents/skills/continuous-agent-loop/scripts/harness.mjs sensor check-file --hook antigravity
```

- Resolves workspace root from stdin `cwd` or `workspacePaths[0]`, extracts file targets from `toolCall.args`/`tool_input`/`input` (including `notebook_path`/`notebookPath`), blocks worktree-to-main path escapes, and enforces case-insensitive protected-path checks across all platforms.
- Under `--hook antigravity`, outputs JSON `{"decision":"allow"}` or `{"decision":"deny","reason":"..."}` and exits `0`. Under Claude/Codex or CLI mode, prints to stderr and exits `2` on scope or protected-path violations.

### Stage 4: Deterministic Receipt, Strike Counter & Freshness Gate (`verify run` & `verify status-check`)
Generate a cryptographic verification receipt and track consecutive failures:

```bash
node .agents/skills/continuous-agent-loop/scripts/harness.mjs verify run --task feat-auth-rate-limit
node .agents/skills/continuous-agent-loop/scripts/harness.mjs verify status-check --hook antigravity
```

- `verify run`: Validates `allowed_paths`, executes every `acceptance_commands` entry, hashes `git diff HEAD` (`diff_sha256`) and changed file payloads (`files_sha256`), tracks `consecutive_failures` (`strike` / `escalation_action`), auto-stages a cue-tagged regression entry on `FAIL`, and prints `[STRIKE 2: ESCALATE TO ARCHITECT/BRAIN]` at 2 or `[STRIKE 3: CIRCUIT BREAKER — STOP & ASK USER]` at `>= 3`.
- `verify status-check`: Verifies `receipt.status === "PASS"`, `skeptic_verdict !== "REJECT"`, and live `diff_sha256` (with `files_sha256` fallback for staged untracked files).

### Stage 5: Cold-Context Adversarial Skeptic, Blind A/B Selection & Evaluator Ingestion
Strip all builder prose and prior verdict bias before adversarial review, run anonymous A/B comparisons when comparing variants, and ingest structured verdicts:

```bash
# 1. Build sanitized brief ({ contract, git_diff, receipt } with prior verdict/strike fields stripped) + boundary scan
node .agents/skills/continuous-agent-loop/scripts/harness.mjs skeptic-packet --task feat-auth-rate-limit --strict-boundary

# 2. Stamp Skeptic verdict from JSON (enforces PASS + live diff_sha256 binding on APPROVE; auto-stages lessons)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs stamp-skeptic --task feat-auth-rate-limit --from-json -
node .agents/skills/continuous-agent-loop/scripts/harness.mjs stamp-skeptic --task feat-auth-rate-limit --verdict APPROVE --reason "All invariants verified."

# 3. Optional: Anonymous, seed-shuffled, baseline-inclusive A/B candidate selection
node .agents/skills/continuous-agent-loop/scripts/harness.mjs ab prepare --task feat-auth-rate-limit --candidates "v1=scratch/v1.md,v2=scratch/v2.md" --include-base
node .agents/skills/continuous-agent-loop/scripts/harness.mjs ab resolve --task feat-auth-rate-limit --choice B --why "Lower complexity with full negative test coverage"

# 4. Ingest agent-evaluator scorecard JSON (axes <= 2 stage regressions; verified avg >= 4.5 stage exemplars)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs eval ingest --from-json - --task feat-auth-rate-limit
```

- `skeptic-packet` strips all 6 prior verdict/escalation fields (`skeptic_verdict`, `skeptic_reason`, `skeptic_stamped_at`, `consecutive_failures`, `strike`, `escalation_action`) from `brief.receipt` and runs `EVIDENCE_BOUNDARY` tripwires for prompt injections, invisible/bidi unicode, and secrets (failing closed on secret leaks or `--strict-boundary`).
- `stamp-skeptic` refuses `APPROVE` unless `receipt.status === "PASS"`, live `diff_sha256`/`files_sha256` matches (unless `--allow-stale`), and any provided `diff_sha256` equals `receipt.diff_sha256`. Increments `consecutive_failures` on `REJECT` and resets to `0` on `PASS` + `APPROVE`.
- `ab prepare` shuffles candidates via SHA-256-seeded Fisher-Yates into `.harness/ab/<id>/selector/candidates/{A,B,...}.md`, strips provenance headers, stores `id-map.json` outside `selector/`, and reports pairwise line-Jaccard diversity (`collapse_warning` when `max > 0.95`). `ab resolve` unblinds into `.harness/ab/<id>/selection.json`.

### Stage 6: Dual-Polarity ACE Memory Flywheel, Rule Lifecycle & Compaction
Prevent context bloat by staging all new findings locally until evidence-gated promotion:

```bash
# 1. Record negative regression or positive exemplar with {cue, scope-type, attribution, evidence}
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel record \
  --kind regression --source skeptic --domain auth \
  --scope-type invariant --attribution isolated \
  --cue "Editing X-Forwarded-For or proxy rate-limit middleware" \
  --cause "X-Forwarded-For spoofing bypassed rate limiter" \
  --rule "Parse client IP from the trusted hop in X-Forwarded-For before rate-limiting." \
  --repro "npm test -- tests/auth/limiter.spec.ts"

node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel record \
  --kind exemplar --source evaluator --domain auth \
  --scope-type domain --attribution verified \
  --cue "Writing trusted-hop HTTP proxy header parsers" \
  --cause "Zero-regression proxy IP parser with table-driven tests" \
  --rule "Table-drive trusted-hop header parsing against single, chained, and malformed IPs." \
  --repro "npm test -- tests/auth/limiter.spec.ts" --trigger "Editing HTTP proxy headers" --score 4.8

# 2. Replay repro/evidence commands, promote verified entries, and vote ACE counters
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel test --domain auth --timeout 30
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel promote --id reg-1234567890
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel feedback --id ex-1234567890 --vote helpful

# 3. Prune stale/duplicate items and graduate domain clusters (auto-validates graduated SKILL.md)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel prune --max-age-days 30 --dry-run
node .agents/skills/continuous-agent-loop/scripts/harness.mjs flywheel digest --graduate auth --edition agents

# 4. Idempotently checkpoint atomic progress and failed hypotheses into .harness/PROGRESS.md
node .agents/skills/continuous-agent-loop/scripts/harness.mjs checkpoint \
  --task feat-auth-rate-limit \
  --step "Verified IP extraction and stamped Skeptic approval" \
  --failed-hypothesis "Splitting X-Forwarded-For on index 0 trusted spoofed headers"
```

- **Evidence-Gated Promotion & Hard 24 KB Cap**: `flywheel promote` rejects entries unless `cue` is `>= 12` chars (or `--force-manual --evidence "<citation>"`), `rule` passes specificity/boilerplate checks (`>= 20` chars), `attribution !== "confounded"`, `harmful <= helpful`, and `repro_cmd` passed `flywheel test` (`last_test_status === "PASS"`). Writes fail closed if `learned-invariants.md` would exceed `24,000 B`.
- **Instant Harmful Auto-Demotion**: `flywheel feedback --vote harmful` immediately sets `promoted = false` and removes the bullet from `learned-invariants.md` whenever `harmful > helpful`.
- **Automated Graduation (`--graduate <domain>`)**: Scaffolds `.<edition>/skills/project-<domain>/SKILL.md`, validates its frontmatter automatically, prunes superseded `<domain>` bullets from `learned-invariants.md`, and marks matching JSONL entries `graduated: true`.
- **Pruning (`flywheel prune`)**: Merges duplicates with Jaccard token overlap `>= 0.75`, expires stale 1-hit unpromoted items older than `--max-age-days`, and deletes net-harmful entries (`harmful > helpful + 1`).

---

## 3. Just-in-Time Memory Brief, Surface Validator & Telemetry

```bash
# SessionStart active memory brief (stopword-filtered, untracked-content indexed, relevance floor > 0, <= 600 B, Tier-3 skill pointer)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs memory brief --hook antigravity --max-bytes 600

# Closed-world harness surface integrity validator (policy <= 8 KB, invariants <= 24 KB + markers, hooks + scripts, project-* skills, JSONL)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs surface check --edition agents

# Record and summarize orchestration telemetry (outcomes ok/fail/blocked, unhealthy_rules, recurring_failure_domains)
node .agents/skills/continuous-agent-loop/scripts/harness.mjs telemetry record \
  --workflow swarm --event wave_complete --strikes 0 --rework 1 --stalls 0 --scope-blocks 0 --outcome ok
node .agents/skills/continuous-agent-loop/scripts/harness.mjs telemetry summary
```

---

## 4. Optional Pre-Commit Git Hook & Loop Recovery

```bash
# Non-destructively chains existing .git/hooks/pre-commit before harness pre-commit-check
node .agents/skills/continuous-agent-loop/scripts/harness.mjs install-git-hook
node .agents/skills/continuous-agent-loop/scripts/harness.mjs pre-commit-check
```

| Loop Pattern | When to Use | Harness Configuration |
| :--- | :--- | :--- |
| **Single-File Fast Path** | `<20` lines in 1 file | `--mode adaptive` (in-tree with `sensor` + `verify`) |
| **Standard Feature / Bugfix** | Multi-file feature or refactor | `--mode worktree` + full 6-stage Skeptic & Flywheel gate |
| **Parallel Swarm Shards** | Independent module slices | One contract + worktree pointer per shard (`--task shard-1`, `--task shard-2`) |

1. Run `harness.mjs checkpoint` with `--failed-hypothesis` before compaction or escalation.
2. On **Strike 2**, escalate from Builder tier to Brain tier (`architect`) for root-cause re-architecture.
3. On **Strike 3**, trigger the Circuit Breaker: stop editing and present the invalid assumption plus a diagnostic choice, or run `harness.mjs worktree abort --task <id>`.
4. **Swarm Scoping**: Inside an active `/swarm` session, spawn all harness roles (`explorer`, `tdd-guide`, `build-resolver`, `e2e-runner`, `code-reviewer`, `security-auditor`, `skeptic`, `agent-evaluator`) via `swarm{action:"add"}` with pointer-only board refs (`.harness/context/<task_id>-brief.json` or `scratch/` + `#seq`). Never summon them via top-level `invoke_subagent` or `Orchestrator` inside `/swarm`. Outside `/swarm`, `invoke_subagent{Model:"inherit"}` applies for isolated cold reviews or worktrees.
