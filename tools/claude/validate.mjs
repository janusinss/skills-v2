import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  repoRoot,
  bundleRoot,
  filesIn,
  parseFrontmatter,
  checkSkill,
  checkClaudeAgent,
  snapshotSource,
  payloadHashCached,
  payloadData,
  sha256,
  slash,
  json,
  isRecord,
  verifyBundleFiles,
  getAgyOnlySkills,
  getAgyOnlyRules
} from './lib.mjs';
import { getValidateCache, statCached, existsCached, readJsonCached, cacheKeyFor, markHashCacheDirty } from '../hash-cache.mjs';
import { runConcurrent } from '../lib/fs-batch.mjs';

const POLICY_MAX_BYTES = 8192;
const VALIDATE_CACHE_VERSION = 1;

function hashesEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

const crossEditionLeakPatterns = [
  { label: 'invoke_subagent', regex: /\binvoke_subagent\b/ },
  { label: 'AGY / Gemini', regex: /AGY \/ Gemini/ },
  { label: 'GPT / Codex', regex: /GPT \/ Codex/ },
  { label: 'model_tier', regex: /\bmodel_tier\b/ },
  { label: 'reasoning_effort:', regex: /\breasoning_effort:/ },
  { label: '`ask_question`', regex: /`ask_question`/ },
  { label: 'browser_subagent', regex: /\bbrowser_subagent\b/ },
  { label: 'AGENTS.md §', regex: /`?AGENTS\.md`?\s*§/ },
  { label: '`view_file`', regex: /`view_file`/ },
  { label: '`read_file`', regex: /`read_file`/ },
  { label: '`grep_search`', regex: /`grep_search`/ },
  { label: '`find_by_name`', regex: /`find_by_name`/ },
  { label: '`list_dir`', regex: /`list_dir`/ },
  { label: 'nano-banana.md', regex: /\bnano-banana\.md\b/i },
  { label: 'nano-banana-assets', regex: /\bnano-banana-assets\b/i },
  { label: 'nano-banana-parallax', regex: /\bnano-banana-parallax\b/i },
  { label: 'flow.google.com', regex: /flow\.google\.com/i },
  { label: 'agy-fast-mcp', regex: /\bagy-fast-mcp\b/i },
  { label: 'agy-dart', regex: /\bagy-dart\b/i },
  { label: 'read_slices', regex: /\bread_slices\b/ }
];

const harnessLeakPatterns = [
  { label: 'impeccable', regex: /\bimpeccable\b/i },
  { label: 'design-taste-frontend', regex: /\bdesign-taste-frontend\b/i },
  { label: 'avoid-ai-writing', regex: /\bavoid-ai-writing\b/i },
  { label: 'MOTION.md', regex: /\bMOTION\.md\b/ },
  { label: 'UI_Always.md', regex: /\bUI_Always\.md\b/ },
  { label: 'seo.md', regex: /\bseo\.md\b/ },
  { label: 'seo-audit', regex: /\bseo-audit\b/i },
  { label: '3d-web-experience', regex: /\b3d-web-experience\b/i },
  { label: 'scrollytelling', regex: /\bscrollytelling\b/i },
  { label: 'unslop', regex: /\bunslop\b/i },
  { label: 'starting-brandnew.md', regex: /\bstarting-brandnew\.md\b/ },
  { label: 'starting-existing.md', regex: /\bstarting-existing\.md\b/ },
  { label: 'starting-brandnew', regex: /\bstarting-brandnew\b/i },
  { label: 'starting-existing', regex: /\bstarting-existing\b/i },
  { label: 'web-accessibility', regex: /\bweb-accessibility\b/i },
  { label: 'motionsites-web-builder', regex: /\bmotionsites-web-builder\b/i },
  { label: 'nano-banana-assets', regex: /\bnano-banana-assets\b/i },
  { label: 'nano-banana-parallax', regex: /\bnano-banana-parallax\b/i },
  { label: 'designer-hook.cjs', regex: /\bdesigner-hook\.cjs\b/i }
];

