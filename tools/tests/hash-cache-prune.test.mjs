import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CACHE_VERSION, pruneStoreEntries } from '../hash-cache.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const hashCacheSrc = path.resolve(__dirname, '..', 'hash-cache.mjs');

function makeTempSandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-hash-cache-test-'));
  const toolsDir = path.join(dir, 'tools');
  const cacheDir = path.join(dir, '.cache');
  fs.mkdirSync(toolsDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  const modulePath = path.join(toolsDir, 'hash-cache.mjs');
  fs.copyFileSync(hashCacheSrc, modulePath);
  return {
    dir,
    cachePath: path.join(cacheDir, 'repo-hash-cache.json'),
    moduleUrl: pathToFileURL(modulePath).href,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  };
}

function runSubprocessBatch(scripts, cwd) {
  const runner = `
    import { pathToFileURL } from 'node:url';
    import { format } from 'node:util';
    const scripts = JSON.parse(process.argv[1]);
    const results = [];
    const origLog = console.log;
    const origCwd = process.cwd();
    for (let i = 0; i < scripts.length; i++) {
      const item = scripts[i];
      const out = [];
      console.log = (...a) => { out.push(format(...a)); };
      if (item.cwd) process.chdir(item.cwd);
      try {
        await import('data:text/javascript;base64,' + Buffer.from(item.code, 'utf8').toString('base64'));
      } finally {
        console.log = origLog;
        if (item.cwd) process.chdir(origCwd);
      }
      results.push(JSON.parse(out.join('\\n').trim()));
    }
    process.stdout.write(JSON.stringify(results));
  `;
  return new Promise((resolve, reject) => {
    const stdoutChunks = [];
    const stderrChunks = [];
    const childEnv = { ...process.env };
    delete childEnv.SKILLS_NO_CACHE;
    delete childEnv.SKILLS_CACHE_READONLY;
    const child = spawn(process.execPath, ['--input-type=module', '-e', runner, JSON.stringify(scripts)], {
      cwd,
      env: childEnv,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', chunk => stdoutChunks.push(chunk));
    child.stderr.on('data', chunk => stderrChunks.push(chunk));
    child.on('error', reject);
    child.on('close', status => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');
      if (status !== 0) {
        reject(new Error(`Subprocess batch failed (exit ${status}):\nSTDOUT: ${stdout}\nSTDERR: ${stderr}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch (err) {
        reject(err);
      }
    });
  });
}

describe('hash-cache-prune', { concurrency: true }, () => {
  // Prepare all 3 isolated sandboxes and run their fresh-module checks in 1 node.exe boot (distinct file:// URLs, zero shared state).
  const batchState = (() => {
    const sbFlush = makeTempSandbox();
    const liveFile = path.join(sbFlush.dir, 'live.txt');
    fs.writeFileSync(liveFile, 'live content\n', 'utf8');
    const liveStat = fs.statSync(liveFile);
    fs.writeFileSync(sbFlush.cachePath, JSON.stringify({
      version: CACHE_VERSION,
      entries: {
        'live.txt': [liveStat.mtimeMs, liveStat.size, liveStat.ctimeMs, '1'.repeat(64)],
        'gone.txt': [1, 2, 3, '2'.repeat(64)],
      },
      scan: { version: 1, allowlistHash: 'h', entries: { 'live.txt': { m: 1, s: 2 }, 'gone.txt': { m: 1, s: 2 } } },
      lint: null,
      validate: null,
    }), 'utf8');

    const sbCtime = makeTempSandbox();
    fs.writeFileSync(path.join(sbCtime.dir, 'sample.txt'), 'hello world\n', 'utf8');

    const sbPrewarm = makeTempSandbox();
    const prewarmReady = (async () => {
      const files = [];
      const entries = {};
      const count = 200;
      let idx = 0;
      const worker = async () => {
        while (idx < count) {
          const i = idx++;
          const name = `f-${i}.txt`;
          const full = path.join(sbPrewarm.dir, name);
          await fsp.writeFile(full, `content-${i}\n`, 'utf8');
          const st = await fsp.stat(full);
          files[i] = full;
          entries[name] = [st.mtimeMs, st.size, st.ctimeMs, 'a'.repeat(64)];
        }
      };
      await Promise.all(Array.from({ length: 32 }, worker));
      await fsp.writeFile(sbPrewarm.cachePath, JSON.stringify({
        version: CACHE_VERSION,
        entries,
        scan: null,
        lint: null,
        validate: null,
      }), 'utf8');
      return files;
    })();

    const batchPromise = prewarmReady.then((files) => runSubprocessBatch([
      {
        cwd: sbFlush.dir,
        code: `
          import fs from 'node:fs';
          import { getScanCache, markHashCacheDirty, flushHashCache, cacheFilePath } from ${JSON.stringify(sbFlush.moduleUrl)};
          let existsCallsOnLoad = 0;
          const origExists = fs.existsSync;
          fs.existsSync = (...args) => {
            if (String(args[0]) !== cacheFilePath) existsCallsOnLoad++;
            return origExists.apply(fs, args);
          };
          getScanCache(1, 'h');
          const loadCalls = existsCallsOnLoad;
          fs.existsSync = origExists;
          markHashCacheDirty();
          const flushed = flushHashCache();
          const saved = JSON.parse(fs.readFileSync(cacheFilePath, 'utf8'));
          console.log(JSON.stringify({ loadCalls, flushed, entryKeys: Object.keys(saved.entries), scanKeys: Object.keys(saved.scan.entries) }));
        `,
      },
      {
        cwd: sbCtime.dir,
        code: `
          import fs from 'node:fs';
          import path from 'node:path';
          import { payloadHashCached, sha256, flushHashCache, cacheFilePath } from ${JSON.stringify(sbCtime.moduleUrl)};
          const file = path.join(${JSON.stringify(sbCtime.dir)}, 'sample.txt');
          const st = fs.statSync(file);
          const expectedFirst = sha256(Buffer.from('hello world\\n'));
          const h1 = payloadHashCached(file, { mtimeMs: st.mtimeMs, size: st.size, ctimeMs: st.ctimeMs });

          fs.writeFileSync(file, 'HELLO WORLD\\n', 'utf8');
          const expectedSecond = sha256(Buffer.from('HELLO WORLD\\n'));
          const hSameCtime = payloadHashCached(file, { mtimeMs: st.mtimeMs, size: st.size, ctimeMs: st.ctimeMs });
          const hNewCtime = payloadHashCached(file, { mtimeMs: st.mtimeMs, size: st.size, ctimeMs: st.ctimeMs + 1 });

          const crlfFile = path.join(${JSON.stringify(sbCtime.dir)}, 'crlf.txt');
          fs.writeFileSync(crlfFile, 'line1\\r\\nline2\\r\\n', 'utf8');
          const cs = fs.statSync(crlfFile);
          const crlfPh = sha256(Buffer.from('line1\\nline2\\n'));
          const crlfRh = sha256(Buffer.from('line1\\r\\nline2\\r\\n'));
          const crlfEntry1 = payloadHashCached(crlfFile, { mtimeMs: cs.mtimeMs, size: cs.size, ctimeMs: cs.ctimeMs + 5 });
          const crlfEntry2 = payloadHashCached(crlfFile, { mtimeMs: cs.mtimeMs, size: cs.size, ctimeMs: cs.ctimeMs + 5 });
          const crlfMiss = payloadHashCached(crlfFile, { mtimeMs: cs.mtimeMs, size: cs.size, ctimeMs: cs.ctimeMs + 6 });

          flushHashCache();
          const persisted = JSON.parse(fs.readFileSync(cacheFilePath, 'utf8'));
          const tuple = persisted.entries['sample.txt'];
          const crlfTuple = persisted.entries['crlf.txt'];
          console.log(JSON.stringify({ expectedFirst, expectedSecond, h1, hSameCtime, hNewCtime, tuple, crlfPh, crlfRh, crlfEntry1, crlfEntry2, crlfMiss, crlfTuple }));
        `,
      },
      {
        cwd: sbPrewarm.dir,
        code: `
          import fs from 'node:fs';
          import {
            beginReadOnlyPass,
            endReadOnlyPass,
            prewarmLstatAsync,
            getValidateCache,
            cacheFilePath,
          } from ${JSON.stringify(sbPrewarm.moduleUrl)};
          const files = ${JSON.stringify(files)};
          beginReadOnlyPass();
          try {
            await prewarmLstatAsync(files, 32);
            let entryExistsCalls = 0;
            const origExists = fs.existsSync;
            fs.existsSync = (...args) => {
              if (String(args[0]) !== cacheFilePath) entryExistsCalls++;
              return origExists.apply(fs, args);
            };
            const val = getValidateCache(1);
            fs.existsSync = origExists;
            console.log(JSON.stringify({ loaded: Boolean(val), entryExistsCalls }));
          } finally {
            endReadOnlyPass();
          }
        `,
      },
    ], sbFlush.dir)).finally(() => {
      sbFlush.cleanup();
      sbCtime.cleanup();
      sbPrewarm.cleanup();
    });

    return batchPromise;
  })();

test('pruneStoreEntries evicts missing and invalid keys on flush check, keeps live entries', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-prune-unit-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'live.md'), 'hello', 'utf8');
    const store = {
      version: CACHE_VERSION,
      entries: {
        'live.md': [100, 5, 100, 'a'.repeat(64)],
        'deleted.md': [100, 5, 100, 'b'.repeat(64)],
        '../escape.md': [100, 5, 100, 'c'.repeat(64)],
        '/abs/path.md': [100, 5, 100, 'd'.repeat(64)],
        'foo/../bar.md': [100, 5, 100, 'e'.repeat(64)],
      },
      scan: {
        version: 1,
        allowlistHash: 'x',
        entries: {
          'live.md': { m: 100, s: 5 },
          'deleted.md': { m: 100, s: 5 },
        },
      },
      lint: {
        version: 1,
        entries: {
          'live.md': { m: 100, s: 5, d: 100, l: 10, t: 1 },
          'deleted.md': { m: 100, s: 5, d: 100, l: 10, t: 1 },
        },
      },
      validate: {
        version: 1,
        codexSkill: { 'live.md': { m: 100, s: 5 }, 'deleted.md': { m: 100, s: 5 } },
        codexOpenai: {},
        codexAgent: {},
        claudeSkill: {},
        claudeAgent: {},
        claudeCommand: {},
        readmeAgent: {},
        provenance: {},
      },
    };

    const deferred = pruneStoreEntries(store, { checkExists: false, rootDir: tmpDir });
    assert.equal(deferred, true);
    assert.equal('live.md' in store.entries, true);
    assert.equal('deleted.md' in store.entries, true, 'deferred load must keep deleted key until flush');
    assert.equal('../escape.md' in store.entries, false);
    assert.equal('/abs/path.md' in store.entries, false);
    assert.equal('foo/../bar.md' in store.entries, false);

    const flushed = pruneStoreEntries(store, { checkExists: true, rootDir: tmpDir });
    assert.equal(flushed, true);
    assert.equal('live.md' in store.entries, true);
    assert.equal('deleted.md' in store.entries, false);
    assert.equal('deleted.md' in store.scan.entries, false);
    assert.equal('live.md' in store.scan.entries, true);
    assert.equal('deleted.md' in store.lint.entries, false);
    assert.equal('live.md' in store.lint.entries, true);
    assert.equal('deleted.md' in store.validate.codexSkill, false);
    assert.equal('live.md' in store.validate.codexSkill, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('flushHashCache genuinely evicts deleted-file keys and retains live keys', async () => {
  const [result] = await batchState;
  assert.equal(result.loadCalls, 0, 'cold load must not call fs.existsSync across entries');
  assert.equal(result.flushed, true);
  assert.deepEqual(result.entryKeys, ['live.txt']);
  assert.deepEqual(result.scanKeys, ['live.txt']);
});

test('changing ctimeMs with identical mtimeMs and size invalidates cached stat-tuple lookup', async () => {
  const [, result] = await batchState;
  assert.equal(result.h1, result.expectedFirst);
  assert.equal(result.hSameCtime, result.expectedFirst, 'matching (mtimeMs, size, ctimeMs) must hit cache');
  assert.equal(result.hNewCtime, result.expectedSecond, 'changed ctimeMs must invalidate cache and rehash');
  assert.equal(typeof result.tuple, 'string');
  assert.equal(result.tuple.includes(result.expectedSecond), true);
  assert.equal(result.tuple.includes('||'), true, 'distinct ctimeMs must be persisted in the packed tuple');
  assert.equal(result.crlfEntry1, result.crlfPh);
  assert.equal(result.crlfEntry2, result.crlfPh);
  assert.equal(result.crlfMiss, result.crlfPh);
  assert.equal(result.crlfTuple.includes(result.crlfPh), true);
  assert.equal(result.crlfTuple.includes(result.crlfRh), true);
});

test('loading cache during a prewarmed read-only pass does not issue fs.existsSync across entries', async () => {
  const [, , result] = await batchState;
  assert.equal(result.loaded, true);
  assert.equal(result.entryExistsCalls, 0, 'prewarmed read-only pass must hit RAM stat cache with zero sync existsSync calls');
});
});
