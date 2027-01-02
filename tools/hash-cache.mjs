import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

async function runConcurrentLocal(items, limit, worker) {
  const count = Math.min(limit, items.length);
  if (count <= 0) return;
  let index = 0;
  let firstError = null;
  await Promise.all(Array.from({ length: count }, async () => {
    while (index < items.length && firstError === null) {
      const i = index++;
      try {
        await worker(items[i], i);
      } catch (error) {
        if (firstError === null) firstError = error;
        break;
      }
    }
  }));
  if (firstError !== null) throw firstError;
}

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE_VERSION = 4;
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
let missingKeysPruned = false;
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
const passVerifiedBundles = new Map();
let passBundlesReadyPromise = null;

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
  const c0 = key.charCodeAt(0);
  if (c0 === 47 || c0 === 92) return false;
  if (key.length >= 3 && key.charCodeAt(1) === 58) {
    const c2 = key.charCodeAt(2);
    if ((c2 === 47 || c2 === 92) && ((c0 >= 65 && c0 <= 90) || (c0 >= 97 && c0 <= 122))) return false;
  }
  if (key.includes('..')) {
    if (
      key === '..'
      || key.startsWith('../')
      || key.startsWith('..\\')
      || key.includes('/../')
      || key.includes('\\..\\')
      || key.endsWith('/..')
      || key.endsWith('\\..')
    ) {
      return false;
    }
  }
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

export function pruneStoreEntries(store, { checkExists = false, existsFn = null, rootDir = repoRoot } = {}) {
  let pruned = false;
  const isDefaultRoot = rootDir === repoRoot;
  const usePassCache = isDefaultRoot && readOnlyPassDepth > 0;
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep;

  const keyExists = (key) => {
    const isSimple = !key.includes('..') && (isWin ? !key.includes('\\') : true);
    const abs = isSimple
      ? (isWin ? rootPrefix + (key.includes('/') ? key.replaceAll('/', '\\') : key) : rootPrefix + key)
      : path.join(rootDir, key);
    if (usePassCache) {
      if (passStatCache.has(abs)) return true;
      if (passExistsCache.has(abs)) return passExistsCache.get(abs);
    }
    if (existsFn) return existsFn(abs);
    if (usePassCache) {
      const exists = fs.existsSync(abs);
      passExistsCache.set(abs, exists);
      return exists;
    }
    return fs.existsSync(abs);
  };

  if (store.entries && typeof store.entries === 'object') {
    const entries = store.entries;
    for (const key in entries) {
      if (!isRepoRelativeKey(key)) {
        delete entries[key];
        pruned = true;
        continue;
      }
      if (checkExists && !keyExists(key)) {
        delete entries[key];
        pruned = true;
      }
    }
  }
  const pruneBucket = (bucket) => {
    if (!bucket || typeof bucket !== 'object') return;
    for (const key in bucket) {
      if (!isRepoRelativeKey(key)) {
        delete bucket[key];
        pruned = true;
        continue;
      }
      if (checkExists && !keyExists(key)) {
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
        if (pruneStoreEntries(cacheStore, { checkExists: false })) {
          cacheDirty = true;
        }
        missingKeysPruned = false;
        return cacheStore;
      }
    }
  } catch {
    // Fail open on corrupt or unreadable cache
  }
  cacheStore = createEmptyCache();
  missingKeysPruned = true;
  return cacheStore;
}

export function markHashCacheDirty() {
  if (!isCacheDisabled()) cacheDirty = true;
}

export function flushHashCache() {
  if (!cacheDirty || !cacheStore || isCacheDisabled()) return false;
  if ((process.env.SKILLS_CACHE_READONLY === '1' || process.env.SKILLS_CACHE_READONLY === 'true') && !isInsideTmpDir(cacheFilePath)) return false;
  if (!missingKeysPruned) {
    pruneStoreEntries(cacheStore, { checkExists: true });
    missingKeysPruned = true;
  }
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
  passVerifiedBundles.clear();
}

export function resetMemoryCaches() {
  sourceSnapshotCache = null;
  passFilesInCache.clear();
  passStatCache.clear();
  passExistsCache.clear();
  passJsonCache.clear();
  passVerifiedDirs.clear();
  passVerifiedBundles.clear();
}

export function beginReadOnlyPass() {
  if (readOnlyPassDepth === 0) {
    passFilesInCache.clear();
    passStatCache.clear();
    passExistsCache.clear();
    passJsonCache.clear();
    passVerifiedDirs.clear();
    passVerifiedBundles.clear();
    passBundlesReadyPromise = null;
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
    passVerifiedBundles.clear();
    passBundlesReadyPromise = null;
  }
}

