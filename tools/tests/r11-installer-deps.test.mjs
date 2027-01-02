import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { installAgy } from '../../install.mjs';
import { installBundle as installClaudeBundle } from '../claude/install.mjs';
import { exportBundle as exportClaudeBundle, exportBundleAsync as exportClaudeBundleAsync } from '../claude/export.mjs';
import { installBundle as installCodexBundle, setupAgentBrowser as codexSetupAgentBrowser } from '../codex/install.mjs';
import { exportBundle as exportCodexBundle, exportBundleAsync as exportCodexBundleAsync } from '../codex/export.mjs';
import {
  BUNDLED_CHROMIUM_MARKER,
  formatBatchEolIfNeeded,
  hasMatchingLocalPlaywright,
  prewarmImpeccable,
  quoteCmdArg,
  runPlatformCmd,
  setupAgentBrowser,
  setupPlaywrightBrowser,
} from '../lib/installer-deps.mjs';
import { findChrome } from '../../.agents/skills/find-references/find.mjs';

const execFileAsync = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const EDITIONS = [
  {
    name: 'agy',
    dataDir: '.agents',
    policy: 'AGENTS.md',
    manifestName: 'agy-install.json',
    source: 'skills-v2 AGY edition',
    formatVersion: 1,
    runner: (target, execute) => installAgy({ target, resume: true }, execute),
  },
  {
    name: 'claude',
    dataDir: '.claude',
    policy: 'CLAUDE.md',
    manifestName: 'claude-install.json',
    source: 'skills-v2 Claude Code edition',
    formatVersion: 1,
    runner: (target, execute) => installClaudeBundle({ target, resume: true }, path.join(repoRoot, '.claude'), execute),
  },
  {
    name: 'codex',
    dataDir: '.codex',
    policy: 'AGENTS.md',
    manifestName: 'codex-install.json',
    source: 'skills-v2 Codex edition',
    formatVersion: 2,
    runner: (target, execute) => installCodexBundle({ target, resume: true }, path.join(repoRoot, '.codex'), execute),
  },
];

function sha256Lf(content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  return createHash('sha256').update(buf.toString('utf8').replaceAll('\r\n', '\n')).digest('hex');
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

let muteDepth = 0;
let savedConsoleError = null;
function withQuietConsoleError(fn) {
  if (muteDepth === 0) {
    savedConsoleError = console.error;
    console.error = () => {};
  }
  muteDepth++;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      muteDepth--;
      if (muteDepth === 0 && savedConsoleError) {
        console.error = savedConsoleError;
        savedConsoleError = null;
      }
    });
}

function withMutedConsoleError(fn) {
  const orig = console.error;
  const lines = [];
  console.error = (...args) => lines.push(args.join(' '));
  return Promise.resolve()
    .then(fn)
    .then(
      (value) => {
        console.error = orig;
        return { value, stderr: lines.join('\n') };
      },
      (error) => {
        console.error = orig;
        error._capturedStderr = lines.join('\n');
        throw error;
      }
    );
}

