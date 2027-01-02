import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  payloadDataFast,
  payloadHashCached,
  rawHashCached,
  verifyBundleFilesFast,
  verifyBundleFilesFastAsync,
  filesInCached,
  getCachedSourceSnapshot,
  invalidateHashCachePath,
  lstatCached,
  isVerifiedNonSymlinkDir,
  readJsonCached,
  getVerifiedBundlePass,
  setVerifiedBundlePass,
} from '../hash-cache.mjs';

const require = createRequire(import.meta.url);
let yamlParser;

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const bundleRoot = path.join(repoRoot, '.claude');
export const sourceRoot = path.join(repoRoot, '.agents');
export const claudeBuiltinTools = new Set(['Read', 'Write', 'Edit', 'Bash', 'Grep', 'Glob']);
const skippedDirectories = new Set(['.git', 'node_modules', '__pycache__', '.venv', 'venv', '.cache']);

export const slash = value => value.split(path.sep).join('/');

let cachedAgyOnlySkills = null;
export function getAgyOnlySkills() {
  if (cachedAgyOnlySkills) return cachedAgyOnlySkills;
  const set = new Set();
  try {
    const modesPath = path.join(repoRoot, 'tools', 'modes.json');
    if (fs.existsSync(modesPath)) {
      const modes = JSON.parse(fs.readFileSync(modesPath, 'utf8').replace(/^\uFEFF/, ''));
      const agyExtra = modes?.editionExtraSkills?.agy;
      if (agyExtra && typeof agyExtra === 'object') {
        for (const bucket of ['shared', 'harnessOnly', 'designerOnly']) {
          if (Array.isArray(agyExtra[bucket])) {
            for (const skill of agyExtra[bucket]) set.add(skill);
          }
        }
      }
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  cachedAgyOnlySkills = set;
  return set;
}

let cachedAgyOnlyRules = null;
export function getAgyOnlyRules() {
  if (cachedAgyOnlyRules) return cachedAgyOnlyRules;
  const set = new Set();
  try {
    const modesPath = path.join(repoRoot, 'tools', 'modes.json');
    if (fs.existsSync(modesPath)) {
      const modes = JSON.parse(fs.readFileSync(modesPath, 'utf8').replace(/^\uFEFF/, ''));
      const agyExtra = modes?.editionExtraRules?.agy;
      if (agyExtra && typeof agyExtra === 'object') {
        for (const bucket of ['shared', 'harnessOnly', 'designerOnly']) {
          if (Array.isArray(agyExtra[bucket])) {
            for (const rule of agyExtra[bucket]) set.add(rule);
          }
        }
      }
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  cachedAgyOnlyRules = set;
  return set;
}

// Test, eval, and AGY-only material never needed in Claude bundles; kept in the .agents source, left out of generated bundles.
export const isBundleExcluded = relative => {
  const skillMatch = /(?:^|\/)skills\/([^/]+)\//.exec(relative);
  const ruleMatch = /(?:^|\/)rules\/([^/]+)$/.exec(relative);
  return (skillMatch ? getAgyOnlySkills().has(skillMatch[1]) : false)
    || (ruleMatch ? getAgyOnlyRules().has(ruleMatch[1]) : false)
    || /(^|\/)evals\//.test(relative)
    || /\.test\.(?:js|mjs|cjs)$/.test(relative)
    || /(^|\/)skills\/impeccable\/scripts\/bin\//.test(relative)
    || /(^|\/)skills\/design-taste-frontend\/assets\/photos\/img\//.test(relative)
    || relative === 'hooks.json'
    || relative === 'scripts/swarm-stop-guard.cjs'
    || /(?:^|\/)scripts\/swarm-stop-guard\.cjs$/.test(relative)
    || relative === 'scripts/agy-hook-runner.cjs'
    || /(?:^|\/)scripts\/agy-hook-runner\.cjs$/.test(relative)
    || relative === 'rules/swarm.md'
    || /(?:^|\/)rules\/swarm\.md$/.test(relative);
};
export const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
export const json = value => JSON.stringify(value, null, 2) + '\n';
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function payloadData(value) {
  return payloadDataFast(value);
}

export const payloadHash = value => sha256(payloadData(value));
export { payloadHashCached, rawHashCached };

export function filesIn(directory) {
  return filesInCached(directory);
}

const FLAT_YAML_KEY_VAL_RE = /^([A-Za-z_][A-Za-z0-9_-]*):[ \t]+(.+)$/;
const FLAT_YAML_PLAIN_VAL_RE = /^[^'"#[\]{}|>&*!%@`\\\t\r\n]+$/;
const FLAT_YAML_QUOTED_VAL_RE = /^"[^"\\\r\n]*"$/;
const YAML_RESERVED_SCALAR_RE = /^(?:true|false|null|yes|no|on|off|~|[-+]?(?:\d|\.\d))$/i;

function tryParseFlatYamlMapping(text) {
  const lines = text.split(/\r?\n/);
  const out = {};
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw || /^[ \t]*$/.test(raw)) continue;
    if (raw.charCodeAt(0) === 32 || raw.charCodeAt(0) === 9) return null;
    const m = FLAT_YAML_KEY_VAL_RE.exec(raw);
    if (!m) return null;
    const key = m[1];
    const trimmed = m[2].trim();
    if (!trimmed || Object.prototype.hasOwnProperty.call(out, key)) return null;
    let val;
    if (FLAT_YAML_QUOTED_VAL_RE.test(trimmed)) {
      val = trimmed.slice(1, -1);
    } else if (FLAT_YAML_PLAIN_VAL_RE.test(trimmed) && !trimmed.includes(': ') && !trimmed.endsWith(':') && !YAML_RESERVED_SCALAR_RE.test(trimmed)) {
      val = trimmed;
    } else {
      return null;
    }
    out[key] = val;
    count++;
  }
  return count > 0 ? out : null;
}

export function parseYaml(text, label = 'YAML') {
  const fast = tryParseFlatYamlMapping(text);
  if (fast) return fast;
  try {
    yamlParser ??= require('../codex/node_modules/yaml');
  } catch {
    yamlParser ??= require('yaml');
  }
  const document = yamlParser.parseDocument(text, { uniqueKeys: true });
  if (document.errors.length) throw new Error(`${label}: ${document.errors.map(error => error.message).join('; ')}`);
  return document.toJS({ maxAliasCount: 50 });
}

export function parseFrontmatter(text, label = 'document') {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error(`${label}: missing YAML frontmatter`);
  const frontmatter = parseYaml(match[1], label);
  if (!isRecord(frontmatter)) throw new Error(`${label}: frontmatter must be a mapping`);
  return { frontmatter, body: text.slice(match[0].length) };
}

export function checkSkill(frontmatter, directoryName) {
  const errors = [];
  const name = frontmatter.name;
  const description = frontmatter.description;
  if (typeof name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) errors.push('name must be lowercase kebab-case with at most 64 characters');
  if (name !== directoryName) errors.push(`name ${JSON.stringify(name)} does not match directory ${directoryName}`);
  if (typeof description !== 'string' || !description.trim() || description.length > 1024) errors.push('description must be a non-empty string with at most 1024 characters');
  return errors;
}

export function checkClaudeAgent(frontmatter, filename) {
  const errors = [];
  const name = frontmatter.name;
  const description = frontmatter.description;
  const expectedName = path.basename(filename, '.md');
  if (typeof name !== 'string' || name !== expectedName) errors.push(`name ${JSON.stringify(name)} must match filename ${expectedName}`);
  if (typeof description !== 'string' || !description.trim()) errors.push('description must be a non-empty string');
  if (frontmatter.model === 'sonnet') errors.push('agent frontmatter must not pin model: sonnet (Opus + Haiku policy)');
  if (frontmatter.effort === 'high' || frontmatter.effort === 'max') errors.push(`agent frontmatter must not pin effort: ${frontmatter.effort} (workers/reviewers/monitors use low or medium effort only)`);
  if (frontmatter.tools !== undefined) {
    const toolList = Array.isArray(frontmatter.tools) ? frontmatter.tools : String(frontmatter.tools).split(',').map(t => t.trim());
    for (const tool of toolList) {
      if (!claudeBuiltinTools.has(tool)) errors.push(`unrecognized Claude Code tool: ${tool}. Allowed: ${[...claudeBuiltinTools].join(', ')}`);
    }
  }
  return errors;
}

export function snapshotSource({ force = false } = {}) {
  return getCachedSourceSnapshot(() => {
    const repoPrefix = repoRoot.endsWith(path.sep) ? repoRoot : repoRoot + path.sep;
    const repoPrefixLen = repoPrefix.length;
    const isWin = process.platform === 'win32';
    const rawFiles = filesIn(sourceRoot);
    const names = [];
    for (let i = 0; i < rawFiles.length; i++) {
      const file = rawFiles[i];
      const relRaw = file.startsWith(repoPrefix) ? file.slice(repoPrefixLen) : path.relative(repoRoot, file);
      const name = relRaw.includes('\\') ? relRaw.replaceAll('\\', '/') : relRaw;
      if (name !== '.agents/hooks.json') names.push(name);
    }
    for (const extra of ['AGENTS.md', 'skills-lock.json', '.gitignore', 'tools/modes.json']) {
      if (fs.existsSync(isWin ? repoPrefix + extra.replaceAll('/', '\\') : repoPrefix + extra)) names.push(extra);
    }
    names.sort();
    const files = {};
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const fullPath = isWin ? repoPrefix + (name.includes('/') ? name.replaceAll('/', '\\') : name) : repoPrefix + name;
      files[name] = payloadHashCached(fullPath, null, name, true);
    }
    return { digest: sha256(json(files)), files };
  }, { force });
}

export function writeIfChanged(absolute, content) {
  const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
  if (fs.existsSync(absolute) && fs.readFileSync(absolute).equals(data)) return;
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, data);
  invalidateHashCachePath(absolute);
}