export function setPassBundlesReadyPromise(promise) {
  passBundlesReadyPromise = readOnlyPassDepth > 0 ? promise : null;
}

export function waitForPassBundlesReady() {
  return passBundlesReadyPromise || Promise.resolve();
}

export function isVerifiedNonSymlinkDir(dirPath) {
  return readOnlyPassDepth > 0 && passVerifiedDirs.has(dirPath);
}

export function hasWarmedReadOnlyPass(minEntries = 10000) {
  return readOnlyPassDepth > 0 && passStatCache.size >= minEntries;
}

export function getVerifiedBundlePass(root) {
  if (readOnlyPassDepth === 0) return null;
  return passVerifiedBundles.get(path.resolve(root)) || null;
}

export function setVerifiedBundlePass(root, value) {
  if (readOnlyPassDepth === 0) return;
  passVerifiedBundles.set(path.resolve(root), value);
}

export function setPassFilesInCache(directory, files) {
  if (readOnlyPassDepth === 0) return;
  passFilesInCache.set(path.resolve(directory), files);
}

export function hasVerifiedBundlesForPreview() {
  return readOnlyPassDepth > 0 && passVerifiedBundles.size >= 2;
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

async function walkDirAsync(dir, trackVerifiedDirs = false, lstatPool = null) {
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
      return walkDirAsync(absolute, trackVerifiedDirs, lstatPool);
    }
    if (
      entry.isFile()
      && !skippedDirectories.has(entry.name)
      && !/^\.env(?:\.|$)/.test(entry.name)
      && !/\.(?:pem|key|pfx|p12)$/i.test(entry.name)
    ) {
      if (lstatPool && !passStatCache.has(absolute)) {
        lstatPool.push(absolute);
      }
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
  if (trackVerifiedDirs) passFilesInCache.set(dir, out);
  return out;
}

export async function prewarmFilesInAsync(directories, { lstat = false, concurrency = 64 } = {}) {
  const track = readOnlyPassDepth > 0;
  const shouldLstat = lstat && track;
  const lstatQueue = shouldLstat ? [] : null;
  let lstatIdx = 0;
  let walkDone = false;
  let waiters = [];
  const notify = () => {
    if (!waiters.length) return;
    const w = waiters;
    waiters = [];
    for (const fn of w) fn();
  };
  const pushAndNotify = lstatQueue ? {
    push(p) {
      lstatQueue.push(p);
      if (waiters.length) notify();
    },
  } : null;

  const lstatWorkers = shouldLstat
    ? Promise.all(Array.from({ length: concurrency }, async () => {
        for (;;) {
          if (lstatIdx < lstatQueue.length) {
            const raw = lstatQueue[lstatIdx++];
            if (passStatCache.has(raw)) continue;
            try {
              const st = await fsp.lstat(raw);
              if (!st.isSymbolicLink()) passStatCache.set(raw, st);
            } catch {
              // Missing or unreadable files will be surfaced cleanly by the caller
            }
            continue;
          }
          if (walkDone) break;
          await new Promise(resolve => { waiters.push(resolve); });
        }
      }))
    : null;

  const results = await Promise.all(
    directories.map(async dir => {
      const resolved = path.resolve(dir);
      if (track && passFilesInCache.has(resolved)) {
        const cached = passFilesInCache.get(resolved);
        if (pushAndNotify) {
          for (let i = 0; i < cached.length; i++) {
            if (!passStatCache.has(cached[i])) pushAndNotify.push(cached[i]);
          }
        }
        return cached;
      }
      if (track) verifyRootAncestorsSync(resolved);
      const files = fs.existsSync(resolved) ? await walkDirAsync(resolved, track, pushAndNotify) : [];
      if (track) passFilesInCache.set(resolved, files);
      return files;
    })
  );
  walkDone = true;
  notify();
  if (lstatWorkers) await lstatWorkers;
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

const FILE_STAT_FALSE = () => false;
const FILE_STAT_TRUE = () => true;
const ENV_FILE_RE = /^\.env(?:\.|$)/;
const KEY_FILE_RE = /\.(?:pem|key|pfx|p12)$/i;
const EXPAND_SUBDIR_NAMES = new Set(['skills', 'resources', 'assets', 'references', 'scripts']);
const PREWARM_WORKER_SOURCE = `
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';

const skipped = new Set(['.git', 'node_modules', '__pycache__', '.venv', 'venv', '.cache']);
const envRe = /^\\.env(?:\\.|$)/;
const keyRe = /\\.(?:pem|key|pfx|p12)$/i;

const { dirTasks, fileTasks } = workerData;
const verifiedDirs = [];
const files = [];
const rootIds = [];
let symlinkError = null;

const stack = dirTasks.slice();
while (stack.length && !symlinkError) {
  const batch = stack.splice(0, 16);
  const lists = await Promise.all(batch.map(item =>
    fsp.readdir(item.dir, { withFileTypes: true })
      .then(ents => ({ item, ents }))
      .catch(() => ({ item, ents: [] }))
  ));
  for (let b = 0; b < lists.length; b++) {
    const { item, ents } = lists[b];
    for (let i = 0; i < ents.length; i++) {
      const ent = ents[i];
      const name = ent.name;
      const abs = path.join(item.dir, name);
      if (ent.isSymbolicLink()) {
        symlinkError = \`Symlink requires an explicit copy decision: \${abs}\`;
        break;
      }
      if (ent.isDirectory() && !skipped.has(name)) {
        verifiedDirs.push(abs);
        stack.push({ dir: abs, rootIdx: item.rootIdx });
      } else if (ent.isFile() && !skipped.has(name) && !envRe.test(name) && !keyRe.test(name)) {
        files.push(abs);
        rootIds.push(item.rootIdx);
      }
    }
    if (symlinkError) break;
  }
}

if (symlinkError) {
  parentPort.postMessage({ symlinkError });
} else {
  for (let i = 0; i < fileTasks.length; i++) {
    files.push(fileTasks[i].file);
    rootIds.push(fileTasks[i].rootIdx);
  }
  const n = files.length;
  const stats = new Float64Array(n * 3);
  const owners = new Uint8Array(n);
  let idx = 0;
  await Promise.all(Array.from({ length: Math.min(16, Math.max(1, n)) }, async () => {
    while (idx < n) {
      const i = idx++;
      owners[i] = rootIds[i];
      try {
        const st = await fsp.lstat(files[i]);
        if (st.isSymbolicLink()) {
          stats[i * 3 + 1] = -1;
        } else {
          stats[i * 3] = st.mtimeMs;
          stats[i * 3 + 1] = st.size;
          stats[i * 3 + 2] = st.ctimeMs;
        }
      } catch {
        stats[i * 3 + 1] = -1;
      }
    }
  }));
  parentPort.postMessage({ verifiedDirs, files, owners, stats }, [owners.buffer, stats.buffer]);
}
`;

export async function prewarmRepoPassAsync(directories, { extraFiles = [], workers = 6 } = {}) {
  const track = readOnlyPassDepth > 0;
  const resolvedRoots = directories.map(d => path.resolve(d));
  if (!track) {
    return { filesByRoot: resolvedRoots.map(() => []), statFiles: 0 };
  }

  const dirTasks = [];
  const fileTasks = [];
  const rootExists = new Array(resolvedRoots.length).fill(false);

  const expandRootDir = (dir, rootIdx, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      const name = ent.name;
      const abs = path.join(dir, name);
      if (ent.isSymbolicLink()) {
        throw new Error(`Symlink requires an explicit copy decision: ${abs}`);
      }
      if (ent.isDirectory() && !skippedDirectories.has(name)) {
        passVerifiedDirs.add(abs);
        if (depth === 0 || (depth < 3 && EXPAND_SUBDIR_NAMES.has(name))) {
          expandRootDir(abs, rootIdx, depth + 1);
        } else {
          dirTasks.push({ dir: abs, rootIdx });
        }
      } else if (ent.isFile() && !skippedDirectories.has(name) && !ENV_FILE_RE.test(name) && !KEY_FILE_RE.test(name)) {
        fileTasks.push({ file: abs, rootIdx });
      }
    }
  };

  for (let r = 0; r < resolvedRoots.length; r++) {
    const root = resolvedRoots[r];
    verifyRootAncestorsSync(root);
    if (!fs.existsSync(root)) continue;
    rootExists[r] = true;
    expandRootDir(root, r, 0);
  }
  for (let i = 0; i < extraFiles.length; i++) {
    const resolved = path.isAbsolute(extraFiles[i]) ? extraFiles[i] : path.resolve(extraFiles[i]);
    if (!passStatCache.has(resolved)) {
      fileTasks.push({ file: resolved, rootIdx: 255 });
    }
  }

  const workerCount = Math.min(Math.max(1, workers), Math.max(1, dirTasks.length + (fileTasks.length > 0 ? 1 : 0)));
  const buckets = Array.from({ length: workerCount }, () => ({ dirTasks: [], fileTasks: [] }));
  for (let i = 0; i < dirTasks.length; i++) buckets[i % workerCount].dirTasks.push(dirTasks[i]);
  for (let i = 0; i < fileTasks.length; i++) buckets[i % workerCount].fileTasks.push(fileTasks[i]);

  const results = await Promise.all(buckets.map(bucket => new Promise((resolve, reject) => {
    const w = new Worker(PREWARM_WORKER_SOURCE, {
      eval: true,
      type: 'module',
      workerData: bucket,
    });
    let settled = false;
    const stop = () => {
      w.terminate().then(undefined, (termError) => {
        if (process.env.DEBUG) {
          console.error(`[hash-cache] prewarm worker terminate warning: ${termError?.message || termError}`);
        }
      });
    };
    w.once('message', msg => {
      if (settled) return;
      settled = true;
      stop();
      if (msg?.symlinkError) reject(new Error(msg.symlinkError));
      else resolve(msg);
    });
    w.once('error', err => {
      if (settled) return;
      settled = true;
      stop();
      reject(err);
    });
    w.once('exit', code => {
      if (settled) return;
      settled = true;
      reject(new Error(`prewarm worker exited with code ${code}`));
    });
  })));

  const filesByRoot = resolvedRoots.map(() => []);
  let statFiles = 0;
  for (let r = 0; r < results.length; r++) {
    const { verifiedDirs, files, owners, stats } = results[r];
    for (let i = 0; i < verifiedDirs.length; i++) passVerifiedDirs.add(verifiedDirs[i]);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const owner = owners[i];
      const size = stats[i * 3 + 1];
      if (size >= 0) {
        passStatCache.set(f, {
          mtimeMs: stats[i * 3],
          size,
          ctimeMs: stats[i * 3 + 2],
          isSymbolicLink: FILE_STAT_FALSE,
          isFile: FILE_STAT_TRUE,
          isDirectory: FILE_STAT_FALSE,
        });
        statFiles++;
      }
      if (owner < filesByRoot.length) {
        filesByRoot[owner].push(f);
      }
    }
  }

  for (let r = 0; r < resolvedRoots.length; r++) {
    const root = resolvedRoots[r];
    const sorted = filesByRoot[r].sort(enCollator.compare);
    passFilesInCache.set(root, sorted);
    if (!rootExists[r] || sorted.length === 0) continue;
    for (const sub of ['skills', 'agents', 'commands', 'rules']) {
      const subDir = path.join(root, sub);
      const prefix = subDir + path.sep;
      const subFiles = [];
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i].startsWith(prefix)) subFiles.push(sorted[i]);
      }
      if (subFiles.length > 0) passFilesInCache.set(subDir, subFiles);
    }
  }

  return { filesByRoot, statFiles };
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