function createPendingFixture(ed, { mode = 'harness', withGit = false, existingHook = null, includeImpeccableLauncher = false } = {}) {
  const target = makeTempDir(`r11-${ed.name}-`);
  const d = ed.dataDir;
  const files = {
    [ed.policy]: `# policy (${ed.name}, ${mode})\n`,
    [`${d}/rules/install.md`]: '# install rule\n',
    [`${d}/skills/playwright-skill/run.js`]: '// runner stub\n',
    [`${d}/skills/playwright-skill/package.json`]: JSON.stringify({ name: 'pw-stub', dependencies: { playwright: '1.52.0' } }, null, 2) + '\n',
    [`${d}/skills/playwright-skill/package-lock.json`]: JSON.stringify({
      name: 'pw-stub',
      lockfileVersion: 3,
      packages: { 'node_modules/playwright': { version: '1.52.0' } },
    }, null, 2) + '\n',
    [`${d}/skills/continuous-agent-loop/scripts/harness.mjs`]: '// harness stub\n',
  };
  if (includeImpeccableLauncher) {
    files[`${d}/skills/impeccable/scripts/impeccable`] = '#!/bin/sh\necho impeccable-engine 0.1.55\n';
    files[`${d}/skills/impeccable/scripts/impeccable.cmd`] = '@echo off\r\necho impeccable-engine 0.1.55\r\n';
  }
  const hashes = {};
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(target, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
    hashes[rel] = sha256Lf(content);
  }
  // Pre-seed matching local node_modules/playwright so npm ci is skipped in unit tests.
  const pwDir = path.join(target, d, 'skills/playwright-skill/node_modules/playwright');
  fs.mkdirSync(pwDir, { recursive: true });
  fs.writeFileSync(path.join(pwDir, 'package.json'), JSON.stringify({ name: 'playwright', version: '1.52.0' }), 'utf8');
  fs.writeFileSync(path.join(pwDir, 'cli.js'), '// cli stub\n', 'utf8');

  const manifest = {
    source: ed.source,
    formatVersion: ed.formatVersion,
    hashing: 'sha256-lf-text',
    profile: 'all',
    mode,
    hooksIncluded: true,
    hookSet: mode === 'designer' ? 'impeccable' : 'harness',
    topLevelSkills: 1,
    files: hashes,
    setup: { status: 'pending' },
  };
  fs.mkdirSync(path.join(target, d), { recursive: true });
  fs.writeFileSync(path.join(target, d, ed.manifestName), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  if (withGit) {
    const hooksDir = path.join(target, '.git', 'hooks');
    fs.mkdirSync(hooksDir, { recursive: true });
    if (existingHook !== null) {
      fs.writeFileSync(path.join(hooksDir, 'pre-commit'), existingHook, { encoding: 'utf8', mode: 0o755 });
    }
  }

  return {
    target,
    installRulePath: path.join(target, `${d}/rules/install.md`),
    manifestPath: path.join(target, d, ed.manifestName),
    preCommitPath: path.join(target, '.git', 'hooks', 'pre-commit'),
    backupHookPath: path.join(target, '.git', 'hooks', 'pre-commit.pre-harness'),
    cleanup: () => fs.rmSync(target, { recursive: true, force: true }),
  };
}

function makeExecRecorder({ bundledSequence, installStatus = 0, verifyStatus = 0, engineProbeStatus = 0 }) {
  const calls = [];
  let bundledIdx = 0;
  const exec = (command, args = []) => {
    const joined = `${command} ${args.join(' ')}`;
    calls.push(joined);
    if (joined.includes(BUNDLED_CHROMIUM_MARKER)) {
      const ok = bundledSequence[Math.min(bundledIdx, bundledSequence.length - 1)];
      bundledIdx++;
      return ok
        ? { status: 0, stdout: `${BUNDLED_CHROMIUM_MARKER}\n`, stderr: '', error: null }
        : { status: 2, stdout: '', stderr: 'MISSING_BUNDLED_CHROMIUM:/missing/chrome\n', error: null };
    }
    if (joined.includes('cli.js') && args.includes('install') && args.includes('chromium')) {
      return installStatus === 0
        ? { status: 0, stdout: '', stderr: '', error: null }
        : { status: installStatus, stdout: '', stderr: 'network unavailable\n', error: null };
    }
    if (joined.includes('PLAYWRIGHT_VERIFIED_OK')) {
      return verifyStatus === 0
        ? { status: 0, stdout: 'PLAYWRIGHT_VERIFIED_OK\n', stderr: '', error: null }
        : { status: verifyStatus, stdout: '', stderr: 'no usable browser\n', error: null };
    }
    if (joined.includes('engine-probe')) {
      return engineProbeStatus === 0
        ? { status: 0, stdout: 'impeccable-engine 0.1.55\n', stderr: '', error: null }
        : { status: engineProbeStatus, stdout: '', stderr: 'engine missing\n', error: null };
    }
    if (joined.includes('agent-browser')) {
      return { status: 0, stdout: joined.includes('--version') ? '1.0.0\n' : '{"checks":[]}\n', stderr: '', error: null };
    }
    return { status: 0, stdout: '', stderr: '', error: null };
  };
  return { exec, calls };
}

test('bundled Playwright Chromium enforcement across AGY, Claude, and Codex', async () => {
  await Promise.all(EDITIONS.flatMap((ed) => [
    // a. Missing bundled Chromium even when verifyRunner would succeed -> MUST download Chromium.
    (async () => {
      const fix = createPendingFixture(ed);
      try {
        const rec = makeExecRecorder({ bundledSequence: [false, true], installStatus: 0, verifyStatus: 0 });
        const value = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(value.setup.playwright, 'verified', `${ed.name}: case a`);
        assert.ok(rec.calls.some((c) => c.includes('cli.js') && c.includes('install') && c.includes('chromium')), `${ed.name}: must invoke cli.js install chromium`);
        assert.equal(fs.existsSync(fix.installRulePath), false, `${ed.name}: install.md removed on success`);
      } finally {
        fix.cleanup();
      }
    })(),

    // b. Bundled Chromium already passes -> skips download, verifies runner.
    (async () => {
      const fix = createPendingFixture(ed);
      try {
        const rec = makeExecRecorder({ bundledSequence: [true], verifyStatus: 0 });
        const value = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(value.setup.playwright, 'verified', `${ed.name}: case b`);
        assert.equal(rec.calls.some((c) => c.includes('cli.js') && c.includes('install') && c.includes('chromium')), false, `${ed.name}: must skip download`);
        assert.ok(rec.calls.some((c) => c.includes('PLAYWRIGHT_VERIFIED_OK')), `${ed.name}: must run verifyRunner`);
      } finally {
        fix.cleanup();
      }
    })(),

    // d. Offline download fails + verifyRunner fails -> throws and retains install.md for --resume.
    (async () => {
      const fix = createPendingFixture(ed);
      try {
        const rec = makeExecRecorder({ bundledSequence: [false], installStatus: 1, verifyStatus: 1 });
        await assert.rejects(() => withQuietConsoleError(() => ed.runner(fix.target, rec.exec)), /Chromium setup failed/, `${ed.name}: case d`);
        assert.equal(fs.existsSync(fix.installRulePath), true, `${ed.name}: install.md retained on failure`);
      } finally {
        fix.cleanup();
      }
    })(),
  ]));

  // c. Offline download fails + system-browser fallback passes -> 'system-browser-fallback' + repair cmd on stderr (sequential for isolated stderr capture).
  assert.equal(EDITIONS.length, 3);
  for (const ed of EDITIONS) {
    const fix = createPendingFixture(ed);
    try {
      const rec = makeExecRecorder({ bundledSequence: [false], installStatus: 1, verifyStatus: 0 });
      const { value, stderr } = await withMutedConsoleError(() => ed.runner(fix.target, rec.exec));
      assert.equal(value.setup.playwright, 'system-browser-fallback', `${ed.name}: case c`);
      assert.match(stderr, /install chromium/, `${ed.name}: actionable repair command logged`);
      assert.match(stderr, /system browser fallback/i, `${ed.name}: fallback warning logged`);
    } finally {
      fix.cleanup();
    }
  }
});

test('hasMatchingLocalPlaywright checks cli.js and lockfile version', () => {
  const dir = makeTempDir('r11-pw-match-');
  try {
    const pwDir = path.join(dir, 'node_modules/playwright');
    fs.mkdirSync(pwDir, { recursive: true });
    fs.writeFileSync(path.join(pwDir, 'package.json'), JSON.stringify({ version: '1.52.0' }), 'utf8');
    fs.writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/playwright': { version: '1.52.0' } } }), 'utf8');

    // Missing cli.js -> false.
    assert.equal(hasMatchingLocalPlaywright(dir), false);

    // Exact match + cli.js -> true.
    fs.writeFileSync(path.join(pwDir, 'cli.js'), '// stub\n', 'utf8');
    assert.equal(hasMatchingLocalPlaywright(dir), true);

    // Lockfile version mismatch -> false.
    fs.writeFileSync(path.join(pwDir, 'package.json'), JSON.stringify({ version: '1.51.0' }), 'utf8');
    assert.equal(hasMatchingLocalPlaywright(dir), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('non-sh and sh .git/hooks/pre-commit chaining across AGY, Claude, and Codex', async () => {
  const pythonHook = '#!/usr/bin/env python3\nimport sys\nprint("lint ok")\nsys.exit(0)\n';
  const nodeHook = '#!/usr/bin/env node\nconsole.log("node hook ok");\n';
  const shHook = '#!/bin/sh\necho "existing sh hook"\n';

  await Promise.all(EDITIONS.flatMap((ed) => [
    // a. python3 hook backed up verbatim & safely delegated from #!/bin/sh wrapper.
    (async () => {
      const fix = createPendingFixture(ed, { withGit: true, existingHook: pythonHook });
      try {
        const rec = makeExecRecorder({ bundledSequence: [true] });
        const value = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(value.setup.gitHook, 'chained', `${ed.name}: python3 chained`);
        assert.equal(fs.readFileSync(fix.backupHookPath, 'utf8'), pythonHook, `${ed.name}: python3 backup verbatim`);
        const wrapper = fs.readFileSync(fix.preCommitPath, 'utf8');
        assert.ok(wrapper.startsWith('#!/bin/sh\n'), `${ed.name}: wrapper uses #!/bin/sh`);
        assert.ok(wrapper.includes('"$(dirname "$0")/pre-commit.pre-harness" "$@"'), `${ed.name}: wrapper delegates to backup`);
        assert.ok(wrapper.includes('pre-commit-check'), `${ed.name}: wrapper calls pre-commit-check`);
        assert.equal(wrapper.includes('import sys'), false, `${ed.name}: python body must NOT be wrapped in sh subshell`);
      } finally {
        fix.cleanup();
      }
    })(),

    // b. node hook backed up verbatim & safely delegated.
    (async () => {
      const fix = createPendingFixture(ed, { withGit: true, existingHook: nodeHook });
      try {
        const rec = makeExecRecorder({ bundledSequence: [true] });
        const value = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(value.setup.gitHook, 'chained', `${ed.name}: node chained`);
        assert.equal(fs.readFileSync(fix.backupHookPath, 'utf8'), nodeHook, `${ed.name}: node backup verbatim`);
        const wrapper = fs.readFileSync(fix.preCommitPath, 'utf8');
        assert.ok(wrapper.startsWith('#!/bin/sh\n'));
        assert.ok(wrapper.includes('"$(dirname "$0")/pre-commit.pre-harness" "$@"'));
        assert.equal(wrapper.includes('console.log'), false, `${ed.name}: node body must NOT be wrapped in sh subshell`);
      } finally {
        fix.cleanup();
      }
    })(),

    // c. sh hook chains cleanly and repeat run is idempotent ('active').
    (async () => {
      const fix = createPendingFixture(ed, { withGit: true, existingHook: shHook });
      try {
        const rec = makeExecRecorder({ bundledSequence: [true] });
        const first = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(first.setup.gitHook, 'chained', `${ed.name}: sh chained`);
        assert.equal(fs.existsSync(fix.backupHookPath), false, `${ed.name}: sh hook does not create backup`);
        const chained = fs.readFileSync(fix.preCommitPath, 'utf8');
        assert.ok(chained.startsWith('#!/bin/sh\n'));
        assert.ok(chained.includes('echo "existing sh hook"'));
        assert.ok(chained.includes('pre-commit-check'));

        // Re-seed pending manifest with install.md to verify idempotent second hook pass returns 'active'.
        const manifest = JSON.parse(fs.readFileSync(fix.manifestPath, 'utf8'));
        const installRuleRel = `${ed.dataDir}/rules/install.md`;
        const ruleContent = '# install rule\n';
        fs.mkdirSync(path.dirname(fix.installRulePath), { recursive: true });
        fs.writeFileSync(fix.installRulePath, ruleContent, 'utf8');
        manifest.files[installRuleRel] = sha256Lf(ruleContent);
        manifest.setup = { status: 'pending' };
        fs.writeFileSync(fix.manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

        const second = await withQuietConsoleError(() => ed.runner(fix.target, rec.exec));
        assert.equal(second.setup.gitHook, 'active', `${ed.name}: repeat hook install is active`);
        assert.equal(fs.readFileSync(fix.preCommitPath, 'utf8'), chained, `${ed.name}: hook content unchanged`);
      } finally {
        fix.cleanup();
      }
    })(),
  ]));
});

test('quoteCmdArg and setupAgentBrowser (incl. codex re-export)', async () => {
  assert.equal(codexSetupAgentBrowser, setupAgentBrowser);
  assert.equal(quoteCmdArg('simple-arg'), 'simple-arg');
  assert.equal(quoteCmdArg(''), '""');
  assert.equal(quoteCmdArg('C:\\Program Files\\Node\\node.exe'), '"C:\\Program Files\\Node\\node.exe"');
  assert.equal(quoteCmdArg('a&b|c(d)'), '"a&b|c(d)"');
  assert.equal(quoteCmdArg('say "hi"'), '"say \\"hi\\""');

  const dir = makeTempDir('r11-ab-');
  try {
    // verified
    {
      const exec = (cmd, args = []) => {
        const joined = `${cmd} ${args.join(' ')}`;
        if (joined.includes('--version')) return { status: 0, stdout: '1.0.0\n', stderr: '', error: null };
        return { status: 0, stdout: '{"checks":[]}\n', stderr: '', error: null };
      };
      const { value } = await withMutedConsoleError(() => setupAgentBrowser(exec, dir));
      assert.equal(value, 'verified');
    }

    // cli-only
    {
      const exec = (cmd, args = []) => {
        const joined = `${cmd} ${args.join(' ')}`;
        if (joined.includes('--version')) return { status: 0, stdout: '1.0.0\n', stderr: '', error: null };
        if (joined.includes('doctor')) return { status: 1, stdout: JSON.stringify({ checks: [{ id: 'chrome', status: 'fail', message: 'missing', fix: 'agent-browser install' }] }), stderr: '', error: null };
        return { status: 1, stdout: '', stderr: 'offline\n', error: null };
      };
      const { value, stderr } = await withMutedConsoleError(() => setupAgentBrowser(exec, dir));
      assert.equal(value, 'cli-only');
      assert.match(stderr, /agent-browser install/);
    }

    // unavailable
    {
      const exec = () => ({ status: 1, stdout: '', stderr: 'not found\n', error: null });
      const { value } = await withMutedConsoleError(() => setupAgentBrowser(exec, dir));
      assert.equal(value, 'unavailable');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('prewarmImpeccable and Harness mode isolation', async () => {
  // Direct unit checks across designer verified, designer offline-deferred, harness undefined.
  assert.equal(EDITIONS.length, 3);
  for (const ed of EDITIONS) {
    const fix = createPendingFixture(ed, { mode: 'designer', includeImpeccableLauncher: true });
    try {
      const okRec = makeExecRecorder({ bundledSequence: [true], engineProbeStatus: 0 });
      const resOk = prewarmImpeccable({ execute: okRec.exec, target: fix.target, dataDir: ed.dataDir, mode: 'designer', hooksIncluded: true });
      assert.equal(resOk, 'verified', `${ed.name}: designer exit 0 -> verified`);
      assert.ok(okRec.calls.some((c) => c.includes('engine-probe')));

      const missRec = makeExecRecorder({ bundledSequence: [true], engineProbeStatus: 127 });
      const { value: resMiss, stderr } = await withMutedConsoleError(() =>
        prewarmImpeccable({ execute: missRec.exec, target: fix.target, dataDir: ed.dataDir, mode: 'designer', hooksIncluded: true })
      );
      assert.equal(resMiss, 'offline-deferred', `${ed.name}: designer exit 127 -> offline-deferred`);
      assert.match(stderr, /deferred/i);

      const harnessRec = makeExecRecorder({ bundledSequence: [true], engineProbeStatus: 0 });
      const resHarness = prewarmImpeccable({ execute: harnessRec.exec, target: fix.target, dataDir: ed.dataDir, mode: 'harness', hooksIncluded: true });
      assert.equal(resHarness, undefined, `${ed.name}: harness -> undefined`);
      assert.equal(harnessRec.calls.length, 0, `${ed.name}: harness must not call engine-probe`);
    } finally {
      fix.cleanup();
    }

    // Harness full setup path omits setup.impeccable and manifest setup/files/hookSet have zero impeccable references.
    const hFix = createPendingFixture(ed, { mode: 'harness', includeImpeccableLauncher: false });
    try {
      const rec = makeExecRecorder({ bundledSequence: [true] });
      const { value } = await withMutedConsoleError(() => ed.runner(hFix.target, rec.exec));
      assert.equal('impeccable' in value.setup, false, `${ed.name}: harness setup omits impeccable`);
      assert.equal(rec.calls.some((c) => c.includes('engine-probe')), false, `${ed.name}: harness never probes impeccable`);
      const onDisk = JSON.parse(fs.readFileSync(hFix.manifestPath, 'utf8'));
      assert.equal(JSON.stringify(onDisk.setup).toLowerCase().includes('impeccable'), false, `${ed.name}: harness manifest.setup has zero impeccable refs`);
      assert.equal(String(onDisk.hookSet || '').toLowerCase().includes('impeccable'), false, `${ed.name}: harness manifest.hookSet has zero impeccable refs`);
      assert.equal(Object.keys(onDisk.files || {}).some((k) => k.toLowerCase().includes('impeccable')), false, `${ed.name}: harness manifest.files has zero impeccable refs`);
    } finally {
      hFix.cleanup();
    }
  }
});

const helpChecksPromise = (() => {
  const scripts = [
    'install.mjs',
    'tools/claude/install.mjs',
    'tools/claude/export.mjs',
    'tools/codex/install.mjs',
    'tools/codex/export.mjs',
  ];
  const checks = [];
  for (const rel of scripts) {
    for (const flag of ['--help', '-h']) {
      checks.push(
        execFileAsync(process.execPath, [path.join(repoRoot, rel), flag], { cwd: repoRoot })
          .then(({ stdout, stderr }) => ({ rel, flag, output: `${stdout}\n${stderr}` }))
      );
    }
  }
  return Promise.all(checks);
})();

test('--help and -h exit 0 with all flags documented across all 5 CLIs', async () => {
  const requiredFlags = [
    '--target',
    '--profile',
    '--mode',
    '--photos',
    '--with-firecrawl',
    '--no-hooks',
    '--include-hooks',
    '--dry-run',
    '--resume',
    '--help',
  ];
  const results = await helpChecksPromise;
  assert.equal(results.length, 10);
  assert.equal(requiredFlags.length, 10);
  for (const { rel, flag, output } of results) {
    for (const req of requiredFlags) {
      assert.ok(output.includes(req), `${rel} ${flag} missing ${req}`);
    }
  }
});

test('findChrome honors PLAYWRIGHT_BROWSERS_PATH with numeric descending revision order', () => {
  const dir = makeTempDir('r11-chrome-');
  try {
    const pwRoot = path.join(dir, 'pw-browsers');
    const winLow = path.join(pwRoot, 'chromium-999', 'chrome-win64', 'chrome.exe');
    const winHigh = path.join(pwRoot, 'chromium-1234', 'chrome-win64', 'chrome.exe');
    const linuxHigh = path.join(pwRoot, 'chromium-1300', 'chrome-linux64', 'chrome');
    const headlessLow = path.join(pwRoot, 'chromium_headless_shell-99', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
    const headlessHigh = path.join(pwRoot, 'chromium_headless_shell-1000', 'chrome-headless-shell-linux64', 'chrome-headless-shell');

    for (const f of [winLow, winHigh]) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, 'stub', 'utf8');
    }
    const env = { PLAYWRIGHT_BROWSERS_PATH: pwRoot };
    assert.equal(
      findChrome(env, dir, { includeSystem: false }),
      winHigh,
      'numeric sort selects chromium-1234 over chromium-999 unconditionally'
    );

    fs.mkdirSync(path.dirname(linuxHigh), { recursive: true });
    fs.writeFileSync(linuxHigh, 'stub', 'utf8');
    assert.equal(
      findChrome(env, dir, { includeSystem: false }),
      linuxHigh,
      'selects chromium-1300 linux64 binary unconditionally'
    );

    fs.rmSync(path.join(pwRoot, 'chromium-999'), { recursive: true, force: true });
    fs.rmSync(path.join(pwRoot, 'chromium-1234'), { recursive: true, force: true });
    fs.rmSync(path.join(pwRoot, 'chromium-1300'), { recursive: true, force: true });

    for (const f of [headlessLow, headlessHigh]) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, 'stub', 'utf8');
    }
    assert.equal(
      findChrome(env, dir, { includeSystem: false }),
      headlessHigh,
      'numeric sort selects chromium_headless_shell-1000 over -99 unconditionally'
    );

    // Explicit CHROME_PATH still takes precedence when includeSystem is false.
    const explicitChrome = path.join(dir, 'custom-chrome');
    fs.writeFileSync(explicitChrome, 'stub', 'utf8');
    assert.equal(
      findChrome({ ...env, CHROME_PATH: explicitChrome }, dir, { includeSystem: false }),
      explicitChrome,
      'CHROME_PATH takes precedence over Playwright cache'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('hasStdoutMarker rejects non-zero exit status even when marker appears on stdout', async () => {
  const ed = EDITIONS[0];
  const fix = createPendingFixture(ed);
  try {
    const skillDirectory = path.join(fix.target, ed.dataDir, 'skills/playwright-skill');
    const runnerPath = `${ed.dataDir}/skills/playwright-skill/run.js`;
    const verificationMarker = 'PLAYWRIGHT_VERIFIED_OK';
    const verificationScript = `console.log('${verificationMarker}')`;

    // a. Bundled check returning status: 1 WITH BUNDLED_CHROMIUM_MARKER on stdout MUST NOT be accepted -> triggers download!
    {
      const calls = [];
      let bundledIdx = 0;
      const exec = (cmd, args = []) => {
        const joined = `${cmd} ${args.join(' ')}`;
        calls.push(joined);
        if (joined.includes(BUNDLED_CHROMIUM_MARKER)) {
          bundledIdx++;
          return bundledIdx === 1
            ? { status: 1, stdout: `${BUNDLED_CHROMIUM_MARKER}\n`, stderr: 'crash during browser.close()\n', error: null }
            : { status: 0, stdout: `${BUNDLED_CHROMIUM_MARKER}\n`, stderr: '', error: null };
        }
        if (joined.includes('cli.js') && args.includes('install') && args.includes('chromium')) {
          return { status: 0, stdout: '', stderr: '', error: null };
        }
        if (joined.includes(verificationMarker)) {
          return { status: 0, stdout: `${verificationMarker}\n`, stderr: '', error: null };
        }
        return { status: 0, stdout: '', stderr: '', error: null };
      };
      const result = await withQuietConsoleError(() =>
        setupPlaywrightBrowser({
          execute: exec,
          target: fix.target,
          skillDirectory,
          runnerPath,
          verificationScript,
          verificationMarker,
        })
      );
      assert.equal(result, 'verified');
      assert.ok(
        calls.some((c) => c.includes('cli.js') && c.includes('install') && c.includes('chromium')),
        'non-zero bundled precheck with marker on stdout must trigger Chromium download'
      );
    }

    // b. Runner returning status: 1 WITH PLAYWRIGHT_VERIFIED_OK on stdout MUST be rejected (throws, never verified/fallback)!
    {
      const exec = (cmd, args = []) => {
        const joined = `${cmd} ${args.join(' ')}`;
        if (joined.includes(BUNDLED_CHROMIUM_MARKER)) {
          return { status: 0, stdout: `${BUNDLED_CHROMIUM_MARKER}\n`, stderr: '', error: null };
        }
        if (joined.includes(verificationMarker)) {
          return { status: 1, stdout: `${verificationMarker}\n`, stderr: 'crash during close\n', error: null };
        }
        return { status: 0, stdout: '', stderr: '', error: null };
      };
      await assert.rejects(
        () => withQuietConsoleError(() =>
          setupPlaywrightBrowser({
            execute: exec,
            target: fix.target,
            skillDirectory,
            runnerPath,
            verificationScript,
            verificationMarker,
          })
        ),
        /did not return its success marker/,
        'non-zero runner exit with marker on stdout must be rejected'
      );
    }

    // c. Fallback runner returning status: 1 WITH PLAYWRIGHT_VERIFIED_OK after failed download MUST NOT return system-browser-fallback!
    {
      const exec = (cmd, args = []) => {
        const joined = `${cmd} ${args.join(' ')}`;
        if (joined.includes(BUNDLED_CHROMIUM_MARKER)) {
          return { status: 2, stdout: '', stderr: 'MISSING\n', error: null };
        }
        if (joined.includes('cli.js') && args.includes('install') && args.includes('chromium')) {
          return { status: 1, stdout: '', stderr: 'offline\n', error: null };
        }
        if (joined.includes(verificationMarker)) {
          return { status: 1, stdout: `${verificationMarker}\n`, stderr: 'crash during close\n', error: null };
        }
        return { status: 0, stdout: '', stderr: '', error: null };
      };
      await assert.rejects(
        () => withQuietConsoleError(() =>
          setupPlaywrightBrowser({
            execute: exec,
            target: fix.target,
            skillDirectory,
            runnerPath,
            verificationScript,
            verificationMarker,
          })
        ),
        /Chromium setup failed/,
        'non-zero fallback runner exit with marker on stdout must not report system-browser-fallback'
      );
    }
  } finally {
    fix.cleanup();
  }
});

test('impeccable.cmd uses deterministic CRLF in bundles and exported/installed Designer targets', async () => {
  const assertCrlf = (filePath, label) => {
    const content = fs.readFileSync(filePath, 'utf8');
    const crlf = (content.match(/\r\n/g) || []).length;
    const bareLf = (content.match(/(?<!\r)\n/g) || []).length;
    assert.ok(crlf > 0, `${label}: impeccable.cmd has CRLF line endings`);
    assert.equal(bareLf, 0, `${label}: impeccable.cmd has zero bare LF`);
  };

  // Unit check formatBatchEolIfNeeded helper directly.
  const mixed = Buffer.from('@echo off\r\necho one\necho two\n', 'utf8');
  assert.equal(formatBatchEolIfNeeded('scripts/test.cmd', mixed).toString('utf8'), '@echo off\r\necho one\r\necho two\r\n');
  assert.equal(formatBatchEolIfNeeded('scripts/test.BAT', 'a\nb\n').toString('utf8'), 'a\r\nb\r\n');
  assert.equal(formatBatchEolIfNeeded('scripts/test.sh', mixed), mixed);

  // Source repo bundles.
  const bundleDirs = ['.agents', '.claude', '.codex'];
  assert.equal(bundleDirs.length, 3);
  for (const dir of bundleDirs) {
    assertCrlf(path.join(repoRoot, dir, 'skills/impeccable/scripts/impeccable.cmd'), `bundle:${dir}`);
  }

  // Fast synthetic bundle check for sync exportBundle and async data===null branch across Claude & Codex (<50ms).
  // Intentionally seeds bare LF in impeccable.cmd to prove write-time CRLF conversion preserves sha256-lf-text manifest hash.
  const makeMiniBundle = (edition, policyName) => {
    const root = makeTempDir(`r11-mini-${edition}-`);
    const cmdRel = 'skills/impeccable/scripts/impeccable.cmd';
    const cmdLf = '@echo off\necho impeccable-engine\n';
    const files = {
      [policyName]: `# policy (${edition})\n`,
      'skills/impeccable/SKILL.md': '---\nname: impeccable\ndescription: stub\n---\n',
      [cmdRel]: cmdLf,
      'modes.json': JSON.stringify({
        skills: { shared: ['impeccable'], harnessOnly: [], designerOnly: [] },
        rules: { shared: [], harnessOnly: [], designerOnly: [] },
        agents: { shared: [], harnessOnly: [], designerOnly: [] },
        commands: { shared: [], harnessOnly: [], designerOnly: [] },
        resources: { shared: [], harnessOnly: [], designerOnly: [] },
      }),
      'profiles.json': JSON.stringify({ all: ['impeccable'], minimal: ['impeccable'] }),
      'project.gitignore': `# stub\n`,
      ...(edition === 'codex' ? { 'AGENTS.designer.md': '# policy\n', 'swarm.designer.md': '# swarm\n' } : {}),
    };
    const manifestFiles = {};
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
      manifestFiles[rel] = { outputHash: sha256Lf(content) };
    }
    const manifest = {
      formatVersion: edition === 'codex' ? 2 : 1,
      hashing: 'sha256-lf-text',
      generatedBy: `tools/${edition}/build.mjs`,
      summary: {
        topLevelSkills: 1,
        discoverableSkills: 1,
        generatedFiles: Object.keys(manifestFiles).length,
      },
      files: manifestFiles,
    };
    fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    return { root, cmdRel, cmdLfHash: sha256Lf(cmdLf), manifest };
  };

  const targets = [];
  const makeTarget = (label) => {
    const dir = makeTempDir(`r11-eol-${label}-`);
    targets.push(dir);
    return dir;
  };
  try {
    // 1. Synthetic sync + async(data===null) tests for Claude and Codex
    const miniCases = [
      ['claude', 'CLAUDE.md', exportClaudeBundle, exportClaudeBundleAsync, 'claude-install.json'],
      ['codex', 'AGENTS.md', exportCodexBundle, exportCodexBundleAsync, 'codex-install.json'],
    ];
    assert.equal(miniCases.length, 2);
    for (const [edition, policyName, syncFn, asyncFn, manifestName] of miniCases) {
      const mini = makeMiniBundle(edition, policyName);
      targets.push(mini.root);
      const syncOut = makeTarget(`${edition}-mini-sync`);
      syncFn({ target: syncOut, mode: 'designer', includeHooks: false }, mini.root);
      assertCrlf(path.join(syncOut, `.${edition}`, mini.cmdRel), `mini-sync:${edition}`);
      const syncManifest = JSON.parse(fs.readFileSync(path.join(syncOut, `.${edition}`, manifestName), 'utf8'));
      assert.equal(syncManifest.files[`.${edition}/${mini.cmdRel}`], mini.cmdLfHash, `mini-sync:${edition} keeps LF hash`);

      const asyncNullOut = makeTarget(`${edition}-mini-async-null`);
      const nullFiles = new Map([
        [policyName, null],
        ...(edition === 'codex' ? [['AGENTS.designer.md', null]] : []),
        ['skills/impeccable/SKILL.md', null],
        [mini.cmdRel, null],
      ]);
      await asyncFn(
        { target: asyncNullOut, mode: 'designer', includeHooks: false, _preverifiedBundle: { manifest: mini.manifest, files: nullFiles } },
        mini.root
      );
      assertCrlf(path.join(asyncNullOut, `.${edition}`, mini.cmdRel), `mini-async-null:${edition}`);
      const asyncManifest = JSON.parse(fs.readFileSync(path.join(asyncNullOut, `.${edition}`, manifestName), 'utf8'));
      assert.equal(asyncManifest.files[`.${edition}/${mini.cmdRel}`], mini.cmdLfHash, `mini-async-null:${edition} keeps LF hash`);
    }

    // 2. Real AGY Designer install under SKILLS_NO_CACHE=1 (photos: 'none' avoids copying 537 .webp / 66 MB
    //    so check-all.mjs stays well under verify-modes' 60s budget; full real Claude/Codex/AGY Designer targets
    //    are asserted for CRLF inside verify-modes.mjs Gate 3 with zero extra copies).
    const agyUncached = makeTarget('agy-nocache');
    await execFileAsync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { installAgy } from ${JSON.stringify(new URL('../../install.mjs', import.meta.url).href)};
         const exec = (cmd, args = []) => {
           const joined = cmd + ' ' + args.join(' ');
           if (joined.includes('PLAYWRIGHT_BUNDLED_CHROMIUM_OK')) return { status: 0, stdout: 'PLAYWRIGHT_BUNDLED_CHROMIUM_OK\\n', stderr: '', error: null };
           if (joined.includes('PLAYWRIGHT_VERIFIED_OK')) return { status: 0, stdout: 'PLAYWRIGHT_VERIFIED_OK\\n', stderr: '', error: null };
           if (joined.includes('agent-browser')) return { status: 0, stdout: joined.includes('--version') ? '1.0.0\\n' : '{"checks":[]}\\n', stderr: '', error: null };
           return { status: 0, stdout: '', stderr: '', error: null };
         };
         await installAgy({ target: ${JSON.stringify(agyUncached)}, mode: 'designer', photos: 'none', includeHooks: false }, exec);`,
      ],
      { cwd: repoRoot, env: { ...process.env, SKILLS_NO_CACHE: '1' } }
    );
    assertCrlf(path.join(agyUncached, '.agents/skills/impeccable/scripts/impeccable.cmd'), 'install:agy-nocache');
  } finally {
    await Promise.all(targets.map((dir) => fs.promises.rm(dir, { recursive: true, force: true })));
  }
});

test('runPlatformCmd and prewarmImpeccable handle paths and arguments with spaces via real spawnSync', () => {
  const dir = makeTempDir('r11 space dir ');
  try {
    const isWin = process.platform === 'win32';
    const scriptName = isWin ? 'echo arg.cmd' : 'echo arg.sh';
    const scriptPath = path.join(dir, scriptName);
    if (isWin) {
      fs.writeFileSync(scriptPath, '@echo off\r\necho %~1\r\n', 'utf8');
    } else {
      fs.writeFileSync(scriptPath, '#!/bin/sh\nprintf \'%s\\n\' "$1"\n', { encoding: 'utf8', mode: 0o755 });
    }

    // Verify mocked invocation shape on win32 uses outer-quoted cmdLine + windowsVerbatimArguments.
    if (isWin) {
      let seen = null;
      runPlatformCmd((cmd, args, opts) => {
        seen = { cmd, args, opts };
        return { status: 0, stdout: '', stderr: '', error: null };
      }, scriptPath, ['arg with space'], { encoding: 'utf8' });
      assert.ok(seen, 'execute was called');
      assert.equal(seen.args[0], '/d');
      assert.equal(seen.args[1], '/s');
      assert.equal(seen.args[2], '/c');
      assert.equal(seen.args[3], `"${quoteCmdArg(scriptPath)} ${quoteCmdArg('arg with space')}"`);
      assert.equal(seen.opts.windowsVerbatimArguments, true);
      assert.equal(seen.opts.windowsHide, true);
    }

    // Real spawnSync through runPlatformCmd with spaces in both script path and argument.
    const realRes = runPlatformCmd(spawnSync, scriptPath, ['arg with space'], { encoding: 'utf8' });
    assert.ifError(realRes.error);
    assert.equal(realRes.status, 0, `expected status 0, got ${realRes.status}: ${realRes.stderr}`);
    assert.equal(realRes.stdout.replace(/\r?\n$/, ''), 'arg with space');

    // Real spawnSync through prewarmImpeccable inside a target directory with spaces.
    const launcherName = isWin ? 'impeccable.cmd' : 'impeccable';
    const launcherPath = path.join(dir, '.agents/skills/impeccable/scripts', launcherName);
    fs.mkdirSync(path.dirname(launcherPath), { recursive: true });
    if (isWin) {
      fs.writeFileSync(launcherPath, '@echo off\r\nif "%~1"=="engine-probe" exit /b 0\r\nexit /b 1\r\n', 'utf8');
    } else {
      fs.writeFileSync(launcherPath, '#!/bin/sh\n[ "$1" = "engine-probe" ] && exit 0\nexit 1\n', { encoding: 'utf8', mode: 0o755 });
    }

    if (isWin) {
      let seenPrewarm = null;
      const mockedStatus = prewarmImpeccable({
        execute: (cmd, args, opts) => {
          seenPrewarm = { cmd, args, opts };
          return { status: 0, stdout: '', stderr: '', error: null };
        },
        target: dir,
        dataDir: '.agents',
        mode: 'designer',
        hooksIncluded: true,
      });
      assert.equal(mockedStatus, 'verified');
      assert.equal(seenPrewarm.args[3], `"${quoteCmdArg(launcherPath)} engine-probe"`);
      assert.equal(seenPrewarm.opts.windowsVerbatimArguments, true);
    }

    const prewarmRes = prewarmImpeccable({
      execute: spawnSync,
      target: dir,
      dataDir: '.agents',
      mode: 'designer',
      hooksIncluded: true,
    });
    assert.equal(prewarmRes, 'verified');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
