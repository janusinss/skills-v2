import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleRoot, sourceRoot, repoRoot, filesIn, parseSkill, snapshotSource, slash, json, sha256, payloadData, payloadHash, payloadHashCached, rawHashCached, writeIfChanged, assertNoSymlinkAncestors, isBundleExcluded } from './lib.mjs';
import { invalidateHashCachePath } from '../hash-cache.mjs';
import {
  convertSkill,
  openaiMetadata,
  yamlText,
  readOriginalMetadata,
  adaptMarkdown,
  adaptPlaywrightRunner,
  compileCodexPolicy,
  formatDesignerSwarmRule,
  generateCodexAgentToml
} from './convert.mjs';
import { localCodexIgnoreEntries } from './gitignore.mjs';

const codexRuleSkills = [
  {
    name: 'frontend',
    ruleFile: 'frontend.md',
    displayName: 'Frontend',
    shortDescription: 'UI direction, hierarchy, Track A/B/C, Variant Lab & craft',
    description: 'Apply frontend.md UI direction, visual hierarchy, Track A/B/C tie-breakers, Variant Lab, and craft gates. Invoke explicitly via $frontend for UI design or implementation tasks.'
  },
  {
    name: 'ui-always',
    ruleFile: 'UI_Always.md',
    displayName: 'UI Always',
    shortDescription: 'CSS hygiene, overflow, 8 control states & 5-viewport QA',
    description: 'Enforce UI_Always.md CSS hygiene, viewport overflow guards, 8 control states, and 5-viewport browser verification. Invoke explicitly via $ui-always for layout or styling work.'
  },
  {
    name: 'motion',
    ruleFile: 'MOTION.md',
    displayName: 'Motion',
    shortDescription: '3-Track motion router, React 19/GSAP, GPU & reduced-motion',
    description: 'Apply MOTION.md 3-Track motion routing, React 19 and GSAP lifecycle rules, GPU hygiene, and surgical reduced-motion fallbacks. Invoke explicitly via $motion for animation work.'
  },
  {
    name: 'seo',
    ruleFile: 'seo.md',
    displayName: 'SEO',
    shortDescription: 'Technical SEO, JSON-LD/OG, CWV indexability & copy rules',
    description: 'Apply seo.md technical SEO, JSON-LD and Open Graph metadata, programmatic and comparison pages, Core Web Vitals indexability, and editorial copy rules. Invoke explicitly via $seo.'
  },
  {
    name: 'starting-brandnew',
    ruleFile: 'starting-brandnew.md',
    displayName: 'Starting Brandnew',
    shortDescription: 'Greenfield 7-phase web app design and build pipeline',
    description: 'Run the starting-brandnew.md greenfield 7-phase web app design and build pipeline from concept to verified delivery. Invoke explicitly via $starting-brandnew for new apps.'
  },
  {
    name: 'starting-existing',
    ruleFile: 'starting-existing.md',
    displayName: 'Starting Existing',
    shortDescription: 'Existing codebase audit, DESIGN.md & remediation pipeline',
    description: 'Run the starting-existing.md existing codebase audit, DESIGN.md token extraction, and remediation pipeline. Invoke explicitly via $starting-existing for brownfield apps.'
  },
  {
    name: 'backend',
    ruleFile: 'backend.md',
    displayName: 'Backend',
    shortDescription: 'Backend architecture, pooling, schema & observability',
    description: 'Enforce backend.md backend architecture, connection pooling, schema integrity, transactions, and observability standards. Invoke explicitly via $backend for server or data work.'
  },
  {
    name: 'security',
    ruleFile: 'security.md',
    displayName: 'Security',
    shortDescription: 'AppSec, auth/sessions, IDOR/RBAC, SSRF & CSP/XSS rules',
    description: 'Enforce security.md application security standards across auth, sessions, IDOR/RBAC, uploads, SSRF, and CSP/XSS defenses. Invoke explicitly via $security for hardening or review.'
  },
  {
    name: 'pentest',
    ruleFile: 'penetrating-and-testing.md',
    displayName: 'Pentest',
    shortDescription: 'Authorized pentesting, Strix scans & critical-journey QA',
    description: 'Run penetrating-and-testing.md authorized dynamic pentesting, Strix vulnerability scans, and pre-release critical-journey QA. Invoke explicitly via $pentest for security testing.'
  }
];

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

