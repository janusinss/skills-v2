#!/usr/bin/env node

const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const skillDir = __dirname;

function getCandidatePaths() {
  const candidates = [
    path.join(skillDir, 'node_modules'),
    path.join(process.cwd(), 'node_modules'),
  ];

  // Windows global npm
  if (process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'npm', 'node_modules'));
  }
  // Linux / macOS global npm
  candidates.push('/usr/local/lib/node_modules', '/usr/lib/node_modules');

  // Optional shared node_modules directory
  if (process.env.PW_SHARED_NODE_MODULES) {
    candidates.push(path.resolve(process.env.PW_SHARED_NODE_MODULES));
  }

  // User home directory (.agents, .claude)
  const home = os.homedir();
  candidates.push(
    path.join(home, '.agents', 'skills', 'playwright-skill', 'node_modules'),
    path.join(home, '.claude', 'skills', 'playwright-skill', 'node_modules')
  );

  return [...new Set(candidates.filter(Boolean))];
}

let activeNodeModules = path.join(skillDir, 'node_modules');

function ensurePlaywright() {
  const candidatePaths = getCandidatePaths();

  for (const candidate of candidatePaths) {
    try {
      if (fs.existsSync(candidate)) {
        require.resolve('playwright', { paths: [candidate] });
        activeNodeModules = candidate;
        return;
      }
    } catch {
      // try next candidate
    }
  }

  // Dependencies are never installed implicitly; setup is an explicit step.
  console.error(`Playwright is not installed. Run \`npm ci\` in ${skillDir}, then \`npx playwright install chromium\` (or install a system Chrome/Edge).`);
  process.exit(1);
}

function getCombinedNodePath() {
  const nodePathList = [
    activeNodeModules,
    path.join(skillDir, 'node_modules'),
    path.join(process.cwd(), 'node_modules'),
    process.env.NODE_PATH,
  ].filter(Boolean);
  return [...new Set(nodePathList)].join(path.delimiter);
}

function configureInProcessModulePaths() {
  process.env.NODE_PATH = getCombinedNodePath();
  process.env.PW_SKILL_DIR = skillDir;
  Module._initPaths();
}

function saveScript(file) {
  const directory = process.env.PW_SCRIPT_DIR;
  if (!directory || !file) return;

  const targetDir = path.resolve(directory);
  fs.mkdirSync(targetDir, { recursive: true });
  const name = path.basename(file);
  let target = path.join(targetDir, name);
  if (fs.existsSync(target)) {
    const extension = path.extname(name);
    const stem = path.basename(name, extension);
    target = path.join(targetDir, `${stem}-${Date.now()}${extension}`);
  }
  fs.copyFileSync(file, target);
  console.log(`Script saved to: ${target}`);
}

function runScriptFile(args, extraEnv = {}) {
  const combinedNodePath = getCombinedNodePath();

  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env: { ...process.env, NODE_PATH: combinedNodePath, PW_SKILL_DIR: skillDir, ...extraEnv },
    stdio: 'inherit',
  });
  const handlers = new Map();
  child.on('exit', (code, signal) => {
    if (!signal) process.exit(code ?? 1);
    for (const [name, handler] of handlers) process.off(name, handler);
    process.kill(process.pid, signal);
  });
  child.on('error', error => {
    console.error(`Failed to start Node.js: ${error.message}`);
    process.exit(1);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    const handler = () => {
      child.kill(signal);
      setTimeout(() => child.kill('SIGKILL'), 2000).unref();
    };
    handlers.set(signal, handler);
    process.on(signal, handler);
  }
}

async function flushAndExit(code) {
  for (const stream of [process.stdout, process.stderr]) {
    await new Promise(resolve => stream.write('', resolve));
  }
  process.exit(code ?? 0);
}

async function runInlineInProcess(source) {
  configureInProcessModulePaths();
  const playwright = require('playwright');
  const { chromium, firefox, webkit, devices } = playwright;
  if (!chromium._origLaunch) chromium._origLaunch = chromium.launch.bind(chromium);
  const helpers = require(path.resolve(__dirname, 'lib', 'helpers.js'));
  chromium.launch = (opts = {}) => helpers.launchBrowser('chromium', { headless: opts.headless ?? true, ...opts });

  let exitCode = 0;
  try {
    const fn = new AsyncFunction('playwright', 'chromium', 'firefox', 'webkit', 'devices', 'helpers', 'require', source);
    await fn(playwright, chromium, firefox, webkit, devices, helpers, require);
    if (typeof process.exitCode === 'number' && process.exitCode !== 0) {
      exitCode = process.exitCode;
    }
  } catch (error) {
    console.error(error && error.stack ? error.stack : String(error));
    exitCode = 1;
  }
  await flushAndExit(exitCode);
}

