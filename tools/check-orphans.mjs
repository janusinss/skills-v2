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
  return markdown.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '');
}

function collectActiveSkills(modes) {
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
    return { ok: false, skills: 0, linked: 0, orphans: [], errors: ['Missing tools/modes.json'] };
  }

  let modes;
  try {
    modes = JSON.parse(fs.readFileSync(modesPath, 'utf8'));
  } catch (error) {
    return { ok: false, skills: 0, linked: 0, orphans: [], errors: [`Invalid tools/modes.json: ${error.message}`] };
  }

  const activeSkills = collectActiveSkills(modes);
  if (activeSkills.length === 0) {
    return { ok: false, skills: 0, linked: 0, orphans: [], errors: ['No active skills found in tools/modes.json'] };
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
    ...ROUTED_HUB_SKILLS.map(skill => path.join('.agents', 'skills', skill, 'SKILL.md')),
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
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runOrphanSkillCheck();
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