/** Build native Codex hooks JSON independently of AGY's hooks.md schema. */
function buildCodexHooks({ designer = false } = {}) {
  if (designer) {
    return {
      description: 'Pure creative UI/UX Designer hooks (Impeccable, designer-craft-gate, design-taste-frontend, and avoid-ai-writing). Install at .codex/hooks.json in a trusted target project and review them in Codex before use.',
      hooks: {
        PostToolUse: [
          {
            matcher: 'Edit|Write|apply_patch|.*apply_edits|call_mcp_tool',
            hooks: [
              {
                type: 'command',
                command: 'node .codex/scripts/designer-hook.cjs impeccable',
                commandWindows: 'node .codex/scripts/designer-hook.cjs impeccable',
                timeout: 5,
                statusMessage: 'Checking UI changes'
              },
              {
                type: 'command',
                command: 'node .codex/scripts/designer-hook.cjs craft-gate-edit',
                commandWindows: 'node .codex/scripts/designer-hook.cjs craft-gate-edit',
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
                command: 'node .codex/scripts/designer-hook.cjs impeccable',
                commandWindows: 'node .codex/scripts/designer-hook.cjs impeccable',
                timeout: 30,
                statusMessage: 'Design deep pass'
              },
              {
                type: 'command',
                command: 'node .codex/scripts/designer-hook.cjs craft-gate-stop',
                commandWindows: 'node .codex/scripts/designer-hook.cjs craft-gate-stop',
                timeout: 15,
                statusMessage: 'Running deterministic designer craft and slop gate'
              },
              {
                type: 'command',
                command: 'node .codex/scripts/designer-hook.cjs tasteskill-gate',
                commandWindows: 'node .codex/scripts/designer-hook.cjs tasteskill-gate',
                timeout: 600,
                statusMessage: 'Running tasteskill frontend gate'
              },
              {
                type: 'command',
                command: 'node .codex/scripts/designer-hook.cjs avoid-ai-writing',
                commandWindows: 'node .codex/scripts/designer-hook.cjs avoid-ai-writing',
                timeout: 15,
                statusMessage: 'Checking modified Markdown prose (avoid-ai-writing)'
              }
            ]
          }
        ]
      }
    };
  }

  return {
    description: 'Pure engineering Harness hooks (PreToolUse/PostToolUse scope guard and Stop receipt check). Install at .codex/hooks.json in a trusted target project and review them in Codex before use.',
    hooks: {
      PreToolUse: [
        {
          matcher: 'Edit|Write|apply_patch|.*apply_edits|call_mcp_tool',
          hooks: [
            {
              type: 'command',
              command: 'node .codex/scripts/harness-hook.cjs sensor',
              commandWindows: 'node .codex/scripts/harness-hook.cjs sensor',
              timeout: 5,
              statusMessage: 'Checking harness contract scope'
            }
          ]
        }
      ],
      PostToolUse: [
        {
          matcher: 'Edit|Write|apply_patch|.*apply_edits|call_mcp_tool',
          hooks: [
            {
              type: 'command',
              command: 'node .codex/scripts/harness-hook.cjs sensor',
              commandWindows: 'node .codex/scripts/harness-hook.cjs sensor',
              timeout: 5,
              statusMessage: 'Auditing post-edit scope boundary'
            },
            {
              type: 'command',
              command: 'node .codex/scripts/harness-hook.cjs code-gate-edit',
              commandWindows: 'node .codex/scripts/harness-hook.cjs code-gate-edit',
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
              command: 'node .codex/scripts/harness-hook.cjs verify',
              commandWindows: 'node .codex/scripts/harness-hook.cjs verify',
              timeout: 10,
              statusMessage: 'Verifying harness receipt & progress checkpoint'
            },
            {
              type: 'command',
              command: 'node .codex/scripts/harness-hook.cjs code-gate-stop',
              commandWindows: 'node .codex/scripts/harness-hook.cjs code-gate-stop',
              timeout: 15,
              statusMessage: 'Running deterministic harness code gate'
            }
          ]
        }
      ]
    }
  };
}

/** Build project.gitignore from localCodexIgnoreEntries + root .gitignore without AGY leaks or duplicate entries. */
function buildProjectGitignore(rootIgnoreText) {
  const covered = new Set();
  for (const entry of localCodexIgnoreEntries) {
    covered.add(entry);
    if (entry.startsWith('/')) covered.add(entry.slice(1));
  }
  const sections = rootIgnoreText.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd().split(/\n\s*\n/);
  const keptSections = [];
  for (const section of sections) {
    const rawLines = section.split('\n');
    const kept = [];
    let hasRule = false;
    for (const line of rawLines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        kept.push(line);
        continue;
      }
      if (trimmed === '/.agents/hooks.json' || trimmed.startsWith('/.agents/') || trimmed.startsWith('.agents/')) continue;
      if (covered.has(trimmed) || (trimmed.startsWith('/') && covered.has(trimmed.slice(1)))) continue;
      covered.add(trimmed);
      if (trimmed.startsWith('/')) covered.add(trimmed.slice(1));
      kept.push(line);
      hasRule = true;
    }
    if (hasRule) keptSections.push(kept.join('\n'));
  }
  return '# Local Codex skills, instructions, and workflow artifacts\n'
    + localCodexIgnoreEntries.join('\n')
    + '\n\n'
    + keptSections.join('\n\n')
    + '\n';
}

