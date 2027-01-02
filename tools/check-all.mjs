import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { run as runNodeTests } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  repoRoot,
  beginReadOnlyPass,
  endReadOnlyPass,
  prewarmRepoPassAsync,
  readJsonCached,
  getValidateCache,
  statCached,
  cacheKeyFor,
  markHashCacheDirty,
  flushHashCache,
  isCacheDisabled,
  filesInCached,
  payloadDataFast,
  sha256,
  setCachedSourceSnapshot,
  getVerifiedBundlePass,
} from './hash-cache.mjs';
import {
  bundleRoot as codexBundleRoot,
  sourceRoot,
  snapshotSource,
  parseSkill,
  verifyBundleFilesAsync as verifyCodexBundleAsync,
} from './codex/lib.mjs';
import { validateBundle as validateCodexBundle } from './codex/validate.mjs';
import {
  bundleRoot as claudeBundleRoot,
  verifyBundleFilesAsync as verifyClaudeBundleAsync,
} from './claude/lib.mjs';
import { validateClaudeBundle } from './claude/validate.mjs';
import { runConcurrent } from './lib/fs-batch.mjs';
import { checkProvenance } from './provenance.mjs';
import { runScanSkills, createSkillScanner } from './scan-skills.mjs';
import { runLintSkills } from './lint-skills.mjs';
import { runOrphanSkillCheck } from './check-orphans.mjs';

