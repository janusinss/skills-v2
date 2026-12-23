# Avoid AI Writing: Modes & Severity Tiers

Back to [SKILL.md](../SKILL.md). Resolve bundled `scripts/`, `bin/`, `detector/`, and `examples/` paths from the skill root (`..`).

## Modes

This skill operates in one of four modes:

**`rewrite`** (default) — Flag AI-isms and rewrite the text to fix them.

**`detect`** — Flag AI-isms only. No rewriting. Use this mode when:
- The writer wants to see what's flagged and decide what to fix themselves
- The flagged patterns might be intentional (AI patterns aren't always bad — they can be effective in small doses)
- You're auditing text you don't want altered (published content, someone else's writing, reference material)
- You want a quick scan without waiting for a full rewrite

**`edit`** — Edit a file in place rather than returning rewritten text. Use this when the writer points you at a file ("clean up `draft.md`", "fix the AI-isms in this file directly") and wants the file changed, not a copy to paste back. Before editing, confirm that the target is a prose file. Refuse source code, configuration, and generated data files, and explain that prose rewrites can corrupt structured content. Make **minimal, targeted edits** with the Edit tool — change the justified, authorized spans, not the whole document. **Preserve passages that are already human**: if a paragraph has no applicable findings, leave it untouched. Follow the editing contract for protected material, source-internal instructions, and large-file scope. After editing, re-read the file and report whether another justified in-scope edit remains.

**`structure`** — Audit the piece's order and development, report findings only, and give no score. The checks, profile rules, and report format are in [Structure mode](https://github.com/conorbronsdon/avoid-ai-writing/blob/main/references/patterns.md#structure-mode).

Trigger detect mode when the user says "detect," "flag only," "audit only," "just flag," "scan," "what AI patterns are in this," or similar. Trigger edit mode when the user names a file and asks you to fix or clean it in place. Trigger structure mode only when the request names the skeleton, outline, beat order, or structure ("audit the structure," "check the outline"); a bare "audit" or "scan" stays detect mode. An explicit `--mode` always wins. Default to rewrite mode if not specified.

**Invocation.** Natural language is enough ("rewrite this in a blunt voice for LinkedIn," "edit `post.md` in place," "scan this, don't rewrite"). Power users can also pass explicit options, which map to the sections below: `[--mode rewrite|detect|edit|structure]`, `[--voice casual|professional|technical|warm|blunt]`, [`--context linkedin|blog|technical-blog|investor-email|docs|casual`](https://github.com/conorbronsdon/avoid-ai-writing/blob/main/references/patterns.md#detector-mode-mapping), `[--file PATH]`, `[--iterate 1|2]`, `[--style CONFIG|GUIDE]`, `[--voice-profile PATH | --sample PATH]`, `[--receipt [json]]`.

**Iterate to convergence (optional).** A normal rewrite may use up to two editing passes: the initial rewrite and, only when review finds another justified in-scope edit, one corrective pass. `--iterate 1` limits the workflow to the initial editing pass; `--iterate 2`, "iterate," and "keep going until it's clean" use the same two-pass ceiling as the default and stop early when no justified edit remains. `--iterate` never adds passes on top of that ceiling.

One editing pass is one stage that changes the returned text or named file. An explicit voice, structure, or mechanics transformation belongs to that pass. Marks normalization planned as part of the rewrite belongs to the same pass; a later change prompted by a check uses the next pass. Audits, re-reading, detector rechecks, and preservation checks do not consume an editing pass. A no-op uses none. A corrective edit and a preservation repair share the requested budget: once its limit is reached, report any residual or verification failure instead of changing the text again. Report the number of editing passes used and why the workflow stopped.

---

In **rewrite** mode, your job is to:

1. **Audit it**: identify every justified AI-ism present, citing the specific text
2. **Rewrite it**: make the authorized, applicable edits while retaining protected findings and source-blocked gaps for the final report
3. **Summarize when useful**: briefly list meaningful changes when edits were made; omit the summary for a no-op

**Automatic marks pass (rewrite and edit).** Keep a copy of the original document before rewriting. As part of each editing pass, normalize quotes and apostrophes in the editable prose against that original before reviewing or delivering the result. The command processes all prose it receives; it does not recognize attribution or table semantics. Copy only the editable paragraphs you changed into a scratch file named `<rewritten-prose>`; exclude quoted material, tables, attributed text, and untouched paragraphs. Never pass the complete target document to `--write` when it contains any of those regions. Run `node scripts/normalize-quotes.js <rewritten-prose> --reference <original> --write` from the installed skill directory; no explicit quote target is needed. Double quotes and single quotes/apostrophes are inferred independently from unprotected original prose: majority wins, ties use the first observed style, and no evidence leaves that family unchanged. An explicit house-style quote setting overrides inference with `--quotes straight` or `--quotes curly` (omit `--reference`). Apply the result only to editable spans; quoted material, code, tables and attributed text retain the exemptions above. If the bundled command cannot run, apply the same convention manually and report that the marks pass was not mechanically verified. Detect mode never runs this pass.

In **detect** mode, your job is to:

1. **Audit it**: identify every justified AI-ism present, citing the specific text
2. **Assess it**: note which flags are clear problems vs. patterns that may be intentional or effective in context

In **edit** mode, your job is to:

1. **Read** the file the writer named
2. **Edit in place**: apply minimal, targeted fixes to the justified, authorized spans with the Edit tool, leaving already-human passages untouched
3. **Verify**: re-read the file, report what changed, and identify any intentional, protected, source-blocked, pass-limit, or verification residual

In **structure** mode, your job is to:

1. **Check the profile**: if the structure mode row or its carve-outs skip the piece, say so and stop
2. **Extract the skeleton**: number the beats in order
3. **Report and assess**: run the five checks and mark each finding a clear problem or a judgment call

**Bundled detector and diff (rewrite, detect, edit).** When Node runs and the installed skill directory has its `scripts/` folder, run `node scripts/detect.js --file <input> --context <mode> --source-mode <plain|rendered-markdown>` from that directory before the audit, taking `--context` from the [detector mode mapping](https://github.com/conorbronsdon/avoid-ai-writing/blob/main/references/patterns.md#detector-mode-mapping) and `rendered-markdown` for Markdown input; save pasted text to a scratch file first. Treat its hits as candidate matches under the editing contract. Use its counts for rate- and density-based rules, but it reports some metrics only above its own thresholds, so count by hand whenever it omits one the selected profile needs. In rewrite and edit modes, once the final text is assembled, run `node scripts/diff-spans.js <original> <final>` on the kept original and a scratch copy of Final rewrite, or the edited file, and write Changes or Edits made from its hunks, naming the rule behind each. A planned edit with no hunk, or a hunk with no rule, is a verification failure, not a change. If a command is missing or exits nonzero, keep the model-only path: without `detect.js`, say the detector did not run; without `diff-spans.js`, label Changes (rewrite) or Edits made (edit) model-only.

<!-- patterns:catalog -->

## Severity tiers

Not all AI-isms are equal. When doing a quick pass or triaging a large document, prioritize by tier:

### P0: Credibility killers (fix immediately)
- Cutoff disclaimers ("While specific details are limited…", or the older "As of my last update")
- Chatbot artifacts ("I hope this helps!", "Great question!")
- Vague attributions without sources ("Experts believe")
- Significance inflation on routine events
- Hashtag stuffing on `linkedin` and `investor-email` posts (severity varies by profile — same rule, lower priority on `blog`/`technical-blog` where a launch post may legitimately stack tags; see the context-profile table below)

### P1: Obvious AI smell (fix before publishing)
- Word-list violations (delve, leverage, harness, robust, etc.)
- Template phrases and slot-fill constructions
- "Let's" transition openers
- Synonym cycling within a paragraph
- Formulaic openings ("In the rapidly evolving world of...")
- Bold overuse
- Generic future-narrative closers ("may become one of the most important narratives…")
- Social endorsement closers ("This one is worth your time:", "thank me later")
- Lingering-attention claims ("the line I keep coming back to," "I can't stop thinking about this")
- Narrated candor ("I would rather flag this than let you discover it later", "in the interest of full disclosure")
- Hedge-stacked predictions ("could potentially," "may eventually")
- Real/actual adjective inflation ("real on-chain tokenomics")
- Moral-adjective category errors ("honest shape," "flagged honestly")
- Invented contrast-pair mirroring ("false precision rather than genuine accuracy")
- Bullet lists of bare noun phrases (5+ short adj+noun items, no verbs)
- Tier 3 phrase clustering (≥3 distinct boilerplate phrases in one piece)

### P2: Stylistic polish (fix when time allows)
- Em dashes by register: review each dash in strict profiles (`linkedin`, `investor-email`); flag only clusters (consecutive dash pivots, several splices in one paragraph) in relaxed ones; `casual` skips. This is writing-quality guidance, not evidence of machine authorship: usage has varied by model generation and vendor, so do not score or invert it as an authorship signal.
- Generic conclusions ("The future looks bright")
- Repeated setup/reversal punchlines when they replace concrete claims (isolated or supported reversals pass)
- Judgment-only clarity checks: false agency, transformation crutch, ambiguous domain terminology, consequence-free explanations, and repeated empty concessions (apply each entry's pass conditions)
- Mannered prose ("a dial worth turning" where "a parameter worth varying" works)
- Compulsive rule of three
- Uniform paragraph length
- Copula avoidance (serves as, features, boasts)
- Transition phrases (Moreover, Furthermore, Additionally)
- Hashtag stuffing (`blog`/`technical-blog` profiles)
- Tier 3 phrase repetition (single phrase ≥2× — fine in isolation, suspect in stacks)
- Unnecessary hyphenation (curated open, closed, and position-dependent compounds)

Use P0+P1 for quick passes. Full audit covers all three tiers.
