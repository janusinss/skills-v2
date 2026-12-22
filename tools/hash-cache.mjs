import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE_VERSION = 3;
export const cacheFilePath = path.join(repoRoot, '.cache', 'repo-hash-cache.json');

const skippedDirectories = new Set(['.git', 'node_modules', '__pycache__', '.venv', 'venv', '.cache']);
const enCollator = new Intl.Collator('en');
const repoRootWithSep = repoRoot.endsWith(path.sep) ? repoRoot : repoRoot + path.sep;
const isWin = process.platform === 'win32';
const repoRootLower = isWin ? repoRoot.toLowerCase() : repoRoot;
const repoRootWithSepLower = isWin ? repoRootWithSep.toLowerCase() : repoRootWithSep;
const tmpDirResolved = path.resolve(os.tmpdir());
const tmpDirPrefix = tmpDirResolved.endsWith(path.sep) ? tmpDirResolved : tmpDirResolved + path.sep;
const tmpDirPrefixLower = isWin ? tmpDirPrefix.toLowerCase() : tmpDirPrefix;

export const slash = value => (value.includes('\\') ? value.replaceAll('\\', '/') : value);
export const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');

export function isCacheDisabled() {
  const env = process.env.SKILLS_NO_CACHE;
  return env === '1' || env === 'true' || process.argv.includes('--no-cache');
}

// Fast single-pass CRLF normalization: skip UTF-8 decode and string allocation
// when the buffer contains no CR byte (0x0d), or is binary / non-UTF-8.
export function payloadDataFast(value) {
  const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
  if (!data.includes(0x0d) || data.includes(0x00) || !isUtf8(data)) return data;
  return Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n'));
}

export const payloadHashFast = value => sha256(payloadDataFast(value));

let cacheStore = null;
let cacheLoaded = false;
let cacheDirty = false;
let exitHookRegistered = false;

// Per-process read-only pass caches (enabled explicitly by check-all.mjs or
// reused across snapshotSource calls within one process).
let sourceSnapshotCache = null;
let readOnlyPassDepth = 0;
const passFilesInCache = new Map();
const passStatCache = new Map();
const passExistsCache = new Map();
const passJsonCache = new Map();
const passVerifiedDirs = new Set();

function createEmptyCache() {
  return {
    version: CACHE_VERSION,
    entries: Object.create(null),
    scan: null,
    lint: null,
    validate: null,
  };
}

function isInsideTmpDir(absPath) {
  const normalized = isWin ? absPath.toLowerCase() : absPath;
  const tmpRoot = isWin ? tmpDirResolved.toLowerCase() : tmpDirResolved;
  return normalized === tmpRoot || normalized.startsWith(tmpDirPrefixLower);
}

function isRepoRelativeKey(key) {
  if (typeof key !== 'string' || !key.length) return false;
  if (key.startsWith('/') || key.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(key)) return false;
  if (key === '..' || key.startsWith('../') || key.startsWith('..\\') || key.includes('/../')) return false;
  return true;
}

function tryNormalizeRepoKey(filePath) {
  const resolved = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(filePath);
  if (isWin) {
    const resolvedLower = resolved.toLowerCase();
    if (resolvedLower === repoRootLower) return '';
    if (resolvedLower.length > repoRootWithSepLower.length && resolvedLower.startsWith(repoRootWithSepLower)) {
      const rel = slash(resolved.slice(repoRootWithSep.length));
      return isRepoRelativeKey(rel) ? rel : null;
    }
  } else {
    if (resolved === repoRoot) return '';
    if (resolved.startsWith(repoRootWithSep)) {
      const rel = resolved.slice(repoRootWithSep.length);
      return isRepoRelativeKey(rel) ? rel : null;
    }
  }
  if (isInsideTmpDir(resolved)) return null;
  return null;
}

function normalizeCacheKey(filePath) {
  const repoKey = tryNormalizeRepoKey(filePath);
  if (repoKey !== null) return repoKey;
  return slash(path.resolve(filePath));
}

function pruneStoreEntries(store) {
  let pruned = false;
  if (store.entries && typeof store.entries === 'object') {
    for (const key of Object.keys(store.entries)) {
      if (!isRepoRelativeKey(key)) {
        delete store.entries[key];
        pruned = true;
        continue;
      }
      const abs = path.join(repoRoot, key);
      if (isInsideTmpDir(abs) || !fs.existsSync(abs)) {
        delete store.entries[key];
        pruned = true;
      }
    }
  }
  const pruneBucket = (bucket) => {
    if (!bucket || typeof bucket !== 'object') return;
    for (const key of Object.keys(bucket)) {
      if (!isRepoRelativeKey(key)) {
        delete bucket[key];
        pruned = true;
      }
    }
  };
  pruneBucket(store.scan?.entries);
  pruneBucket(store.lint?.entries);
  if (store.validate && typeof store.validate === 'object') {
    for (const bucketName of ['codexSkill', 'codexOpenai', 'codexAgent', 'claudeSkill', 'claudeAgent', 'claudeCommand', 'readmeAgent', 'provenance']) {
      pruneBucket(store.validate[bucketName]);
    }
  }
  return pruned;
}