export function buildBundle() {
  assertNoSymlinkAncestors(bundleRoot);
  const before = snapshotSource({ force: true });
  const sourceFiles = filesIn(sourceRoot);
  const skillFiles = sourceFiles.filter(file => path.basename(file) === 'SKILL.md');
  const skillFileSet = new Set(skillFiles);
  const canonicalNames = new Map();
  const duplicates = new Map();
  for (const file of skillFiles.sort((a, b) => a.length - b.length || a.localeCompare(b))) {
    const { frontmatter } = parseSkill(fs.readFileSync(file, 'utf8'), file);
    if (canonicalNames.has(frontmatter.name)) duplicates.set(file, path.join(path.dirname(file), 'REFERENCE.md'));
    else canonicalNames.set(frontmatter.name, file);
  }
  const previousPath = path.join(bundleRoot, 'manifest.json');
  const previous = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath, 'utf8')) : { files: {} };
  if (previous.generatedBy && previous.generatedBy !== 'tools/codex/build.mjs') throw new Error('Unexpected generated bundle owner');
  const outputs = new Map();
  const records = {};
  let topLevelSkills = 0;
  let discoverableSkills = 0;
  const templates = path.join(repoRoot, 'tools/codex/templates');

  function add(relative, content, source) {
    if (outputs.has(relative)) throw new Error(`Output collision: ${relative}`);
    const data = payloadData(content);
    outputs.set(relative, data);
    const sourceRelative = slash(path.relative(repoRoot, source));
    const sourceHash = before.files[sourceRelative] !== undefined
      ? before.files[sourceRelative]
      : payloadHashCached(source);
    records[relative] = { source: sourceRelative, sourceHash, outputHash: sha256(data) };
  }

  for (const source of sourceFiles) {
    const originalRelative = slash(path.relative(sourceRoot, source));
    if (originalRelative === 'hooks.example.json' || originalRelative === 'hooks.impeccable.example.json' || originalRelative === 'hooks.json' || originalRelative.startsWith('rules/') || isBundleExcluded(originalRelative)) continue;
    if (/\/agents\/openai\.yaml$/.test(originalRelative) && skillFileSet.has(path.resolve(path.dirname(source), '../SKILL.md'))) continue;
    if (duplicates.has(source)) {
      const { text } = convertSkill(fs.readFileSync(source, 'utf8'), source, duplicates);
      add(slash(path.relative(sourceRoot, duplicates.get(source))), text, source);
    } else if (path.basename(source) === 'SKILL.md') {
      const override = path.join(templates, originalRelative);
      const input = fs.existsSync(override) ? override : source;
      const { text, frontmatter } = convertSkill(fs.readFileSync(input, 'utf8'), source, duplicates);
      add(originalRelative, text, input);
      const metadataRelative = slash(path.join(path.dirname(originalRelative), 'agents/openai.yaml'));
      add(metadataRelative, yamlText(openaiMetadata(readOriginalMetadata(source), frontmatter)), source);
      discoverableSkills++;
      if (path.dirname(path.dirname(source)) === path.join(sourceRoot, 'skills')) topLevelSkills++;
    } else if (originalRelative === 'skills/playwright-skill/run.js') {
      add(originalRelative, adaptPlaywrightRunner(fs.readFileSync(source, 'utf8')), source);
    } else if (originalRelative.startsWith('agents/') && source.endsWith('.md')) {
      const adapted = adaptMarkdown(fs.readFileSync(source, 'utf8'), source, duplicates);
      add(originalRelative, adapted, source);
      const agentName = path.basename(source, '.md');
      add(`agents/${agentName}.toml`, generateCodexAgentToml(adapted, agentName), source);
    } else if (source.endsWith('.md')) {
      add(originalRelative, adaptMarkdown(fs.readFileSync(source, 'utf8'), source, duplicates), source);
    } else add(originalRelative, fs.readFileSync(source), source);
  }

  for (const original of filesIn(path.join(sourceRoot, 'rules'))) {
    if (isBundleExcluded(slash(path.relative(sourceRoot, original)))) continue;
    const name = path.basename(original);
    const override = path.join(templates, 'rules', name);
    const input = fs.existsSync(override) ? override : original;
    let text = fs.readFileSync(input, 'utf8');
    if (!fs.existsSync(override)) {
      const { body } = parseSkill(text, input);
      text = `> Codex guidance for the relevant parts of the requested task. Preserve the user's scope and existing project conventions. Examples require the installed tool's supported syntax; a skill or rule does not grant permissions or install its dependencies.\n\n${body}`;
    }
    const adaptedRule = adaptMarkdown(text, original, duplicates);
    add(`rules/${name}`, adaptedRule, input);
  }
  const swarmRuleTemplate = path.join(templates, 'rules/swarm.md');
  if (fs.existsSync(swarmRuleTemplate)) {
    const virtualSwarmRule = path.join(sourceRoot, 'rules/swarm.md');
    const adaptedSwarmRule = adaptMarkdown(fs.readFileSync(swarmRuleTemplate, 'utf8'), virtualSwarmRule, duplicates);
    add('rules/swarm.md', adaptedSwarmRule, swarmRuleTemplate);
    add('swarm.designer.md', formatDesignerSwarmRule(adaptedSwarmRule), swarmRuleTemplate);
  }
  const swarmSkillTemplate = path.join(templates, 'skills/swarm/SKILL.md');
  if (fs.existsSync(swarmSkillTemplate)) {
    const virtualSwarmSkill = path.join(sourceRoot, 'skills/swarm/SKILL.md');
    const { text, frontmatter } = convertSkill(fs.readFileSync(swarmSkillTemplate, 'utf8'), virtualSwarmSkill, duplicates);
    add('skills/swarm/SKILL.md', text, swarmSkillTemplate);
    add('skills/swarm/agents/openai.yaml', yamlText(openaiMetadata(undefined, frontmatter)), swarmSkillTemplate);
    discoverableSkills++;
    topLevelSkills++;
  }
  for (const entry of codexRuleSkills) {
    const ruleSource = path.join(sourceRoot, 'rules', entry.ruleFile);
    if (!fs.existsSync(ruleSource)) continue;
    const frontmatter = { name: entry.name, description: entry.description, license: 'MIT' };
    const skillText = `---\n${yamlText(frontmatter)}---\n\n# Codex \`$${entry.name}\` Rule Trigger\n\nPrioritize and follow [rules/${entry.ruleFile}](../../rules/${entry.ruleFile}) for the active request.\n\nLoad only the 0–1 matching specialist skills referenced in that rule on demand.\n`;
    const meta = openaiMetadata(
      {
        interface: {
          display_name: entry.displayName,
          short_description: entry.shortDescription,
          default_prompt: `Use $${entry.name} to apply ${entry.ruleFile} to this task.`
        }
      },
      frontmatter
    );
    add(`skills/${entry.name}/SKILL.md`, skillText, ruleSource);
    add(`skills/${entry.name}/agents/openai.yaml`, yamlText({ ...meta, policy: { allow_implicit_invocation: false } }), ruleSource);
    discoverableSkills++;
    topLevelSkills++;
  }
  const configExampleTemplate = path.join(templates, 'config.example.toml');
  if (fs.existsSync(configExampleTemplate)) {
    add('config.example.toml', fs.readFileSync(configExampleTemplate, 'utf8'), configExampleTemplate);
  }
  const designerHookTemplate = path.join(templates, 'scripts/designer-hook.cjs');
  if (fs.existsSync(designerHookTemplate)) {
    add('scripts/designer-hook.cjs', fs.readFileSync(designerHookTemplate), designerHookTemplate);
  }
  const harnessHookTemplate = path.join(templates, 'scripts/harness-hook.cjs');
  if (fs.existsSync(harnessHookTemplate)) {
    add('scripts/harness-hook.cjs', fs.readFileSync(harnessHookTemplate), harnessHookTemplate);
  }
  const modesSource = path.join(repoRoot, 'tools/modes.json');
  if (!fs.existsSync(modesSource)) throw new Error('Missing canonical mode partition tools/modes.json');
  add('modes.json', fs.readFileSync(modesSource, 'utf8'), modesSource);
  const agentsPolicy = path.join(repoRoot, 'AGENTS.md');
  // Keep source-only installation routing and maintenance notes in this
  // checkout. Installed projects receive the mode-specific policy.
  const rawInstalledPolicy = fs.readFileSync(agentsPolicy, 'utf8').split(/\r?\n<!-- source-repository-only -->/)[0].trimEnd() + '\n';
  add('AGENTS.md', compileCodexPolicy(rawInstalledPolicy, { mode: 'harness', sourceFile: agentsPolicy, duplicatePaths: duplicates }), agentsPolicy);
  add('AGENTS.designer.md', compileCodexPolicy(rawInstalledPolicy, { mode: 'designer', sourceFile: agentsPolicy, duplicatePaths: duplicates }), agentsPolicy);
  const projectIgnore = path.join(repoRoot, '.gitignore');
  add('project.gitignore', buildProjectGitignore(fs.readFileSync(projectIgnore, 'utf8')), projectIgnore);
  const hooksSource = path.join(sourceRoot, 'hooks.example.json');
  add('hooks.example.json', json(buildCodexHooks({ designer: false })), hooksSource);
  add('hooks.impeccable.example.json', json(buildCodexHooks({ designer: true })), hooksSource);

  // Preflight every generated destination before writing any files. Refuse to
  // overwrite manually edited generated files. Reviewed retired outputs and
  // removed source files are pruned cleanly.
  const toWrite = [];
  const prevIsV2 = previous.formatVersion === 2;
  for (const [relative, data] of outputs) {
    const absolute = path.join(bundleRoot, relative);
    assertNoSymlinkAncestors(path.dirname(absolute));
    let st = null;
    try {
      st = fs.lstatSync(absolute);
      if (st.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${absolute}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    const nextOutputHash = records[relative].outputHash;
    if (st) {
      const currentHash = prevIsV2 ? payloadHashCached(absolute, st) : rawHashCached(absolute, st);
      if (currentHash !== nextOutputHash && currentHash !== previous.files?.[relative]?.outputHash) {
        throw new Error(`Edited or unowned generated file: ${relative}. Preserve it before rebuilding.`);
      }
      if (rawHashCached(absolute, st) !== nextOutputHash) {
        toWrite.push([absolute, data]);
      }
    } else {
      toWrite.push([absolute, data]);
    }
  }
  const retiredAllowed = new Set(['AGENTS.template.md', 'learned-invariants.designer.md', 'security.designer.md']);
  const retired = [];
  for (const old of Object.keys(previous.files || {})) {
    if (outputs.has(old)) continue;
    const sourcePath = previous.files[old]?.source ? path.resolve(repoRoot, previous.files[old].source) : null;
    const isSourceRemoved = sourcePath && !fs.existsSync(sourcePath);
    const isExcluded = sourcePath && isBundleExcluded(slash(path.relative(sourceRoot, sourcePath)));
    const isRetiredAgent = /^agents\/[^/]+\.(?:md|toml)$/.test(old) && !fs.existsSync(path.join(sourceRoot, 'agents', `${path.basename(old, path.extname(old))}.md`));
    if (!isSourceRemoved && !isExcluded && !isRetiredAgent && !retiredAllowed.has(old)) throw new Error(`Stale generated file ${old}; review it before rebuilding. No files were removed.`);
    const absolute = path.join(bundleRoot, old);
    assertNoSymlinkAncestors(path.dirname(absolute));
    let st = null;
    try {
      st = fs.lstatSync(absolute);
      if (st.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${absolute}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (st) {
      const hash = prevIsV2 ? payloadHashCached(absolute, st) : rawHashCached(absolute, st);
      if (hash !== previous.files[old].outputHash) throw new Error(`Edited retired file: ${old}. Preserve it before rebuilding.`);
      retired.push(absolute);
    }
  }
  for (const [absolute, data] of toWrite) {
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, data);
    invalidateHashCachePath(absolute);
  }
  for (const file of retired) {
    fs.unlinkSync(file);
    invalidateHashCachePath(file);
  }
  if (retired.length) pruneEmptyDirs(bundleRoot);
  const manifest = {
    generatedBy: 'tools/codex/build.mjs', formatVersion: 2, hashing: 'sha256-lf-text', checkedOn: '2026-10-01',
    originalSnapshot: before, originalPreserved: true,
    summary: { topLevelSkills, discoverableSkills, duplicatesPreservedAsReferences: duplicates.size, rules: [...outputs.keys()].filter(k => k.startsWith('rules/') && k.endsWith('.md')).length, generatedFiles: outputs.size },
    duplicateReferences: Object.fromEntries([...duplicates].map(([from, to]) => [slash(path.relative(sourceRoot, from)), slash(path.relative(sourceRoot, to))])),
    files: records,
  };
  writeIfChanged(previousPath, json(manifest));
  return manifest.summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(json(buildBundle())); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