// Compact string-packed stat-tuple entry format (avoids 15k+ JS Array
// allocations during JSON.parse, cutting cold cacheLoad parse time >2x):
//   ctimeMs === mtimeMs && rh === ph : "m|s|ph"
//   ctimeMs === mtimeMs && rh !== ph : "m|s|ph|rh"
//   ctimeMs !== mtimeMs && rh === ph : "m|s|ph||c"
//   ctimeMs !== mtimeMs && rh !== ph : "m|s|ph|rh|c"
function lookupCompactEntryTrusted(store, key, mtimeMs, size, ctimeMs) {
  const entry = store.entries[key];
  if (typeof entry !== 'string') return null;
  const prefix = `${mtimeMs}|${size}|`;
  if (!entry.startsWith(prefix)) return null;
  const start = prefix.length;
  const restLen = entry.length - start;
  if (restLen === 64) {
    if (ctimeMs !== mtimeMs) return null;
    const ph = entry.slice(start);
    return { ph, rh: ph };
  }
  if (restLen < 67 || entry.charCodeAt(start + 64) !== 124) return null;
  if (entry.charCodeAt(start + 65) === 124) {
    if (Number(entry.slice(start + 66)) !== ctimeMs) return null;
    const ph = entry.slice(start, start + 64);
    return { ph, rh: ph };
  }
  if (restLen === 129) {
    if (ctimeMs !== mtimeMs) return null;
    return { ph: entry.slice(start, start + 64), rh: entry.slice(start + 65) };
  }
  if (restLen > 130 && entry.charCodeAt(start + 129) === 124) {
    if (Number(entry.slice(start + 130)) !== ctimeMs) return null;
    return { ph: entry.slice(start, start + 64), rh: entry.slice(start + 65, start + 129) };
  }
  return null;
}