function registerExitFlush() {
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once('exit', () => {
    flushHashCache();
  });
}

function loadCacheStore() {
  if (isCacheDisabled()) return null;
  if (cacheLoaded) return cacheStore;
  cacheLoaded = true;
  registerExitFlush();
  try {
    if (fs.existsSync(cacheFilePath)) {
      const raw = fs.readFileSync(cacheFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === CACHE_VERSION && parsed.entries && typeof parsed.entries === 'object') {
        cacheStore = {
          version: CACHE_VERSION,
          entries: parsed.entries,
          scan: parsed.scan && typeof parsed.scan === 'object' ? parsed.scan : null,
          lint: parsed.lint && typeof parsed.lint === 'object' ? parsed.lint : null,
          validate: parsed.validate && typeof parsed.validate === 'object' ? parsed.validate : null,
        };
        if (pruneStoreEntries(cacheStore)) {
          cacheDirty = true;
        }
        return cacheStore;
      }
    }
  } catch {
    // Fail open on corrupt or unreadable cache
  }
  cacheStore = createEmptyCache();
  return cacheStore;
}

export function markHashCacheDirty() {
  if (!isCacheDisabled()) cacheDirty = true;
}

export function flushHashCache() {
  if (!cacheDirty || !cacheStore || isCacheDisabled()) return false;
  cacheDirty = false;
  let tmpPath = null;
  try {
    const dir = path.dirname(cacheFilePath);
    fs.mkdirSync(dir, { recursive: true });
    tmpPath = `${cacheFilePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cacheStore), 'utf8');
    fs.renameSync(tmpPath, cacheFilePath);
    tmpPath = null;
    return true;
  } catch {
    // Fail open on read-only directory or concurrent rename race
    if (tmpPath) {
      try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    }
    return false;
  }
}

export function invalidateHashCachePath(filePath) {
  const key = normalizeCacheKey(filePath);
  if (cacheStore?.entries && key in cacheStore.entries) {
    delete cacheStore.entries[key];
    cacheDirty = true;
  }
  if (cacheStore?.scan?.entries && key in cacheStore.scan.entries) {
    delete cacheStore.scan.entries[key];
    cacheDirty = true;
  }
  if (cacheStore?.lint?.entries && key in cacheStore.lint.entries) {
    delete cacheStore.lint.entries[key];
    cacheDirty = true;
  }
  if (cacheStore?.validate) {
    for (const bucket of ['codexSkill', 'codexOpenai', 'codexAgent', 'claudeSkill', 'claudeAgent', 'claudeCommand', 'readmeAgent', 'provenance']) {
      if (cacheStore.validate[bucket] && key in cacheStore.validate[bucket]) {
        delete cacheStore.validate[bucket][key];
        cacheDirty = true;
      }
    }
  }
  const abs = path.resolve(filePath);
  passStatCache.delete(abs);
  passExistsCache.delete(abs);
  passJsonCache.delete(abs);
  passVerifiedDirs.delete(abs);
}

export function resetMemoryCaches() {
  sourceSnapshotCache = null;
  passFilesInCache.clear();
  passStatCache.clear();
  passExistsCache.clear();
  passJsonCache.clear();
  passVerifiedDirs.clear();
}

export function beginReadOnlyPass() {
  if (readOnlyPassDepth === 0) {
    passFilesInCache.clear();
    passStatCache.clear();
    passExistsCache.clear();
    passJsonCache.clear();
    passVerifiedDirs.clear();
  }
  readOnlyPassDepth++;
}

export function endReadOnlyPass() {
  if (readOnlyPassDepth > 0) readOnlyPassDepth--;
  if (readOnlyPassDepth === 0) {
    passFilesInCache.clear();
    passStatCache.clear();
    passExistsCache.clear();
    passJsonCache.clear();
    passVerifiedDirs.clear();
  }
}

export function isVerifiedNonSymlinkDir(dirPath) {
  return readOnlyPassDepth > 0 && passVerifiedDirs.has(dirPath);
}

export function readJsonCached(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(filePath);
  if (readOnlyPassDepth > 0 && passJsonCache.has(resolved)) {
    return passJsonCache.get(resolved);
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8').replace(/^\uFEFF/, ''));
  if (readOnlyPassDepth > 0) passJsonCache.set(resolved, parsed);
  return parsed;
}

export function existsCached(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(filePath);
  if (readOnlyPassDepth > 0) {
    if (passStatCache.has(resolved)) return true;
    if (passExistsCache.has(resolved)) return passExistsCache.get(resolved);
    const exists = fs.existsSync(resolved);
    passExistsCache.set(resolved, exists);
    return exists;
  }
  return fs.existsSync(resolved);
}

function verifyRootAncestorsSync(dirPath) {
  let current = path.resolve(dirPath);
  const chain = [];
  for (;;) {
    if (passVerifiedDirs.has(current)) break;
    try {
      if (fs.lstatSync(current).isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${current}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    chain.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  for (const p of chain) passVerifiedDirs.add(p);
}

async function walkDirAsync(dir, trackVerifiedDirs = false) {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  entries.sort((a, b) => enCollator.compare(a.name, b.name));
  const tasks = entries.map(entry => {
    const absolute = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink requires an explicit copy decision: ${absolute}`);
    if (entry.isDirectory() && !skippedDirectories.has(entry.name)) {
      if (trackVerifiedDirs) passVerifiedDirs.add(absolute);
      return walkDirAsync(absolute, trackVerifiedDirs);
    }
    if (
      entry.isFile()
      && !skippedDirectories.has(entry.name)
      && !/^\.env(?:\.|$)/.test(entry.name)
      && !/\.(?:pem|key|pfx|p12)$/i.test(entry.name)
    ) {
      return absolute;
    }
    return null;
  });
  const resolved = await Promise.all(tasks);
  const out = [];
  for (const item of resolved) {
    if (Array.isArray(item)) out.push(...item);
    else if (item !== null) out.push(item);
  }
  return out;
}

