import fs from 'node:fs';
import path from 'node:path';

export const BUNDLED_CHROMIUM_MARKER = 'PLAYWRIGHT_BUNDLED_CHROMIUM_OK';

export function formatBatchEolIfNeeded(relative, data) {
  if (!/\.(?:cmd|bat)$/i.test(relative)) return data;
  const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data);
  return Buffer.from(text.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'), 'utf8');
}

const BUNDLED_CHROMIUM_PROBE_SCRIPT = [
  "const fs = require('node:fs');",
  "const { chromium } = require('./node_modules/playwright');",
  '(async () => {',
  '  const exe = chromium.executablePath();',
  '  if (!exe || !fs.existsSync(exe)) {',
  "    console.error('MISSING_BUNDLED_CHROMIUM:' + (exe || 'unknown'));",
  '    process.exit(2);',
  '  }',
  '  const browser = await chromium.launch({ headless: true });',
  '  try {',
  '    const page = await browser.newPage();',
  "    await page.setContent('<title>Playwright setup</title>');",
  "    if ((await page.title()) !== 'Playwright setup') throw new Error('Bundled Chromium title verification failed');",
  `    console.log('${BUNDLED_CHROMIUM_MARKER}');`,
  '  } finally {',
  '    await browser.close();',
  '  }',
  '})().catch((error) => {',
  '  console.error(error && error.stack ? error.stack : String(error));',
  '  process.exit(1);',
  '});'
].join(' ');

