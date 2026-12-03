#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const util = require('node:util');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const DEFAULT_IDLE_MS = 120000;
const POOL_MAX_SIZE = 5;

function getStateFilePath(skillDir) {
  const resolved = path.resolve(skillDir || path.resolve(__dirname, '..'));
  const hash = crypto.createHash('sha1').update(resolved).digest('hex').slice(0, 12);
  return path.join(os.tmpdir(), `pw-skill-daemon-${hash}.json`);
}

function readDaemonState(skillDir) {
  const file = getStateFilePath(skillDir);
  try {
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.port !== 'number' || typeof parsed.token !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDaemonStateAtomic(skillDir, state) {
  const file = getStateFilePath(skillDir);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
  return file;
}

function removeDaemonStateIfOwned(skillDir, ownerPid) {
  const file = getStateFilePath(skillDir);
  try {
    if (!fs.existsSync(file)) return;
    if (ownerPid !== undefined) {
      const current = readDaemonState(skillDir);
      if (current && current.pid && current.pid !== ownerPid) return;
    }
    fs.unlinkSync(file);
  } catch {
    // Ignore cleanup errors
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function tokenMatches(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getEphemeralPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close(err => (err ? reject(err) : resolve(port)));
    });
  });
}

function fetchJsonVersion(port, retries = 15) {
  return new Promise(resolve => {
    let attempt = 0;
    const tryOnce = () => {
      attempt++;
      const req = http.get(
        { hostname: '127.0.0.1', port, path: '/json/version', timeout: 300 },
        res => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', chunk => {
            body += chunk;
          });
          res.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              if (parsed && parsed.webSocketDebuggerUrl) {
                resolve(parsed);
                return;
              }
            } catch {
              // retry
            }
            if (attempt < retries) setTimeout(tryOnce, 20);
            else resolve(null);
          });
        }
      );
      req.on('error', () => {
        if (attempt < retries) setTimeout(tryOnce, 20);
        else resolve(null);
      });
      req.on('timeout', () => {
        req.destroy();
        if (attempt < retries) setTimeout(tryOnce, 20);
        else resolve(null);
      });
    };
    tryOnce();
  });
}

// --- 5-Slot Reusable Context/Page/CDP Pool ---

class PagePool {
  constructor(browser, helpers, maxSize = POOL_MAX_SIZE) {
    this.browser = browser;
    this.helpers = helpers;
    this.maxSize = maxSize;
    this.slots = [];
    this.waiters = [];
    this.nextId = 1;
    this.closed = false;
    this.warming = false;
  }

