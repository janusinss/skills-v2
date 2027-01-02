import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleRoot, filesIn, parseSkill, checkSkill, parseYaml, checkOpenai, snapshotSource, payloadHashCached, payloadData, sha256, slash, json, isRecord, verifyBundleFiles, getAgyOnlySkills, getAgyOnlyRules } from './lib.mjs';
import { getValidateCache, statCached, existsCached, readJsonCached, cacheKeyFor, markHashCacheDirty } from '../hash-cache.mjs';
import { loadModes, forbiddenSetForMode, normalizeMode } from './export.mjs';
import { runConcurrent } from '../lib/fs-batch.mjs';

const MAX_POLICY_BYTES = 8192;
const VALIDATE_CACHE_VERSION = 1;

function hashesEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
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
    const file = /^(?:\.agents|\.codex)\//.test(target) ? path.join(root, target.replace(/^(?:\.agents|\.codex)\//, '')) : path.resolve(path.dirname(absolute), target);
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

  const [bucket, entry] = rel.split('/');
  if (!bucket || !entry) return false;

  if (bucket === 'skills') return forbiddenSetForMode(modes, 'skills', installedMode, 'codex').has(entry);
  if (bucket === 'rules') return forbiddenSetForMode(modes, 'rules', installedMode, 'codex').has(entry);
  if (bucket === 'agents') return forbiddenSetForMode(modes, 'agents', installedMode, 'codex').has(entry.replace(/\.(?:md|toml)$/i, ''));
  if (bucket === 'resources') return forbiddenSetForMode(modes, 'resources', installedMode, 'codex').has(entry);
  return false;
}

function checkHookFile(hookFile, label, dataRoot, partialProfile, errors, warnings, leakChecks = []) {
  try {
    const raw = fs.readFileSync(hookFile, 'utf8');
    if (leakChecks.length) checkLeaks(raw, label, leakChecks, errors);
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed.hooks)) {
      errors.push(`${label} must contain hooks`);
      return;
    }
    for (const [event, groups] of Object.entries(parsed.hooks)) {
      if (!Array.isArray(groups)) continue;
      for (const group of groups) {
        if (!group || !Array.isArray(group.hooks)) continue;
        if (
          (event === 'PreToolUse' || event === 'PostToolUse') &&
          !(typeof group.matcher === 'string' && group.matcher.includes('call_mcp_tool'))
        ) {
          errors.push(`${label} (${event}): matcher must include "call_mcp_tool"`);
        }
        for (const entry of group.hooks) {
          for (const field of ['command', 'commandWindows']) {
            const cmd = entry?.[field];
            if (typeof cmd !== 'string') continue;
            const refs = new Set();
            for (const match of cmd.matchAll(/\.codex\/((?:skills|scripts|rules|agents|resources)\/[A-Za-z0-9._/-]+)/g)) {
              refs.add(match[1]);
            }
            for (const rel of refs) {
              const target = path.join(dataRoot, rel);
              if (!fs.existsSync(target)) {
                if (partialProfile && rel.startsWith('skills/')) warnings.push(`${label} (${event}): out-of-profile hook script .codex/${rel}`);
                else errors.push(`${label} (${event}): missing hook script .codex/${rel}`);
              }
            }
          }
        }
      }
    }
  } catch (error) {
    errors.push(`${label}: ${error.message}`);
  }
}

function checkLeaks(text, label, patterns, errors) {
  for (const { pattern, message } of patterns) {
    if (pattern.test(text)) errors.push(`${label}: ${message}`);
  }
}

const policyLeakChecks = [
  { pattern: /\binvoke_subagent\b/, message: 'leaks AGY invoke_subagent' },
  { pattern: /AGY \/ Gemini/, message: 'leaks AGY / Gemini edition routing' },
  { pattern: /\bClaude Code\b/, message: 'leaks Claude Code edition routing' },
  { pattern: /`ask_question`/, message: 'leaks AGY `ask_question` tool name' },
  { pattern: /`@e2e-runner`/, message: 'leaks Claude `@e2e-runner` mention' },
  { pattern: /<!--\s*edition-/, message: 'leaks leftover edition HTML marker' },
  { pattern: /<!--\s*mode-/, message: 'leaks leftover mode HTML marker' },
  { pattern: /\bnano-banana\.md\b/i, message: 'leaks AGY-only nano-banana.md' },
  { pattern: /\bnano-banana-assets\b/i, message: 'leaks AGY-only nano-banana-assets' },
  { pattern: /\bnano-banana-parallax\b/i, message: 'leaks AGY-only nano-banana-parallax' },
  { pattern: /flow\.google\.com/i, message: 'leaks AGY-only flow.google.com' },
  { pattern: /\bagy-fast-mcp\b/i, message: 'leaks AGY-only agy-fast-mcp' },
  { pattern: /\bagy-dart\b/i, message: 'leaks AGY-only agy-dart' },
  { pattern: /\bread_slices\b/, message: 'leaks AGY-only read_slices' },
];