async function runInline(source, useWarm) {
  if (!useWarm) {
    await runInlineInProcess(source);
    return;
  }
  const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
  try {
    const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
    const res = await daemon.rpcCall(state, 'eval', { source }, { cwd: process.cwd(), timeoutMs: 120000 });
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    if (!res.ok && res.error) process.stderr.write(`${res.error}\n`);
    await flushAndExit(res.ok ? (res.exitCode ?? 0) : (res.exitCode ?? 1));
  } catch (err) {
    // Graceful fallback to in-process if daemon unavailable
    if (process.env.PW_DEBUG_DAEMON) {
      console.error(`Daemon fallback: ${err.message}`);
    }
    await runInlineInProcess(source);
  }
}

async function readStdinUtf8() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '');
}

function readOptionValue(argv, index, flag) {
  const next = argv[index + 1];
  if (!next || next.startsWith('-')) {
    console.error(`Missing value for ${flag}`);
    process.exit(1);
  }
  return next;
}

function readEqualsValue(arg, flag) {
  const value = arg.slice(arg.indexOf('=') + 1);
  if (!value) {
    console.error(`Missing value for ${flag}`);
    process.exit(1);
  }
  return value;
}

function parseAuditOptions(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--audit') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        options.url = next;
        i++;
      }
    } else if (arg.startsWith('--audit=')) {
      options.url = arg.slice('--audit='.length);
    } else if (arg === '--screenshots' || arg === '--screenshot-dir') {
      options.screenshotDir = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--screenshots=') || arg.startsWith('--screenshot-dir=')) {
      options.screenshotDir = readEqualsValue(arg, arg.slice(0, arg.indexOf('=')));
    } else if (arg === '--no-screenshots') {
      options.noScreenshots = true;
    } else if (arg === '--viewports') {
      options.viewports = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--viewports=')) {
      options.viewports = readEqualsValue(arg, '--viewports');
    } else if (arg === '--format') {
      options.format = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--format=')) {
      options.format = readEqualsValue(arg, '--format');
    } else if (arg === '--wait-until') {
      options.waitUntil = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--wait-until=')) {
      options.waitUntil = readEqualsValue(arg, '--wait-until');
    } else if (arg === '--full-load') {
      options.waitUntil = 'load';
      options.fullLoad = true;
    } else if (arg === '--fast') {
      options.waitUntil = options.waitUntil || 'domcontentloaded';
      options.animationsDisabled = true;
    } else if (arg === '--block-third-party') {
      options.blockThirdParty = true;
    } else if (arg === '--block-media') {
      options.blockMedia = true;
    } else if (arg === '--animations-disabled') {
      options.animationsDisabled = true;
    } else if (arg === '--session') {
      options.session = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--session=')) {
      options.session = readEqualsValue(arg, '--session');
    } else if (arg === '--cdp') {
      options.cdp = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--cdp=')) {
      options.cdp = readEqualsValue(arg, '--cdp');
    } else if (arg === '--storage-state') {
      options.storageState = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--storage-state=')) {
      options.storageState = readEqualsValue(arg, '--storage-state');
    } else if (arg === '--touch-targets') {
      options.checkTouchTargets = true;
    } else if (arg === '--a11y') {
      options.a11y = true;
    } else if (arg === '--a11y-cli') {
      options.a11y = true;
      options.a11yCli = true;
    } else if (arg === '--no-network-errors') {
      options.ignoreNetworkErrors = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--no-daemon') {
      options.noDaemon = true;
    } else if (arg === '--warm') {
      options.warm = true;
    } else if (!arg.startsWith('-') && !options.url) {
      options.url = arg;
    } else {
      console.error(`Unknown option for --audit: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

function parseBatchOptions(argv) {
  const options = {};
  let rawSpec = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--batch') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        rawSpec = next;
        i++;
      }
    } else if (arg.startsWith('--batch=')) {
      rawSpec = arg.slice('--batch='.length);
    } else if (arg === '--url') {
      options.url = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--url=')) {
      options.url = readEqualsValue(arg, '--url');
    } else if (arg === '--session') {
      options.session = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--session=')) {
      options.session = readEqualsValue(arg, '--session');
    } else if (arg === '--cdp') {
      options.cdp = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--cdp=')) {
      options.cdp = readEqualsValue(arg, '--cdp');
    } else if (arg === '--storage-state') {
      options.storageState = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--storage-state=')) {
      options.storageState = readEqualsValue(arg, '--storage-state');
    } else if (arg === '--block-third-party') {
      options.blockThirdParty = true;
    } else if (arg === '--block-media') {
      options.blockMedia = true;
    } else if (arg === '--animations-disabled') {
      options.animationsDisabled = true;
    } else if (arg === '--no-daemon') {
      options.noDaemon = true;
    } else if (arg === '--warm') {
      options.warm = true;
    } else if (!arg.startsWith('-') && !rawSpec) {
      rawSpec = arg;
    } else {
      console.error(`Unknown option for --batch: ${arg}`);
      process.exit(1);
    }
  }
  return { rawSpec, options };
}

function parseAxOptions(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--ax') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        options.url = next;
        i++;
      }
    } else if (arg.startsWith('--ax=')) {
      options.url = arg.slice('--ax='.length);
    } else if (arg === '--all') {
      options.all = true;
    } else if (arg === '--interactive-only') {
      options.interactiveOnly = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--session') {
      options.session = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--session=')) {
      options.session = readEqualsValue(arg, '--session');
    } else if (arg === '--cdp') {
      options.cdp = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--cdp=')) {
      options.cdp = readEqualsValue(arg, '--cdp');
    } else if (arg === '--storage-state') {
      options.storageState = readOptionValue(argv, i, arg);
      i++;
    } else if (arg.startsWith('--storage-state=')) {
      options.storageState = readEqualsValue(arg, '--storage-state');
    } else if (arg === '--no-daemon') {
      options.noDaemon = true;
    } else if (arg === '--warm') {
      options.warm = true;
    } else if (!arg.startsWith('-') && !options.url) {
      options.url = arg;
    } else {
      console.error(`Unknown option for --ax: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

function printUsage() {
  console.error('Usage: node run.js <script.js> [args...]');
  console.error('   or: node run.js --daemon <start|stop|status|cdp>');
  console.error('   or: node run.js --detect-url');
  console.error('   or: node run.js --audit [url] [--viewports 3|5|W,...] [--screenshots <dir>|--no-screenshots] [--format png-fast|jpeg|png] [--wait-until domcontentloaded|load|networkidle] [--block-third-party] [--block-media] [--animations-disabled] [--touch-targets] [--a11y] [--session <id>] [--cdp <url>] [--storage-state <file>] [--no-network-errors] [--json] [--no-daemon]');
  console.error('   or: node run.js --batch <json|@file> [--url <url>] [--no-daemon]');
  console.error('   or: node run.js --ax [url] [--all] [--json] [--session <id>] [--cdp <url>] [--no-daemon]');
  console.error('   or: node run.js -e "<code>" [--no-daemon]');
  console.error('   or: node run.js --stdin [--no-daemon]');
  console.error('   or: node run.js -b <base64> | --base64 <base64>');
}

async function main() {
  const rawArgs = process.argv.slice(2);
  let leadingNoDaemon = process.env.PW_NO_DAEMON === '1';
  let leadingWarm = false;
  let startIdx = 0;

  while (startIdx < rawArgs.length) {
    if (rawArgs[startIdx] === '--no-daemon') {
      leadingNoDaemon = true;
      startIdx++;
    } else if (rawArgs[startIdx] === '--warm') {
      leadingWarm = true;
      startIdx++;
    } else {
      break;
    }
  }

  const args = rawArgs.slice(startIdx);
  const defaultUseWarm = !leadingNoDaemon || leadingWarm;

  // 1. --daemon start|stop|status|cdp
  if (args[0] === '--daemon' || (args[0] && args[0].startsWith('--daemon='))) {
    const sub = args[0].startsWith('--daemon=') ? args[0].slice('--daemon='.length) : args[1];
    const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
    if (sub === 'start') {
      ensurePlaywright();
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      console.log(JSON.stringify({
        status: 'running',
        pid: state.pid,
        port: state.port,
        cdpUrl: state.cdpUrl,
        wsEndpoint: state.wsEndpoint,
      }));
      await flushAndExit(0);
    } else if (sub === 'stop') {
      const res = await daemon.stopDaemon({ skillDir });
      console.log(JSON.stringify({ status: 'stopped', ...res }));
      await flushAndExit(0);
    } else if (sub === 'status') {
      const res = await daemon.getDaemonStatus({ skillDir });
      console.log(JSON.stringify(res));
      await flushAndExit(0);
    } else if (sub === 'cdp') {
      ensurePlaywright();
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      console.log(state.cdpUrl);
      await flushAndExit(0);
    } else {
      console.error('Usage: node run.js --daemon <start|stop|status|cdp>');
      process.exit(1);
    }
    return;
  }

  // 2. --detect-url
  if (args[0] === '--detect-url') {
    if (leadingWarm && !leadingNoDaemon) {
      ensurePlaywright();
      const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      const res = await daemon.rpcCall(state, 'detect-url', {}, { cwd: process.cwd(), timeoutMs: 10000 });
      const url = res.ok && res.result ? res.result.url : null;
      if (!url) {
        console.error('No target URL or active dev server found.');
        await flushAndExit(1);
      }
      console.log(url);
      await flushAndExit(0);
      return;
    }
    const helpers = require(path.resolve(__dirname, 'lib', 'helpers.js'));
    const url = await helpers.resolveTargetUrl();
    if (!url) {
      console.error('No target URL or active dev server found.');
      await flushAndExit(1);
    }
    console.log(url);
    await flushAndExit(0);
    return;
  }

  // 3. -e / --eval
  if (args[0] === '-e' || args[0] === '--eval') {
    const source = args.slice(1).join(' ');
    if (!source) {
      console.error('Usage: node run.js -e "const b = await chromium.launch(); const p = await b.newPage(); await p.goto(\'https://example.com\'); console.log(await p.title()); await b.close();"');
      process.exit(1);
    }
    ensurePlaywright();
    await runInline(source, defaultUseWarm);
    return;
  }

  // 4. --stdin
  if (args[0] === '--stdin') {
    const useWarm = defaultUseWarm && !args.includes('--no-daemon');
    ensurePlaywright();
    const source = await readStdinUtf8();
    if (!source.trim()) {
      console.error('No inline script provided on stdin.');
      process.exit(1);
    }
    await runInline(source, useWarm);
    return;
  }

  // 5. -b / --base64
  if (args[0] === '-b' || args[0] === '--base64' || (args[0] && args[0].startsWith('--base64='))) {
    const raw = args[0].startsWith('--base64=') ? args[0].slice('--base64='.length) : args[1];
    if (!raw) {
      console.error('Usage: node run.js -b <base64> | --base64 <base64>');
      process.exit(1);
    }
    const source = Buffer.from(raw, 'base64').toString('utf8').replace(/^\uFEFF/, '');
    if (!source.trim()) {
      console.error('Decoded base64 script is empty.');
      process.exit(1);
    }
    const useWarm = defaultUseWarm && !args.includes('--no-daemon');
    ensurePlaywright();
    await runInline(source, useWarm);
    return;
  }

  // 6. --audit
  if (args.some(arg => arg === '--audit' || arg.startsWith('--audit='))) {
    const auditOptions = parseAuditOptions(args);
    const useWarm = (!leadingNoDaemon && !auditOptions.noDaemon) || leadingWarm || Boolean(auditOptions.warm);
    ensurePlaywright();

    if (useWarm) {
      const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      const res = await daemon.rpcCall(state, 'audit', auditOptions, { cwd: process.cwd(), timeoutMs: 120000 });
      if (auditOptions.json) {
        console.log(JSON.stringify(res.result ?? { passed: false, error: res.error }, null, 2));
      } else {
        if (res.stdout) process.stdout.write(res.stdout);
        if (res.stderr) process.stderr.write(res.stderr);
        if (!res.ok && res.error) process.stderr.write(`${res.error}\n`);
      }
      await flushAndExit(res.ok ? (res.exitCode ?? 0) : (res.exitCode ?? 1));
      return;
    }

    configureInProcessModulePaths();
    const helpers = require(path.resolve(__dirname, 'lib', 'helpers.js'));
    const result = await helpers.auditLayout(auditOptions, { noExitCode: true });
    if (auditOptions.json) {
      console.log(JSON.stringify(result, null, 2));
    }
    await flushAndExit(result.passed ? 0 : 1);
    return;
  }

  // 7. --batch
  if (args.some(arg => arg === '--batch' || arg.startsWith('--batch='))) {
    const { rawSpec, options } = parseBatchOptions(args);
    const useWarm = (!leadingNoDaemon && !options.noDaemon) || leadingWarm || Boolean(options.warm);
    let jsonText = rawSpec;

    if (!jsonText && !process.stdin.isTTY) {
      jsonText = await readStdinUtf8();
    } else if (jsonText && jsonText.startsWith('@')) {
      const filePath = path.resolve(jsonText.slice(1));
      if (!fs.existsSync(filePath)) {
        console.error(`Batch file not found: ${filePath}`);
        process.exit(1);
      }
      jsonText = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    }

    if (!jsonText || !jsonText.trim()) {
      console.error('Usage: node run.js --batch <json|@file> (or pipe JSON on stdin)');
      process.exit(1);
    }

    let steps;
    try {
      steps = JSON.parse(jsonText);
    } catch (err) {
      console.error(`Invalid JSON for --batch: ${err.message}`);
      process.exit(1);
    }

    ensurePlaywright();

    if (useWarm) {
      const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      const res = await daemon.rpcCall(state, 'batch', { steps, options }, { cwd: process.cwd(), timeoutMs: 120000 });
      if (!res.ok) {
        console.error(res.error || 'Batch execution failed');
        await flushAndExit(1);
      }
      console.log(JSON.stringify(res.result, null, 2));
      await flushAndExit(res.result && res.result.passed ? 0 : 1);
      return;
    }

    configureInProcessModulePaths();
    const helpers = require(path.resolve(__dirname, 'lib', 'helpers.js'));
    const result = await helpers.executeBatch(steps, options);
    console.log(JSON.stringify(result, null, 2));
    await flushAndExit(result.passed ? 0 : 1);
    return;
  }

  // 8. --ax
  if (args.some(arg => arg === '--ax' || arg.startsWith('--ax='))) {
    const axOptions = parseAxOptions(args);
    const useWarm = (!leadingNoDaemon && !axOptions.noDaemon) || leadingWarm || Boolean(axOptions.warm);
    ensurePlaywright();

    let report;
    if (useWarm) {
      const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      const res = await daemon.rpcCall(state, 'ax', { url: axOptions.url, options: axOptions }, { cwd: process.cwd(), timeoutMs: 60000 });
      if (!res.ok) {
        console.error(res.error || 'AX inspection failed');
        await flushAndExit(1);
      }
      report = res.result;
    } else {
      configureInProcessModulePaths();
      const helpers = require(path.resolve(__dirname, 'lib', 'helpers.js'));
      report = await helpers.inspectAXTree(axOptions.url, axOptions);
    }

    if (axOptions.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`URL: ${report.url}\nTitle: ${report.title}\nInteractive refs: ${report.count}\n${report.tree}`);
    }
    await flushAndExit(0);
    return;
  }

  // 9. <script.js>
  if (args[0]) {
    const file = path.resolve(args[0]);
    if (!fs.existsSync(file)) {
      console.error(`Script not found: ${file}`);
      process.exit(1);
    }
    ensurePlaywright();
    saveScript(file);

    const extraEnv = {};
    const daemon = require(path.resolve(__dirname, 'lib', 'daemon.js'));
    if (leadingWarm && !leadingNoDaemon) {
      const state = await daemon.ensureDaemon({ skillDir, nodePath: getCombinedNodePath() });
      extraEnv.PW_CDP_URL = state.cdpUrl;
      extraEnv.PW_DAEMON_PORT = String(state.port);
    } else if (!leadingNoDaemon) {
      const state = daemon.readDaemonState(skillDir);
      if (state && state.cdpUrl && daemon.isProcessAlive(state.pid)) {
        extraEnv.PW_CDP_URL = state.cdpUrl;
        extraEnv.PW_DAEMON_PORT = String(state.port);
      }
    }

    runScriptFile([file, ...args.slice(1)], extraEnv);
    return;
  }

  if (!process.stdin.isTTY) {
    console.error('Bare stdin execution is not supported. Pass --stdin, -b <base64>, -e "<code>", --batch, or a script file.');
    process.exit(1);
  }

  printUsage();
  process.exit(1);
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