function lookupCompactEntry(store, key, mtimeMs, size, ctimeMs) {
  if (!key || !isRepoRelativeKey(key)) return null;
  return lookupCompactEntryTrusted(store, key, mtimeMs, size, ctimeMs);
}

function storeCompactEntry(store, key, mtimeMs, size, ctimeMs, ph, rh) {
  if (!key || !isRepoRelativeKey(key)) return;
  const sameC = ctimeMs === mtimeMs;
  if (rh === ph) {
    store.entries[key] = sameC ? `${mtimeMs}|${size}|${ph}` : `${mtimeMs}|${size}|${ph}||${ctimeMs}`;
  } else {
    store.entries[key] = sameC ? `${mtimeMs}|${size}|${ph}|${rh}` : `${mtimeMs}|${size}|${ph}|${rh}|${ctimeMs}`;
  }
  cacheDirty = true;
}

export function getCachedPayloadHashIfHit(filePath, stat = null) {
  const store = loadCacheStore();
  if (!store) return null;
  const key = tryNormalizeRepoKey(filePath);
  if (!key || !isRepoRelativeKey(key)) return null;
  const st = stat || statCached(filePath);
  const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
  return entry ? entry.ph : null;
}

export function hashEntryCached(filePath, stat = null, precomputedKey = null) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  const rawKey = store ? (precomputedKey ?? tryNormalizeRepoKey(filePath)) : null;
  const key = rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
  if (store && key) {
    const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
    if (entry) {
      return { m: st.mtimeMs, s: st.size, c: st.ctimeMs, ph: entry.ph, rh: entry.rh };
    }
  }
  const buf = fs.readFileSync(filePath);
  const normalized = payloadDataFast(buf);
  const ph = sha256(normalized);
  const rh = normalized === buf ? ph : sha256(buf);
  if (store && key) {
    storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
  }
  return { m: st.mtimeMs, s: st.size, c: st.ctimeMs, ph, rh };
}