  async createSlot(ephemeral = false, extraContextOpts = {}) {
    const context = await this.helpers.createContext(this.browser, extraContextOpts);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page).catch(() => null);
    const slot = {
      id: this.nextId++,
      context,
      page,
      cdp,
      busy: false,
      ephemeral,
      resetPromise: null,
      disposed: false,
    };
    return slot;
  }

  startBackgroundWarm(targetCount = this.maxSize) {
    if (this.warming || this.closed) return;
    this.warming = true;
    const fillNext = async () => {
      try {
        while (!this.closed && this.slots.length < targetCount && this.browser.isConnected()) {
          const slot = await this.createSlot(false);
          if (this.closed) {
            await this.disposeSlot(slot);
            return;
          }
          this.slots.push(slot);
          this.drainWaiters();
          await new Promise(r => setImmediate(r));
        }
      } catch {
        // Browser may have closed mid-warm
      } finally {
        this.warming = false;
      }
    };
    setImmediate(fillNext);
  }

  drainWaiters() {
    while (this.waiters.length > 0) {
      const idle = this.slots.find(s => !s.busy && !s.disposed);
      if (!idle) break;
      idle.busy = true;
      const waiter = this.waiters.shift();
      waiter.resolve(idle);
    }
  }

  async acquire(options = {}) {
    if (this.closed) throw new Error('Page pool is closed');
    const hasCustomContext = Boolean(
      options.storageState ||
      (options.contextOptions && Object.keys(options.contextOptions).length > 0)
    );
    if (hasCustomContext) {
      const contextOpts = {
        ...(options.storageState ? { storageState: options.storageState } : {}),
        ...(options.contextOptions || {}),
      };
      const slot = await this.createSlot(true, contextOpts);
      slot.busy = true;
      return slot;
    }

    let slot = this.slots.find(s => !s.busy && !s.disposed);
    if (slot) {
      slot.busy = true;
    } else if (this.slots.length < this.maxSize) {
      slot = await this.createSlot(false);
      slot.busy = true;
      this.slots.push(slot);
    } else {
      slot = await new Promise((resolve, reject) => {
        this.waiters.push({ resolve, reject });
      });
    }

    if (slot.resetPromise) {
      await slot.resetPromise.catch(() => {});
      slot.resetPromise = null;
    }

    if (slot.disposed || slot.page.isClosed()) {
      const idx = this.slots.indexOf(slot);
      if (idx !== -1) this.slots.splice(idx, 1);
      await this.disposeSlot(slot);
      const fresh = await this.createSlot(false);
      fresh.busy = true;
      this.slots.push(fresh);
      return fresh;
    }

    if (!slot.cdp) {
      slot.cdp = await slot.context.newCDPSession(slot.page).catch(() => null);
    }
    return slot;
  }

  release(slot) {
    if (!slot) return;
    if (slot.ephemeral) {
      slot.busy = false;
      this.disposeSlot(slot).catch(() => {});
      return;
    }
    if (this.closed) {
      this.disposeSlot(slot).catch(() => {});
      return;
    }

    const doReset = async () => {
      try {
        if (slot.page.isClosed()) {
          slot.disposed = true;
          return;
        }
        slot.page.removeAllListeners();
        if (slot.cdp) {
          await slot.cdp.send('Network.setBlockedURLs', { urls: [] }).catch(() => {});
        }
        await slot.context.clearCookies().catch(() => {});
        if (slot.page.url() !== 'about:blank') {
          await slot.page.goto('about:blank', { waitUntil: 'commit', timeout: 5000 }).catch(() => {
            slot.disposed = true;
          });
        }
      } catch {
        slot.disposed = true;
      }
    };

    slot.resetPromise = doReset();
    slot.busy = false;
    this.drainWaiters();
  }

  async disposeSlot(slot) {
    if (!slot) return;
    slot.disposed = true;
    if (slot.cdp) {
      await slot.cdp.detach().catch(() => {});
      slot.cdp = null;
    }
    if (slot.context) {
      await slot.context.close().catch(() => {});
      slot.context = null;
    }
  }

  stats() {
    return {
      maxSize: this.maxSize,
      poolSize: this.slots.length,
      busySlots: this.slots.filter(s => s.busy).length,
      waiters: this.waiters.length,
    };
  }

  async close() {
    this.closed = true;
    for (const waiter of this.waiters.splice(0)) {
      waiter.reject(new Error('Daemon shutting down'));
    }
    const all = this.slots.splice(0);
    await Promise.all(all.map(s => this.disposeSlot(s)));
  }
}

// --- Captured Logger & Scoped Eval ---

function createCapturedLogger() {
  const stdout = [];
  const stderr = [];
  const fmt = (...args) => util.format(...args);
  const logger = {
    log: (...args) => stdout.push(fmt(...args)),
    info: (...args) => stdout.push(fmt(...args)),
    debug: (...args) => stdout.push(fmt(...args)),
    warn: (...args) => stderr.push(fmt(...args)),
    error: (...args) => stderr.push(fmt(...args)),
  };
  return {
    logger,
    getStdout: () => (stdout.length ? stdout.join('\n') + '\n' : ''),
    getStderr: () => (stderr.length ? stderr.join('\n') + '\n' : ''),
  };
}

function createWarmBrowserProxy(browser, helpers) {
  const createdContexts = new Set();
  const proxy = {
    async newContext(opts = {}) {
      const ctx = await helpers.createContext(browser, opts);
      createdContexts.add(ctx);
      return ctx;
    },
    async newPage(opts = {}) {
      const ctx = await helpers.createContext(browser, opts);
      createdContexts.add(ctx);
      return ctx.newPage();
    },
    async close() {
      const list = [...createdContexts];
      createdContexts.clear();
      await Promise.all(list.map(c => c.close().catch(() => {})));
    },
    contexts() {
      return [...createdContexts];
    },
    isConnected() {
      return browser.isConnected();
    },
    version() {
      return browser.version();
    },
    browserType() {
      return browser.browserType();
    },
    newBrowserCDPSession() {
      return browser.newBrowserCDPSession();
    },
  };
  return { proxy, cleanup: () => proxy.close() };
}

function isWarmCompatibleLaunch(opts = {}) {
  if (opts.headless === false) return false;
  if (opts.channel || opts.executablePath || opts.slowMo) return false;
  if (Array.isArray(opts.args) && opts.args.length > 0) return false;
  return true;
}

