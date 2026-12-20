#!/usr/bin/env node
/**
 * Cross-platform Codex Harness hook wrapper (.codex/scripts/harness-hook.cjs).
 *
 * Usage: node .codex/scripts/harness-hook.cjs <sensor|verify|code-gate-edit|code-gate-stop>
 * Avoids POSIX `[ ! -f ... ]` shell guards and Windows `if exist ... & exit /b`
 * chains that swallow non-zero exit codes under Windows cmd.exe.
 * Fails open (exit 0, silent) when `harness.mjs` or `harness-code-gate.cjs` is absent (e.g., partial profile).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const HOOK_NAME = 'codex';
const STDIN_TIMEOUT_MS = 1500;
const MAX_STDIN_BYTES = 1024 * 1024;
const ACTION_SPECS = {
  sensor: { script: 'harness.mjs', args: ['sensor', 'check-file', '--hook', HOOK_NAME] },
  verify: { script: 'harness.mjs', args: ['verify', 'status-check', '--hook', HOOK_NAME] },
  'code-gate-edit': { script: 'harness-code-gate.cjs', phase: 'post-edit', args: ['--hook', HOOK_NAME, '--phase', 'post-edit'] },
  'code-gate-stop': { script: 'harness-code-gate.cjs', phase: 'stop', args: ['--hook', HOOK_NAME, '--phase', 'stop'], stopGate: true },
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

function parseMaybeJsonObject(val) {
  if (!val) return null;
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function isNonApplyEditsMcpCall(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return false;
  const toolName = String(stdinObj.tool_name || stdinObj.toolName || stdinObj.toolCall?.name || '').trim();
  if (toolName !== 'call_mcp_tool') return false;
  const containers = [
    parseMaybeJsonObject(stdinObj.toolCall?.args) || parseMaybeJsonObject(stdinObj.toolCall?.arguments),
    parseMaybeJsonObject(stdinObj.tool_input),
    parseMaybeJsonObject(stdinObj.input),
    stdinObj,
  ];
  for (const obj of containers) {
    if (!obj || typeof obj !== 'object') continue;
    const wrapped = obj === stdinObj ? obj.ToolName : (obj.ToolName ?? obj.toolName ?? obj.tool_name);
    if (typeof wrapped === 'string' && wrapped.trim() && wrapped.trim().toLowerCase() !== 'call_mcp_tool') {
      return !/apply_edits$/i.test(wrapped.trim());
    }
  }
  return true;
}

function shouldBypassStop(stdinObj) {
  return Boolean(
    stdinObj &&
      typeof stdinObj === 'object' &&
      (stdinObj.stop_hook_active === true || stdinObj.continuationActive === true)
  );
}

async function main() {
  try {
    const action = String(process.argv[2] || '').trim().toLowerCase();
    const spec = ACTION_SPECS[action];
    if (!spec) process.exit(0);

    const rawStdin = await readStdin(STDIN_TIMEOUT_MS);
    const stdinObj = parseJsonSafe(rawStdin);
    if (spec.stopGate && shouldBypassStop(stdinObj)) process.exit(0);
    if ((action === 'sensor' || action === 'code-gate-edit') && isNonApplyEditsMcpCall(stdinObj)) process.exit(0);

    const codexDir = path.resolve(__dirname, '..');
    const workspaceRoot =
      typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim()
        ? path.resolve(stdinObj.cwd.trim())
        : path.resolve(codexDir, '..');

    const scriptPath = path.join(codexDir, 'skills', 'continuous-agent-loop', 'scripts', spec.script);
    if (!fs.existsSync(scriptPath)) process.exit(0);

    if (spec.phase) {
      let outcome = null;
      try {
        const gate = require(scriptPath);
        if (typeof gate?.runGate === 'function') {
          outcome = gate.runGate({ hook: HOOK_NAME, phase: spec.phase, files: [], json: false }, stdinObj, workspaceRoot);
        }
      } catch {
        outcome = null;
      }
      if (outcome && typeof outcome === 'object') {
        if (outcome.stdout) process.stdout.write(outcome.stdout);
        process.exit(outcome.exitCode ?? 0);
      }
    }

    const res = spawnSync(process.execPath, [scriptPath, ...spec.args], {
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

module.exports = { main, isNonApplyEditsMcpCall };