export function quoteCmdArg(arg) {
  const str = String(arg);
  if (str.length === 0) return '""';
  if (!/[\s"&|<>^%()!]/.test(str)) return str;
  const escaped = str
    .replace(/(\\*)"/g, '$1$1\\"')
    .replace(/(\\+)$/, '$1$1');
  return `"${escaped}"`;
}

export function runPlatformCmd(execute, command, args = [], options = {}) {
  if (process.platform === 'win32') {
    const cmdLine = [quoteCmdArg(command), ...args.map(quoteCmdArg)].join(' ');
    return execute(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${cmdLine}"`], {
      windowsHide: true,
      windowsVerbatimArguments: true,
      ...options
    });
  }
  return execute(command, args, { windowsHide: true, ...options });
}

export function runStep(execute, command, args, options, label, { usePlatformCmd = false } = {}) {
  const { forwardStdoutToStderr, ...spawnOptions } = options || {};
  const result = usePlatformCmd
    ? runPlatformCmd(execute, command, args, spawnOptions)
    : execute(command, args, { windowsHide: true, ...spawnOptions });
  if (forwardStdoutToStderr && result?.stdout) {
    process.stderr.write(result.stdout);
  }
  if (!result || result.error || result.status !== 0) {
    throw new Error(`${label} failed: ${result?.error?.message || result?.stderr?.trim() || result?.signal || `exit ${result?.status ?? 'unknown'}`}`);
  }
  return result;
}

export function hasMatchingLocalPlaywright(skillDirectory) {
  const pkgPath = path.join(skillDirectory, 'node_modules/playwright/package.json');
  const cliPath = path.join(skillDirectory, 'node_modules/playwright/cli.js');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(cliPath)) return false;

  let installedVersion;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8').replace(/^\uFEFF/, ''));
    if (typeof pkg?.version !== 'string' || !pkg.version.trim()) return false;
    installedVersion = pkg.version;
  } catch {
    return false;
  }

  const lockPath = path.join(skillDirectory, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    try {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8').replace(/^\uFEFF/, ''));
      const lockedVersion = lock?.packages?.['node_modules/playwright']?.version
        || lock?.dependencies?.playwright?.version;
      if (typeof lockedVersion !== 'string' || !lockedVersion || installedVersion !== lockedVersion) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export function checkBundledChromium(execute, skillDirectory) {
  return execute(process.execPath, ['-e', BUNDLED_CHROMIUM_PROBE_SCRIPT], {
    cwd: skillDirectory,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
}

function verifyRunner(execute, target, runnerPath, verificationScript) {
  return execute(process.execPath, [path.join(target, runnerPath), '-e', verificationScript], {
    cwd: target,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
}

function hasStdoutMarker(result, marker) {
  return Boolean(!result?.error && result?.status === 0 && result?.stdout && result.stdout.split(/\r?\n/).includes(marker));
}

export function setupPlaywrightBrowser({
  execute,
  target,
  skillDirectory,
  runnerPath,
  verificationScript,
  verificationMarker,
  stdioMode = 'stderr'
}) {
  const stepOptions = stdioMode === 'pipe-forward'
    ? { cwd: skillDirectory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], forwardStdoutToStderr: true }
    : { cwd: skillDirectory, stdio: ['ignore', process.stderr, process.stderr] };

  if (!hasMatchingLocalPlaywright(skillDirectory)) {
    console.error('Installing local Playwright dependencies from the included lockfile...');
    runStep(
      execute,
      'npm',
      ['ci', '--no-audit', '--no-fund', '--prefer-offline'],
      stepOptions,
      'Playwright dependency setup',
      { usePlatformCmd: true }
    );
  } else {
    console.error('Local Playwright dependencies already present. Skipping npm ci.');
  }

  console.error('Checking for bundled Playwright Chromium installation...');
  const bundledPrecheck = checkBundledChromium(execute, skillDirectory);
  if (hasStdoutMarker(bundledPrecheck, BUNDLED_CHROMIUM_MARKER)) {
    console.error('Playwright bundled Chromium detected. Skipping Chromium download.');
    const runnerCheck = verifyRunner(execute, target, runnerPath, verificationScript);
    if (!hasStdoutMarker(runnerCheck, verificationMarker)) {
      throw new Error(`Playwright verification did not return its success marker: ${runnerCheck?.stderr?.trim() || runnerCheck?.stdout?.trim() || 'unknown failure'}`);
    }
    return 'verified';
  }

  if (process.env.DEBUG && bundledPrecheck?.stderr) {
    console.error(`Bundled Chromium precheck diagnostic: ${bundledPrecheck.stderr.trim()}`);
  }
  console.error('Playwright bundled Chromium not found. Installing bundled Chromium...');
  const cliPath = path.join(skillDirectory, 'node_modules/playwright/cli.js');
  let downloadError = null;
  try {
    runStep(execute, process.execPath, [cliPath, 'install', 'chromium'], stepOptions, 'Chromium setup');
  } catch (err) {
    downloadError = err;
    console.error(`Chromium download warning: ${err.message}`);
  }

  if (!downloadError) {
    console.error('Verifying bundled Playwright Chromium installation...');
    const bundledRecheck = checkBundledChromium(execute, skillDirectory);
    if (hasStdoutMarker(bundledRecheck, BUNDLED_CHROMIUM_MARKER)) {
      console.error('Verifying the installed Playwright runner...');
      const runnerResult = verifyRunner(execute, target, runnerPath, verificationScript);
      if (!hasStdoutMarker(runnerResult, verificationMarker)) {
        throw new Error(`Playwright verification did not return its success marker: ${runnerResult?.stderr?.trim() || runnerResult?.stdout?.trim() || 'unknown failure'}`);
      }
      return 'verified';
    }
    if (process.env.DEBUG && bundledRecheck?.stderr) {
      console.error(`Bundled Chromium recheck diagnostic: ${bundledRecheck.stderr.trim()}`);
    }
  }

  console.error('Verifying the installed Playwright runner (checking system browser fallback)...');
  const fallbackResult = verifyRunner(execute, target, runnerPath, verificationScript);
  if (hasStdoutMarker(fallbackResult, verificationMarker)) {
    const fixCmd = `node ${quoteCmdArg(cliPath)} install chromium`;
    console.error('WARNING: Playwright bundled Chromium could not be installed or launched; system browser fallback is active.');
    console.error(`Action: run ${fixCmd} to install bundled Chromium.`);
    if (process.platform === 'linux') {
      console.error(`Linux OS deps hint: run ${quoteCmdArg(process.execPath)} ${quoteCmdArg(cliPath)} install-deps chromium if shared libraries are missing.`);
    }
    return 'system-browser-fallback';
  }

  throw downloadError || new Error(`Playwright verification did not return its success marker: ${fallbackResult?.stderr?.trim() || fallbackResult?.stdout?.trim() || 'unknown failure'}`);
}

function formatAgentBrowserFallback(recheck, installRes) {
  const details = [];
  if (installRes?.error?.message) details.push(`install error: ${installRes.error.message}`);
  else if (typeof installRes?.status === 'number' && installRes.status !== 0) details.push(`agent-browser install exited ${installRes.status}`);

  const rawOut = recheck?.stdout?.trim();
  if (rawOut) {
    try {
      const parsed = JSON.parse(rawOut);
      const failing = Array.isArray(parsed?.checks)
        ? parsed.checks.filter(check => check && (check.status === 'fail' || check.status === 'warn'))
        : [];
      for (const check of failing) {
        const fix = check.fix ? ` (fix: ${check.fix})` : '';
        details.push(`${check.id || check.category || 'check'}: ${check.message}${fix}`);
      }
    } catch {
      details.push(rawOut);
    }
  }
  const errText = recheck?.stderr?.trim();
  if (errText) details.push(errText);
  if (details.length === 0) details.push(`exit ${recheck?.status ?? installRes?.status ?? 1}`);
  return details.join('; ');
}

export function setupAgentBrowser(execute, target) {
  try {
    const checkOpts = { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
    let version = runPlatformCmd(execute, 'agent-browser', ['--version'], checkOpts);
    if (!version || version.error || version.status !== 0) {
      console.error('agent-browser CLI not found. Installing globally via npm...');
      const npmInstall = runPlatformCmd(execute, 'npm', ['install', '-g', 'agent-browser', '--no-audit', '--no-fund'], { cwd: target, stdio: ['ignore', 2, 2] });
      if (!npmInstall || npmInstall.error || npmInstall.status !== 0) {
        console.error(`agent-browser global install warning: ${npmInstall?.error?.message || npmInstall?.stderr?.trim() || `exit ${npmInstall?.status ?? 1}`}`);
        return 'unavailable';
      }
      version = runPlatformCmd(execute, 'agent-browser', ['--version'], checkOpts);
      if (!version || version.error || version.status !== 0) {
        console.error('agent-browser CLI still unavailable after npm install -g agent-browser.');
        return 'unavailable';
      }
    }

    const precheck = runPlatformCmd(execute, 'agent-browser', ['doctor', '--offline', '--quick', '--json'], checkOpts);
    if (precheck && !precheck.error && precheck.status === 0) {
      console.error('Working agent-browser CLI and browser detected. Skipping agent-browser install.');
      return 'verified';
    }

    console.error('Installing browser runtime for agent-browser...');
    const installRes = runPlatformCmd(execute, 'agent-browser', ['install'], { cwd: target, stdio: ['ignore', 2, 2] });
    const recheck = runPlatformCmd(execute, 'agent-browser', ['doctor', '--offline', '--quick', '--json'], checkOpts);
    if (recheck && !recheck.error && recheck.status === 0) {
      return 'verified';
    }
    const reason = formatAgentBrowserFallback(recheck, installRes);
    console.error(`agent-browser browser check warning (continuing in cli-only mode): ${reason}`);
    const linuxHint = process.platform === 'linux' ? ' (or `agent-browser install --with-deps` on Linux)' : '';
    console.error(`Action: run \`agent-browser install\`${linuxHint} then \`agent-browser doctor --offline --quick\` to repair the browser runtime.`);
    return 'cli-only';
  } catch (error) {
    console.error(`agent-browser setup warning: ${error.message}`);
    return 'unavailable';
  }
}

export function installHarnessGitPreCommitHook({
  execute,
  target,
  manifest,
  harnessRunner,
  normalizeMode,
  assertNoSymlinkAncestors,
  runStep: stepRunner = runStep
}) {
  if (manifest.hooksIncluded === false) return 'disabled';
  const mode = normalizeMode(manifest.mode || 'harness');
  if (mode === 'designer') return 'skipped (designer mode)';
  const gitDir = path.join(target, '.git');
  if (!fs.existsSync(gitDir)) return 'skipped (no .git directory)';
  const harnessPath = path.join(target, harnessRunner);
  if (!fs.existsSync(harnessPath)) return 'skipped (continuous-agent-loop missing)';
  const preCommitPath = path.join(gitDir, 'hooks', 'pre-commit');
  assertNoSymlinkAncestors(preCommitPath);
  if (fs.existsSync(preCommitPath)) {
    const existingBuf = fs.readFileSync(preCommitPath);
    const existing = existingBuf.toString('utf8');
    if (existing.includes('pre-commit-check')) return 'active';
    if (!existing.includes('# Installed by Self-Improving Agent Harness')) {
      const normalized = existing.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
      const shebangMatch = /^(#![^\n]*)\n?/.exec(normalized);
      const isNonSh = Boolean(
        shebangMatch && !/^#!\s*(\/usr\/bin\/env\s+(sh|bash)|\/bin\/(sh|bash)|\/usr\/bin\/(sh|bash))\b/.test(shebangMatch[1])
      );
      if (isNonSh) {
        const backupPath = path.join(gitDir, 'hooks', 'pre-commit.pre-harness');
        assertNoSymlinkAncestors(backupPath);
        if (fs.lstatSync(backupPath, { throwIfNoEntry: false })?.isSymbolicLink()) {
          throw new Error(`Refusing a symlink destination: ${backupPath}`);
        }
        fs.writeFileSync(backupPath, existingBuf, { mode: 0o755 });
        const wrapper = [
          '#!/bin/sh',
          '"$(dirname "$0")/pre-commit.pre-harness" "$@" || exit $?',
          '',
          '# Installed by Self-Improving Agent Harness (harness.mjs install-git-hook)',
          'HARNESS_ROOT=$(cd "$(dirname "$0")/../.." 2>/dev/null && pwd || pwd)',
          `node "$HARNESS_ROOT/${harnessRunner}" pre-commit-check`,
          ''
        ].join('\n');
        fs.writeFileSync(preCommitPath, wrapper, { encoding: 'utf8', mode: 0o755 });
        return 'chained';
      }
      const shebang = shebangMatch ? shebangMatch[1] : '#!/bin/sh';
      const existingBody = (shebangMatch ? normalized.slice(shebangMatch[0].length) : normalized).trimEnd();
      const prefix = existingBody.trim() ? `${shebang}\n(\n${existingBody}\n) || exit $?\n\n` : `${shebang}\n\n`;
      const chained = `${prefix}# Installed by Self-Improving Agent Harness (harness.mjs install-git-hook)\nHARNESS_ROOT=$(cd "$(dirname "$0")/../.." 2>/dev/null && pwd || pwd)\nnode "$HARNESS_ROOT/${harnessRunner}" pre-commit-check\n`;
      fs.writeFileSync(preCommitPath, chained, { encoding: 'utf8', mode: 0o755 });
      return 'chained';
    }
  }
  stepRunner(
    execute,
    process.execPath,
    [harnessPath, 'install-git-hook', '--cwd', target],
    { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    'Harness git pre-commit hook setup'
  );
  return 'installed';
}

export function prewarmImpeccable({ execute, target, dataDir, mode, hooksIncluded }) {
  if (mode !== 'designer' || hooksIncluded === false) return undefined;
  const launcherName = process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable';
  const launcherPath = path.join(target, dataDir, 'skills/impeccable/scripts', launcherName);
  if (!fs.existsSync(launcherPath)) return undefined;
  try {
    const opts = { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true };
    const result = process.platform === 'win32'
      ? runPlatformCmd(execute, launcherPath, ['engine-probe'], opts)
      : execute('sh', [launcherPath, 'engine-probe'], opts);
    if (result && !result.error && result.status === 0) {
      return 'verified';
    }
    const reason = result?.error?.message || result?.stderr?.trim() || result?.signal || `exit ${result?.status ?? 'unknown'}`;
    console.error(`Impeccable engine prewarm warning (deferred until first use): ${reason}`);
    return 'offline-deferred';
  } catch (error) {
    console.error(`Impeccable engine prewarm warning (deferred until first use): ${error.message}`);
    return 'offline-deferred';
  }
}