async function runDaemonEval(source, cwd, { browser, pool, helpers, playwright }) {
  const captured = createCapturedLogger();
  const scopedHelpers = {
    ...helpers,
    resolveTargetUrl: (opts = {}) => helpers.resolveTargetUrl({ cwd, ...opts }),
    auditLayout: (opts = {}) => helpers.auditLayout({ cwd, ...opts }, { pool, browser, cwd, logger: captured.logger, noExitCode: true }),
    executeBatch: (steps, opts = {}) => helpers.executeBatch(steps, { cwd, ...opts }, { pool, browser, cwd }),
    inspectAXTree: (url, opts = {}) => helpers.inspectAXTree(url, { cwd, ...opts }, { pool, browser, cwd }),
    agentBrowser: (args, opts = {}) => helpers.agentBrowser(args, { cwd, ...opts }),
    takeScreenshot: (page, name, opts = {}) => {
      const outDir = opts.directory ? path.resolve(cwd, opts.directory) : opts.directory;
      const customPath = opts.path ? path.resolve(cwd, opts.path) : opts.path;
      return helpers.takeScreenshot(page, name, { ...opts, ...(outDir ? { directory: outDir } : {}), ...(customPath ? { path: customPath } : {}) });
    },
  };

  const cleanups = [];
  const wrappedChromium = Object.create(playwright.chromium);
  wrappedChromium.launch = async (opts = {}) => {
    if (isWarmCompatibleLaunch(opts)) {
      const { proxy, cleanup } = createWarmBrowserProxy(browser, scopedHelpers);
      cleanups.push(cleanup);
      return proxy;
    }
    return scopedHelpers.launchBrowser('chromium', { headless: opts.headless ?? true, ...opts });
  };

  const scopedProcess = Object.create(process);
  let exitCode = 0;
  Object.defineProperty(scopedProcess, 'exitCode', {
    get: () => exitCode,
    set: v => { exitCode = Number(v) || 0; },
    enumerable: true,
    configurable: true,
  });
  scopedProcess.cwd = () => cwd;

  try {
    const fn = new AsyncFunction(
      'playwright',
      'chromium',
      'firefox',
      'webkit',
      'devices',
      'helpers',
      'console',
      'require',
      'process',
      source
    );
    await fn(
      playwright,
      wrappedChromium,
      playwright.firefox,
      playwright.webkit,
      playwright.devices,
      scopedHelpers,
      captured.logger,
      require,
      scopedProcess
    );
  } catch (err) {
    captured.logger.error(err && err.stack ? err.stack : String(err));
    exitCode = 1;
  } finally {
    await Promise.all(cleanups.map(fn => fn().catch(() => {})));
  }

  return {
    stdout: captured.getStdout(),
    stderr: captured.getStderr(),
    exitCode,
  };
}

// --- Daemon Server ---