export async function prewarmFilesInAsync(directories) {
  const track = readOnlyPassDepth > 0;
  const results = await Promise.all(
    directories.map(async dir => {
      const resolved = path.resolve(dir);
      if (track) verifyRootAncestorsSync(resolved);
      const files = fs.existsSync(resolved) ? await walkDirAsync(resolved, track) : [];
      if (track) passFilesInCache.set(resolved, files);
      return files;
    })
  );
  return results;
}

export async function prewarmLstatAsync(filePaths, concurrency = 64) {
  if (readOnlyPassDepth === 0 || !filePaths.length) return;
  let index = 0;
  const worker = async () => {
    while (index < filePaths.length) {
      const raw = filePaths[index++];
      const resolved = path.isAbsolute(raw) ? raw : path.resolve(raw);
      if (passStatCache.has(resolved)) continue;
      try {
        const st = await fsp.lstat(resolved);
        if (!st.isSymbolicLink()) {
          passStatCache.set(resolved, st);
        }
      } catch {
        // Missing or unreadable files will be surfaced cleanly by the caller
      }
    }
  };
  const count = Math.min(concurrency, filePaths.length);
  await Promise.all(Array.from({ length: count }, worker));
}

export function statCached(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(filePath);
  if (readOnlyPassDepth > 0 && passStatCache.has(resolved)) {
    return passStatCache.get(resolved);
  }
  const st = fs.statSync(resolved);
  if (readOnlyPassDepth > 0) passStatCache.set(resolved, st);
  return st;
}

export function lstatCached(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(filePath);
  if (readOnlyPassDepth > 0 && passStatCache.has(resolved)) {
    return passStatCache.get(resolved);
  }
  const st = fs.lstatSync(resolved);
  if (readOnlyPassDepth > 0 && !st.isSymbolicLink()) {
    passStatCache.set(resolved, st);
  }
  return st;
}

export function filesInCached(directory) {
  const resolved = path.resolve(directory);
  if (readOnlyPassDepth > 0 && passFilesInCache.has(resolved)) {
    return passFilesInCache.get(resolved).slice();
  }
  const result = [];
  if (fs.existsSync(resolved)) {
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => enCollator.compare(a.name, b.name))) {
        const absolute = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) throw new Error(`Symlink requires an explicit copy decision: ${absolute}`);
        if (entry.isDirectory() && !skippedDirectories.has(entry.name)) walk(absolute);
        else if (
          entry.isFile()
          && !skippedDirectories.has(entry.name)
          && !/^\.env(?:\.|$)/.test(entry.name)
          && !/\.(?:pem|key|pfx|p12)$/i.test(entry.name)
        ) {
          result.push(absolute);
        }
      }
    };
    walk(resolved);
  }
  if (readOnlyPassDepth > 0) passFilesInCache.set(resolved, result);
  return result.slice();
}

