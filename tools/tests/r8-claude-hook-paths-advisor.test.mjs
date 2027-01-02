import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyClaudeSettingsHooks } from '../claude/export.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const bundleRoot = path.join(repoRoot, '.claude');
const HOOK_FILES = { harness: 'hooks.example.json', designer: 'hooks.impeccable.example.json' };
const PROJECT_PREFIX = 'node "${CLAUDE_PROJECT_DIR}/.claude/scripts/';

const readHooks = file => JSON.parse(fs.readFileSync(file, 'utf8')).hooks;
const commandsOf = hooks => Object.values(hooks).flat().flatMap(group => group.hooks.map(hook => hook.command));

const HOOK_CMD_RE = /^node "\$\{CLAUDE_PROJECT_DIR\}\/([^"]+)"(?:\s+(.*))?$/;

function runHookCmdAsync(command, projectPosix, projectAbs, cwd, inputObj, { useShell = false } = {}) {
  return new Promise((resolve, reject) => {
    const stderrChunks = [];
    let child;
    if (useShell) {
      child = spawn(command.replace('${CLAUDE_PROJECT_DIR}', projectPosix), {
        cwd,
        shell: true,
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'pipe'],
      });
    } else {
      const m = command.match(HOOK_CMD_RE);
      assert.ok(m, `unexpected hook command format: ${command}`);
      const scriptAbs = path.join(projectAbs, m[1]);
      const args = m[2] ? m[2].split(/\s+/).filter(Boolean) : [];
      child = spawn(process.execPath, [scriptAbs, ...args], {
        cwd,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'pipe'],
      });
    }
    child.stderr.on('data', chunk => stderrChunks.push(chunk));
    child.on('error', reject);
    child.on('close', status => {
      resolve({ status, stderr: Buffer.concat(stderrChunks).toString('utf8') });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(inputObj));
  });
}