async function startDaemonServer(skillDir) {
  if (process.env.NODE_PATH) {
    Module._initPaths();
  }
  const resolvedSkillDir = path.resolve(skillDir || process.env.PW_SKILL_DIR || path.resolve(__dirname, '..'));
  const helpers = require(path.resolve(__dirname, 'helpers.js'));
  const playwright = require('playwright');

  const idleMs = Math.max(5000, Number(process.env.PW_DAEMON_IDLE_MS) || DEFAULT_IDLE_MS);
  const token = crypto.randomBytes(16).toString('hex');
  const startedAt = Date.now();

  let browser = null;
  let debugPort = Number(process.env.PW_DEBUG_PORT) || 0;
  let versionInfo = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const candidatePort = debugPort > 0 && attempt === 0 ? debugPort : await getEphemeralPort();
    try {
      browser = await helpers.launchBrowser('chromium', {
        headless: true,
        args: [
          `--remote-debugging-port=${candidatePort}`,
          '--disable-dev-shm-usage',
          '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding',
          '--disable-backgrounding-occluded-windows',
        ],
      });
      debugPort = candidatePort;
      versionInfo = await fetchJsonVersion(debugPort, 15);
      if (versionInfo) break;
    } catch (err) {
      if (attempt === 1) throw err;
    }
  }

  if (!browser) {
    throw new Error('Failed to launch headless Chromium for warm daemon.');
  }

  const cdpUrl = `http://127.0.0.1:${debugPort}`;
  const wsEndpoint = versionInfo?.webSocketDebuggerUrl || null;
  const pool = new PagePool(browser, helpers, POOL_MAX_SIZE);

  let shuttingDown = false;
  let activeRequests = 0;
  let idleTimer = null;
  let server = null;

  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (idleTimer) clearTimeout(idleTimer);
    removeDaemonStateIfOwned(resolvedSkillDir, process.pid);
    if (server) {
      await new Promise(resolve => server.close(() => resolve()));
    }
    await pool.close().catch(() => {});
    if (browser) {
      await browser.close().catch(() => {});
    }
    process.exit(0);
  };

  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    if (shuttingDown) return;
    idleTimer = setTimeout(() => {
      if (activeRequests === 0) {
        shutdown().catch(() => process.exit(0));
      } else {
        resetIdleTimer();
      }
    }, idleMs);
    idleTimer.unref();
  };

  browser.on('disconnected', () => {
    shutdown().catch(() => process.exit(0));
  });

  async function handleRpc(req) {
    const method = req.method;
    const params = req.params || {};
    const cwd = req.cwd ? path.resolve(req.cwd) : process.cwd();

    if (method === 'ping') {
      return {
        result: {
          pong: true,
          pid: process.pid,
          startedAt,
          uptimeMs: Date.now() - startedAt,
          cdpUrl,
          wsEndpoint,
          ...pool.stats(),
        },
      };
    }

    if (method === 'status') {
      return {
        result: {
          running: true,
          pid: process.pid,
          port: server.address().port,
          startedAt,
          uptimeMs: Date.now() - startedAt,
          idleMs,
          cdpUrl,
          wsEndpoint,
          browserConnected: browser.isConnected(),
          activeRequests,
          ...pool.stats(),
        },
      };
    }

    if (method === 'cdp') {
      return { result: { cdpUrl, wsEndpoint } };
    }

    if (method === 'stop') {
      setTimeout(() => shutdown().catch(() => process.exit(0)), 25);
      return { result: { stopped: true, pid: process.pid } };
    }

    if (method === 'detect-url') {
      const url = await helpers.resolveTargetUrl({ ...params, cwd });
      return { result: { url } };
    }

    if (method === 'audit') {
      const captured = createCapturedLogger();
      const report = await helpers.auditLayout(
        { ...params, cwd },
        { pool, browser, cwd, logger: captured.logger, noExitCode: true }
      );
      return {
        result: report,
        stdout: captured.getStdout(),
        stderr: captured.getStderr(),
        exitCode: report.passed ? 0 : 1,
      };
    }

    if (method === 'batch') {
      const report = await helpers.executeBatch(
        params.steps,
        { ...(params.options || {}), cwd },
        { pool, browser, cwd }
      );
      return {
        result: report,
        exitCode: report.passed ? 0 : 1,
      };
    }

    if (method === 'ax') {
      const report = await helpers.inspectAXTree(
        params.url,
        { ...(params.options || {}), cwd },
        { pool, browser, cwd }
      );
      return { result: report, exitCode: 0 };
    }

    if (method === 'eval') {
      const evalRes = await runDaemonEval(String(params.source || ''), cwd, {
        browser,
        pool,
        helpers,
        playwright,
      });
      return {
        result: { ok: evalRes.exitCode === 0 },
        stdout: evalRes.stdout,
        stderr: evalRes.stderr,
        exitCode: evalRes.exitCode,
      };
    }

    throw new Error(`Unknown RPC method: ${method}`);
  }

  server = net.createServer(socket => {
    socket.setNoDelay(true);
    let buffer = '';

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      let newlineIdx;
      while ((newlineIdx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (!line) continue;

        let req;
        try {
          req = JSON.parse(line);
        } catch {
          socket.write(JSON.stringify({ id: null, ok: false, error: 'Invalid JSON request' }) + '\n');
          continue;
        }

        if (!tokenMatches(token, req.token)) {
          socket.write(JSON.stringify({ id: req.id ?? null, ok: false, error: 'Unauthorized' }) + '\n');
          socket.end();
          continue;
        }

        activeRequests++;
        resetIdleTimer();

        handleRpc(req)
          .then(res => {
            if (!socket.destroyed) {
              socket.write(JSON.stringify({ id: req.id ?? null, ok: true, ...res }) + '\n');
            }
          })
          .catch(err => {
            if (!socket.destroyed) {
              socket.write(JSON.stringify({
                id: req.id ?? null,
                ok: false,
                error: err && err.stack ? err.stack : String(err),
                exitCode: 1,
              }) + '\n');
            }
          })
          .finally(() => {
            activeRequests = Math.max(0, activeRequests - 1);
            resetIdleTimer();
          });
      }
    });

    socket.on('error', () => {
      // Ignore client disconnects
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const rpcPort = server.address().port;
  writeDaemonStateAtomic(resolvedSkillDir, {
    pid: process.pid,
    port: rpcPort,
    token,
    cdpUrl,
    wsEndpoint,
    startedAt,
    idleMs,
    skillDir: resolvedSkillDir,
  });

  // Start background warm pool fill right after state file is ready
  pool.startBackgroundWarm(POOL_MAX_SIZE);
  resetIdleTimer();

  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      shutdown().catch(() => process.exit(0));
    });
  }
}