const harnessLeakChecks = [
  { pattern: /\bimpeccable\b/i, message: 'Harness policy must not reference impeccable' },
  { pattern: /\bdesign-taste-frontend\b/i, message: 'Harness policy must not reference design-taste-frontend' },
  { pattern: /\bMOTION\.md\b/, message: 'Harness policy must not reference MOTION.md' },
  { pattern: /\bUI_Always\.md\b/, message: 'Harness policy must not reference UI_Always.md' },
  { pattern: /\bseo\.md\b/, message: 'Harness policy must not reference seo.md' },
  { pattern: /\bseo-audit\b/i, message: 'Harness policy must not reference seo-audit' },
  { pattern: /\b3d-web-experience\b/i, message: 'Harness policy must not reference 3d-web-experience' },
  { pattern: /\bscrollytelling\b/i, message: 'Harness policy must not reference scrollytelling' },
  { pattern: /\bunslop\b/i, message: 'Harness policy must not reference unslop' },
  { pattern: /\bstarting-brandnew\.md\b/, message: 'Harness policy must not reference starting-brandnew.md' },
  { pattern: /\bstarting-existing\.md\b/, message: 'Harness policy must not reference starting-existing.md' },
  { pattern: /\bstarting-brandnew\b/i, message: 'Harness policy must not reference starting-brandnew' },
  { pattern: /\bstarting-existing\b/i, message: 'Harness policy must not reference starting-existing' },
  { pattern: /\bweb-accessibility\b/i, message: 'Harness policy must not reference web-accessibility' },
  { pattern: /\bavoid-ai-writing\b/i, message: 'Harness policy must not reference avoid-ai-writing' },
  { pattern: /\bmotionsites-web-builder\b/i, message: 'Harness policy must not reference motionsites-web-builder' },
  { pattern: /\bnano-banana-assets\b/i, message: 'Harness policy must not reference nano-banana-assets' },
  { pattern: /\bnano-banana-parallax\b/i, message: 'Harness policy must not reference nano-banana-parallax' },
];

const designerLeakChecks = [
  { pattern: /Self-Improving Harness Lifecycle/i, message: 'Designer policy must not include Harness lifecycle' },
  { pattern: /\bbackend\.md\b/, message: 'Designer policy must not reference backend.md' },
  { pattern: /\bsecurity\.md\b/, message: 'Designer policy must not reference security.md' },
  { pattern: /\bpenetrating-and-testing\.md\b/, message: 'Designer policy must not reference penetrating-and-testing.md' },
  { pattern: /\bpenetrating-and-testing\b/i, message: 'Designer policy must not reference penetrating-and-testing' },
  { pattern: /\bstrix\b/i, message: 'Designer policy must not reference strix' },
  { pattern: /\bskeptic\b/i, message: 'Designer policy must not mention skeptic' },
  { pattern: /\btdd-guide\b/i, message: 'Designer policy must not mention tdd-guide' },
  { pattern: /\bpenetration-tester\b/i, message: 'Designer policy must not mention penetration-tester' },
  { pattern: /\bsecurity-auditor\b/i, message: 'Designer policy must not mention security-auditor' },
  { pattern: /PROGRESS\.md/, message: 'Designer policy must not mention PROGRESS.md' },
  { pattern: /\bharness\.mjs\b/, message: 'Designer policy must not mention harness.mjs' },
  { pattern: /learned-invariants/i, message: 'Designer policy must not reference learned-invariants' },
  { pattern: /Compounding Invariants/i, message: 'Designer policy must not mention Compounding Invariants' },
  { pattern: /\$learn\b/, message: 'Designer policy must not reference $learn' },
];