// Compact tuple entry format: [mtimeMs, size, payloadHash] or [mtimeMs, size, payloadHash, rawHash]
// when rawHash differs from payloadHash (CRLF files). Halves JSON size & parse time.
function lookupCompactEntry(store, key, mtimeMs, size) {
  if (!key || !isRepoRelativeKey(key)) return null;
  const entry = store.entries[key];
  if (Array.isArray(entry) && entry[0] === mtimeMs && entry[1] === size && typeof entry[2] === 'string') {
    return entry;
  }
  return null;
}

function storeCompactEntry(store, key, mtimeMs, size, ph, rh) {
  if (!key || !isRepoRelativeKey(key)) return;
  store.entries[key] = rh === ph ? [mtimeMs, size, ph] : [mtimeMs, size, ph, rh];
  cacheDirty = true;
}

export function hashEntryCached(filePath, stat = null, precomputedKey = null) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  const rawKey = store ? (precomputedKey ?? tryNormalizeRepoKey(filePath)) : null;
  const key = rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
  if (store && key) {
    const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size);
    if (entry) {
      return { m: entry[0], s: entry[1], ph: entry[2], rh: entry[3] ?? entry[2] };
    }
  }
  const buf = fs.readFileSync(filePath);
  const normalized = payloadDataFast(buf);
  const ph = sha256(normalized);
  const rh = normalized === buf ? ph : sha256(buf);
  if (store && key) {
    storeCompactEntry(store, key, st.mtimeMs, st.size, ph, rh);
  }
  return { m: st.mtimeMs, s: st.size, ph, rh };
}

export function payloadHashCached(filePath, stat = null, precomputedKey = null) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  const rawKey = store ? (precomputedKey ?? tryNormalizeRepoKey(filePath)) : null;
  const key = rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
  if (store && key) {
    const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size);
    if (entry) return entry[2];
  }
  const buf = fs.readFileSync(filePath);
  const normalized = payloadDataFast(buf);
  const ph = sha256(normalized);
  const rh = normalized === buf ? ph : sha256(buf);
  if (store && key) {
    storeCompactEntry(store, key, st.mtimeMs, st.size, ph, rh);
  }
  return ph;
}

export function rawHashCached(filePath, stat = null, precomputedKey = null) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  const rawKey = store ? (precomputedKey ?? tryNormalizeRepoKey(filePath)) : null;
  const key = rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
  if (store && key) {
    const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size);
    if (entry) return entry[3] ?? entry[2];
  }
  const buf = fs.readFileSync(filePath);
  const normalized = payloadDataFast(buf);
  const ph = sha256(normalized);
  const rh = normalized === buf ? ph : sha256(buf);
  if (store && key) {
    storeCompactEntry(store, key, st.mtimeMs, st.size, ph, rh);
  }
  return rh;
}

export function getCachedSourceSnapshot(computeFn, { force = false } = {}) {
  if (!force && sourceSnapshotCache && !isCacheDisabled()) {
    return sourceSnapshotCache;
  }
  const result = computeFn();
  if (!isCacheDisabled() || readOnlyPassDepth > 0) {
    sourceSnapshotCache = result;
  }
  return result;
}

export function invalidateSourceSnapshot() {
  sourceSnapshotCache = null;
}

export function getScanCache(scannerVersion, allowlistHash) {
  const store = loadCacheStore();
  if (!store) return null;
  if (
    store.scan
    && store.scan.version === scannerVersion
    && store.scan.allowlistHash === allowlistHash
    && store.scan.entries
    && typeof store.scan.entries === 'object'
  ) {
    return store.scan.entries;
  }
  store.scan = {
    version: scannerVersion,
    allowlistHash,
    entries: Object.create(null),
  };
  cacheDirty = true;
  return store.scan.entries;
}

export function getLintCache(lintVersion) {
  const store = loadCacheStore();
  if (!store) return null;
  if (
    store.lint
    && store.lint.version === lintVersion
    && store.lint.entries
    && typeof store.lint.entries === 'object'
  ) {
    return store.lint.entries;
  }
  store.lint = {
    version: lintVersion,
    entries: Object.create(null),
  };
  cacheDirty = true;
  return store.lint.entries;
}

