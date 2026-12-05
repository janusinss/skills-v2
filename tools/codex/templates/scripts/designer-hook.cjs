#!/usr/bin/env node
/**
 * Cross-platform Codex Designer hook wrapper (.codex/scripts/designer-hook.cjs).
 *
 * Usage:
 *   node .codex/scripts/designer-hook.cjs <impeccable|craft-gate-edit|craft-gate-stop|tasteskill-gate|avoid-ai-writing>
 *
 * Unified cross-platform runner for both POSIX `command` and Windows `commandWindows`
 * entries. Eliminates POSIX `[ ! -f ... ]` guards, batch quoting quirks, and inline
 * `node -e` one-liners. Fails open (exit 0, silent) when an optional skill is absent.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const HOOK_NAME = 'codex';
const STDIN_TIMEOUT_MS = 1500;
const MAX_STDIN_BYTES = 1024 * 1024;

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

function shouldBypassStop(stdinObj) {
  return Boolean(
    stdinObj &&
      typeof stdinObj === 'object' &&
      (stdinObj.stop_hook_active === true || stdinObj.continuationActive === true)
  );
}

function runImpeccable(codexDir, workspaceRoot, rawStdin, stdinObj) {
  if (shouldBypassStop(stdinObj)) return;
  const isWin = process.platform === 'win32';
  const scriptPath = path.join(
    codexDir,
    'skills',
    'impeccable',
    'scripts',
    isWin ? 'impeccable.cmd' : 'impeccable'
  );
  if (!fs.existsSync(scriptPath)) return;

  let res;
  if (isWin) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    res = spawnSync(comspec, ['/d', '/s', '/c', `""${scriptPath}" hook"`], {
      cwd: workspaceRoot,
      input: rawStdin,
      encoding: 'utf8',
      windowsVerbatimArguments: true,
      maxBuffer: 5 * 1024 * 1024,
    });
  } else {
    res = spawnSync('sh', [scriptPath, 'hook'], {
      cwd: workspaceRoot,
      input: rawStdin,
      encoding: 'utf8',
      maxBuffer: 5 * 1024 * 1024,
    });
  }
  if (res.stdout) process.stdout.write(res.stdout);
}

function runCraftGate(codexDir, workspaceRoot, rawStdin, stdinObj, phase) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return;
  const gatePath = path.join(codexDir, 'skills', 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs');
  if (!fs.existsSync(gatePath)) return;

  const res = spawnSync(process.execPath, [gatePath, '--hook', HOOK_NAME, '--phase', phase], {
    cwd: workspaceRoot,
    input: rawStdin,
    encoding: 'utf8',
    maxBuffer: 5 * 1024 * 1024,
  });
  if (res.stdout) process.stdout.write(res.stdout);
}

function runTasteskillGate(codexDir, workspaceRoot, rawStdin, stdinObj) {
  if (shouldBypassStop(stdinObj)) return;
  const gatePath = path.join(codexDir, 'skills', 'design-taste-frontend', 'scripts', 'gate.mjs');
  if (!fs.existsSync(gatePath)) return;

  const res = spawnSync(process.execPath, [gatePath, '--hook', HOOK_NAME], {
    cwd: workspaceRoot,
    input: rawStdin,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  if (res.stdout) process.stdout.write(res.stdout);
}

function runAvoidAiWriting(codexDir, workspaceRoot, stdinObj) {
  if (shouldBypassStop(stdinObj)) return;
  const gatePath = path.join(codexDir, 'skills', 'avoid-ai-writing', 'bin', 'avoid-ai-writing-gate.js');
  if (!fs.existsSync(gatePath)) return;

  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: workspaceRoot,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (top.status !== 0 || !String(top.stdout || '').trim()) return;

  const repoRoot = path.resolve(top.stdout.trim());
  const st = spawnSync(
    'git',
    ['-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all'],
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true }
  );
  if (st.status !== 0) return;

  const files = String(st.stdout || '')
    .split(/\r?\n/)
    .map(line => line.slice(3).split(' -> ').pop().trim().replace(/^"|"$/g, ''))
    .filter(rel => {
      if (!rel) return false;
      const posix = rel.split(path.sep).join('/');
      const lower = posix.toLowerCase();
      if (!lower.endsWith('.md') && !lower.endsWith('.mdx')) return false;
      if (['.agents/', '.codex/', '.claude/'].some(prefix => posix.startsWith(prefix))) return false;
      return fs.existsSync(path.join(repoRoot, rel));
    });

  if (files.length === 0) return;

  const res = spawnSync(
    process.execPath,
    [
      gatePath,
      '--json',
      '--context',
      'technical',
      '--source-mode',
      'rendered-markdown',
      '--threshold',
      '6',
      '--',
      ...files,
    ],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 }
  );
  if (res.status === 0) return;

  let reason = String(res.stderr || res.stdout || 'avoid-ai-writing gate failed').trim();
  const parsed = parseJsonSafe(res.stdout);
  if (parsed && Array.isArray(parsed.files)) {
    const bad = parsed.files
      .filter(item => item && item.pass === false)
      .map(item => `${item.path} (${item.findings} findings: ${(item.types || []).join(', ')})`);
    if (bad.length > 0) {
      reason = `avoid-ai-writing failed threshold ${parsed.threshold}: ${bad.join('; ')} — rewrite AI-ism prose before finishing.`;
    }
  }

  process.stdout.write(JSON.stringify({ decision: 'block', reason }) + '\n');
}

async function main() {
  try {
    const action = String(process.argv[2] || '').trim().toLowerCase();
    if (!action) process.exit(0);

    const rawStdin = await readStdin(STDIN_TIMEOUT_MS);
    const stdinObj = parseJsonSafe(rawStdin);
    const codexDir = path.resolve(__dirname, '..');
    const workspaceRoot =
      typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim()
        ? path.resolve(stdinObj.cwd.trim())
        : path.resolve(codexDir, '..');

    if (action === 'impeccable') {
      runImpeccable(codexDir, workspaceRoot, rawStdin, stdinObj);
    } else if (action === 'craft-gate-edit') {
      runCraftGate(codexDir, workspaceRoot, rawStdin, stdinObj, 'post-edit');
    } else if (action === 'craft-gate-stop') {
      runCraftGate(codexDir, workspaceRoot, rawStdin, stdinObj, 'stop');
    } else if (action === 'tasteskill-gate') {
      runTasteskillGate(codexDir, workspaceRoot, rawStdin, stdinObj);
    } else if (action === 'avoid-ai-writing') {
      runAvoidAiWriting(codexDir, workspaceRoot, stdinObj);
    }
    process.exit(0);
  } catch {
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