const harnessHookLeakChecks = [
  { pattern: /\bimpeccable\b/i, message: 'Harness hooks must not reference impeccable' },
  { pattern: /\bdesign-taste-frontend\b/i, message: 'Harness hooks must not reference design-taste-frontend' },
  { pattern: /\bavoid-ai-writing\b/i, message: 'Harness hooks must not reference avoid-ai-writing' },
  { pattern: /\bdesigner-hook\.cjs\b/i, message: 'Harness hooks must not reference designer-hook.cjs' },
  { pattern: /\[\s*!\s*-f\b/, message: 'Harness hooks must not use POSIX "[ ! -f ... ]" shell syntax; use node .codex/scripts/harness-hook.cjs' },
  { pattern: /&\s*exit\s*\/b\b/i, message: 'Harness hooks must not use "& exit /b" (swallows non-zero exit codes on Windows cmd.exe); use node .codex/scripts/harness-hook.cjs' },
];

const designerHookLeakChecks = [
  { pattern: /\bharness\.mjs\b/i, message: 'Designer hooks must not reference harness.mjs' },
  { pattern: /\bharness-hook\.cjs\b/i, message: 'Designer hooks must not reference harness-hook.cjs' },
  { pattern: /"PreToolUse"\s*:/, message: 'Designer hooks must not define PreToolUse harness guard' },
  { pattern: /\[\s*!\s*-f\b/, message: 'Designer hooks must not use POSIX "[ ! -f ... ]" shell syntax; use node .codex/scripts/designer-hook.cjs' },
  { pattern: /&\s*exit\s*\/b\b/i, message: 'Designer hooks must not use "& exit /b" (swallows non-zero exit codes on Windows cmd.exe); use node .codex/scripts/designer-hook.cjs' },
];

const ruleLeakChecks = [
  { pattern: /\binvoke_subagent\b/, message: 'leaks AGY invoke_subagent' },
  { pattern: /`ask_question`/, message: 'leaks AGY `ask_question` tool name' },
  { pattern: /`@e2e-runner`/, message: 'leaks Claude `@e2e-runner` mention' },
  { pattern: /\bnano-banana\.md\b/i, message: 'leaks AGY-only nano-banana.md' },
  { pattern: /\bnano-banana-assets\b/i, message: 'leaks AGY-only nano-banana-assets' },
  { pattern: /\bnano-banana-parallax\b/i, message: 'leaks AGY-only nano-banana-parallax' },
  { pattern: /flow\.google\.com/i, message: 'leaks AGY-only flow.google.com' },
  { pattern: /\bagy-fast-mcp\b/i, message: 'leaks AGY-only agy-fast-mcp' },
  { pattern: /\bagy-dart\b/i, message: 'leaks AGY-only agy-dart' },
  { pattern: /\bread_slices\b/, message: 'leaks AGY-only read_slices' },
];

const agentLeakChecks = [
  { pattern: /\binvoke_subagent\b/, message: 'leaks AGY invoke_subagent' },
  { pattern: /`ask_question`/, message: 'leaks AGY `ask_question` tool name' },
  { pattern: /`@e2e-runner`/, message: 'leaks Claude `@e2e-runner` mention' },
  { pattern: /^mainAgent:/m, message: 'leaks AGY-only frontmatter key mainAgent:' },
  { pattern: /^commandExecutionPolicy:/m, message: 'leaks AGY-only frontmatter key commandExecutionPolicy:' },
  { pattern: /^subagent:/m, message: 'leaks AGY-only frontmatter key subagent:' },
  { pattern: /^[ \t]*-\s*view_file\b/m, message: 'leaks AGY-only tool view_file' },
];

const skillLeakChecks = [
  { pattern: /\bupstream-hooks\b/, message: 'leaks raw Claude upstream-hooks metadata' },
  { pattern: /\$\{CLAUDE_PLUGIN_ROOT\}/, message: 'leaks unset ${CLAUDE_PLUGIN_ROOT}' },
  { pattern: /`ask_question`/, message: 'leaks AGY `ask_question` tool name' },
  { pattern: /`@e2e-runner`/, message: 'leaks Claude `@e2e-runner` mention' },
];

export function validateBundle(root = bundleRoot, { checkSource = false, checkManifest = true, _prehashedInstalled = null } = {}) {
  const errors = [];
  const warnings = [];
  const skills = [];
  const dataRoot = fs.existsSync(path.join(root, 'skills')) ? root : fs.existsSync(path.join(root, '.codex/skills')) ? path.join(root, '.codex') : path.join(root, '.agents');
  const installationPath = path.join(dataRoot, 'codex-install.json');
  let installed = null;
  if (fs.existsSync(installationPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(installationPath, 'utf8'));
      if (!isRecord(parsed)) errors.push('codex-install.json must be a JSON object');
      else installed = parsed;
    } catch (error) { errors.push(`codex-install.json: ${error.message}`); }
  }
  const partialProfile = Boolean(installed?.profile && installed.profile !== 'all');
  const installedMode = installed ? normalizeMode(installed.mode || 'harness') : null;
  const isDesignerInstall = installedMode === 'designer';
  let modes = null;
  try {
    modes = loadModes(dataRoot);
  } catch (error) {
    errors.push(error.message);
  }
  const skillsRoot = path.join(dataRoot, 'skills');
  if (path.basename(dataRoot) !== '.agents') {
    for (const agySkill of getAgyOnlySkills()) {
      if (fs.existsSync(path.join(skillsRoot, agySkill))) {
        errors.push(`Codex bundle/install must not include AGY-only skill .codex/skills/${agySkill}`);
      }
    }
    for (const agyRule of getAgyOnlyRules()) {
      if (fs.existsSync(path.join(dataRoot, 'rules', agyRule))) {
        errors.push(`Codex bundle/install must not include AGY-only rule .codex/rules/${agyRule}`);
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
      const cached = valCache ? valCache.codexSkill[key] : null;
      let skillName;
      let skillDesc;
      let linkTargets;

      if (cached && cached.m === st.mtimeMs && cached.s === st.size && cached.dir === dirName) {
        skillName = cached.name;
        skillDesc = cached.desc;
        linkTargets = cached.links;
      } else {
        const raw = fs.readFileSync(file, 'utf8');
        const { frontmatter, body } = parseSkill(raw, file);
        const skillErrors = checkSkill(frontmatter, dirName).map(message => `${relative}: ${message}`);
        const leakErrors = [];
        checkLeaks(raw, relative, skillLeakChecks, leakErrors);
        errors.push(...skillErrors, ...leakErrors);
        skillName = frontmatter.name;
        skillDesc = frontmatter.description;
        linkTargets = extractLinkTargets(body);
        if (valCache) {
          if (skillErrors.length === 0 && leakErrors.length === 0) {
            valCache.codexSkill[key] = { m: st.mtimeMs, s: st.size, dir: dirName, name: skillName, desc: skillDesc, links: linkTargets };
            markHashCacheDirty();
          } else if (key in valCache.codexSkill) {
            delete valCache.codexSkill[key];
            markHashCacheDirty();
          }
        }
      }

      const metadata = path.join(path.dirname(file), 'agents/openai.yaml');
      let metaStat = null;
      try { metaStat = statCached(metadata); } catch { /* missing */ }
      if (!metaStat || !metaStat.isFile()) {
        errors.push(`${relative}: missing agents/openai.yaml`);
      } else {
        const metaKey = valCache ? cacheKeyFor(metadata) : null;
        const metaCached = valCache ? valCache.codexOpenai[metaKey] : null;
        if (!(metaCached && metaCached.m === metaStat.mtimeMs && metaCached.s === metaStat.size && metaCached.name === skillName)) {
          const metaErrors = checkOpenai(parseYaml(fs.readFileSync(metadata, 'utf8'), metadata), skillName).map(message => `${relative}: ${message}`);
          errors.push(...metaErrors);
          if (valCache) {
            if (metaErrors.length === 0) {
              valCache.codexOpenai[metaKey] = { m: metaStat.mtimeMs, s: metaStat.size, name: skillName };
              markHashCacheDirty();
            } else if (metaKey in valCache.codexOpenai) {
              delete valCache.codexOpenai[metaKey];
              markHashCacheDirty();
            }
          }
        }
      }

      for (const link of missingLinksFromTargets(linkTargets, file, dataRoot)) {
        if (isOppositeModeLink(link, file, dataRoot, installedMode, modes)) continue;
        if (isDesignerInstall && /(?:^|\/)(?:learn|continuous-agent-loop)\/SKILL\.md$/.test(link)) continue;
        warnings.push(`${relative}: upstream or optional reference is unavailable: ${link}`);
      }
      skills.push({ name: skillName, path: relative, description: skillDesc });
    } catch (error) { errors.push(`${relative}: ${error.message}`); }
  }
  const seenSkillNames = new Set();
  const duplicateSkillNames = new Set();
  for (const skill of skills) {
    if (seenSkillNames.has(skill.name)) duplicateSkillNames.add(skill.name);
    else seenSkillNames.add(skill.name);
  }
  for (const name of duplicateSkillNames) errors.push(`Duplicate discoverable skill name: ${name}`);
  if (!manifests.length) errors.push('No skill manifests found');
  const instruction = path.join(root, 'AGENTS.md');
  const designerInstruction = path.join(root, 'AGENTS.designer.md');
  const designerSwarmRule = path.join(root, 'swarm.designer.md');
  const ruleFiles = filesIn(path.join(dataRoot, 'rules')).filter(file => file.endsWith('.md'));
  for (const file of [...ruleFiles, instruction]) {
    if (!fs.existsSync(file)) { errors.push(`Missing instructions: ${file}`); continue; }
    const rel = slash(path.relative(root, file));
    const text = fs.readFileSync(file, 'utf8');
    for (const target of missingLinks(text, file, dataRoot)) {
      if (partialProfile && /^(?:\.\.\/|\.codex\/|\.agents\/)?skills\//.test(target)) warnings.push(`${rel}: out-of-profile skill link ${target}`);
      else errors.push(`${rel}: missing instruction link ${target}`);
    }
    if (file === instruction) {
      const policyBytes = Buffer.byteLength(text, 'utf8');
      if (policyBytes > MAX_POLICY_BYTES) {
        errors.push(`${rel}: exceeds ${MAX_POLICY_BYTES}-byte harness2 always-on cap (${policyBytes} bytes)`);
      }
      checkLeaks(text, rel, policyLeakChecks, errors);
      if (isDesignerInstall) checkLeaks(text, rel, designerLeakChecks, errors);
      else checkLeaks(text, rel, harnessLeakChecks, errors);
    } else {
      checkLeaks(text, rel, ruleLeakChecks, errors);
      if (installed && path.basename(file) !== 'install.md') {
        checkLeaks(text, rel, isDesignerInstall ? designerLeakChecks : harnessLeakChecks, errors);
      }
    }
  }
  if (fs.existsSync(designerInstruction)) {
    const rel = slash(path.relative(root, designerInstruction));
    const text = fs.readFileSync(designerInstruction, 'utf8');
    const designerBytes = Buffer.byteLength(text, 'utf8');
    if (designerBytes > MAX_POLICY_BYTES) {
      errors.push(`${rel}: exceeds ${MAX_POLICY_BYTES}-byte harness2 always-on cap (${designerBytes} bytes)`);
    }
    for (const target of missingLinks(text, designerInstruction, dataRoot)) {
      if (partialProfile && /^(?:\.\.\/|\.codex\/|\.agents\/)?skills\//.test(target)) warnings.push(`${rel}: out-of-profile skill link ${target}`);
      else errors.push(`${rel}: missing instruction link ${target}`);
    }
    checkLeaks(text, rel, [...policyLeakChecks, ...designerLeakChecks], errors);
  }
  if (fs.existsSync(designerSwarmRule)) {
    const rel = slash(path.relative(root, designerSwarmRule));
    const text = fs.readFileSync(designerSwarmRule, 'utf8');
    const virtualSwarmPath = path.join(dataRoot, 'rules', 'swarm.md');
    for (const target of missingLinks(text, virtualSwarmPath, dataRoot)) {
      errors.push(`${rel}: missing instruction link ${target}`);
    }
    checkLeaks(text, rel, [...ruleLeakChecks, ...designerLeakChecks], errors);
  }
  if (installed && modes) {
    const oppositeLabel = isDesignerInstall ? 'harness-only' : 'designer-only';
    const modeLabel = isDesignerInstall ? 'Designer' : 'Harness';
    for (const forbiddenSkill of forbiddenSetForMode(modes, 'skills', installedMode, 'codex')) {
      if (fs.existsSync(path.join(skillsRoot, forbiddenSkill))) {
        errors.push(`${modeLabel} installation must not include ${oppositeLabel} skill .codex/skills/${forbiddenSkill}`);
      }
    }
    for (const forbiddenRule of forbiddenSetForMode(modes, 'rules', installedMode, 'codex')) {
      if (fs.existsSync(path.join(dataRoot, 'rules', forbiddenRule))) {
        errors.push(`${modeLabel} installation must not include ${oppositeLabel} rule .codex/rules/${forbiddenRule}`);
      }
    }
    for (const forbiddenAgent of forbiddenSetForMode(modes, 'agents', installedMode, 'codex')) {
      for (const ext of ['.md', '.toml']) {
        if (fs.existsSync(path.join(dataRoot, 'agents', `${forbiddenAgent}${ext}`))) {
          errors.push(`${modeLabel} installation must not include ${oppositeLabel} agent .codex/agents/${forbiddenAgent}${ext}`);
        }
      }
    }
    for (const forbiddenResource of forbiddenSetForMode(modes, 'resources', installedMode, 'codex')) {
      if (fs.existsSync(path.join(dataRoot, 'resources', forbiddenResource))) {
        errors.push(`${modeLabel} installation must not include ${oppositeLabel} resource .codex/resources/${forbiddenResource}`);
      }
    }
    if (isDesignerInstall && fs.existsSync(path.join(dataRoot, 'hooks.example.json'))) {
      errors.push('Designer installation must not include harness-only .codex/hooks.example.json');
    }
    if (!isDesignerInstall && fs.existsSync(path.join(dataRoot, 'hooks.impeccable.example.json'))) {
      errors.push('Harness installation must not include designer-only .codex/hooks.impeccable.example.json');
    }
    if (!isDesignerInstall && fs.existsSync(path.join(dataRoot, 'scripts', 'designer-hook.cjs'))) {
      errors.push('Harness installation must not include designer-only .codex/scripts/designer-hook.cjs');
    }
    if (isDesignerInstall && fs.existsSync(path.join(dataRoot, 'scripts', 'harness-hook.cjs'))) {
      errors.push('Designer installation must not include harness-only .codex/scripts/harness-hook.cjs');
    }
  }
  const projectIgnorePath = path.join(root, 'project.gitignore');
  if (fs.existsSync(projectIgnorePath)) {
    const ignoreText = fs.readFileSync(projectIgnorePath, 'utf8');
    if (ignoreText.includes('/.agents/hooks.json')) errors.push('project.gitignore: leaks AGY /.agents/hooks.json');
  }
  const profilesPath = path.join(root, 'profiles.json');
  if (fs.existsSync(profilesPath)) {
    try {
      const profiles = JSON.parse(fs.readFileSync(profilesPath, 'utf8'));
      if (!isRecord(profiles) || !Object.keys(profiles).length) errors.push('profiles.json must be a non-empty mapping');
      for (const [name, roots] of Object.entries(profiles)) {
        if (!Array.isArray(roots) || !roots.length) { errors.push(`Empty or invalid profile ${name}`); continue; }
        for (const skill of roots) if (!fs.existsSync(path.join(skillsRoot, skill, 'SKILL.md'))) errors.push(`Profile ${name} references missing skill ${skill}`);
      }
    } catch (error) { errors.push(`profiles.json: ${error.message}`); }
  }
  const manifestPath = path.join(root, 'manifest.json');
  if (checkManifest && fs.existsSync(manifestPath)) {
    if (!fs.existsSync(path.join(root, 'modes.json'))) errors.push('Missing modes.json in Codex bundle');
    if (!fs.existsSync(designerSwarmRule)) errors.push('Missing swarm.designer.md in Codex bundle');
    if (fs.existsSync(path.join(root, 'security.designer.md'))) errors.push('Obsolete security.designer.md must be retired from Codex bundle');
    try {
      const manifest = readJsonCached(manifestPath);
      try { verifyBundleFiles(root, { loadBuffers: false }); } catch (error) { errors.push(error.message); }
      if (manifest?.summary?.discoverableSkills !== skills.length) errors.push('Skill count differs from manifest');
      if (checkSource && !hashesEqual(snapshotSource().digest, manifest?.originalSnapshot?.digest)) errors.push('The original edition differs from the conversion snapshot; rebuild after reviewing source changes');
    } catch (error) { errors.push(`manifest.json: ${error.message}`); }
  }
  if (checkManifest && installed) {
    if (installed.gitignore !== undefined) {
      if (!isRecord(installed.gitignore) || installed.gitignore.path !== '.gitignore' || !Array.isArray(installed.gitignore.entries) || installed.gitignore.entries.some(entry => typeof entry !== 'string')) errors.push('Invalid project .gitignore record');
      else if (!fs.existsSync(path.join(root, '.gitignore')) || !fs.statSync(path.join(root, '.gitignore')).isFile()) errors.push('Missing project .gitignore');
    }
    if (installed.files !== undefined && !isRecord(installed.files)) errors.push('Invalid installation files record');
    else if (_prehashedInstalled) errors.push(..._prehashedInstalled.errors);
    else for (const [relative, hash] of Object.entries(installed.files || {})) {
      const absolute = path.join(root, relative);
      let st = null;
      try { st = fs.statSync(absolute); } catch { /* missing */ }
      if (!st || !st.isFile() || payloadHashCached(absolute, st) !== hash) errors.push(`Installed file differs from manifest: ${relative}`);
    }
    if (installed.hooksIncluded) {
      const activeHooksPath = path.join(dataRoot, 'hooks.json');
      if (!fs.existsSync(activeHooksPath)) errors.push('Missing active .codex/hooks.json in hooks-enabled installation');
      else checkHookFile(activeHooksPath, '.codex/hooks.json', dataRoot, partialProfile, errors, warnings, isDesignerInstall ? designerHookLeakChecks : harnessHookLeakChecks);
    }
  }
  const agentsDir = path.join(dataRoot, 'agents');
  if (fs.existsSync(agentsDir)) {
    if (Array.isArray(modes?.retiredAgents)) {
      for (const retiredAgent of modes.retiredAgents) {
        for (const ext of ['.md', '.toml']) {
          if (fs.existsSync(path.join(agentsDir, `${retiredAgent}${ext}`))) {
            errors.push(`Retired agent must not exist: ${slash(path.relative(root, path.join(agentsDir, `${retiredAgent}${ext}`)))}`);
          }
        }
      }
    }
    const allAgentFiles = filesIn(agentsDir);
    const mdAgents = allAgentFiles.filter(file => file.endsWith('.md'));
    const tomlAgents = allAgentFiles.filter(file => file.endsWith('.toml'));
    const validEfforts = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
    const validSandboxes = new Set(['read-only', 'workspace-write', 'danger-full-access']);
    const forbiddenModels = new Set(['haiku', 'sonnet', 'opus']);
    const tomlLeakChecks = [
      { pattern: /\binvoke_subagent\b/, message: 'leaks AGY invoke_subagent' },
      { pattern: /`ask_question`/, message: 'leaks AGY `ask_question` tool name' },
      { pattern: /`@e2e-runner`/, message: 'leaks Claude `@e2e-runner` mention' },
    ];
    for (const agentFile of mdAgents) {
      const rel = slash(path.relative(root, agentFile));
      try {
        const st = valCache ? statCached(agentFile) : null;
        const key = valCache ? cacheKeyFor(agentFile) : null;
        const cached = valCache ? valCache.codexAgent[key] : null;
        let linkTargets;
        if (cached && cached.m === st.mtimeMs && cached.s === st.size) {
          linkTargets = cached.links;
        } else {
          const raw = fs.readFileSync(agentFile, 'utf8');
          const { frontmatter, body } = parseSkill(raw, agentFile);
          const agentErrors = [];
          if (!['mini', 'codex', 'reasoning'].includes(frontmatter.model_tier)) agentErrors.push(`${rel}: missing or invalid Codex model_tier`);
          if (!validEfforts.has(frontmatter.reasoning_effort)) agentErrors.push(`${rel}: missing or invalid Codex reasoning_effort`);
          if (forbiddenModels.has(frontmatter.model)) agentErrors.push(`${rel}: Codex agent must not use Claude model name ${frontmatter.model}`);
          checkLeaks(raw, rel, agentLeakChecks, agentErrors);
          errors.push(...agentErrors);
          linkTargets = extractLinkTargets(body);
          if (valCache) {
            if (agentErrors.length === 0) {
              valCache.codexAgent[key] = { m: st.mtimeMs, s: st.size, links: linkTargets };
              markHashCacheDirty();
            } else if (key in valCache.codexAgent) {
              delete valCache.codexAgent[key];
              markHashCacheDirty();
            }
          }
        }
        for (const target of missingLinksFromTargets(linkTargets, agentFile, dataRoot)) {
          if (isDesignerInstall && /(?:^|\/)learned-invariants\.md$/.test(target)) continue;
          if (partialProfile && /^(?:\.\.\/|\.codex\/|\.agents\/)?skills\//.test(target)) warnings.push(`${rel}: out-of-profile skill link ${target}`);
          else errors.push(`${rel}: missing agent link ${target}`);
        }
        const expectedToml = path.join(path.dirname(agentFile), `${path.basename(agentFile, '.md')}.toml`);
        if (!existsCached(expectedToml)) errors.push(`${rel}: missing paired Codex role file ${path.basename(expectedToml)}`);
      } catch (error) { errors.push(`${rel}: ${error.message}`); }
    }
    for (const tomlFile of tomlAgents) {
      const rel = slash(path.relative(root, tomlFile));
      try {
        const raw = fs.readFileSync(tomlFile, 'utf8').replace(/\r\n/g, '\n');
        const expectedName = path.basename(tomlFile, '.toml');
        const nameMatch = /^name\s*=\s*"([^"]+)"\s*$/m.exec(raw);
        const descMatch = /^description\s*=\s*"((?:[^"\\]|\\.)+)"\s*$/m.exec(raw);
        const modelMatch = /^model\s*=\s*"([^"]+)"\s*$/m.exec(raw);
        const effortMatch = /^model_reasoning_effort\s*=\s*"([^"]+)"\s*$/m.exec(raw);
        const sandboxMatch = /^sandbox_mode\s*=\s*"([^"]+)"\s*$/m.exec(raw);
        const instructionsMatch = /^developer_instructions\s*=\s*"""\n([\s\S]+?)\n"""\s*$/m.exec(raw);
        if (!nameMatch) errors.push(`${rel}: missing required field name`);
        else if (nameMatch[1] !== expectedName) errors.push(`${rel}: name ${JSON.stringify(nameMatch[1])} does not match filename ${expectedName}`);
        if (!descMatch || !descMatch[1].trim()) errors.push(`${rel}: missing required field description`);
        if (!modelMatch || !modelMatch[1].trim()) errors.push(`${rel}: missing required field model`);
        else if (forbiddenModels.has(modelMatch[1].toLowerCase())) errors.push(`${rel}: Codex agent TOML must not use Claude model name ${modelMatch[1]}`);
        if (!effortMatch || !validEfforts.has(effortMatch[1])) errors.push(`${rel}: missing or invalid model_reasoning_effort`);
        if (!sandboxMatch || !validSandboxes.has(sandboxMatch[1])) errors.push(`${rel}: missing or invalid sandbox_mode`);
        if (!instructionsMatch || !instructionsMatch[1].trim()) errors.push(`${rel}: missing or malformed developer_instructions`);
        checkLeaks(raw, rel, tomlLeakChecks, errors);
      } catch (error) { errors.push(`${rel}: ${error.message}`); }
    }
  }
  const configExampleCandidates = [path.join(root, 'config.example.toml'), path.join(dataRoot, 'config.example.toml')];
  const configExamplePath = configExampleCandidates.find(candidate => fs.existsSync(candidate));
  if (!configExamplePath) {
    errors.push('Missing config.example.toml');
  } else {
    const configExampleText = fs.readFileSync(configExamplePath, 'utf8');
    if (!/^\s*\[features\.multi_agent_v2\]\s*(?:#.*)?$/m.test(configExampleText)) {
      errors.push(`${slash(path.relative(root, configExamplePath))}: missing [features.multi_agent_v2] section`);
    }
  }
  if (installed) {
    const targetConfigPath = path.join(dataRoot, 'config.toml');
    if (!fs.existsSync(targetConfigPath)) {
      errors.push('Missing installed .codex/config.toml');
    } else {
      const targetConfigText = fs.readFileSync(targetConfigPath, 'utf8');
      if (!/^\s*\[features\.multi_agent_v2\]\s*(?:#.*)?$/m.test(targetConfigText)) {
        errors.push('.codex/config.toml: missing [features.multi_agent_v2] section');
      }
    }
  }
  for (const [hookName, hookLeakChecks] of [
    ['hooks.example.json', harnessHookLeakChecks],
    ['hooks.impeccable.example.json', designerHookLeakChecks],
  ]) {
    for (const hookCandidate of [path.join(root, hookName), path.join(dataRoot, hookName)]) {
      if (fs.existsSync(hookCandidate)) {
        checkHookFile(hookCandidate, hookName, dataRoot, partialProfile, errors, warnings, hookLeakChecks);
        break;
      }
    }
  }
  return {
    skills: skills.length, topLevelSkills: manifests.filter(file => path.dirname(path.dirname(file)) === skillsRoot).length,
    rules: ruleFiles.length,
    errors, warnings,
    descriptionCharacters: skills.reduce((sum, skill) => sum + (typeof skill.description === 'string' ? skill.description.length : 0), 0),
    catalogCharactersEstimate: skills.reduce((sum, skill) => sum + (typeof skill.description === 'string' ? skill.description.length : 0) + (skill.name?.length || 0) + path.join(root, skill.path).length + 30, 0),
  };
}

export async function validateBundleAsync(root = bundleRoot, { checkSource = false, checkManifest = true, concurrency = 32 } = {}) {
  let _prehashedInstalled = null;
  if (checkManifest) {
    const dataRoot = fs.existsSync(path.join(root, 'skills')) ? root : fs.existsSync(path.join(root, '.codex/skills')) ? path.join(root, '.codex') : path.join(root, '.agents');
    const installationPath = path.join(dataRoot, 'codex-install.json');
    if (fs.existsSync(installationPath)) {
      try {
        const parsed = JSON.parse(await fsp.readFile(installationPath, 'utf8'));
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
        // Defer malformed codex-install.json reporting to validateBundle
      }
    }
  }
  return validateBundle(root, { checkSource, checkManifest, _prehashedInstalled });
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
      } else throw new Error('Usage: node tools/codex/validate.mjs [--source] [--target <path>]');
    }
    const result = await validateBundleAsync(targetRoot, { checkSource });
    console.log(json({ ...result, warnings: result.warnings.slice(0, 12), warningCount: result.warnings.length }));
    if (result.errors.length) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
