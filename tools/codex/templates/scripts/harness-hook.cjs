#!/usr/bin/env node
/**
 * Cross-platform Codex Harness hook wrapper (.codex/scripts/harness-hook.cjs).
 *
 * Usage: node .codex/scripts/harness-hook.cjs <sensor|verify>
 * Avoids POSIX `[ ! -f ... ]` shell guards and Windows `if exist ... & exit /b`
 * chains that swallow non-zero exit codes under Windows cmd.exe.
 * Fails open (exit 0, silent) when `harness.mjs` is absent (e.g., partial profile).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STDIN_TIMEOUT_MS = 1500;
const MAX_STDIN_BYTES = 1024 * 1024;
const ACTION_ARGS = {
  sensor: ['sensor', 'check-file'],
  verify: ['verify', 'status-check', '--hook', 'codex'],
};

function readStdin(timeoutMs = STDIN_TIMEOUT_MS) {
  return new Promise(resolve => {
    if (process.stdin.isTTY) return resolve('');
    let raw = '';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        process.stdin.pause();
        process.stdin.destroy();
      } catch {
        // Pipe already closed
      }
      resolve(raw);
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw, 'utf8') >= MAX_STDIN_BYTES) finish();
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

function parseJsonSafe(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const cleaned = raw.replace(/^\uFEFF/, '').trim();
    return cleaned ? JSON.parse(cleaned) : null;
  } catch {
    return null;
  }
}

async function main() {
  try {
    const harnessArgs = ACTION_ARGS[process.argv[2]];
    if (!harnessArgs) process.exit(0);

    const rawStdin = await readStdin(STDIN_TIMEOUT_MS);
    const stdinObj = parseJsonSafe(rawStdin);
    const codexDir = path.resolve(__dirname, '..');
    const workspaceRoot =
      typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim()
        ? path.resolve(stdinObj.cwd.trim())
        : path.resolve(codexDir, '..');

    const harnessPath = path.join(codexDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness.mjs');
    if (!fs.existsSync(harnessPath)) process.exit(0);

    const res = spawnSync(process.execPath, [harnessPath, ...harnessArgs], {
      cwd: workspaceRoot,
      input: rawStdin,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    process.exit(res.status ?? 0);
  } catch {
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
