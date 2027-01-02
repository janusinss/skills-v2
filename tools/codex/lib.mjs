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
export const bundleRoot = path.join(repoRoot, '.codex');
export const sourceRoot = path.join(repoRoot, '.agents');
export const supportedFields = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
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

// Test, eval, and AGY-only material never needed in Codex bundles; kept in the .agents source, left out of generated bundles.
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

// Git can change text line endings at checkout. Hash and export UTF-8 text
// with LF endings; keep binary and non-UTF-8 files byte-for-byte intact.
export function payloadData(value) {
  return payloadDataFast(value);
}

export const payloadHash = value => sha256(payloadData(value));
export { payloadHashCached, rawHashCached };

export function verifyBundleFiles(root = bundleRoot, { loadBuffers = true, onlyRelatives = null } = {}) {
  const resolvedRoot = path.resolve(root);
  if (!loadBuffers) {
    const cached = getVerifiedBundlePass(resolvedRoot);
    if (cached && (!onlyRelatives || [...onlyRelatives].every(rel => cached.files.has(rel)))) {
      return cached;
    }
  }
  const manifestFile = path.join(root, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('Missing prebuilt Codex manifest. Use a complete release checkout.');
  const manifest = readJsonCached(manifestFile);
  if (manifest.generatedBy !== 'tools/codex/build.mjs' || ![1, 2].includes(manifest.formatVersion) || !isRecord(manifest.files)) throw new Error('Invalid Codex bundle manifest');
  if (manifest.formatVersion === 2 && manifest.hashing !== 'sha256-lf-text') throw new Error('Unsupported Codex bundle hashing format');
  const { files, errors } = verifyBundleFilesFast(root, manifest.files, {
    useLfHashing: manifest.formatVersion === 2,
    loadBuffers,
    onlyRelatives,
    assertNoSymlinkAncestors,
    within,
  });
  if (errors.length) throw new Error(`Bundle integrity check failed (${errors.length} files): ${errors.slice(0, 4).join('; ')}. Use a fresh complete checkout; installation does not require rebuilding the source or fetching AGY submodules.`);
  const allManifestKeys = Object.keys(manifest.files);
  const skills = allManifestKeys.filter(relative => relative.startsWith('skills/') && path.basename(relative) === 'SKILL.md');
  if (!skills.length || skills.length !== manifest.summary?.discoverableSkills || allManifestKeys.length !== manifest.summary?.generatedFiles) throw new Error('Bundle file or skill count differs from manifest');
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
  if (!fs.existsSync(manifestFile)) throw new Error('Missing prebuilt Codex manifest. Use a complete release checkout.');
  const manifest = readJsonCached(manifestFile);
  if (manifest.generatedBy !== 'tools/codex/build.mjs' || ![1, 2].includes(manifest.formatVersion) || !isRecord(manifest.files)) throw new Error('Invalid Codex bundle manifest');
  if (manifest.formatVersion === 2 && manifest.hashing !== 'sha256-lf-text') throw new Error('Unsupported Codex bundle hashing format');
  const { files, errors } = await verifyBundleFilesFastAsync(root, manifest.files, {
    useLfHashing: manifest.formatVersion === 2,
    loadBuffers,
    onlyRelatives,
    assertNoSymlinkAncestors,
    within,
    concurrency,
  });
  if (errors.length) throw new Error(`Bundle integrity check failed (${errors.length} files): ${errors.slice(0, 4).join('; ')}. Use a fresh complete checkout; installation does not require rebuilding the source or fetching AGY submodules.`);
  const allManifestKeys = Object.keys(manifest.files);
  const skills = allManifestKeys.filter(relative => relative.startsWith('skills/') && path.basename(relative) === 'SKILL.md');
  if (!skills.length || skills.length !== manifest.summary?.discoverableSkills || allManifestKeys.length !== manifest.summary?.generatedFiles) throw new Error('Bundle file or skill count differs from manifest');
  const result = { manifest, files };
  if (!loadBuffers && !onlyRelatives) setVerifiedBundlePass(resolvedRoot, result);
  return result;
}

export function filesIn(directory) {
  return filesInCached(directory);
}

export function parseYaml(text, label = 'YAML') {
  // Installation only reads the prebuilt JSON manifest and never needs YAML.
  yamlParser ??= require('yaml');
  const document = yamlParser.parseDocument(text, { uniqueKeys: true });
  if (document.errors.length) throw new Error(`${label}: ${document.errors.map(error => error.message).join('; ')}`);
  return document.toJS({ maxAliasCount: 50 });
}

export function parseSkill(text, label = 'SKILL.md') {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error(`${label}: missing YAML frontmatter`);
  const frontmatter = parseYaml(match[1], label);
  if (!isRecord(frontmatter)) throw new Error(`${label}: frontmatter must be a mapping`);
  return { frontmatter, body: text.slice(match[0].length) };
}

export function checkSkill(frontmatter, directoryName, strict = true) {
  const errors = [];
  const name = frontmatter.name;
  const description = frontmatter.description;
  if (typeof name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) errors.push('name must be lowercase kebab-case with at most 64 characters');
  if (name !== directoryName) errors.push(`name ${JSON.stringify(name)} does not match directory ${directoryName}`);
  if (typeof description !== 'string' || !description.trim() || description.length > 1024) errors.push('description must be a non-empty string with at most 1024 characters');
  if (frontmatter.compatibility !== undefined && (typeof frontmatter.compatibility !== 'string' || frontmatter.compatibility.length > 500)) errors.push('compatibility must be a string with at most 500 characters');
  if (frontmatter.license !== undefined && typeof frontmatter.license !== 'string') errors.push('license must be a string');
  if (frontmatter['allowed-tools'] !== undefined && typeof frontmatter['allowed-tools'] !== 'string') errors.push('allowed-tools must be a string');
  if (frontmatter.metadata !== undefined && (!isRecord(frontmatter.metadata) || Object.values(frontmatter.metadata).some(value => typeof value !== 'string'))) errors.push('metadata must map keys to string values');
  if (strict) for (const field of Object.keys(frontmatter)) if (!supportedFields.has(field)) errors.push(`unsupported top-level field: ${field}`);
  return errors;
}

export function checkOpenai(data, skillName) {
  const errors = [];
  if (!isRecord(data)) return ['openai.yaml must be a mapping'];
  for (const field of Object.keys(data)) if (!['interface', 'policy', 'dependencies'].includes(field)) errors.push(`unknown openai.yaml field: ${field}`);
  if (data.interface !== undefined) {
    if (!isRecord(data.interface)) errors.push('interface must be a mapping');
    else {
      for (const [key, value] of Object.entries(data.interface)) {
        if (!['display_name', 'short_description', 'icon_small', 'icon_large', 'brand_color', 'default_prompt'].includes(key)) errors.push(`unknown interface field: ${key}`);
        if (typeof value !== 'string' || !value.trim()) errors.push(`interface.${key} must be a non-empty string`);
      }
      const short = data.interface.short_description;
      if (typeof short === 'string' && (short.length < 25 || short.length > 64)) errors.push('short_description must have 25–64 characters');
      const prompt = data.interface.default_prompt;
      if (typeof prompt === 'string' && !prompt.includes(`$${skillName}`)) errors.push(`default_prompt must mention $${skillName}`);
      if (data.interface.brand_color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(data.interface.brand_color)) errors.push('brand_color must be a six-digit hex color');
    }
  }
  if (data.policy !== undefined && (!isRecord(data.policy) || Object.keys(data.policy).some(key => key !== 'allow_implicit_invocation') || (data.policy.allow_implicit_invocation !== undefined && typeof data.policy.allow_implicit_invocation !== 'boolean'))) errors.push('policy.allow_implicit_invocation must be boolean');
  if (data.dependencies !== undefined) {
    if (!isRecord(data.dependencies) || !Array.isArray(data.dependencies.tools)) errors.push('dependencies.tools must be an array');
    else for (const tool of data.dependencies.tools) {
      if (!isRecord(tool) || tool.type !== 'mcp' || typeof tool.value !== 'string' || !tool.value.trim()) errors.push('tool dependencies currently require type: mcp and a non-empty value');
    }
  }
  return errors;
}

export function snapshotSource({ force = false } = {}) {
  // Include checked-out resource submodules, but exclude dependencies, secrets,
  // and embedded Git administration. The exporter also works from a ZIP checkout.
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