const designerLeakPatterns = [
  { label: 'backend.md', regex: /\bbackend\.md\b/ },
  { label: 'security.md', regex: /\bsecurity\.md\b/ },
  { label: 'penetrating-and-testing.md', regex: /\bpenetrating-and-testing\.md\b/ },
  { label: 'penetrating-and-testing', regex: /\bpenetrating-and-testing\b/i },
  { label: 'strix', regex: /\bstrix\b/i },
  { label: 'skeptic', regex: /\bskeptic\b/i },
  { label: 'tdd-guide', regex: /\btdd-guide\b/i },
  { label: 'penetration-tester', regex: /\bpenetration-tester\b/i },
  { label: 'security-auditor', regex: /\bsecurity-auditor\b/i },
  { label: 'harness.mjs', regex: /\bharness\.mjs\b/i },
  { label: 'harness-hook.cjs', regex: /\bharness-hook\.cjs\b/i },
  { label: 'learned-invariants', regex: /\blearned-invariants\b/i },
  { label: 'PROGRESS.md', regex: /\bPROGRESS\.md\b/ },
  { label: 'Compounding Invariants', regex: /Compounding Invariants/i },
  { label: '/contract', regex: /(?:^|[\s`('",])\/contract\b/ },
  { label: '/verify', regex: /(?:^|[\s`('",])\/verify\b/ },
  { label: '/flywheel', regex: /(?:^|[\s`('",])\/flywheel\b/ },
  { label: '/learn', regex: /(?:^|[\s`('",])\/learn\b/ },
  { label: '/tdd', regex: /(?:^|[\s`('",])\/tdd\b/ },
  { label: '/audit', regex: /(?:^|[\s`('",])\/audit\b/ }
];

function checkLeaks(text, relative, patterns, errors) {
  for (const { label, regex } of patterns) {
    if (regex.test(text)) {
      errors.push(`${relative}: disallowed leak (${label})`);
    }
  }
}

function loadModes(root, dataRoot) {
  const candidates = [
    path.join(root, 'modes.json'),
    path.join(dataRoot, 'modes.json'),
    path.join(repoRoot, 'tools', 'modes.json')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, 'utf8').replace(/^\uFEFF/, ''));
    }
  }
  return null;
}

function validateClaudeHooksSchema(
  parsed,
  label,
  errors,
  dataRoot = null,
  { partialProfile = false, warnings = [], mode = null, strictEvents = false } = {}
) {
  if (!isRecord(parsed.hooks)) {
    errors.push(`${label} must contain hooks`);
    return;
  }
  const serializedHooks = JSON.stringify(parsed.hooks);
  if (mode === 'harness') {
    checkLeaks(serializedHooks, label, harnessLeakPatterns, errors);
  } else if (mode === 'designer') {
    checkLeaks(serializedHooks, label, designerLeakPatterns, errors);
    if (strictEvents) {
      if (parsed.hooks.SessionStart) {
        errors.push(`${label}: Designer hooks must not define SessionStart`);
      }
      if (parsed.hooks.PreToolUse) {
        errors.push(`${label}: Designer hooks must not define PreToolUse`);
      }
      if (serializedHooks.includes('memory-brief.cjs')) {
        errors.push(`${label}: Designer hooks must not reference memory-brief.cjs`);
      }
      if (serializedHooks.includes('harness-hook.cjs')) {
        errors.push(`${label}: Designer hooks must not reference harness-hook.cjs`);
      }
    }
  }

  for (const [event, groups] of Object.entries(parsed.hooks)) {
    if (!Array.isArray(groups)) continue;
    for (const group of groups) {
      if (!isRecord(group)) continue;
      if (typeof group.matcher === 'string' && group.matcher.includes('apply_patch')) {
        errors.push(`${label}: ${event} matcher contains non-Claude tool "apply_patch"`);
      }
      if (!Array.isArray(group.hooks)) continue;
      for (const entry of group.hooks) {
        if (!isRecord(entry)) continue;
        if ('commandWindows' in entry) {
          errors.push(`${label}: ${event} hook contains non-standard "commandWindows" key`);
        }
        if (typeof entry.command === 'string' && entry.command.includes('apply_patch')) {
          errors.push(`${label}: ${event} hook command contains "apply_patch"`);
        }
        if (typeof entry.command === 'string' && /\[\s*!\s*-f\b/.test(entry.command)) {
          errors.push(`${label}: ${event} hook command must not use POSIX "[ ! -f ... ]" shell syntax (breaks Windows cmd.exe); use a cross-platform node wrapper`);
        }
        if (typeof entry.command === 'string' && dataRoot) {
          const refs = new Set();
          for (const match of entry.command.matchAll(/\.claude\/((?:skills|scripts|rules|agents|resources)\/[A-Za-z0-9._/-]+)/g)) {
            refs.add(match[1]);
          }
          for (const rel of refs) {
            const target = path.join(dataRoot, rel);
            if (!fs.existsSync(target)) {
              if (partialProfile && rel.startsWith('skills/')) {
                warnings.push(`${label}: ${event} hook references out-of-profile script .claude/${rel}`);
              } else {
                errors.push(`${label}: ${event} hook references missing script .claude/${rel}`);
              }
            }
          }
        }
      }
    }
  }
}

function extractLinkTargets(text) {
  const body = text.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '');
  const targets = [];
  for (const match of body.matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^(?:[a-z][a-z0-9+.-]*:|<|\/)/i.test(target) || /[{}]/.test(target)) continue;
    targets.push(target);
  }
  return [...new Set(targets)];
}

function missingLinksFromTargets(targets, absolute, root) {
  const missing = [];
  for (const target of targets) {
    const file = /^(?:\.agents|\.codex|\.claude)\//.test(target)
      ? path.join(root, target.replace(/^(?:\.agents|\.codex|\.claude)\//, ''))
      : path.resolve(path.dirname(absolute), target);
    if (!existsCached(file)) missing.push(target);
  }
  return missing;
}

function missingLinks(text, absolute, root) {
  return missingLinksFromTargets(extractLinkTargets(text), absolute, root);
}

function isOppositeModeLink(link, fromFile, dataRoot, installedMode, modes) {
  if (!installedMode || !modes) return false;
  const resolved = /^(?:\.agents|\.codex|\.claude)\//.test(link)
    ? path.join(dataRoot, link.replace(/^(?:\.agents|\.codex|\.claude)\//, ''))
    : path.resolve(path.dirname(fromFile), link);
  const rel = slash(path.relative(dataRoot, resolved));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;

  const oppositeKey = installedMode === 'designer' ? 'harnessOnly' : 'designerOnly';
  const [bucket, entry] = rel.split('/');
  if (!bucket || !entry) return false;

  if (bucket === 'skills') return (modes.skills?.[oppositeKey] || []).includes(entry);
  if (bucket === 'rules') return (modes.rules?.[oppositeKey] || []).includes(entry);
  if (bucket === 'agents') return (modes.agents?.[oppositeKey] || []).includes(entry.replace(/\.(?:md|toml)$/i, ''));
  if (bucket === 'resources') return (modes.resources?.[oppositeKey] || []).includes(entry);
  return false;
}

export function validateClaudeBundle(root = bundleRoot, { checkSource = false, checkManifest = true, _prehashedInstalled = null } = {}) {
  const errors = [];
  const warnings = [];
  const skills = [];
  const agents = [];
  const commands = [];

  const dataRoot = fs.existsSync(path.join(root, 'skills'))
    ? root
    : fs.existsSync(path.join(root, '.claude/skills'))
      ? path.join(root, '.claude')
      : path.join(root, '.agents');

  const installationPath = path.join(dataRoot, 'claude-install.json');
  let installed = null;
  if (fs.existsSync(installationPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(installationPath, 'utf8').replace(/^\uFEFF/, ''));
      if (!isRecord(parsed)) errors.push('claude-install.json must be a JSON object');
      else installed = parsed;
    } catch (error) {
      errors.push(`claude-install.json: ${error.message}`);
    }
  }
  const partialProfile = Boolean(installed?.profile && installed.profile !== 'all');
  const isDesignerInstall = installed?.mode === 'designer';
  const installedMode = installed ? (isDesignerInstall ? 'designer' : 'harness') : null;
  const modes = loadModes(root, dataRoot);
  const retiredAgents = new Set(Array.isArray(modes?.retiredAgents) ? modes.retiredAgents : []);

  // 1. Validate Skills
  const skillsRoot = path.join(dataRoot, 'skills');
  if (path.basename(dataRoot) !== '.agents') {
    for (const agySkill of getAgyOnlySkills()) {
      if (fs.existsSync(path.join(skillsRoot, agySkill))) {
        errors.push(`Claude bundle/install must not include AGY-only skill .claude/skills/${agySkill}`);
      }
    }
    for (const agyRule of getAgyOnlyRules()) {
      if (fs.existsSync(path.join(dataRoot, 'rules', agyRule))) {
        errors.push(`Claude bundle/install must not include AGY-only rule .claude/rules/${agyRule}`);
      }
    }
  }
  const manifests = filesIn(skillsRoot).filter(file => path.basename(file) === 'SKILL.md');
  const valCache = getValidateCache(VALIDATE_CACHE_VERSION);
  for (const file of manifests) {
    const relative = slash(path.relative(root, file));
    try {
      const st = valCache ? statCached(file) : null;
      const key = valCache ? cacheKeyFor(file) : null;
      const dirName = path.basename(path.dirname(file));
      const cached = valCache ? valCache.claudeSkill[key] : null;
      let skillName;
      let skillDesc;
      let linkTargets;

      if (cached && cached.m === st.mtimeMs && cached.s === st.size && cached.dir === dirName) {
        skillName = cached.name;
        skillDesc = cached.desc;
        linkTargets = cached.links;
      } else {
        const { frontmatter, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'), file);
        const skillErrors = checkSkill(frontmatter, dirName).map(msg => `${relative}: ${msg}`);
        errors.push(...skillErrors);
        skillName = frontmatter.name;
        skillDesc = frontmatter.description;
        linkTargets = extractLinkTargets(body);
        if (valCache) {
          if (skillErrors.length === 0) {
            valCache.claudeSkill[key] = { m: st.mtimeMs, s: st.size, dir: dirName, name: skillName, desc: skillDesc, links: linkTargets };
            markHashCacheDirty();
          } else if (key in valCache.claudeSkill) {
            delete valCache.claudeSkill[key];
            markHashCacheDirty();
          }
        }
      }

      for (const link of missingLinksFromTargets(linkTargets, file, dataRoot)) {
        if (isOppositeModeLink(link, file, dataRoot, installedMode, modes)) continue;
        if (isDesignerInstall && /(?:^|\/)learn\/SKILL\.md$/.test(link)) continue;
        warnings.push(`${relative}: upstream or optional reference is unavailable: ${link}`);
      }
      skills.push({ name: skillName, path: relative, description: skillDesc });
    } catch (error) {
      errors.push(`${relative}: ${error.message}`);
    }
  }

  const skillNames = new Set();
  for (const skill of skills) {
    if (skillNames.has(skill.name)) {
      errors.push(`Duplicate discoverable skill name: ${skill.name}`);
    }
    skillNames.add(skill.name);
  }
  if (!manifests.length) errors.push('No skill manifests found');

  // 2. Validate Claude Agents
  const agentsRoot = path.join(dataRoot, 'agents');
  const agentFiles = filesIn(agentsRoot).filter(file => file.endsWith('.md'));
  for (const file of agentFiles) {
    const relative = slash(path.relative(root, file));
    const baseName = path.basename(file, '.md');
    if (retiredAgents.has(baseName)) {
      errors.push(`${relative}: retired agent must not exist in Claude bundle`);
    }
    try {
      const st = valCache ? statCached(file) : null;
      const key = valCache ? cacheKeyFor(file) : null;
      const cached = valCache ? valCache.claudeAgent[key] : null;
      let agentName;
      let linkTargets;
      if (cached && cached.m === st.mtimeMs && cached.s === st.size && cached.base === baseName) {
        agentName = cached.name;
        linkTargets = cached.links;
      } else {
        const raw = fs.readFileSync(file, 'utf8');
        const { frontmatter, body } = parseFrontmatter(raw, file);
        const agentErrors = checkClaudeAgent(frontmatter, file).map(msg => `${relative}: ${msg}`);
        checkLeaks(raw, relative, crossEditionLeakPatterns, agentErrors);
        errors.push(...agentErrors);
        agentName = frontmatter.name;
        linkTargets = extractLinkTargets(body);
        if (valCache) {
          if (agentErrors.length === 0) {
            valCache.claudeAgent[key] = { m: st.mtimeMs, s: st.size, base: baseName, name: agentName, links: linkTargets };
            markHashCacheDirty();
          } else if (key in valCache.claudeAgent) {
            delete valCache.claudeAgent[key];
            markHashCacheDirty();
          }
        }
      }
      for (const target of missingLinksFromTargets(linkTargets, file, dataRoot)) {
        if (isDesignerInstall && /(?:^|\/)learned-invariants\.md$/.test(target)) continue;
        if (partialProfile && /^(?:\.\.\/|\.claude\/|\.codex\/|\.agents\/)?skills\//.test(target)) {
          warnings.push(`${relative}: out-of-profile skill link ${target}`);
        } else {
          errors.push(`${relative}: missing agent link ${target}`);
        }
      }
      agents.push({ name: agentName, path: relative });
    } catch (error) {
      errors.push(`${relative}: ${error.message}`);
    }
  }

  // 3. Validate Claude Slash Commands
  const commandsRoot = path.join(dataRoot, 'commands');
  const commandFiles = filesIn(commandsRoot).filter(file => file.endsWith('.md'));
  for (const file of commandFiles) {
    const relative = slash(path.relative(root, file));
    try {
      const st = valCache ? statCached(file) : null;
      const key = valCache ? cacheKeyFor(file) : null;
      const base = path.basename(file);
      const cached = valCache ? valCache.claudeCommand[key] : null;
      if (!(cached && cached.m === st.mtimeMs && cached.s === st.size && cached.base === base)) {
        const raw = fs.readFileSync(file, 'utf8');
        const { frontmatter } = parseFrontmatter(raw, file);
        const cmdErrors = [];
        if (!frontmatter.description || typeof frontmatter.description !== 'string') {
          cmdErrors.push(`${relative}: command must have a non-empty description`);
        }
        if (base === 'swarm.md' && frontmatter.model !== undefined) {
          cmdErrors.push(`${relative}: /swarm command must omit model: frontmatter to preserve prompt cache`);
        }
        checkLeaks(raw, relative, crossEditionLeakPatterns, cmdErrors);
        errors.push(...cmdErrors);
        if (valCache) {
          if (cmdErrors.length === 0) {
            valCache.claudeCommand[key] = { m: st.mtimeMs, s: st.size, base };
            markHashCacheDirty();
          } else if (key in valCache.claudeCommand) {
            delete valCache.claudeCommand[key];
            markHashCacheDirty();
          }
        }
      }
      commands.push({ name: path.basename(file, '.md'), path: relative });
    } catch (error) {
      errors.push(`${relative}: ${error.message}`);
    }
  }

  // 3b. Validate installed targets against modes.json (strict bidirectional mode separation)
  if (installedMode && modes) {
    const forbiddenKey = installedMode === 'designer' ? 'harnessOnly' : 'designerOnly';
    const forbiddenLabel = installedMode === 'designer' ? 'harness-only' : 'designer-only';
    const modeTitle = installedMode === 'designer' ? 'Designer' : 'Harness';

    for (const skill of modes.skills?.[forbiddenKey] || []) {
      if (fs.existsSync(path.join(skillsRoot, skill))) {
        errors.push(`${modeTitle} installation must not include ${forbiddenLabel} skill .claude/skills/${skill}`);
      }
    }
    for (const rule of modes.rules?.[forbiddenKey] || []) {
      if (fs.existsSync(path.join(dataRoot, 'rules', rule))) {
        errors.push(`${modeTitle} installation must not include ${forbiddenLabel} rule .claude/rules/${rule}`);
      }
    }
    for (const agent of modes.agents?.[forbiddenKey] || []) {
      if (fs.existsSync(path.join(agentsRoot, `${agent}.md`))) {
        errors.push(`${modeTitle} installation must not include ${forbiddenLabel} agent .claude/agents/${agent}.md`);
      }
    }
    for (const cmd of modes.claudeCommands?.[forbiddenKey] || []) {
      if (fs.existsSync(path.join(commandsRoot, cmd))) {
        errors.push(`${modeTitle} installation must not include ${forbiddenLabel} command .claude/commands/${cmd}`);
      }
    }
    for (const resource of modes.resources?.[forbiddenKey] || []) {
      if (fs.existsSync(path.join(dataRoot, 'resources', resource))) {
        errors.push(`${modeTitle} installation must not include ${forbiddenLabel} resource .claude/resources/${resource}`);
      }
    }
    if (installedMode === 'designer') {
      if (fs.existsSync(path.join(dataRoot, 'hooks.example.json'))) {
        errors.push('Designer installation must not include harness-only .claude/hooks.example.json');
      }
      if (fs.existsSync(path.join(dataRoot, 'scripts', 'memory-brief.cjs'))) {
        errors.push('Designer installation must not include harness-only .claude/scripts/memory-brief.cjs');
      }
      if (fs.existsSync(path.join(dataRoot, 'scripts', 'harness-hook.cjs'))) {
        errors.push('Designer installation must not include harness-only .claude/scripts/harness-hook.cjs');
      }
    } else if (installedMode === 'harness') {
      if (fs.existsSync(path.join(dataRoot, 'hooks.impeccable.example.json'))) {
        errors.push('Harness installation must not include designer-only .claude/hooks.impeccable.example.json');
      }
      if (fs.existsSync(path.join(dataRoot, 'scripts', 'designer-hook.cjs'))) {
        errors.push('Harness installation must not include designer-only .claude/scripts/designer-hook.cjs');
      }
    }
  }

  // 4. Validate Rules and Instruction Files
  const designerClaudeMd = path.join(root, 'CLAUDE.designer.md');
  const rootClaudeMd = path.join(root, 'CLAUDE.md');
  const ruleFiles = filesIn(path.join(dataRoot, 'rules')).filter(file => file.endsWith('.md'));
  const instructionFiles = [
    ...ruleFiles,
    rootClaudeMd,
    ...(fs.existsSync(designerClaudeMd) ? [designerClaudeMd] : [])
  ];
  for (const file of instructionFiles) {
    if (!fs.existsSync(file)) {
      errors.push(`Missing instructions: ${file}`);
      continue;
    }
    const relative = slash(path.relative(root, file));
    const text = fs.readFileSync(file, 'utf8');
    checkLeaks(text, relative, crossEditionLeakPatterns, errors);

    const isPolicyFile = file === rootClaudeMd || file === designerClaudeMd;
    if (isPolicyFile) {
      const byteLength = Buffer.byteLength(text, 'utf8');
      if (byteLength > POLICY_MAX_BYTES) {
        errors.push(`${relative}: exceeds ${POLICY_MAX_BYTES}-byte policy budget (${byteLength} bytes)`);
      }
    }

    if (file === designerClaudeMd || (file === rootClaudeMd && isDesignerInstall)) {
      checkLeaks(text, relative, designerLeakPatterns, errors);
    } else if (file === rootClaudeMd && !isDesignerInstall) {
      checkLeaks(text, relative, harnessLeakPatterns, errors);
    }

    if (isDesignerInstall && path.basename(file) === 'swarm.md' && path.dirname(file) === path.join(dataRoot, 'rules')) {
      checkLeaks(text, relative, designerLeakPatterns, errors);
    }

    for (const target of missingLinks(text, file, dataRoot)) {
      if (partialProfile && /^(?:\.\.\/|\.claude\/|\.codex\/|\.agents\/)?skills\//.test(target)) {
        warnings.push(`${relative}: out-of-profile skill link ${target}`);
      } else {
        errors.push(`${relative}: missing instruction link ${target}`);
      }
    }
  }

  // Validate Designer swarm variant in source bundle (relative links target .claude/rules/swarm.md at export time)
  const designerSwarmRule = path.join(root, 'swarm.designer.md');
  if (fs.existsSync(designerSwarmRule)) {
    const relative = slash(path.relative(root, designerSwarmRule));
    const text = fs.readFileSync(designerSwarmRule, 'utf8');
    checkLeaks(text, relative, crossEditionLeakPatterns, errors);
    checkLeaks(text, relative, designerLeakPatterns, errors);
  }

  // 5. Validate Profiles
  const profilesPath = path.join(root, 'profiles.json');
  if (fs.existsSync(profilesPath)) {
    try {
      const profiles = JSON.parse(fs.readFileSync(profilesPath, 'utf8').replace(/^\uFEFF/, ''));
      if (!isRecord(profiles) || !Object.keys(profiles).length) {
        errors.push('profiles.json must be a non-empty mapping');
      }
      for (const [name, roots] of Object.entries(profiles)) {
        if (!Array.isArray(roots) || !roots.length) {
          errors.push(`Empty or invalid profile ${name}`);
          continue;
        }
        for (const skill of roots) {
          if (!fs.existsSync(path.join(skillsRoot, skill, 'SKILL.md'))) {
            errors.push(`Profile ${name} references missing skill ${skill}`);
          }
        }
      }
    } catch (error) {
      errors.push(`profiles.json: ${error.message}`);
    }
  }

  // 6. Validate Manifest & Snapshot
  const manifestPath = path.join(root, 'manifest.json');
  if (checkManifest && fs.existsSync(manifestPath)) {
    try {
      const manifest = readJsonCached(manifestPath);
      try {
        verifyBundleFiles(root, { loadBuffers: false });
      } catch (error) {
        errors.push(error.message);
      }
      if (manifest?.summary?.discoverableSkills !== skills.length) {
        errors.push(`Skill count (${skills.length}) differs from manifest (${manifest?.summary?.discoverableSkills})`);
      }
      if (checkSource && !hashesEqual(snapshotSource().digest, manifest?.originalSnapshot?.digest)) {
        errors.push('The original edition differs from the conversion snapshot; rebuild after reviewing source changes');
      }
    } catch (error) {
      errors.push(`manifest.json: ${error.message}`);
    }
  }

  if (checkManifest && installed) {
    if (installed.gitignore !== undefined) {
      if (!isRecord(installed.gitignore) || installed.gitignore.path !== '.gitignore' || !Array.isArray(installed.gitignore.entries) || installed.gitignore.entries.some(entry => typeof entry !== 'string')) {
        errors.push('Invalid project .gitignore record');
      } else if (!fs.existsSync(path.join(root, '.gitignore')) || !fs.statSync(path.join(root, '.gitignore')).isFile()) {
        errors.push('Missing project .gitignore');
      }
    }
    if (installed.files !== undefined && !isRecord(installed.files)) {
      errors.push('Invalid installation files record');
    } else if (_prehashedInstalled) {
      errors.push(..._prehashedInstalled.errors);
    } else {
      for (const [relative, hash] of Object.entries(installed.files || {})) {
        const absolute = path.join(root, relative);
        let st = null;
        try { st = fs.statSync(absolute); } catch { /* missing */ }
        if (!st || !st.isFile() || payloadHashCached(absolute, st) !== hash) {
          errors.push(`Installed file differs from manifest: ${relative}`);
        }
      }
    }
    if (installed.hooksIncluded) {
      for (const relHook of ['hooks.json', 'settings.json']) {
        const hookFile = path.join(dataRoot, relHook);
        if (!fs.existsSync(hookFile)) {
          errors.push(`Missing .claude/${relHook} in hooks-enabled installation`);
        } else {
          try {
            const parsed = JSON.parse(fs.readFileSync(hookFile, 'utf8').replace(/^\uFEFF/, ''));
            validateClaudeHooksSchema(parsed, `.claude/${relHook}`, errors, dataRoot, {
              partialProfile,
              warnings,
              mode: installedMode,
              strictEvents: relHook === 'hooks.json'
            });
          } catch (error) {
            errors.push(`.claude/${relHook}: ${error.message}`);
          }
        }
      }
    }
  }

  for (const [hookName, hookMode] of [['hooks.example.json', 'harness'], ['hooks.impeccable.example.json', 'designer']]) {
    for (const hookCandidate of [path.join(root, hookName), path.join(dataRoot, hookName)]) {
      if (fs.existsSync(hookCandidate)) {
        try {
          const hooks = JSON.parse(fs.readFileSync(hookCandidate, 'utf8').replace(/^\uFEFF/, ''));
          validateClaudeHooksSchema(hooks, hookName, errors, dataRoot, {
            partialProfile,
            warnings,
            mode: hookMode,
            strictEvents: true
          });
        } catch (error) {
          errors.push(`${hookName}: ${error.message}`);
        }
        break;
      }
    }
  }

  return {
    skills: skills.length,
    topLevelSkills: manifests.filter(file => path.dirname(path.dirname(file)) === skillsRoot).length,
    agents: agents.length,
    commands: commands.length,
    rules: ruleFiles.length,
    errors,
    warnings,
    descriptionCharacters: skills.reduce((sum, skill) => sum + (typeof skill.description === 'string' ? skill.description.length : 0), 0)
  };
}

export async function validateClaudeBundleAsync(root = bundleRoot, { checkSource = false, checkManifest = true, concurrency = 32 } = {}) {
  let _prehashedInstalled = null;
  if (checkManifest) {
    const dataRoot = fs.existsSync(path.join(root, 'skills'))
      ? root
      : fs.existsSync(path.join(root, '.claude/skills'))
        ? path.join(root, '.claude')
        : path.join(root, '.agents');
    const installationPath = path.join(dataRoot, 'claude-install.json');
    if (fs.existsSync(installationPath)) {
      try {
        const parsed = JSON.parse((await fsp.readFile(installationPath, 'utf8')).replace(/^\uFEFF/, ''));
        if (isRecord(parsed) && isRecord(parsed.files)) {
          const entries = Object.entries(parsed.files);
          const rootPrefix = path.resolve(root).endsWith(path.sep) ? path.resolve(root) : path.resolve(root) + path.sep;
          const isWin = process.platform === 'win32';
          const hashErrors = [];
          await runConcurrent(entries, concurrency, async ([relative, hash]) => {
            const isSimple = !relative.includes('..') && !relative.includes('\\') && !relative.startsWith('/');
            const absolute = isSimple
              ? (isWin ? rootPrefix + (relative.includes('/') ? relative.replaceAll('/', '\\') : relative) : rootPrefix + relative)
              : path.join(root, relative);
            let buf;
            try { buf = await fsp.readFile(absolute); } catch {
              hashErrors.push(`Installed file differs from manifest: ${relative}`);
              return;
            }
            const actual = sha256(payloadData(buf));
            if (actual !== hash) {
              hashErrors.push(`Installed file differs from manifest: ${relative}`);
            }
          });
          _prehashedInstalled = { errors: hashErrors };
        }
      } catch {
        // Defer malformed claude-install.json reporting to validateClaudeBundle
      }
    }
  }
  return validateClaudeBundle(root, { checkSource, checkManifest, _prehashedInstalled });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let targetRoot = bundleRoot;
    let checkSource = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--source') checkSource = true;
      else if (args[i] === '--target') {
        if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--target requires a path');
        targetRoot = path.resolve(args[++i]);
      } else throw new Error('Usage: node tools/claude/validate.mjs [--source] [--target <path>]');
    }
    const result = await validateClaudeBundleAsync(targetRoot, { checkSource });
    console.log(json({ ...result, warnings: result.warnings.slice(0, 12), warningCount: result.warnings.length }));
    if (result.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