function runHookCmdBatch(items, cwd, inputObj) {
  const runner = `
    const fs = require('node:fs');
    const path = require('node:path');
    const Module = require('node:module');
    const { Readable } = require('node:stream');
    const items = JSON.parse(process.argv[1]);
    const inputText = process.argv[2];
    const origArgv = process.argv.slice();
    const origWrite = process.stdout.write.bind(process.stdout);
    const origExit = process.exit;
    const origStdinDesc = Object.getOwnPropertyDescriptor(process, 'stdin');
    const origMain = process.mainModule;
    const EXIT_TAG = Symbol('hook-exit');
    const ignoreExit = (err) => { if (err && err[EXIT_TAG]) return; throw err; };
    process.on('unhandledRejection', ignoreExit);
    process.on('uncaughtException', ignoreExit);
    const results = [];
    (async () => {
      for (let i = 0; i < items.length; i++) {
        const { scriptAbs, args } = items[i];
        let status = 0;
        let resolveExit;
        const exited = new Promise(resolve => { resolveExit = resolve; });
        const fakeStdin = Readable.from([inputText]);
        fakeStdin.isTTY = false;
        Object.defineProperty(process, 'stdin', { configurable: true, value: fakeStdin });
        process.stdout.write = () => true;
        process.exit = (code = 0) => {
          status = code;
          resolveExit();
          const err = new Error('hook-exit');
          err[EXIT_TAG] = true;
          throw err;
        };
        process.argv = [process.execPath, scriptAbs, ...args];
        process.exitCode = 0;
        const mod = new Module(scriptAbs);
        mod.filename = scriptAbs;
        mod.paths = Module._nodeModulePaths(path.dirname(scriptAbs));
        process.mainModule = mod;
        try {
          mod._compile(fs.readFileSync(scriptAbs, 'utf8'), scriptAbs);
          await Promise.race([exited, new Promise(r => setTimeout(r, 2000))]);
          if (status === 0) status = process.exitCode || 0;
        } catch (err) {
          if (!err || !err[EXIT_TAG]) {
            status = 1;
            process.stderr.write(String(err?.message || err));
          }
        } finally {
          process.mainModule = origMain;
          if (origStdinDesc) Object.defineProperty(process, 'stdin', origStdinDesc);
          process.stdout.write = origWrite;
          process.exit = origExit;
          process.argv = origArgv.slice();
          process.exitCode = 0;
        }
        results.push({ status });
      }
      process.off('unhandledRejection', ignoreExit);
      process.off('uncaughtException', ignoreExit);
      origWrite(JSON.stringify(results));
      origExit(0);
    })();
  `;
  return new Promise((resolve, reject) => {
    const stdoutChunks = [];
    const stderrChunks = [];
    const child = spawn(process.execPath, ['-e', runner, JSON.stringify(items), JSON.stringify(inputObj)], {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', chunk => stdoutChunks.push(chunk));
    child.stderr.on('data', chunk => stderrChunks.push(chunk));
    child.on('error', reject);
    child.on('close', status => {
      const stderr = Buffer.concat(stderrChunks).toString('utf8');
      if (status !== 0) {
        reject(new Error(`runHookCmdBatch failed (exit ${status}): ${stderr}`));
        return;
      }
      resolve({ statuses: JSON.parse(Buffer.concat(stdoutChunks).toString('utf8').trim()), stderr });
    });
  });
}

test('Claude hook commands are anchored to CLAUDE_PROJECT_DIR and run from a subfolder', { concurrency: true }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hook-paths-'));
  try {
    const project = path.join(tmp, 'my project');
    const sub = path.join(project, 'packages', 'app');
    fs.mkdirSync(sub, { recursive: true });
    fs.cpSync(path.join(bundleRoot, 'scripts'), path.join(project, '.claude', 'scripts'), { recursive: true });
    const hookFiles = Object.values(HOOK_FILES);
    assert.ok(hookFiles.length > 0, 'HOOK_FILES must not be empty');
    const uniqueCommands = new Set();
    for (const file of hookFiles) {
      const commands = commandsOf(readHooks(path.join(bundleRoot, file)));
      assert.ok(commands.length > 0, `${file} has no commands`);
      for (const command of commands) {
        assert.ok(command.startsWith(PROJECT_PREFIX), `${file}: cwd-relative hook command: ${command}`);
        assert.match(command, HOOK_CMD_RE, `${file}: malformed quoted hook command: ${command}`);
        uniqueCommands.add(command);
      }
    }
    assert.ok(uniqueCommands.size > 0, 'expected at least one unique hook command');
    const projectPosix = project.split(path.sep).join('/');
    // Verify every unique hook command resolves and runs cleanly from a space-containing subfolder:
    // run 1 command via real OS shell to validate quoting, and all remaining commands in a single-process batch.
    const allCommands = [...uniqueCommands];
    for (const command of allCommands) {
      const m = command.match(HOOK_CMD_RE);
      assert.ok(m, `malformed hook command: ${command}`);
      const scriptAbs = path.join(project, m[1]);
      assert.ok(fs.existsSync(scriptAbs), `missing hook script in copied bundle: ${m[1]}`);
    }
    const restItems = allCommands.slice(1).map(command => {
      const m = command.match(HOOK_CMD_RE);
      return { command, scriptAbs: path.join(project, m[1]), args: m[2] ? m[2].split(/\s+/).filter(Boolean) : [] };
    });
    const [shellSettled, batchSettled] = await Promise.allSettled([
      runHookCmdAsync(allCommands[0], projectPosix, project, sub, { cwd: sub }, { useShell: true }),
      restItems.length ? runHookCmdBatch(restItems, sub, { cwd: sub }) : Promise.resolve({ statuses: [], stderr: '' }),
    ]);
    if (shellSettled.status === 'rejected') throw shellSettled.reason;
    if (batchSettled.status === 'rejected') throw batchSettled.reason;
    const shellRes = shellSettled.value;
    const batchRes = batchSettled.value;
    assert.equal(shellRes.status, 0, `${allCommands[0]} failed from a subfolder: ${shellRes.stderr}`);
    for (let i = 0; i < restItems.length; i++) {
      assert.equal(batchRes.statuses[i].status, 0, `${restItems[i].command} failed from a subfolder: ${batchRes.stderr}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 25 });
  }
});

test('Re-merging hooks upgrades legacy relative commands without duplicates and keeps user hooks', { concurrency: true }, () => {
  const modeEntries = Object.entries(HOOK_FILES);
  assert.ok(modeEntries.length > 0, 'HOOK_FILES must not be empty');
  for (const [mode, file] of modeEntries) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hook-merge-'));
    try {
      const expected = readHooks(path.join(bundleRoot, file));
      const legacy = JSON.parse(JSON.stringify(expected), (key, value) => (key === 'command'
        ? value.replace(/^node "\$\{CLAUDE_PROJECT_DIR\}\/([^"]+)"/, 'node $1')
        : value));
      assert.ok(commandsOf(legacy).every(command => command.startsWith('node .claude/scripts/')));
      const userHook = { hooks: [{ type: 'command', command: 'node .claude/scripts/my-own.cjs' }] };
      legacy.Stop.push(userHook);
      const settingsPath = path.join(tmp, '.claude', 'settings.json');
      fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
      fs.writeFileSync(settingsPath, JSON.stringify({ hooks: legacy }));
      applyClaudeSettingsHooks(tmp, bundleRoot, mode);
      assert.deepEqual(readHooks(settingsPath), { ...expected, Stop: [...expected.Stop, userHook] });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test('Claude edition does not depend on the deprecated advisor', () => {
  const files = ['CLAUDE.md', '.claude/CLAUDE.md', '.claude/CLAUDE.designer.md', '.claude/swarm.designer.md', '.claude/rules/swarm.md', '.claude/commands/swarm.md', 'INSTALL.md', 'README.MD'];
  assert.ok(files.length > 0, 'expected files to audit for advisor references');
  for (const rel of files) {
    const text = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.doesNotMatch(text, /advisorModel|Opus advisor|Advisor-First|advisor fails/i, rel);
  }
});
