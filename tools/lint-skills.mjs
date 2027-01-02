import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, sourceRoot, parseSkill, checkSkill, getAgyOnlySkills, isRecord } from './codex/lib.mjs';
import { getLintCache, statCached, cacheKeyFor, markHashCacheDirty } from './hash-cache.mjs';

const LINT_VERSION = 2;

// Lints top-level skills: frontmatter schema (checkSkill, strict for AGY-only),
// description length (80-300), trigger wording, SKILL.md length (<=500).
// Existing violations are grandfathered in tools/lint-baseline.json; a NEW or WORSENED violation fails.
// Refresh the baseline after fixing skills with: node tools/lint-skills.mjs --write-baseline
const LIMITS = { descMin: 80, descMax: 300, lines: 500 };
const TRIGGER = /\b(use when|use this|use for|use after|use to|when the user|when you|when (?:building|designing|implementing|reviewing|asked)|activate|triggers?)\b/i;
const defaultBaselinePath = path.join(repoRoot, 'tools/lint-baseline.json');
const defaultSkillsRoot = path.join(sourceRoot, 'skills');

function loadAgyOnlyForRoot(root) {
  if (!root || path.resolve(root) === repoRoot) return getAgyOnlySkills();
  const modesPath = path.join(root, 'tools', 'modes.json');
  const set = new Set();
  if (!fs.existsSync(modesPath)) return set;
  try {
    const modes = JSON.parse(fs.readFileSync(modesPath, 'utf8').replace(/^\uFEFF/, ''));
    const agyExtra = modes?.editionExtraSkills?.agy;
    if (agyExtra && typeof agyExtra === 'object') {
      for (const bucket of ['shared', 'harnessOnly', 'designerOnly']) {
        if (Array.isArray(agyExtra[bucket])) {
          for (const skill of agyExtra[bucket]) set.add(skill);
        }
      }
    }
  } catch {
    // Surface invalid modes.json in check-orphans; keep lint self-contained
  }
  return set;
}

function checkSkillSchema(frontmatter, skillName, isAgyOnly) {
  if (isAgyOnly) return checkSkill(frontmatter, skillName, true);
  // Upstream avoid-ai-writing carries an OpenClaw metadata object that codex/convert.mjs stringifies on export.
  if (skillName === 'avoid-ai-writing' && isRecord(frontmatter.metadata) && 'openclaw' in frontmatter.metadata) {
    const { openclaw: _ignored, ...rest } = frontmatter.metadata;
    return checkSkill({ ...frontmatter, metadata: rest }, skillName, false);
  }
  return checkSkill(frontmatter, skillName, false);
}