// --- Client IPC API ---

function rpcCall(state, method, params = {}, options = {}) {
  const timeoutMs = options.timeoutMs ?? 60000;
  const cwd = options.cwd || process.cwd();
  const id = crypto.randomBytes(6).toString('hex');

  return new Promise((resolve, reject) => {
    let settled = false;
    let buffer = '';
    const socket = net.connect({ host: '127.0.0.1', port: state.port });
    socket.setNoDelay(true);

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(data);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Daemon RPC "${method}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    socket.once('connect', () => {
      const payload = JSON.stringify({ id, token: state.token, method, params, cwd }) + '\n';
      socket.write(payload);
    });

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      const idx = buffer.indexOf('\n');
      if (idx === -1) return;
      const line = buffer.slice(0, idx).trim();
      try {
        const parsed = JSON.parse(line);
        finish(null, parsed);
      } catch (err) {
        finish(new Error(`Invalid JSON from daemon: ${err.message}`));
      }
    });

    socket.once('error', err => finish(err));
    socket.once('close', () => {
      if (!settled) finish(new Error(`Daemon connection closed before response to "${method}"`));
    });
  });
}

async function tryPingState(state, timeoutMs = 300) {
  if (!state || !state.port || !state.token) return null;
  try {
    const res = await rpcCall(state, 'ping', {}, { timeoutMs });
    if (res && res.ok && res.result && res.result.pong) {
      return { ...state, ...res.result };
    }
  } catch {
    // Stale or unreachable
  }
  return null;
}

async function ensureDaemon(options = {}) {
  const skillDir = path.resolve(options.skillDir || process.env.PW_SKILL_DIR || path.resolve(__dirname, '..'));
  const timeoutMs = options.timeoutMs ?? 5000;

  const existing = readDaemonState(skillDir);
  if (existing) {
    const alive = await tryPingState(existing, 250);
    if (alive) return alive;
    if (!isProcessAlive(existing.pid)) {
      removeDaemonStateIfOwned(skillDir, existing.pid);
    }
  }

  const env = {
    ...process.env,
    PW_SKILL_DIR: skillDir,
    ...(options.nodePath ? { NODE_PATH: options.nodePath } : {}),
  };

  const daemonScript = path.resolve(__dirname, 'daemon.js');
  const child = spawn(process.execPath, [daemonScript, '--serve', skillDir], {
    cwd: skillDir,
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = readDaemonState(skillDir);
    if (state && state.port && state.token) {
      const alive = await tryPingState(state, 250);
      if (alive) return alive;
    }
    await new Promise(r => setTimeout(r, 15));
  }

  throw new Error(`Timed out waiting ${timeoutMs}ms for warm Chromium daemon to start.`);
}

async function stopDaemon(options = {}) {
  const skillDir = path.resolve(options.skillDir || process.env.PW_SKILL_DIR || path.resolve(__dirname, '..'));
  const state = readDaemonState(skillDir);
  if (!state) return { stopped: false, reason: 'not running' };

  try {
    await rpcCall(state, 'stop', {}, { timeoutMs: 2000 });
  } catch {
    if (isProcessAlive(state.pid)) {
      try {
        process.kill(state.pid, 'SIGTERM');
      } catch {
        // Ignore kill error
      }
    }
  }

  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (!isProcessAlive(state.pid)) break;
    await new Promise(r => setTimeout(r, 25));
  }
  removeDaemonStateIfOwned(skillDir, state.pid);
  return { stopped: true, pid: state.pid };
}

async function getDaemonStatus(options = {}) {
  const skillDir = path.resolve(options.skillDir || process.env.PW_SKILL_DIR || path.resolve(__dirname, '..'));
  const state = readDaemonState(skillDir);
  if (!state) return { running: false };

  try {
    const res = await rpcCall(state, 'status', {}, { timeoutMs: 500 });
    if (res && res.ok && res.result) {
      return res.result;
    }
  } catch {
    if (!isProcessAlive(state.pid)) {
      removeDaemonStateIfOwned(skillDir, state.pid);
    }
  }
  return { running: false };
}

if (require.main === module && process.argv[2] === '--serve') {
  const targetSkillDir = process.argv[3] || path.resolve(__dirname, '..');
  startDaemonServer(targetSkillDir).catch(err => {
    console.error(err && err.stack ? err.stack : String(err));
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_IDLE_MS,
  POOL_MAX_SIZE,
  ensureDaemon,
  getDaemonStatus,
  getStateFilePath,
  isProcessAlive,
  readDaemonState,
  rpcCall,
  startDaemonServer,
  stopDaemon,
};