export function payloadHashCached(filePath, stat = null, precomputedKey = null, trustedKey = false) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  if (store) {
    const key = trustedKey ? precomputedKey : (() => {
      const rawKey = precomputedKey ?? tryNormalizeRepoKey(filePath);
      return rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
    })();
    if (key) {
      const entry = trustedKey
        ? lookupCompactEntryTrusted(store, key, st.mtimeMs, st.size, st.ctimeMs)
        : lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
      if (entry) return entry.ph;
      const buf = fs.readFileSync(filePath);
      const normalized = payloadDataFast(buf);
      const ph = sha256(normalized);
      const rh = normalized === buf ? ph : sha256(buf);
      storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
      return ph;
    }
  }
  const buf = fs.readFileSync(filePath);
  return sha256(payloadDataFast(buf));
}

export function rawHashCached(filePath, stat = null, precomputedKey = null) {
  const st = stat || statCached(filePath);
  const store = loadCacheStore();
  const rawKey = store ? (precomputedKey ?? tryNormalizeRepoKey(filePath)) : null;
  const key = rawKey && isRepoRelativeKey(rawKey) ? rawKey : null;
  if (store && key) {
    const entry = lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
    if (entry) return entry.rh;
  }
  const buf = fs.readFileSync(filePath);
  const normalized = payloadDataFast(buf);
  const ph = sha256(normalized);
  const rh = normalized === buf ? ph : sha256(buf);
  if (store && key) {
    storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
  }
  return rh;
}

export function getCachedSourceSnapshot(computeFn, { force = false } = {}) {
  if (!force && sourceSnapshotCache && (!isCacheDisabled() || readOnlyPassDepth > 0)) {
    return sourceSnapshotCache;
  }
  const result = computeFn();
  if (!isCacheDisabled() || readOnlyPassDepth > 0) {
    sourceSnapshotCache = result;
  }
  return result;
}

