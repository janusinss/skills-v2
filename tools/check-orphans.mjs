#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(__dirname, '..');

const ROUTED_HUB_SKILLS = [
  'starting-brandnew',
  'starting-existing',
  'seo-audit',
  'penetrating-and-testing',
];

function slash(value) {
  return value.replace(/\\/g, '/');
}

function stripCodeFences(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  let fenceChar = null;
  let fenceLen = 0;

  for (const line of lines) {
    if (!fenceChar) {
      const open = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);
      if (open) {
        fenceChar = open[1][0];
        fenceLen = open[1].length;
        continue;
      }
      out.push(line);
    } else {
      const close = line.match(new RegExp(`^[ ]{0,3}${fenceChar}{${fenceLen},}[ \\t]*$`));
      if (close) {
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }
  return out.join('\n');
}

const MODE_BUCKETS = ['shared', 'harnessOnly', 'designerOnly'];
const PARTITION_GROUPS = ['rules', 'skills', 'agents', 'claudeCommands', 'resources'];

function checkBucketDisjointness(modes) {
  const dupErrors = [];

  const checkGroup = (groupName, groupObj, priorSeen = null) => {
    const seen = priorSeen ? new Map(priorSeen) : new Map();
    if (!groupObj || typeof groupObj !== 'object') return seen;
    for (const bucket of MODE_BUCKETS) {
      const list = groupObj[bucket];
      if (!Array.isArray(list)) continue;
      const label = `${groupName}.${bucket}`;
      for (const item of list) {
        if (typeof item !== 'string') {
          dupErrors.push(`Non-string entry in ${label}: ${JSON.stringify(item)}`);
          continue;
        }
        const prev = seen.get(item);
        if (prev) {
          dupErrors.push(`Duplicate modes.json entry "${item}" in ${label} (already in ${prev})`);
        } else {
          seen.set(item, label);
        }
      }
    }
    return seen;
  };

  const baseSeen = {};
  for (const group of PARTITION_GROUPS) {
    baseSeen[group] = checkGroup(group, modes?.[group]);
  }

  if (modes?.editionExtraRules && typeof modes.editionExtraRules === 'object') {
    for (const [edition, groupObj] of Object.entries(modes.editionExtraRules)) {
      checkGroup(`editionExtraRules.${edition}`, groupObj, baseSeen.rules);
    }
  }

  if (modes?.editionExtraSkills && typeof modes.editionExtraSkills === 'object') {
    for (const [edition, groupObj] of Object.entries(modes.editionExtraSkills)) {
      checkGroup(`editionExtraSkills.${edition}`, groupObj, baseSeen.skills);
    }
  }

  if (Array.isArray(modes?.retiredAgents)) {
    const retiredSeen = new Map(baseSeen.agents);
    for (const agent of modes.retiredAgents) {
      if (typeof agent !== 'string') {
        dupErrors.push(`Non-string entry in retiredAgents: ${JSON.stringify(agent)}`);
        continue;
      }
      const prev = retiredSeen.get(agent);
      if (prev) {
        dupErrors.push(`Duplicate modes.json entry "${agent}" in retiredAgents (already in ${prev})`);
      } else {
        retiredSeen.set(agent, 'retiredAgents');
      }
    }
  }

  return dupErrors;
}

export function collectActiveSkills(modes) {
  const agyExtra = modes?.editionExtraSkills?.agy || {};
  return [...new Set([
    ...(Array.isArray(modes?.skills?.shared) ? modes.skills.shared : []),
    ...(Array.isArray(modes?.skills?.harnessOnly) ? modes.skills.harnessOnly : []),
    ...(Array.isArray(modes?.skills?.designerOnly) ? modes.skills.designerOnly : []),
    ...(Array.isArray(agyExtra.shared) ? agyExtra.shared : []),
    ...(Array.isArray(agyExtra.harnessOnly) ? agyExtra.harnessOnly : []),
    ...(Array.isArray(agyExtra.designerOnly) ? agyExtra.designerOnly : []),
  ])].sort();
}

function collectDiskSkills(root) {
  const skillsDir = path.join(root, '.agents', 'skills');
  if (!fs.existsSync(skillsDir)) return [];
  return fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && isFile(path.join(skillsDir, entry.name, 'SKILL.md')))
    .map(entry => entry.name)
    .sort();
}

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function runOrphanSkillCheck({ root = defaultRepoRoot } = {}) {
  const errors = [];
  const modesPath = path.join(root, 'tools', 'modes.json');
  if (!isFile(modesPath)) {
    return { ok: false, skills: 0, linked: 0, orphans: [], duplicates: [], unlistedOnDisk: [], missingOnDisk: [], errors: ['Missing tools/modes.json'] };
  }

  let modes;
  try {
    modes = JSON.parse(fs.readFileSync(modesPath, 'utf8'));
  } catch (error) {
    return { ok: false, skills: 0, linked: 0, orphans: [], duplicates: [], unlistedOnDisk: [], missingOnDisk: [], errors: [`Invalid tools/modes.json: ${error.message}`] };
  }

  const duplicates = checkBucketDisjointness(modes);
  errors.push(...duplicates);

  const activeSkills = collectActiveSkills(modes);
  if (activeSkills.length === 0) {
    return { ok: false, skills: 0, linked: 0, orphans: [], duplicates, unlistedOnDisk: [], missingOnDisk: [], errors: [...errors, 'No active skills found in tools/modes.json'] };
  }

  const activeSkillSet = new Set(activeSkills);
  const diskSkills = collectDiskSkills(root);
  const diskSkillSet = new Set(diskSkills);

  const unlistedOnDisk = diskSkills.filter(skill => !activeSkillSet.has(skill));
  const missingOnDisk = activeSkills.filter(skill => !diskSkillSet.has(skill));
  if (unlistedOnDisk.length > 0) {
    errors.push(`Unlisted skill(s) on disk not in tools/modes.json (${unlistedOnDisk.length}): ${unlistedOnDisk.join(', ')}`);
  }
  if (missingOnDisk.length > 0) {
    errors.push(`Skill(s) listed in tools/modes.json missing on disk (${missingOnDisk.length}): ${missingOnDisk.join(', ')}`);
  }

  const rulesDir = path.join(root, '.agents', 'rules');
  const ruleFiles = fs.existsSync(rulesDir)
    ? fs.readdirSync(rulesDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
        .map(entry => path.join('.agents', 'rules', entry.name))
        .sort()
    : [];
  if (ruleFiles.length === 0) {
    errors.push('No rule markdown files found under .agents/rules/');
  }

  const routingRoots = [
    'AGENTS.md',
    ...ruleFiles,
    ...ROUTED_HUB_SKILLS.filter(skill => activeSkillSet.has(skill)).map(skill => path.join('.agents', 'skills', skill, 'SKILL.md')),
  ];

  const linked = new Set();
  for (const relRoot of routingRoots) {
    const absRoot = path.join(root, relRoot);
    if (!isFile(absRoot)) {
      errors.push(`Missing routing root: ${slash(relRoot)}`);
      continue;
    }

    const sourceNorm = slash(relRoot);
    const sourceSkillMatch = sourceNorm.match(/^\.agents\/skills\/([^/]+)\//);
    const body = stripCodeFences(fs.readFileSync(absRoot, 'utf8'));

    for (const match of body.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const raw = match[1].trim();
      const unwrapped = raw.startsWith('<') && raw.includes('>')
        ? raw.slice(1, raw.indexOf('>'))
        : raw.split(/\s+/)[0];
      const targetPath = unwrapped.split('#')[0];
      if (!targetPath || unwrapped.startsWith('#') || /^(?:https?:|mailto:)/i.test(targetPath)) {
        continue;
      }

      const resolved = path.resolve(path.dirname(absRoot), targetPath);
      if (!isFile(resolved)) continue;

      const targetNorm = slash(path.relative(root, resolved));
      const targetSkillMatch = targetNorm.match(/^\.agents\/skills\/([^/]+)\//);
      if (targetSkillMatch && targetSkillMatch[1] !== sourceSkillMatch?.[1]) {
        linked.add(targetSkillMatch[1]);
      }
    }
  }

  const orphans = activeSkills.filter(skill => !linked.has(skill));
  const linkedCount = activeSkills.length - orphans.length;
  if (orphans.length > 0) {
    errors.push(`Orphan active skills with 0 inbound links (${orphans.length}): ${orphans.join(', ')}`);
  }

  return {
    ok: errors.length === 0,
    skills: activeSkills.length,
    linked: linkedCount,
    orphans,
    duplicates,
    unlistedOnDisk,
    missingOnDisk,
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootArgIdx = process.argv.indexOf('--root');
  const root = rootArgIdx !== -1 && process.argv[rootArgIdx + 1]
    ? path.resolve(process.argv[rootArgIdx + 1])
    : defaultRepoRoot;
  const result = runOrphanSkillCheck({ root });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