function checkReadmeSync() {
  const readmePath = path.join(repoRoot, 'README.MD');
  const manifest = readJsonCached(path.join(repoRoot, '.claude/manifest.json')).summary;
  const profiles = readJsonCached(path.join(repoRoot, '.codex/profiles.json'));
  const modes = readJsonCached(path.join(repoRoot, 'tools/modes.json'));
  const agyExtra = modes?.editionExtraSkills?.agy || {};
  const agyOnlySkills = new Set([
    ...(Array.isArray(agyExtra.shared) ? agyExtra.shared : []),
    ...(Array.isArray(agyExtra.harnessOnly) ? agyExtra.harnessOnly : []),
    ...(Array.isArray(agyExtra.designerOnly) ? agyExtra.designerOnly : []),
  ]);
  const allSkills = fs.readdirSync(path.join(sourceRoot, 'skills'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(path.join(sourceRoot, 'skills', entry.name, 'SKILL.md')))
    .map(entry => entry.name);
  const crossEditionSkills = allSkills.filter(name => !agyOnlySkills.has(name));
  const agyOnlyCount = allSkills.length - crossEditionSkills.length;
  const agyExtraRules = modes?.editionExtraRules?.agy || {};
  const agyOnlyRules = new Set([
    ...(Array.isArray(agyExtraRules.shared) ? agyExtraRules.shared : []),
    ...(Array.isArray(agyExtraRules.harnessOnly) ? agyExtraRules.harnessOnly : []),
    ...(Array.isArray(agyExtraRules.designerOnly) ? agyExtraRules.designerOnly : []),
  ]);
  const allRules = fs.readdirSync(path.join(sourceRoot, 'rules'), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name);
  const crossEditionRules = allRules.filter(name => !agyOnlyRules.has(name));
  const agyOnlyRuleCount = allRules.length - crossEditionRules.length;

  const preview = names => names.slice(0, 5).map(name => `\`${name}\``).join(', ') + (names.length > 5 ? `, +${names.length - 5} more` : '');
  const profileRows = [
    ['all', crossEditionSkills, 'Every skill, rule and subagent.'],
    ['minimal', profiles.minimal],
    ['frontend', profiles.frontend],
    ['backend', profiles.backend],
    ['security', profiles.security],
    ['fullstack', [...new Set([...profiles.frontend, ...profiles.backend])]],
  ].map(([name, skills, note]) => `| **\`${name}\`** | ${skills.length} | ${note || preview(skills)} |`);

  const valCache = getValidateCache(1);
  const agents = fs.readdirSync(path.join(sourceRoot, 'agents'))
    .filter(file => file.endsWith('.md'))
    .sort()
    .map(file => {
      const fullPath = path.join(sourceRoot, 'agents', file);
      const st = valCache ? statCached(fullPath) : null;
      const key = valCache ? cacheKeyFor(fullPath) : null;
      const cached = valCache ? valCache.readmeAgent[key] : null;
      if (cached && cached.m === st.mtimeMs && cached.s === st.size) {
        return cached.row;
      }
      const { frontmatter } = parseSkill(fs.readFileSync(fullPath, 'utf8'), file);
      const description = String(frontmatter.description || '').replace(/\s+/g, ' ').trim();
      const first = description.split(/(?<=\.)\s/)[0].replace(/\|/g, '\\|');
      const row = `| **\`${frontmatter.name || path.basename(file, '.md')}\`** | ${first} |`;
      if (valCache) {
        valCache.readmeAgent[key] = { m: st.mtimeMs, s: st.size, row };
        markHashCacheDirty();
      }
      return row;
    });

  const skillCountSummary = agyOnlyCount > 0
    ? `**${allSkills.length} top-level AI agent skills** (${manifest.topLevelSkills} cross-edition + ${agyOnlyCount} AGY-only)`
    : `**${manifest.topLevelSkills} top-level AI agent skills**`;
  const ruleCountSummary = agyOnlyRuleCount > 0
    ? `${allRules.length} architectural rules (${manifest.rules} cross-edition + ${agyOnlyRuleCount} AGY-only)`
    : `${manifest.rules} architectural rules`;
  const blocks = {
    counts: `A curated collection of ${skillCountSummary}, ${manifest.discoverableAgents} specialized subagents, ${ruleCountSummary} and ${manifest.customCommands} Claude Code slash commands, with multi-profile installers across three editions: **AGY / Gemini**, **GPT / Codex** and **Anthropic / Claude Code**.`,
    profiles: ['| Profile | Skills | Contents |', '| :--- | :---: | :--- |', ...profileRows].join('\n'),
    agents: ['| Subagent | Role |', '| :--- | :--- |', ...agents].join('\n'),
  };

  const text = fs.readFileSync(readmePath, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let next = text;
  const errors = [];
  for (const [name, body] of Object.entries(blocks)) {
    const pattern = new RegExp(`(<!-- generated:${name} -->)[\\s\\S]*?(<!-- /generated:${name} -->)`);
    if (!pattern.test(next)) {
      errors.push(`README.MD is missing the generated:${name} markers`);
      continue;
    }
    next = next.replace(pattern, (_, open, close) => `${open}${eol}${body.replace(/\n/g, eol)}${eol}${close}`);
  }
  if (!errors.length && next !== text) {
    errors.push('README.MD is out of date. Run: node tools/readme-sync.mjs --write');
  }
  return { ok: errors.length === 0, agents: agents.length, profiles: profileRows.length, errors };
}

function collectRegressionTestFiles(testsDir) {
  if (!fs.existsSync(testsDir)) {
    return { error: `regression tests directory not found: ${testsDir}` };
  }
  let entries;
  try {
    entries = fs.readdirSync(testsDir, { withFileTypes: true });
  } catch (error) {
    return { error: `failed to read regression tests directory ${testsDir}: ${error.message}` };
  }
  const testFiles = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map(entry => entry.name)
    .sort()
    .map(name => path.join(testsDir, name));
  if (testFiles.length === 0) {
    return { error: `no *.test.mjs files found in ${testsDir}` };
  }
  return { testFiles };
}

function summarizeTapRegressionResult({ stdout, stderr, status, signal, error, files, start }) {
  const lines = stdout.split(/\r?\n/);
  const summary = { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0 };
  for (const line of lines) {
    const match = line.match(/^# (tests|pass|fail|cancelled|skipped) (\d+)$/);
    if (match) {
      summary[match[1]] = Number.parseInt(match[2], 10);
    }
  }

  const errors = [];
  if (error) {
    errors.push(`spawn error: ${error.message}`);
  }
  if (signal) {
    errors.push(`process terminated by signal: ${signal}`);
  }
  if (status !== 0) {
    errors.push(`node --test exited with status ${status}`);
  }
  for (const line of lines) {
    if (/^\s*not ok\b/.test(line)) {
      errors.push(line.trim());
    }
  }
  if (summary.tests === 0) {
    errors.push('TAP summary reported 0 tests');
  }
  if (summary.fail > 0) {
    errors.push(`TAP summary reported ${summary.fail} failed test(s)`);
  }
  if (summary.cancelled > 0) {
    errors.push(`TAP summary reported ${summary.cancelled} cancelled test(s)`);
  }
  if (summary.pass !== summary.tests) {
    errors.push(`TAP summary pass mismatch: passed=${summary.pass}, tests=${summary.tests}, skipped=${summary.skipped}`);
  }
  if (errors.length > 0 && stderr.trim()) {
    errors.push(`stderr: ${stderr.trim().slice(0, 1000)}`);
  }

  return {
    ok: errors.length === 0,
    ms: Math.round((performance.now() - start) * 10) / 10,
    files,
    tests: summary.tests,
    passed: summary.pass,
    failed: summary.fail,
    errors,
  };
}

function childTestEnv() {
  return { ...process.env, SKILLS_CACHE_READONLY: '1' };
}

export function runRegressionTests({ testsDir = path.join(repoRoot, 'tools', 'tests') } = {}) {
  const start = performance.now();
  const collected = collectRegressionTestFiles(testsDir);
  if (collected.error) {
    return {
      ok: false,
      ms: Math.round((performance.now() - start) * 10) / 10,
      files: 0,
      tests: 0,
      passed: 0,
      failed: 0,
      errors: [collected.error],
    };
  }

  const res = spawnSync(process.execPath, ['--test', '--test-concurrency=6', '--test-reporter=tap', ...collected.testFiles], {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
    env: childTestEnv(),
  });

  return summarizeTapRegressionResult({
    stdout: typeof res.stdout === 'string' ? res.stdout : '',
    stderr: typeof res.stderr === 'string' ? res.stderr : '',
    status: res.status,
    signal: res.signal,
    error: res.error,
    files: collected.testFiles.length,
    start,
  });
}

const TEST_WORKER_SOURCE = `
import { parentPort, workerData } from 'node:worker_threads';
import { run } from 'node:test';

const { files, argvFile } = workerData;
if (argvFile) process.argv[1] = argvFile;
let tests = 0;
let passed = 0;
let failed = 0;
let skipped = 0;
let cancelled = 0;
const errors = [];

const stream = run({ files, isolation: 'none', concurrency: false });
for await (const event of stream) {
  if (event.type === 'test:pass' && event.data.details?.type !== 'suite') {
    tests++;
    if (event.data.skip) {
      skipped++;
    } else {
      passed++;
    }
  } else if (event.type === 'test:fail' && event.data.details?.type !== 'suite') {
    tests++;
    if (event.data.details?.error?.code === 'ERR_TEST_FAILURE' && /cancelled/i.test(String(event.data.details?.error?.failureType || ''))) {
      cancelled++;
    }
    failed++;
    const errMsg = event.data.details?.error?.message || event.data.details?.error?.failureType || 'failed';
    errors.push(\`\${event.data.name}: \${errMsg}\`);
  }
}
parentPort.postMessage({ tests, passed, failed, skipped, cancelled, errors });
`;

function partitionTestFiles(testFiles) {
  const inProcessFiles = [];
  const buckets = [[], [], [], []]; // 4 balanced shards (~1.15-1.21s each; avoids 7-worker oversubscription with r9)
  for (const file of testFiles) {
    const base = path.basename(file);
    if (base.startsWith('r9-')) inProcessFiles.push(file);
    else if (base === 'property-parsers.test.mjs' || base.startsWith('r5-')) buckets[0].push(file);
    else if (base === 'hash-cache-prune.test.mjs' || base === 'r8-claude-hook-paths-advisor.test.mjs' || base === 'gate-fixtures.test.mjs') buckets[1].push(file);
    else if (base === 'invariants.test.mjs' || base.startsWith('r4-')) buckets[2].push(file);
    else buckets[3].push(file);
  }
  const toShard = bucket => ({
    files: bucket,
    argvFile: bucket.find(f => path.basename(f) === 'gate-fixtures.test.mjs') || null,
  });
  return {
    inProcessFiles,
    shards: buckets.filter(b => b.length > 0).map(toShard),
  };
}

async function runInProcessTestFiles(files) {
  let tests = 0;
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let cancelled = 0;
  const errors = [];
  if (!files.length) return { tests, passed, failed, skipped, cancelled, errors };
  const stream = runNodeTests({ files, isolation: 'none', concurrency: false });
  for await (const event of stream) {
    if (event.type === 'test:pass' && event.data.details?.type !== 'suite') {
      tests++;
      if (event.data.skip) {
        skipped++;
      } else {
        passed++;
      }
    } else if (event.type === 'test:fail' && event.data.details?.type !== 'suite') {
      tests++;
      if (event.data.details?.error?.code === 'ERR_TEST_FAILURE' && /cancelled/i.test(String(event.data.details?.error?.failureType || ''))) {
        cancelled++;
      }
      failed++;
      const errMsg = event.data.details?.error?.message || event.data.details?.error?.failureType || 'failed';
      errors.push(`${event.data.name}: ${errMsg}`);
    }
  }
  return { tests, passed, failed, skipped, cancelled, errors };
}

const R9_WORKER_SOURCE = `
import { parentPort, workerData } from 'node:worker_threads';
import { run } from 'node:test';

const { files, hashCacheUrl } = workerData;
const hc = await import(hashCacheUrl);
let resolveReady;
const readyPromise = new Promise(resolve => { resolveReady = resolve; });
hc.beginReadOnlyPass();
hc.setPassBundlesReadyPromise(readyPromise);
parentPort.once('message', (msg) => {
  if (msg && Array.isArray(msg.verifiedBundles)) {
    for (const b of msg.verifiedBundles) {
      const filesMap = new Map();
      for (let i = 0; i < b.keys.length; i++) filesMap.set(b.keys[i], null);
      hc.setVerifiedBundlePass(b.root, { manifest: b.manifest, files: filesMap });
    }
  }
  if (msg && msg.sourceRoot && Array.isArray(msg.sourceFiles)) {
    hc.setPassFilesInCache(msg.sourceRoot, msg.sourceFiles);
  }
  resolveReady();
});

let tests = 0;
let passed = 0;
let failed = 0;
let skipped = 0;
let cancelled = 0;
const errors = [];
try {
  const stream = run({ files, isolation: 'none', concurrency: false });
  for await (const event of stream) {
    if (event.type === 'test:pass' && event.data.details?.type !== 'suite') {
      tests++;
      if (event.data.skip) skipped++;
      else passed++;
    } else if (event.type === 'test:fail' && event.data.details?.type !== 'suite') {
      tests++;
      if (event.data.details?.error?.code === 'ERR_TEST_FAILURE' && /cancelled/i.test(String(event.data.details?.error?.failureType || ''))) {
        cancelled++;
      }
      failed++;
      const errMsg = event.data.details?.error?.message || event.data.details?.error?.failureType || 'failed';
      errors.push(\`\${event.data.name}: \${errMsg}\`);
    }
  }
} finally {
  hc.endReadOnlyPass();
}
parentPort.postMessage({ tests, passed, failed, skipped, cancelled, errors });
`;

function startR9Worker(files, workerEnv) {
  let settled = false;
  let stderr = '';
  let worker = null;
  let resolveDone;
  const promise = new Promise((resolve) => { resolveDone = resolve; });
  const finish = (payload) => {
    if (settled) return;
    settled = true;
    resolveDone(payload);
  };
  const hashCacheUrl = pathToFileURL(path.join(repoRoot, 'tools', 'hash-cache.mjs')).href;
  try {
    worker = new Worker(R9_WORKER_SOURCE, {
      eval: true,
      type: 'module',
      workerData: { files, hashCacheUrl },
      env: workerEnv,
      stdout: true,
      stderr: true,
    });
  } catch (error) {
    finish({ tests: 0, passed: 0, failed: 1, skipped: 0, cancelled: 0, errors: [`r9 worker spawn error: ${error.message}`] });
    return { promise, notifyReady: () => {} };
  }
  if (worker.stderr) {
    worker.stderr.setEncoding('utf8');
    worker.stderr.on('data', chunk => { if (stderr.length < 2000) stderr += chunk; });
  }
  if (worker.stdout) worker.stdout.resume();
  const stopWorker = () => {
    worker.terminate().then(undefined, (termError) => {
      if (process.env.DEBUG) {
        console.error(`[check-all] r9 worker terminate warning: ${termError?.message || termError}`);
      }
    });
  };
  worker.once('message', (msg) => { stopWorker(); finish(msg); });
  worker.once('error', (error) => { stopWorker(); finish({ tests: 0, passed: 0, failed: 1, skipped: 0, cancelled: 0, errors: [`r9 worker error: ${error.message}`] }); });
  worker.once('exit', (code) => {
    if (settled) return;
    finish({
      tests: 0,
      passed: 0,
      failed: 1,
      skipped: 0,
      cancelled: 0,
      errors: [`r9 worker exited unexpectedly with code ${code}${stderr.trim() ? `: ${stderr.trim().slice(0, 500)}` : ''}`],
    });
  });
  return {
    promise,
    notifyReady(payload) {
      if (!settled && worker) {
        try {
          worker.postMessage(payload || {});
        } catch (err) {
          if (process.env.DEBUG) {
            console.error(`[check-all] r9 worker postMessage warning: ${err?.message || err}`);
          }
        }
      }
    },
  };
}

function runWorkerShardsAsync(shards, workerEnv) {
  return Promise.all(shards.map(({ files, argvFile }, shardIndex) => new Promise((resolve) => {
    let settled = false;
    let stderr = '';
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };
    let worker;
    try {
      worker = new Worker(TEST_WORKER_SOURCE, {
        eval: true,
        type: 'module',
        workerData: { files, argvFile },
        env: workerEnv,
        stdout: true,
        stderr: true,
      });
    } catch (error) {
      finish({ tests: 0, passed: 0, failed: 1, skipped: 0, cancelled: 0, errors: [`shard ${shardIndex} spawn error: ${error.message}`] });
      return;
    }
    if (worker.stderr) {
      worker.stderr.setEncoding('utf8');
      worker.stderr.on('data', chunk => {
        if (stderr.length < 2000) stderr += chunk;
      });
    }
    if (worker.stdout) {
      worker.stdout.resume();
    }
    const stopWorker = (target) => {
      target.terminate().then(undefined, (termError) => {
        if (process.env.DEBUG) {
          console.error(`[check-all] worker terminate warning: ${termError?.message || termError}`);
        }
      });
    };
    worker.once('message', (msg) => {
      stopWorker(worker);
      finish(msg);
    });
    worker.once('error', (error) => {
      stopWorker(worker);
      finish({ tests: 0, passed: 0, failed: 1, skipped: 0, cancelled: 0, errors: [`shard ${shardIndex} worker error: ${error.message}`] });
    });
    worker.once('exit', (code) => {
      if (settled) return;
      finish({
        tests: 0,
        passed: 0,
        failed: 1,
        skipped: 0,
        cancelled: 0,
        errors: [`shard ${shardIndex} exited unexpectedly with code ${code}${stderr.trim() ? `: ${stderr.trim().slice(0, 500)}` : ''}`],
      });
    });
  })));
}

function aggregateRegressionResults(results, fileCount, start) {
  let tests = 0;
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let cancelled = 0;
  const errors = [];
  for (const r of results) {
    tests += r.tests || 0;
    passed += r.passed || 0;
    failed += r.failed || 0;
    skipped += r.skipped || 0;
    cancelled += r.cancelled || 0;
    if (Array.isArray(r.errors) && r.errors.length) errors.push(...r.errors);
  }
  if (tests === 0) errors.push('regression runner reported 0 tests');
  if (failed > 0) errors.push(`regression runner reported ${failed} failed test(s)`);
  if (cancelled > 0) errors.push(`regression runner reported ${cancelled} cancelled test(s)`);
  if (skipped > 0) errors.push(`regression runner reported ${skipped} skipped test(s)`);
  if (passed !== tests) errors.push(`regression runner pass mismatch: passed=${passed}, tests=${tests}, skipped=${skipped}`);

  return {
    ok: errors.length === 0,
    ms: Math.round((performance.now() - start) * 10) / 10,
    files: fileCount,
    tests,
    passed,
    failed,
    errors,
  };
}

export function runRegressionTestsAsync({ testsDir = path.join(repoRoot, 'tools', 'tests'), inProcess = false } = {}) {
  const start = performance.now();
  const collected = collectRegressionTestFiles(testsDir);
  if (collected.error) {
    return Promise.resolve({
      ok: false,
      ms: Math.round((performance.now() - start) * 10) / 10,
      files: 0,
      tests: 0,
      passed: 0,
      failed: 0,
      errors: [collected.error],
    });
  }

  const workerEnv = childTestEnv();
  if (!inProcess) {
    const shards = [
      { files: collected.testFiles.filter(f => path.basename(f).startsWith('r9-')), argvFile: null },
      ...partitionTestFiles(collected.testFiles).shards,
    ].filter(s => s.files.length > 0);
    return runWorkerShardsAsync(shards, workerEnv).then(results =>
      aggregateRegressionResults(results, collected.testFiles.length, start)
    );
  }

  const { inProcessFiles, shards } = partitionTestFiles(collected.testFiles);
  return Promise.all([
    runWorkerShardsAsync(shards, workerEnv),
    runInProcessTestFiles(inProcessFiles),
  ]).then(([shardResults, inProcResult]) =>
    aggregateRegressionResults([...shardResults, inProcResult], collected.testFiles.length, start)
  );
}

function timed(fn) {
  const start = performance.now();
  const value = fn();
  const ms = Math.round((performance.now() - start) * 10) / 10;
  return { value, ms };
}

async function computeSourceSnapshotAsync(concurrency = 48, onSourceFile = null) {
  const repoPrefix = repoRoot.endsWith(path.sep) ? repoRoot : repoRoot + path.sep;
  const repoPrefixLen = repoPrefix.length;
  const srcPrefix = sourceRoot.endsWith(path.sep) ? sourceRoot : sourceRoot + path.sep;
  const isWin = process.platform === 'win32';
  const rawFiles = filesInCached(sourceRoot);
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
  const hashes = new Array(names.length);
  await runConcurrent(names, concurrency, async (name, i) => {
    const fullPath = isWin ? repoPrefix + (name.includes('/') ? name.replaceAll('/', '\\') : name) : repoPrefix + name;
    const buf = await fsp.readFile(fullPath);
    if (onSourceFile && fullPath.startsWith(srcPrefix)) onSourceFile(name, buf);
    hashes[i] = sha256(payloadDataFast(buf));
  });
  const files = {};
  for (let i = 0; i < names.length; i++) files[names[i]] = hashes[i];
  const snapshot = { digest: sha256(JSON.stringify(files, null, 2) + '\n'), files };
  setCachedSourceSnapshot(snapshot);
  return snapshot;
}

export async function runAllChecks({ checkSource = true } = {}) {
  const totalStart = performance.now();
  const cold = isCacheDisabled();
  beginReadOnlyPass();
  try {
    const regressionStart = performance.now();
    const testsDir = path.join(repoRoot, 'tools', 'tests');
    const collected = collectRegressionTestFiles(testsDir);
    const partitioned = collected.error ? null : partitionTestFiles(collected.testFiles);

    // On warm runs, launch ONLY the dedicated r9 worker at t=0 alongside the 4-worker
    // ioPrewarm so r9's 15 non-preview tests overlap ioPrewarm + validators with minimal
    // NTFS/CPU contention; once claudeValidate finishes, share the real verified bundle
    // proofs with r9 and launch all 7 balanced shards concurrently.
    const r9Worker = (!cold && partitioned && partitioned.inProcessFiles.length > 0)
      ? startR9Worker(partitioned.inProcessFiles, childTestEnv())
      : null;

    let snap;
    let coldScan = null;
    let codex;
    let claude;
    let prewarmMs = 0;
    let allStatTargetsCount = 0;
    try {
      // Parallel worker-thread directory walk + lstat pass across source + both bundles
      // so downstream checks hit RAM for every walk and stat.
      const prewarmStart = performance.now();
      const extraPaths = ['AGENTS.md', 'skills-lock.json', '.gitignore', 'tools/modes.json'].map(n => path.join(repoRoot, n));
      ({ statFiles: allStatTargetsCount } = await prewarmRepoPassAsync(
        [sourceRoot, codexBundleRoot, claudeBundleRoot],
        { extraFiles: extraPaths, workers: 4 }
      ));
      prewarmMs = Math.round((performance.now() - prewarmStart) * 10) / 10;

      // On cold --no-cache runs, compute sourceSnapshot, scan every source file in-memory
      // (avoiding a 5s second read pass), and verify both bundles concurrently via async I/O.
      if (cold) {
        const scanner = createSkillScanner();
        const hooksJsonPath = path.join(sourceRoot, 'hooks.json');
        const snapStart = performance.now();
        const [sourceSnapshot] = await Promise.all([
          computeSourceSnapshotAsync(48, (rel, buf) => scanner.scanBuffer(rel, buf)),
          verifyCodexBundleAsync(codexBundleRoot, { loadBuffers: false, concurrency: 48 }),
          verifyClaudeBundleAsync(claudeBundleRoot, { loadBuffers: false, concurrency: 48 }),
        ]);
        // .agents/hooks.json is excluded from snapshotSource; scan it explicitly for parity.
        if (fs.existsSync(hooksJsonPath)) {
          scanner.scanBuffer('.agents/hooks.json', fs.readFileSync(hooksJsonPath));
        }
        scanner.findings.sort();
        snap = { value: sourceSnapshot, ms: Math.round((performance.now() - snapStart) * 10) / 10 };
        coldScan = { value: { findings: scanner.findings }, ms: 0.1 };
      } else {
        snap = timed(() => snapshotSource());
      }

      codex = timed(() => validateCodexBundle(codexBundleRoot, { checkSource }));
      claude = timed(() => validateClaudeBundle(claudeBundleRoot, { checkSource }));
    } finally {
      if (r9Worker) {
        const verifiedBundles = [];
        for (const bundleDir of [codexBundleRoot, claudeBundleRoot]) {
          const verified = getVerifiedBundlePass(bundleDir);
          if (verified && verified.manifest && verified.files) {
            verifiedBundles.push({ root: bundleDir, manifest: verified.manifest, keys: [...verified.files.keys()] });
          }
        }
        r9Worker.notifyReady({
          verifiedBundles,
          sourceRoot,
          sourceFiles: filesInCached(sourceRoot),
        });
      }
    }
    const sourceSnapshot = snap.value;

    const warmShardsPromise = (!cold && partitioned)
      ? runWorkerShardsAsync(partitioned.shards, childTestEnv())
      : null;

    const prov = timed(() => checkProvenance({ sourceFilesMap: sourceSnapshot.files }));
    const scan = coldScan || timed(() => runScanSkills());
    const lint = timed(() => runLintSkills());
    const readme = timed(() => checkReadmeSync());
    const orphan = timed(() => runOrphanSkillCheck());

    const regression = collected.error
      ? {
          ok: false,
          ms: Math.round((performance.now() - regressionStart) * 10) / 10,
          files: 0,
          tests: 0,
          passed: 0,
          failed: 0,
          errors: [collected.error],
        }
      : cold
        ? await Promise.all([
            runWorkerShardsAsync(partitioned.shards, childTestEnv()),
            runInProcessTestFiles(partitioned.inProcessFiles),
          ]).then(([shardResults, inProcResult]) =>
            aggregateRegressionResults([...shardResults, inProcResult], collected.testFiles.length, regressionStart)
          )
        : await Promise.all([
            warmShardsPromise,
            r9Worker ? r9Worker.promise : Promise.resolve({ tests: 0, passed: 0, failed: 0, skipped: 0, cancelled: 0, errors: [] }),
          ]).then(([shardResults, inProcResult]) =>
            aggregateRegressionResults([...shardResults, inProcResult], collected.testFiles.length, regressionStart)
          );

    const checks = {
      ioPrewarm: { ok: true, ms: prewarmMs, statFiles: allStatTargetsCount },
      sourceSnapshot: { ok: true, ms: snap.ms, files: Object.keys(sourceSnapshot.files).length },
      codexValidate: {
        ok: codex.value.errors.length === 0,
        ms: codex.ms,
        skills: codex.value.skills,
        errors: codex.value.errors.length,
        warnings: codex.value.warnings.length,
      },
      claudeValidate: {
        ok: claude.value.errors.length === 0,
        ms: claude.ms,
        skills: claude.value.skills,
        agents: claude.value.agents,
        errors: claude.value.errors.length,
        warnings: claude.value.warnings.length,
      },
      provenance: {
        ok: prov.value.errors.length === 0,
        ms: prov.ms,
        skills: prov.value.skills,
        errors: prov.value.errors.length,
      },
      scanSkills: {
        ok: scan.value.findings.length === 0,
        ms: scan.ms,
        findings: scan.value.findings.length,
      },
      lintSkills: {
        ok: lint.value.errors.length === 0,
        ms: lint.ms,
        skills: lint.value.skills,
        errors: lint.value.errors.length,
      },
      readmeSync: {
        ok: readme.value.ok,
        ms: readme.ms,
        errors: readme.value.errors.length,
      },
      orphanSkills: {
        ok: orphan.value.ok,
        ms: orphan.ms,
        skills: orphan.value.skills,
        linked: orphan.value.linked,
        orphans: orphan.value.orphans.length,
        errors: orphan.value.errors.length,
      },
      regressionTests: {
        ok: regression.ok,
        ms: regression.ms,
        files: regression.files,
        tests: regression.tests,
        passed: regression.passed,
        failed: regression.failed,
        errors: regression.errors.length,
      },
    };

    const allErrors = [
      ...codex.value.errors.map(e => `[codex-validate] ${e}`),
      ...claude.value.errors.map(e => `[claude-validate] ${e}`),
      ...prov.value.errors.map(e => `[provenance] ${e}`),
      ...scan.value.findings.map(e => `[scan-skills] ${e}`),
      ...lint.value.errors.map(e => `[lint-skills] ${e}`),
      ...readme.value.errors.map(e => `[readme-sync] ${e}`),
      ...orphan.value.errors.map(e => `[orphan-check] ${e}`),
      ...regression.errors.map(e => `[regression-tests] ${e}`),
    ];

    const totalMs = Math.round((performance.now() - totalStart) * 10) / 10;
    return {
      ok: allErrors.length === 0,
      cached: !isCacheDisabled(),
      totalMs,
      checks,
      errors: allErrors,
    };
  } finally {
    endReadOnlyPass();
    flushHashCache();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node tools/check-all.mjs [--no-cache] [--skip-source]');
    process.exit(0);
  }
  const checkSource = !args.includes('--skip-source');
  try {
    const result = await runAllChecks({ checkSource });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}