function measure(resolvedSkillsRoot, agyOnly, useCache) {
  const lintCache = useCache ? getLintCache(LINT_VERSION) : null;
  const result = {};
  if (!fs.existsSync(resolvedSkillsRoot)) return result;
  for (const entry of fs.readdirSync(resolvedSkillsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(resolvedSkillsRoot, entry.name, 'SKILL.md');
    let st = null;
    try {
      st = statCached(file);
    } catch {
      continue;
    }
    if (!st.isFile()) continue;

    const key = lintCache ? cacheKeyFor(file) : null;
    if (lintCache) {
      const cached = lintCache[key];
      if (cached && cached.m === st.mtimeMs && cached.c === st.ctimeMs && cached.s === st.size && Array.isArray(cached.e)) {
        result[entry.name] = {
          descLength: cached.d,
          lines: cached.l,
          hasTrigger: Boolean(cached.t),
          schemaErrors: cached.e,
        };
        continue;
      }
    }

    const text = fs.readFileSync(file, 'utf8');
    let description = '';
    let schemaErrors = [];
    try {
      const parsed = parseSkill(text, file);
      description = String(parsed.frontmatter.description ?? '').replace(/\s+/g, ' ').trim();
      schemaErrors = checkSkillSchema(parsed.frontmatter, entry.name, agyOnly.has(entry.name));
    } catch (error) {
      schemaErrors = [error.message];
    }

    const measured = {
      descLength: description.length,
      lines: text.split(/\r?\n/).length,
      hasTrigger: TRIGGER.test(description),
      schemaErrors,
    };
    result[entry.name] = measured;
    if (lintCache) {
      lintCache[key] = {
        m: st.mtimeMs,
        c: st.ctimeMs,
        s: st.size,
        d: measured.descLength,
        l: measured.lines,
        t: measured.hasTrigger ? 1 : 0,
        e: measured.schemaErrors,
      };
      markHashCacheDirty();
    }
  }
  return result;
}

function violations(m) {
  const found = [];
  if (m.descLength < LIMITS.descMin) found.push('description-too-short');
  if (m.descLength > LIMITS.descMax) found.push('description-too-long');
  if (!m.hasTrigger) found.push('no-trigger-wording');
  if (m.lines > LIMITS.lines) found.push('skill-too-long');
  return found;
}

export function runLintSkills({ writeBaseline = false, root, skillsDir } = {}) {
  const resolvedRoot = root ? path.resolve(root) : repoRoot;
  const resolvedSkillsRoot = skillsDir
    ? path.resolve(skillsDir)
    : (root ? path.join(resolvedRoot, '.agents', 'skills') : defaultSkillsRoot);
  const resolvedBaselinePath = root
    ? path.join(resolvedRoot, 'tools', 'lint-baseline.json')
    : defaultBaselinePath;
  const useCache = resolvedSkillsRoot === defaultSkillsRoot;
  const agyOnly = loadAgyOnlyForRoot(resolvedRoot);

  const current = measure(resolvedSkillsRoot, agyOnly, useCache);
  const totalChars = Object.values(current).reduce((sum, m) => sum + m.descLength, 0);

  if (writeBaseline) {
    const baseline = {};
    for (const [name, m] of Object.entries(current)) if (violations(m).length) baseline[name] = { descLength: m.descLength, lines: m.lines, hasTrigger: m.hasTrigger };
    fs.writeFileSync(resolvedBaselinePath, JSON.stringify(baseline, null, 2) + '\n');
    return { writeBaseline: true, baselineCount: Object.keys(baseline).length, totalChars, errors: [] };
  }

  const baseline = fs.existsSync(resolvedBaselinePath) ? JSON.parse(fs.readFileSync(resolvedBaselinePath, 'utf8')) : {};
  const errors = [];
  let schemaErrorCount = 0;
  for (const [name, m] of Object.entries(current)) {
    if (m.schemaErrors?.length) {
      for (const se of m.schemaErrors) {
        errors.push(`${name}: schema: ${se}`);
        schemaErrorCount++;
      }
    }
    const now = violations(m);
    if (!now.length) continue;
    const was = baseline[name];
    if (!was) { errors.push(`${name}: new violation(s): ${now.join(', ')}`); continue; }
    const before = violations(was);
    for (const v of now) {
      if (!before.includes(v)) errors.push(`${name}: new violation ${v}`);
    }
    if (m.descLength > was.descLength && m.descLength > LIMITS.descMax) errors.push(`${name}: description grew (${was.descLength} to ${m.descLength})`);
    if (m.lines > was.lines && m.lines > LIMITS.lines) errors.push(`${name}: SKILL.md grew (${was.lines} to ${m.lines} lines)`);
  }
  const counts = { descTooShort: 0, descTooLong: 0, noTrigger: 0, tooLong: 0, schemaErrors: schemaErrorCount };
  for (const m of Object.values(current)) {
    const v = violations(m);
    if (v.includes('description-too-short')) counts.descTooShort++;
    if (v.includes('description-too-long')) counts.descTooLong++;
    if (v.includes('no-trigger-wording')) counts.noTrigger++;
    if (v.includes('skill-too-long')) counts.tooLong++;
  }
  return { skills: Object.keys(current).length, descriptionCharacters: totalChars, ...counts, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootArgIdx = process.argv.indexOf('--root');
  const skillsDirArgIdx = process.argv.indexOf('--skills-dir');
  const root = rootArgIdx !== -1 && process.argv[rootArgIdx + 1] ? process.argv[rootArgIdx + 1] : undefined;
  const skillsDir = skillsDirArgIdx !== -1 && process.argv[skillsDirArgIdx + 1] ? process.argv[skillsDirArgIdx + 1] : undefined;
  if (process.argv[2] === '--write-baseline') {
    const res = runLintSkills({ writeBaseline: true, root, skillsDir });
    console.log(`Baseline: ${res.baselineCount} skills with violations; description characters: ${res.totalChars}`);
    process.exit(0);
  }
  const summary = runLintSkills({ root, skillsDir });
  console.log(JSON.stringify(summary, null, 2));
  if (summary.errors.length) process.exit(1);
}