const verifiedAncestors = new Set();
export function assertNoSymlinkAncestors(absolute) {
  let current = path.isAbsolute(absolute) ? absolute : path.resolve(absolute);
  if (verifiedAncestors.has(current) || isVerifiedNonSymlinkDir(current)) return;
  current = path.resolve(current);
  const toVerify = [];
  for (;;) {
    if (verifiedAncestors.has(current) || isVerifiedNonSymlinkDir(current)) break;
    try {
      if (lstatCached(current).isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${current}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    toVerify.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  for (const p of toVerify) verifiedAncestors.add(p);
}

export function within(parent, child) {
  if (
    typeof parent === 'string' && typeof child === 'string'
    && path.isAbsolute(parent) && path.isAbsolute(child)
    && !parent.includes('..') && !child.includes('..')
    && (process.platform !== 'win32' || (!parent.includes('/') && !child.includes('/')))
  ) {
    const p = process.platform === 'win32' ? parent.toLowerCase() : parent;
    const c = process.platform === 'win32' ? child.toLowerCase() : child;
    const pNorm = p.length > 1 && p.endsWith(path.sep) ? p.slice(0, -1) : p;
    const cNorm = c.length > 1 && c.endsWith(path.sep) ? c.slice(0, -1) : c;
    if (cNorm === pNorm) return true;
    const prefix = pNorm.endsWith(path.sep) ? pNorm : pNorm + path.sep;
    if (cNorm.startsWith(prefix)) return true;
  }
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}

export function verifyBundleFiles(root = bundleRoot, { loadBuffers = true, onlyRelatives = null } = {}) {
  const resolvedRoot = path.resolve(root);
  if (!loadBuffers) {
    const cached = getVerifiedBundlePass(resolvedRoot);
    if (cached && (!onlyRelatives || [...onlyRelatives].every(rel => cached.files.has(rel)))) {
      return cached;
    }
  }
  const manifestFile = path.join(root, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('Missing prebuilt Claude bundle manifest.');
  const manifest = readJsonCached(manifestFile);
  if (manifest.generatedBy !== 'tools/claude/build.mjs' || !isRecord(manifest.files)) throw new Error('Invalid Claude bundle manifest');
  const { files, errors } = verifyBundleFilesFast(root, manifest.files, {
    useLfHashing: true,
    loadBuffers,
    onlyRelatives,
    assertNoSymlinkAncestors,
    within,
  });
  if (errors.length) throw new Error(`Claude bundle integrity check failed (${errors.length} files): ${errors.slice(0, 4).join('; ')}`);
  const allManifestKeys = Object.keys(manifest.files);
  const skills = allManifestKeys.filter(relative => relative.startsWith('skills/') && path.basename(relative) === 'SKILL.md');
  if (!skills.length || skills.length !== manifest.summary?.discoverableSkills || allManifestKeys.length !== manifest.summary?.generatedFiles) throw new Error('Claude bundle file or skill count differs from manifest');
  const result = { manifest, files };
  if (!loadBuffers && !onlyRelatives) setVerifiedBundlePass(resolvedRoot, result);
  return result;
}

export async function verifyBundleFilesAsync(root = bundleRoot, { loadBuffers = true, onlyRelatives = null, concurrency = 32 } = {}) {
  const resolvedRoot = path.resolve(root);
  if (!loadBuffers) {
    const cached = getVerifiedBundlePass(resolvedRoot);
    if (cached && (!onlyRelatives || [...onlyRelatives].every(rel => cached.files.has(rel)))) {
      return cached;
    }
  }
  const manifestFile = path.join(root, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('Missing prebuilt Claude bundle manifest.');
  const manifest = readJsonCached(manifestFile);
  if (manifest.generatedBy !== 'tools/claude/build.mjs' || !isRecord(manifest.files)) throw new Error('Invalid Claude bundle manifest');
  const { files, errors } = await verifyBundleFilesFastAsync(root, manifest.files, {
    useLfHashing: true,
    loadBuffers,
    onlyRelatives,
    assertNoSymlinkAncestors,
    within,
    concurrency,
  });
  if (errors.length) throw new Error(`Claude bundle integrity check failed (${errors.length} files): ${errors.slice(0, 4).join('; ')}`);
  const allManifestKeys = Object.keys(manifest.files);
  const skills = allManifestKeys.filter(relative => relative.startsWith('skills/') && path.basename(relative) === 'SKILL.md');
  if (!skills.length || skills.length !== manifest.summary?.discoverableSkills || allManifestKeys.length !== manifest.summary?.generatedFiles) throw new Error('Claude bundle file or skill count differs from manifest');
  const result = { manifest, files };
  if (!loadBuffers && !onlyRelatives) setVerifiedBundlePass(resolvedRoot, result);
  return result;
}
