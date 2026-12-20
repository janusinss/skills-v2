import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  repoRoot,
  bundleRoot,
  sourceRoot,
  filesIn,
  slash,
  json,
  sha256,
  payloadData,
  payloadHash,
  payloadHashCached,
  rawHashCached,
  writeIfChanged,
  assertNoSymlinkAncestors,
  snapshotSource,
  isBundleExcluded,
  parseFrontmatter
} from './lib.mjs';
import { invalidateHashCachePath } from '../hash-cache.mjs';
import {
  convertSkill,
  convertAgent,
  adaptMarkdown,
  generateClaudeMd,
  formatDesignerPolicy,
  formatDesignerSwarmRule,
  adaptPlaywrightRunner
} from './convert.mjs';

const customCommands = {
  'swarm.md': `---
description: Coordinate parallel Agent subagents with disjoint file ownership, worktree isolation, and Advisor-First lean roster routing
---
Follow [.claude/rules/swarm.md](.claude/rules/swarm.md) to orchestrate parallel \`Agent\` subagents for: $ARGUMENTS.
1. Run the coordinator on \`sonnet\` (preserving the user's UI effort; zero \`model:\` frontmatter) with \`"advisorModel": "opus"\` configured in user-global \`~/.claude/settings.json\`.
2. Decompose the task into disjoint file-ownership slices and launch parallel writers with \`isolation: "worktree"\` (read-only scouts, reviewers, and evaluators run without worktree isolation).
3. Route specialists by Advisor-First frontmatter defaults (\`Rung 1–2: sonnet high\`, \`Rung 3: sonnet medium\`, \`Rung 4: haiku high\`, inheriting user \`"advisorModel": "opus"\`), reserving per-invocation \`Agent(model: "opus")\` strictly for Strike-2 escalations after Opus advisor guidance.
4. Rely on the native \`SubagentStop\` hook (\`node .claude/scripts/swarm-subagent-guard.cjs\`) for completion reporting, integrate completed worktree changes, and run verification before finishing.
`,
  'plan.md': `---
description: Deconstruct a feature or refactoring task into atomic steps using @architect
---
Invoke the @architect subagent to create a Phase 1 implementation checklist for: $ARGUMENTS. Follow the operating rules in CLAUDE.md (Action-first on Line 1, numbered bounded atomic steps, max 5 items per group).
`,
  'tdd.md': `---
description: Author failing unit and integration tests before implementation using @tdd-guide
---
Invoke the @tdd-guide subagent to author Phase 2 test specifications for: $ARGUMENTS. Enforce RED state before writing feature code.
`,
  'audit.md': `---
description: Run adversarial security and silent-failure audit using @security-auditor and @code-reviewer
---
Run a defensive audit on recent changes. First, invoke @security-auditor to check for injection, auth, and OWASP vulnerabilities. Then invoke @code-reviewer for a silent-failure pass (applying [.claude/skills/code-review-checklist/references/silent-failures.md](.claude/skills/code-review-checklist/references/silent-failures.md)) to catch swallowed errors and missing telemetry.
`,
  'review.md': `---
description: Review code quality, stack conventions, and silent failures using @code-reviewer
---
Invoke @code-reviewer to review code quality, stack conventions, and silent failures on recent changes.
- In Harness Mode, also verify \`harness.mjs surface check --edition claude\` and active contract receipts.
- In Designer Mode, also cross-check \`designer-craft-gate.cjs\`, \`impeccable detect\`, and \`avoid-ai-writing-gate.js\` findings.
`,
  'eval.md': `---
description: Grade task delivery against 5-axis quality rubric using @agent-evaluator
---
Invoke the @agent-evaluator subagent to evaluate task delivery across accuracy, completeness, clarity, actionability, and conciseness.
- In Harness Mode, include \`harness.mjs surface check --edition claude\` and use \`harness.mjs ab prepare|resolve\` for blinded candidate comparisons.
- In Designer Mode, include \`designer-craft-gate.cjs\` and 5-viewport \`UI_Always.md\` visual verification evidence.
`,
  'contract.md': `---
description: Initialize a pre-flight task contract and adaptive worktree using harness.mjs
---
Initialize a scoped task contract before editing files for: $ARGUMENTS.
1. Use @explorer (fast reconnaissance) and @architect to identify exact allowed file globs and acceptance commands.
2. Execute \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs contract init --task <id> --allow "<globs>" --cmd "<commands>" [--mode <adaptive|worktree|in-tree>]\`.
3. For multi-file or parallel work, spawn an isolated worktree via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs worktree spawn --task <id>\`.
`,
  'verify.md': `---
description: Run deterministic receipt verification and cold-context @skeptic evaluation
---
Execute deterministic receipt verification and cold-context Skeptic review for: $ARGUMENTS.
1. Run \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs verify run --task <id> [--parallel]\` and verify harness integrity via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs surface check --edition claude\`.
2. Generate the sanitized brief via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs skeptic-packet --task <id> [--strict-boundary]\`.
3. Invoke @skeptic on \`.harness/context/<id>-brief.json\` (Contract + Raw Diff + Receipt only, zero author commentary) and pipe its JSON verdict into \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs stamp-skeptic --task <id> --from-json -\`.
4. When comparing candidate variants, run blinded baseline-inclusive selection via \`harness.mjs ab prepare --task <id> --include-base\` and unblind the winner with \`harness.mjs ab resolve --task <id> --choice <slot>\`.
`,
  'flywheel.md': `---
description: Record a regression guardrail or positive exemplar into the Calibrated Dual-Store Memory Flywheel and checkpoint progress
---
Record a failure root cause, positive exemplar, or invariant and checkpoint task progress for: $ARGUMENTS (or use \`/learn\` for quick bidirectional insight capture).
1. Stage first via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel record --task <id> --kind <regression|exemplar> --source <skeptic|verify|evaluator|user|swarm> --domain <domain> --scope-type <invariant|domain> --attribution <verified|isolated|confounded> --cue "<trigger>" --cause "<root_cause_or_context>" --repro "<cmd>" --rule "<concrete_rule>"\`.
2. Replay and gate promotion: run \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel test --id <id>\` before \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel promote --id <id>\` (when no repro script applies, pass \`--force-manual --evidence "<citation>"\` instead of unverified \`--promote\`).
3. Maintain signal hygiene: vote outcomes via \`flywheel feedback --id <id> --vote <helpful|harmful>\`, graduate \`>= 3\`-hit domains via \`flywheel digest --graduate <domain> --edition claude\`, prune stale items via \`flywheel prune\`, and validate via \`surface check --edition claude\`.
4. Update \`.harness/PROGRESS.md\` via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs checkpoint --task <id> --step "<completed_step>"\`.
`,
  'learn.md': `---
description: Record a bidirectional positive exemplar or negative anti-pattern into the Memory Flywheel
---
Follow [.claude/skills/learn/SKILL.md](.claude/skills/learn/SKILL.md) to capture a reusable insight for: $ARGUMENTS.
1. Classify the insight as a positive **exemplar** (verified technique, pattern, or workflow to repeat) or negative **regression** (bug root cause, user correction, or guardrail to prevent).
2. Stage first via \`node .claude/skills/continuous-agent-loop/scripts/harness.mjs flywheel record --kind <regression|exemplar> --source user --domain <domain> --scope-type <invariant|domain> --attribution <verified|isolated|confounded> --cue "<trigger>" --cause "<context>" --repro "<cmd>" --rule "<concrete_rule>"\` (or stage directly under Section 5 of \`.claude/rules/learned-invariants.md\` when running without the harness script).
3. Replay and gate promotion: run \`flywheel test --id <id>\` before \`flywheel promote --id <id>\` (when no repro script applies, pass \`--force-manual --evidence "<citation>"\`; never use unverified \`--promote\`).
4. Maintain memory hygiene: vote outcomes via \`flywheel feedback --id <id> --vote <helpful|harmful>\`, graduate \`>= 3\`-hit domains via \`flywheel digest --graduate <domain> --edition claude\`, run \`flywheel prune\`, and validate with \`surface check --edition claude\`.
`,
  'frontend.md': `---
description: Apply UI direction, visual hierarchy, Track A/B/C tie-breakers, Variant Lab, and craft gates from frontend.md
---
Prioritize and follow [.claude/rules/frontend.md](.claude/rules/frontend.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'ui-always.md': `---
description: Enforce CSS hygiene, viewport overflow checks, 8 control states, and 5-viewport browser verification from UI_Always.md
---
Prioritize and follow [.claude/rules/UI_Always.md](.claude/rules/UI_Always.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'motion.md': `---
description: Apply the 3-Track motion router, React 19/GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion from MOTION.md
---
Prioritize and follow [.claude/rules/MOTION.md](.claude/rules/MOTION.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'seo.md': `---
description: Apply technical SEO, JSON-LD/OG metadata, programmatic and comparison pages, CWV indexability, and copy rules from seo.md
---
Prioritize and follow [.claude/rules/seo.md](.claude/rules/seo.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'starting-brandnew.md': `---
description: Run the greenfield 7-phase web app design and build pipeline from starting-brandnew.md
---
Prioritize and follow [.claude/rules/starting-brandnew.md](.claude/rules/starting-brandnew.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'starting-existing.md': `---
description: Run the existing codebase audit, DESIGN.md extraction, and remediation pipeline from starting-existing.md
---
Prioritize and follow [.claude/rules/starting-existing.md](.claude/rules/starting-existing.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'backend.md': `---
description: Enforce backend architecture, connection pooling, schema integrity, transactions, and observability from backend.md
---
Prioritize and follow [.claude/rules/backend.md](.claude/rules/backend.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'security.md': `---
description: Enforce application security, auth/sessions, IDOR/RBAC, uploads, SSRF, and CSP/XSS defenses from security.md
---
Prioritize and follow [.claude/rules/security.md](.claude/rules/security.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`,
  'pentest.md': `---
description: Run authorized dynamic pentesting, Strix vulnerability scans, and pre-release critical-journey QA from penetrating-and-testing.md
---
Prioritize and follow [.claude/rules/penetrating-and-testing.md](.claude/rules/penetrating-and-testing.md) for: $ARGUMENTS.
Stay lightweight by loading only the 0–1 matching specialist skills referenced in that rule on demand.
`
};

/** Recursively remove empty subdirectories bottom-up under dir, preserving dir itself. */
function pruneEmptyDirs(dir, isRoot = true) {
  if (!fs.existsSync(dir)) return false;
  let hasRemaining = false;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!pruneEmptyDirs(path.join(dir, entry.name), false)) hasRemaining = true;
    } else {
      hasRemaining = true;
    }
  }
  if (!isRoot && !hasRemaining) {
    fs.rmdirSync(dir);
    return true;
  }
  return false;
}

/** Build native Claude Code hooks JSON independently of AGY's hooks.md schema. */
function buildClaudeHooks({ designer = false } = {}) {
  const subagentStop = [
    {
      matcher: '',
      hooks: [
        {
          type: 'command',
          command: 'node .claude/scripts/swarm-subagent-guard.cjs',
          timeout: 10,
          statusMessage: 'Validating subagent completion report'
        }
      ]
    }
  ];

  if (designer) {
    return {
      description: 'Pure creative UI/UX hooks (Designer mode). Install at .claude/hooks.json in a trusted target project and review them in Claude Code before use.',
      hooks: {
        PostToolUse: [
          {
            matcher: 'Edit|Write|MultiEdit|NotebookEdit|mcp__.*apply_edits',
            hooks: [
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs impeccable',
                timeout: 5,
                statusMessage: 'Checking UI changes'
              },
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs craft-gate-edit',
                timeout: 5,
                statusMessage: 'Checking UI craft and anti-slop rules'
              }
            ]
          }
        ],
        Stop: [
          {
            hooks: [
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs impeccable',
                timeout: 30,
                statusMessage: 'Design deep pass'
              },
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs craft-gate-stop',
                timeout: 15,
                statusMessage: 'Running deterministic designer craft and slop gate'
              },
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs tasteskill-gate',
                timeout: 600,
                statusMessage: 'Running tasteskill frontend gate'
              },
              {
                type: 'command',
                command: 'node .claude/scripts/designer-hook.cjs avoid-ai-writing',
                timeout: 15,
                statusMessage: 'Checking modified Markdown prose (avoid-ai-writing)'
              }
            ]
          }
        ],
        SubagentStop: subagentStop
      }
    };
  }

  return {
    description: 'Pure engineering Harness hooks (Harness mode). Install at .claude/hooks.json in a trusted target project and review them in Claude Code before use.',
    hooks: {
      SessionStart: [
        {
          matcher: '',
          hooks: [
            {
              type: 'command',
              command: 'node .claude/scripts/memory-brief.cjs',
              timeout: 10,
              statusMessage: 'Loading active memory brief'
            }
          ]
        }
      ],
      PreToolUse: [
        {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit|mcp__.*apply_edits',
          hooks: [
            {
              type: 'command',
              command: 'node .claude/scripts/harness-hook.cjs sensor',
              timeout: 5,
              statusMessage: 'Checking harness contract scope'
            }
          ]
        }
      ],
      PostToolUse: [
        {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit|mcp__.*apply_edits',
          hooks: [
            {
              type: 'command',
              command: 'node .claude/scripts/harness-hook.cjs sensor',
              timeout: 5,
              statusMessage: 'Auditing post-edit scope boundary'
            },
            {
              type: 'command',
              command: 'node .claude/scripts/harness-hook.cjs code-gate-edit',
              timeout: 5,
              statusMessage: 'Checking backend, security, and test quality gates'
            }
          ]
        }
      ],
      Stop: [
        {
          hooks: [
            {
              type: 'command',
              command: 'node .claude/scripts/harness-hook.cjs verify',
              timeout: 10,
              statusMessage: 'Verifying harness receipt & progress checkpoint'
            },
            {
              type: 'command',
              command: 'node .claude/scripts/harness-hook.cjs code-gate-stop',
              timeout: 15,
              statusMessage: 'Running deterministic harness code gate'
            }
          ]
        }
      ],
      SubagentStop: subagentStop
    }
  };
}

export function buildClaudeBundle() {
  assertNoSymlinkAncestors(bundleRoot);
  const before = snapshotSource({ force: true });
  const sourceFiles = filesIn(sourceRoot);
  const skillFiles = sourceFiles.filter(file => path.basename(file) === 'SKILL.md');

  const canonicalNames = new Map();
  const duplicates = new Map();
  for (const file of skillFiles.sort((a, b) => a.length - b.length || a.localeCompare(b))) {
    const { frontmatter } = parseFrontmatter(fs.readFileSync(file, 'utf8'), file);
    if (canonicalNames.has(frontmatter.name)) duplicates.set(file, path.join(path.dirname(file), 'REFERENCE.md'));
    else canonicalNames.set(frontmatter.name, file);
  }

  const previousPath = path.join(bundleRoot, 'manifest.json');
  const previous = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath, 'utf8')) : { files: {} };
  const outputs = new Map();
  const records = {};
  let discoverableSkills = 0;
  let topLevelSkills = 0;
  let discoverableAgents = 0;
  const templates = path.join(repoRoot, 'tools/claude/templates');

  function add(relative, content, source) {
    if (outputs.has(relative)) throw new Error(`Output collision: ${relative}`);
    const data = payloadData(content);
    outputs.set(relative, data);
    const sourceRelative = source ? slash(path.relative(repoRoot, source)) : null;
    records[relative] = {
      source: sourceRelative,
      sourceHash: sourceRelative && before.files[sourceRelative] !== undefined
        ? before.files[sourceRelative]
        : source ? payloadHashCached(source) : sha256(data),
      outputHash: sha256(data)
    };
  }

  // 1. Process all source files from .agents
  for (const source of sourceFiles) {
    const originalRelative = slash(path.relative(sourceRoot, source));
    if (originalRelative === 'hooks.example.json' || originalRelative === 'hooks.impeccable.example.json' || originalRelative === 'hooks.json' || isBundleExcluded(originalRelative)) continue;

    // Convert Skills
    if (duplicates.has(source)) {
      const { text } = convertSkill(fs.readFileSync(source, 'utf8'), source);
      add(slash(path.relative(sourceRoot, duplicates.get(source))), text, source);
    } else if (path.basename(source) === 'SKILL.md') {
      const { text } = convertSkill(fs.readFileSync(source, 'utf8'), source);
      add(originalRelative, text, source);
      discoverableSkills++;
      if (path.dirname(path.dirname(source)) === path.join(sourceRoot, 'skills')) topLevelSkills++;
    }
    // Convert Subagents
    else if (originalRelative.startsWith('agents/') && source.endsWith('.md')) {
      const { text } = convertAgent(fs.readFileSync(source, 'utf8'), source);
      add(originalRelative, text, source);
      discoverableAgents++;
    }
    // Convert Rules
    else if (originalRelative.startsWith('rules/') && source.endsWith('.md')) {
      const name = path.basename(source);
      const override = path.join(templates, 'rules', name);
      const input = fs.existsSync(override) ? override : source;
      let rawText = fs.readFileSync(input, 'utf8');
      if (!fs.existsSync(override)) {
        rawText = rawText.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n*/, '');
      }
      const text = adaptMarkdown(rawText, source);
      add(originalRelative, text, input);
    }
    // Supporting files (scripts, references, assets, etc.)
    else if (originalRelative === 'skills/playwright-skill/run.js') {
      add(originalRelative, adaptPlaywrightRunner(fs.readFileSync(source, 'utf8')), source);
    } else {
      let content = fs.readFileSync(source);
      if (source.endsWith('.md') || source.endsWith('.txt') || source.endsWith('.json') || source.endsWith('.js') || source.endsWith('.mjs')) {
        const text = adaptMarkdown(content.toString('utf8'), source);
        content = Buffer.from(text);
      }
      add(originalRelative, content, source);
    }
  }

  // 2. Add custom slash commands into .claude/commands/
  for (const [cmdFile, cmdContent] of Object.entries(customCommands)) {
    add(`commands/${cmdFile}`, cmdContent, null);
  }

  // 2b. Emit Claude-specific swarm rule (Harness + Designer variant) and hook scripts
  const swarmRuleSource = path.join(templates, 'rules/swarm.md');
  if (fs.existsSync(swarmRuleSource)) {
    const swarmRuleText = adaptMarkdown(fs.readFileSync(swarmRuleSource, 'utf8'), path.join(sourceRoot, 'rules/swarm.md'));
    add('rules/swarm.md', swarmRuleText, swarmRuleSource);
    add('swarm.designer.md', formatDesignerSwarmRule(swarmRuleText), swarmRuleSource);
  }
  const swarmGuardSource = path.join(templates, 'scripts/swarm-subagent-guard.cjs');
  if (fs.existsSync(swarmGuardSource)) {
    add('scripts/swarm-subagent-guard.cjs', fs.readFileSync(swarmGuardSource), swarmGuardSource);
  }
  const memoryBriefSource = path.join(templates, 'scripts/memory-brief.cjs');
  if (fs.existsSync(memoryBriefSource)) {
    add('scripts/memory-brief.cjs', fs.readFileSync(memoryBriefSource), memoryBriefSource);
  }
  const harnessHookSource = path.join(templates, 'scripts/harness-hook.cjs');
  if (fs.existsSync(harnessHookSource)) {
    add('scripts/harness-hook.cjs', fs.readFileSync(harnessHookSource), harnessHookSource);
  }
  const designerHookSource = path.join(templates, 'scripts/designer-hook.cjs');
  if (fs.existsSync(designerHookSource)) {
    add('scripts/designer-hook.cjs', fs.readFileSync(designerHookSource), designerHookSource);
  }

  // 3. Add modes.json, profiles.json, project.gitignore, and hook examples
  const modesSource = path.join(repoRoot, 'tools/modes.json');
  if (fs.existsSync(modesSource)) {
    add('modes.json', fs.readFileSync(modesSource), modesSource);
  }
  const profilesSource = path.join(path.dirname(fileURLToPath(import.meta.url)), 'profiles.json');
  if (fs.existsSync(profilesSource)) {
    add('profiles.json', fs.readFileSync(profilesSource), profilesSource);
  }
  const gitignoreSource = path.join(path.dirname(fileURLToPath(import.meta.url)), 'project.gitignore');
  if (fs.existsSync(gitignoreSource)) {
    add('project.gitignore', fs.readFileSync(gitignoreSource), gitignoreSource);
  }
  const hooksSource = path.join(sourceRoot, 'hooks.example.json');
  if (fs.existsSync(hooksSource)) {
    add('hooks.example.json', json(buildClaudeHooks({ designer: false })), hooksSource);
    add('hooks.impeccable.example.json', json(buildClaudeHooks({ designer: true })), hooksSource);
  }

  // 4. Generate root CLAUDE.md (Harness) and CLAUDE.designer.md (Designer) from AGENTS.md
  const agentsMdSource = path.join(repoRoot, 'AGENTS.md');
  const agentsMdRaw = fs.readFileSync(agentsMdSource, 'utf8');
  const claudeMdContent = generateClaudeMd(agentsMdRaw, 'harness');
  const claudeDesignerContent = formatDesignerPolicy(agentsMdRaw);
  writeIfChanged(path.join(repoRoot, 'CLAUDE.md'), claudeMdContent);
  add('CLAUDE.md', claudeMdContent, agentsMdSource);
  add('CLAUDE.designer.md', claudeDesignerContent, agentsMdSource);

  // 5. Handle retired files from previous bundle
  const retired = [];
  for (const old of Object.keys(previous.files || {})) {
    if (outputs.has(old)) continue;
    const absolute = path.join(bundleRoot, old);
    assertNoSymlinkAncestors(absolute);
    if (fs.existsSync(absolute)) retired.push(absolute);
  }

  // 6. Write new or changed outputs and purge retired files
  for (const [relative, data] of outputs) {
    const absolute = path.join(bundleRoot, relative);
    let unchanged = false;
    try {
      const st = fs.lstatSync(absolute);
      if (st.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${absolute}`);
      if (st.isFile() && rawHashCached(absolute, st) === records[relative].outputHash) {
        unchanged = true;
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (!unchanged) {
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      fs.writeFileSync(absolute, data);
      invalidateHashCachePath(absolute);
    }
  }
  for (const file of retired) {
    fs.unlinkSync(file);
    invalidateHashCachePath(file);
  }
  if (retired.length) pruneEmptyDirs(bundleRoot);

  // 7. Write manifest
  const manifest = {
    generatedBy: 'tools/claude/build.mjs',
    formatVersion: 1,
    hashing: 'sha256-lf-text',
    checkedOn: new Date().toISOString().split('T')[0],
    originalSnapshot: before,
    originalPreserved: true,
    summary: {
      topLevelSkills,
      discoverableSkills,
      duplicatesPreservedAsReferences: duplicates.size,
      discoverableAgents,
      rules: [...outputs.keys()].filter(k => k.startsWith('rules/') && k.endsWith('.md')).length,
      customCommands: Object.keys(customCommands).length,
      generatedFiles: outputs.size
    },
    duplicateReferences: Object.fromEntries([...duplicates].map(([from, to]) => [slash(path.relative(sourceRoot, from)), slash(path.relative(sourceRoot, to))])),
    files: records
  };
  writeIfChanged(previousPath, json(manifest));
  return manifest.summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(json(buildClaudeBundle()));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