export function setCachedSourceSnapshot(snapshot) {
  if (!isCacheDisabled() || readOnlyPassDepth > 0) {
    sourceSnapshotCache = snapshot;
  }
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
      let actualHash;
      if (preKey !== null) {
        const cached = lookupCompactEntryTrusted(store, preKey, st.mtimeMs, st.size, st.ctimeMs);
        if (cached) {
          actualHash = useLfHashing ? cached.ph : cached.rh;
        } else {
          const buf = fs.readFileSync(absolute);
          const normalized = payloadDataFast(buf);
          const ph = sha256(normalized);
          const rh = normalized === buf ? ph : sha256(buf);
          storeCompactEntry(store, preKey, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
          actualHash = useLfHashing ? ph : rh;
        }
      } else {
        actualHash = rootInRepo
          ? (useLfHashing ? payloadHashCached(absolute, st, null) : rawHashCached(absolute, st, null))
          : sha256(useLfHashing ? payloadDataFast(fs.readFileSync(absolute)) : fs.readFileSync(absolute));
      }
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
      const cached = lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
      if (cached) {
        const cachedHash = useLfHashing ? cached.ph : cached.rh;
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
        storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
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

export async function verifyBundleFilesFastAsync(root, records, options = {}) {
  const {
    useLfHashing = true,
    loadBuffers = false,
    onlyRelatives = null,
    assertNoSymlinkAncestors = null,
    within = defaultWithin,
    concurrency = 32,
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

  const resolvedEntries = new Array(entries.length);
  for (let i = 0; i < entries.length; i++) {
    const [relative, record] = entries[i];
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
    resolvedEntries[i] = { relative, hashExpected, isSimpleRel, absolute };
  }

  await runConcurrentLocal(resolvedEntries, concurrency, async ({ relative, hashExpected, isSimpleRel, absolute }) => {
    let st = readOnlyPassDepth > 0 && passStatCache.has(absolute) ? passStatCache.get(absolute) : null;
    if (!st) {
      try {
        st = await fsp.lstat(absolute);
        if (!st.isSymbolicLink() && readOnlyPassDepth > 0) {
          passStatCache.set(absolute, st);
        }
      } catch {
        errors.push(`Missing generated file: ${relative}`);
        return;
      }
    }
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing a symlink destination: ${absolute}`);
    }
    if (!st.isFile()) {
      errors.push(`Missing generated file: ${relative}`);
      return;
    }

    const preKey = (store && rootInRepo && isSimpleRel) ? (rootKeyPrefix + relative) : null;

    if (!loadBuffers) {
      let actualHash;
      if (preKey !== null) {
        const cached = lookupCompactEntryTrusted(store, preKey, st.mtimeMs, st.size, st.ctimeMs);
        if (cached) {
          actualHash = useLfHashing ? cached.ph : cached.rh;
        } else {
          const buf = await fsp.readFile(absolute);
          const normalized = payloadDataFast(buf);
          const ph = sha256(normalized);
          const rh = normalized === buf ? ph : sha256(buf);
          storeCompactEntry(store, preKey, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
          actualHash = useLfHashing ? ph : rh;
        }
      } else {
        const buf = await fsp.readFile(absolute);
        const normalized = useLfHashing ? payloadDataFast(buf) : buf;
        actualHash = sha256(normalized);
        if (store && rootInRepo) {
          const key = tryNormalizeRepoKey(absolute);
          if (key) {
            const ph = useLfHashing ? actualHash : sha256(payloadDataFast(buf));
            const rh = useLfHashing ? (normalized === buf ? actualHash : sha256(buf)) : actualHash;
            storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
          }
        }
      }
      if (actualHash !== hashExpected) {
        errors.push(`Generated file differs from manifest: ${relative}`);
      } else {
        files.set(relative, null);
      }
      return;
    }

    const data = await fsp.readFile(absolute);
    const checked = useLfHashing ? payloadDataFast(data) : data;
    let matched = false;
    const key = (store && rootInRepo) ? (preKey || tryNormalizeRepoKey(absolute)) : null;
    if (store && key) {
      const cached = lookupCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs);
      if (cached && (useLfHashing ? cached.ph : cached.rh) === hashExpected) {
        matched = true;
      }
    }
    if (!matched) {
      const actualHash = sha256(checked);
      if (store && key) {
        const ph = useLfHashing ? actualHash : sha256(payloadDataFast(data));
        const rh = useLfHashing ? (checked === data ? actualHash : sha256(data)) : actualHash;
        storeCompactEntry(store, key, st.mtimeMs, st.size, st.ctimeMs, ph, rh);
      }
      matched = actualHash === hashExpected;
    }
    if (!matched) {
      errors.push(`Generated file differs from manifest: ${relative}`);
    } else {
      files.set(relative, checked);
    }
  });

  return { files, errors };
}
