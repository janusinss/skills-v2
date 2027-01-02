import fs from 'node:fs';
import path from 'node:path';
import { isUtf8 } from 'node:buffer';

function defaultAssertNoSymlinkAncestors(absolute) {
  let current = path.resolve(absolute);
  for (;;) {
    try {
      if (fs.lstatSync(current).isSymbolicLink()) {
        throw new Error(`Refusing a symlink destination: ${current}`);
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
}

function normalizePattern(pattern) {
  return pattern.startsWith('/') ? pattern.slice(1) : pattern;
}

export function exclusionMatchesNegation(exclusion, negation) {
  if (!exclusion || exclusion.startsWith('#') || exclusion.startsWith('!')) return false;
  if (!negation || !negation.startsWith('!')) return false;
  const target = normalizePattern(negation.slice(1));
  const excl = normalizePattern(exclusion);
  if (!target || !excl) return false;
  if (excl === target || excl === target.replace(/\/$/, '')) return true;
  if (excl.endsWith('/*')) return target.startsWith(excl.slice(0, -1));
  if (excl.endsWith('.*')) return target.startsWith(excl.slice(0, -1));
  if (excl.endsWith('/')) return target.startsWith(excl);
  return false;
}

function findLastMatchingExclusionPosition(positions, negationEntry) {
  const target = normalizePattern(negationEntry.slice(1));
  if (!target) return -1;
  const targetNoTrail = target.endsWith('/') ? target.slice(0, -1) : target;
  let maxPos = -1;
  for (const [pattern, pos] of positions) {
    if (pos <= maxPos || !pattern) continue;
    const c0 = pattern.charCodeAt(0);
    if (c0 === 35 || c0 === 33) continue; // '#' or '!'
    const excl = c0 === 47 ? pattern.slice(1) : pattern; // '/'
    if (!excl) continue;
    if (excl === target || excl === targetNoTrail) {
      maxPos = pos;
      continue;
    }
    const last = excl.charCodeAt(excl.length - 1);
    if (last === 42 && excl.length >= 2) { // '*'
      const prev = excl.charCodeAt(excl.length - 2);
      if ((prev === 47 || prev === 46) && target.startsWith(excl.slice(0, -1))) { // '/*' or '.*'
        maxPos = pos;
      }
    } else if (last === 47 && target.startsWith(excl)) { // '/'
      maxPos = pos;
    }
  }
  return maxPos;
}

export function mergeGitignoreBuffer(defaults, original = Buffer.alloc(0)) {
  if (!isUtf8(defaults) || defaults.includes(0)) throw new Error('The bundled project.gitignore must be UTF-8 text');
  if (!isUtf8(original) || original.includes(0)) throw new Error('The target .gitignore must be UTF-8 text; preserve it and review the encoding before installation');
  const sections = defaults.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd().split(/\n\s*\n/);
  const patterns = sections.flatMap(section => section.split('\n').filter(line => line && !line.startsWith('#')));
  const record = { path: '.gitignore', entries: [...new Set(patterns)] };
  const text = original.toString('utf8');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trimEnd());
  // Track the last occurrence of every line globally so cross-section exclusions
  // and later re-exclusions are always detected when ordering !negations.
  const positions = new Map();
  // Subset of positions containing only non-comment, non-negation patterns for fast negation lookup.
  const exclusionPositions = new Map();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    positions.set(line, index);
    if (line) {
      const c0 = line.charCodeAt(0);
      if (c0 !== 35 && c0 !== 33) exclusionPositions.set(line, index);
    }
  }
  let nextPosition = lines.length;
  const additions = [];
  for (const section of sections) {
    const missing = new Set();
    for (const entry of section.split('\n').filter(line => line && !line.startsWith('#'))) {
      const negation = entry.startsWith('!');
      // An unanchored exclusion also covers its rooted equivalent. Other
      // patterns, including negations, must match in full.
      const position = Math.max(
        positions.get(entry) ?? -1,
        entry.startsWith('/') ? positions.get(entry.slice(1)) ?? -1 : -1
      );
      // Keep exceptions after the global last position of every matching
      // exclusion, even when exclusion and negation live in different sections.
      const exclusionPosition = negation ? findLastMatchingExclusionPosition(exclusionPositions, entry) : -1;
      if (position < 0 || (negation && position < exclusionPosition)) {
        missing.add(entry);
        const assigned = nextPosition++;
        positions.set(entry, assigned);
        if (!negation) exclusionPositions.set(entry, assigned);
      }
    }
    if (missing.size) additions.push(section.split('\n').filter(line => line.startsWith('#') || missing.has(line)).join('\n'));
  }
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const separator = original.length ? (text.endsWith('\n') ? newline : newline + newline) : '';
  const addition = additions.length ? Buffer.from(separator + additions.join('\n\n').replaceAll('\n', newline) + newline) : Buffer.alloc(0);
  return { addition, record, hasChanges: additions.length > 0 };
}

export function planGitignore(target, root, options = {}) {
  const checkSymlinks = options.assertNoSymlinkAncestors || defaultAssertNoSymlinkAncestors;
  const defaultsPath = options.templatePath || path.join(root, 'project.gitignore');
  if (!path.isAbsolute(target)) throw new Error('The .gitignore target must be an absolute project path');
  checkSymlinks(defaultsPath);
  const defaults = fs.readFileSync(defaultsPath);
  const absolute = path.join(target, '.gitignore');
  checkSymlinks(absolute);
  const existed = fs.existsSync(absolute);
  if (existed && !fs.statSync(absolute).isFile()) throw new Error('The target .gitignore must be a regular file');
  const original = existed ? fs.readFileSync(absolute) : Buffer.alloc(0);
  const { addition, record, hasChanges } = mergeGitignoreBuffer(defaults, original);
  return { absolute, existed, original, addition, record, action: !existed ? 'created' : hasChanges ? 'updated' : 'unchanged' };
}

export function applyGitignore(plan, options = {}) {
  const checkSymlinks = options.assertNoSymlinkAncestors || defaultAssertNoSymlinkAncestors;
  checkSymlinks(plan.absolute);
  const exists = fs.existsSync(plan.absolute);
  if (exists !== plan.existed || (exists && !fs.readFileSync(plan.absolute).equals(plan.original))) {
    throw new Error('The target .gitignore changed during installation; review it before retrying');
  }
  if (plan.action === 'created') fs.writeFileSync(plan.absolute, plan.addition, { flag: 'wx' });
  else if (plan.action === 'updated') fs.appendFileSync(plan.absolute, plan.addition);
  return { ...plan.record, action: plan.action };
}

export function createGitignoreMerge({ defaultRoot, assertNoSymlinkAncestors, templatePath } = {}) {
  return {
    planGitignore(target, root = defaultRoot) {
      return planGitignore(target, root, { assertNoSymlinkAncestors, templatePath });
    },
    applyGitignore(plan) {
      return applyGitignore(plan, { assertNoSymlinkAncestors });
    }
  };
}