export function getValidateCache(validateVersion) {
  const store = loadCacheStore();
  if (!store) return null;
  if (
    store.validate
    && store.validate.version === validateVersion
    && store.validate.codexSkill
    && store.validate.codexOpenai
    && store.validate.codexAgent
    && store.validate.claudeSkill
    && store.validate.claudeAgent
    && store.validate.claudeCommand
    && store.validate.readmeAgent
    && store.validate.provenance
  ) {
    return store.validate;
  }
  store.validate = {
    version: validateVersion,
    codexSkill: Object.create(null),
    codexOpenai: Object.create(null),
    codexAgent: Object.create(null),
    claudeSkill: Object.create(null),
    claudeAgent: Object.create(null),
    claudeCommand: Object.create(null),
    readmeAgent: Object.create(null),
    provenance: Object.create(null),
  };
  cacheDirty = true;
  return store.validate;
}

export function cacheKeyFor(filePath) {
  return normalizeCacheKey(filePath);
}

function defaultWithin(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export function verifyBundleFilesFast(root, records, options = {}) {
  const {
    useLfHashing = true,
    loadBuffers = false,
    onlyRelatives = null,
    assertNoSymlinkAncestors = null,
    within = defaultWithin,
  } = options;

  const files = new Map();
  const errors = [];
  const store = loadCacheStore();
  const resolvedRoot = path.resolve(root);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const rootKey = store ? tryNormalizeRepoKey(resolvedRoot) : null;
  const rootInRepo = rootKey !== null;
  const rootKeyPrefix = rootKey ? `${rootKey}/` : '';
  const checkedDirs = new Set();

  const entries = onlyRelatives
    ? [...onlyRelatives].map(relative => [relative, records[relative]]).filter(([, rec]) => rec !== undefined)
    : Object.entries(records);

  for (const [relative, record] of entries) {
    const hashExpected = record?.outputHash || '';
    if (!SHA256_HEX_RE.test(hashExpected) || path.isAbsolute(relative)) {
      throw new Error(`Invalid manifest entry: ${relative}`);
    }
    const isSimpleRel = !relative.includes('..') && !relative.includes('\\') && !relative.startsWith('/');
    const absolute = isSimpleRel
      ? (isWin ? rootPrefix + relative.replaceAll('/', '\\') : rootPrefix + relative)
      : path.resolve(resolvedRoot, relative);
    if (!isSimpleRel && !within(resolvedRoot, absolute)) {
      throw new Error(`Invalid manifest entry: ${relative}`);
    }
    if (assertNoSymlinkAncestors) {
      const lastSep = absolute.lastIndexOf(path.sep);
      const dir = lastSep > 0 ? absolute.slice(0, lastSep) : resolvedRoot;
      if (!checkedDirs.has(dir)) {
        assertNoSymlinkAncestors(dir);
        checkedDirs.add(dir);
      }
    }
    let st;
    try {
      st = lstatCached(absolute);
    } catch {
      errors.push(`Missing generated file: ${relative}`);
      continue;
    }
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing a symlink destination: ${absolute}`);
    }
    if (!st.isFile()) {
      errors.push(`Missing generated file: ${relative}`);
      continue;
    }

    const preKey = (store && rootInRepo && isSimpleRel) ? (rootKeyPrefix + relative) : null;

    if (!loadBuffers) {
      const actualHash = rootInRepo
        ? (useLfHashing ? payloadHashCached(absolute, st, preKey) : rawHashCached(absolute, st, preKey))
        : sha256(useLfHashing ? payloadDataFast(fs.readFileSync(absolute)) : fs.readFileSync(absolute));
      if (actualHash !== hashExpected) {
        errors.push(`Generated file differs from manifest: ${relative}`);
      } else {
        files.set(relative, null);
      }
      continue;
    }

    // loadBuffers === true: read file once for export/buffer return, use cache to skip SHA-256 on hit.
    const data = fs.readFileSync(absolute);
    const checked = useLfHashing ? payloadDataFast(data) : data;
    let matched = false;
    const key = (store && rootInRepo) ? (preKey || tryNormalizeRepoKey(absolute)) : null;
    if (store && key) {
      const cached = lookupCompactEntry(store, key, st.mtimeMs, st.size);
      if (cached) {
        const cachedHash = useLfHashing ? cached[2] : (cached[3] ?? cached[2]);
        if (cachedHash === hashExpected) {
          matched = true;
        }
      }
    }
    if (!matched) {
      const actualHash = sha256(checked);
      if (store && key) {
        const ph = useLfHashing ? actualHash : sha256(payloadDataFast(data));
        const rh = useLfHashing ? (checked === data ? actualHash : sha256(data)) : actualHash;
        storeCompactEntry(store, key, st.mtimeMs, st.size, ph, rh);
      }
      matched = actualHash === hashExpected;
    }
    if (!matched) {
      errors.push(`Generated file differs from manifest: ${relative}`);
    } else {
      files.set(relative, checked);
    }
  }

  return { files, errors };
}
