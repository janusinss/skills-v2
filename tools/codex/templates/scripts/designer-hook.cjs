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
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const HOOK_NAME = 'codex';
const STDIN_TIMEOUT_MS = 1500;
const MAX_STDIN_BYTES = 1024 * 1024;
const UI_EXTENSIONS = new Set(['.tsx', '.jsx', '.html', '.htm', '.css', '.scss', '.sass', '.less', '.vue', '.svelte', '.astro']);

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

function parseMaybeJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function getHookToolName(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return '';
  return String(stdinObj.tool_name || stdinObj.toolName || stdinObj.toolCall?.name || '').trim();
}

function getWrappedMcpToolName(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return '';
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
      return wrapped.trim();
    }
  }
  return '';
}

function isNonApplyEditsMcpCall(stdinObj) {
  if (getHookToolName(stdinObj) !== 'call_mcp_tool') return false;
  return !/apply_edits$/i.test(getWrappedMcpToolName(stdinObj));
}

function isApplyEditsCall(stdinObj) {
  const toolName = getHookToolName(stdinObj);
  if (/apply_edits$/i.test(toolName)) return true;
  return toolName === 'call_mcp_tool' && /apply_edits$/i.test(getWrappedMcpToolName(stdinObj));
}

function extractEditTargets(stdinObj, workspaceRoot) {
  const seen = new Set();
  const files = [];
  let effectiveCwd = workspaceRoot;
  let effectiveCwdRank = 0;
  const topCwd = (typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim())
    ? path.resolve(workspaceRoot, stdinObj.cwd.trim())
    : workspaceRoot;
  const addFile = (candidate, baseDir) => {
    if (typeof candidate !== 'string') return;
    const trimmed = candidate.trim();
    if (!trimmed) return;
    const abs = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(baseDir || effectiveCwd, trimmed);
    const key = process.platform === 'win32' ? abs.toLowerCase() : abs;
    if (seen.has(key)) return;
    seen.add(key);
    files.push(abs);
  };
  const inspectContainer = (obj, inheritedCwd, cwdRank) => {
    if (!obj || typeof obj !== 'object') return inheritedCwd;
    const hasCwd = typeof obj.cwd === 'string' && Boolean(obj.cwd.trim());
    const localCwd = hasCwd ? path.resolve(inheritedCwd, obj.cwd.trim()) : inheritedCwd;
    if (hasCwd && cwdRank > effectiveCwdRank) {
      effectiveCwd = localCwd;
      effectiveCwdRank = cwdRank;
    }
    for (const key of ['Path', 'TargetFile', 'file_path', 'path', 'File', 'AbsolutePath']) {
      addFile(obj[key], localCwd);
    }
    if (Array.isArray(obj.paths)) {
      for (const p of obj.paths) addFile(p, localCwd);
    } else if (typeof obj.paths === 'string') {
      addFile(obj.paths, localCwd);
    }
    const edits = parseMaybeJsonArray(obj.edits);
    if (edits) {
      for (const entry of edits) {
        if (!entry || typeof entry !== 'object') continue;
        addFile(entry.path ?? entry.Path ?? entry.file_path ?? entry.TargetFile, localCwd);
      }
    }
    return localCwd;
  };
  const isCallMcp = getHookToolName(stdinObj) === 'call_mcp_tool';
  const containers = [
    parseMaybeJsonObject(stdinObj?.toolCall?.args) || parseMaybeJsonObject(stdinObj?.toolCall?.arguments),
    parseMaybeJsonObject(stdinObj?.tool_input),
    parseMaybeJsonObject(stdinObj?.input),
    stdinObj,
  ];
  for (const obj of containers) {
    if (!obj || typeof obj !== 'object') continue;
    const isRoot = obj === stdinObj;
    const objCwd = inspectContainer(obj, isRoot ? workspaceRoot : topCwd, isRoot ? 1 : 2);
    if (isCallMcp) {
      const mcpArgs = parseMaybeJsonObject(obj.Arguments) || parseMaybeJsonObject(obj.arguments);
      if (mcpArgs) inspectContainer(mcpArgs, objCwd, 3);
    }
  }
  return { effectiveCwd, files };
}

function resolveDirectImpeccableBin(baseDir) {
  if (process.platform !== 'win32' || process.env.IMPECCABLE_BIN) return null;
  const scriptsDir = path.join(baseDir, 'skills', 'impeccable', 'scripts');
  const versionPath = path.join(scriptsDir, 'VERSION');
  const manifestPath = path.join(scriptsDir, 'engine-checksums.txt');
  if (!fs.existsSync(versionPath) || !fs.existsSync(manifestPath)) return null;
  try {
    const version = fs.readFileSync(versionPath, 'utf8').trim();
    if (!version) return null;
    const arch = (/^ARM64$/i.test(process.env.PROCESSOR_ARCHITECTURE || '') || process.arch === 'arm64') ? 'arm64' : 'x64';
    const home = process.env.IMPECCABLE_HOME || path.join(os.homedir(), '.impeccable');
    const exePath = path.join(home, 'bin', version, 'impeccable.exe');
    const stampPath = `${exePath}.verified`;
    const exeStat = fs.statSync(exePath);
    const stampStat = fs.statSync(stampPath);
    if (!exeStat.isFile() || !stampStat.isFile() || stampStat.mtimeMs < exeStat.mtimeMs) return null;
    const stampMatch = /^([0-9a-f]{64})\s+(\d+)/i.exec(fs.readFileSync(stampPath, 'utf8').trim());
    if (!stampMatch || Number(stampMatch[2]) !== exeStat.size) return null;
    const stampDigest = stampMatch[1].toLowerCase();
    const wantedAssets = arch === 'arm64'
      ? ['impeccable-windows-arm64.exe', 'impeccable-windows-x64.exe']
      : ['impeccable-windows-x64.exe'];
    const manifestLines = fs.readFileSync(manifestPath, 'utf8').split(/\r?\n/);
    const matched = manifestLines.some(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return false;
      const parts = trimmed.split(/\s+/);
      return parts.length >= 3 && parts[0] === version && wantedAssets.includes(parts[1]) && parts[2].toLowerCase() === stampDigest;
    });
    return matched ? exePath : null;
  } catch {
    return null;
  }
}

function invokeImpeccableOnce(baseDir, workspaceRoot, payload) {
  const isWin = process.platform === 'win32';
  const skillDir = path.join(baseDir, 'skills', 'impeccable');
  const scriptPath = path.join(skillDir, 'scripts', isWin ? 'impeccable.cmd' : 'impeccable');
  const directExe = isWin ? resolveDirectImpeccableBin(baseDir) : null;
  let res;
  if (directExe) {
    res = spawnSync(directExe, ['hook'], {
      cwd: workspaceRoot,
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 5 * 1024 * 1024,
      env: {
        ...process.env,
        IMPECCABLE_SKILL_DIR: process.env.IMPECCABLE_SKILL_DIR || skillDir,
        IMPECCABLE_SELF: process.env.IMPECCABLE_SELF || scriptPath,
      },
    });
  } else if (isWin) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    res = spawnSync(comspec, ['/d', '/s', '/c', `""${scriptPath}" hook"`], {
      cwd: workspaceRoot,
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
      windowsVerbatimArguments: true,
      maxBuffer: 5 * 1024 * 1024,
    });
  } else {
    res = spawnSync('sh', [scriptPath, 'hook'], {
      cwd: workspaceRoot,
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 5 * 1024 * 1024,
    });
  }
  return String(res.stdout || '');
}

function mergeJsonOutputs(chunks) {
  const contexts = [];
  const blocks = [];
  let hasBlock = false;
  for (const raw of chunks) {
    const parsed = parseJsonSafe(raw);
    if (!parsed || typeof parsed !== 'object') continue;
    if (parsed.decision === 'block' || parsed.decision === 'continue') {
      hasBlock = true;
      const r = String(parsed.reason || '').trim();
      if (r) blocks.push(r);
    }
    const ctx = parsed.hookSpecificOutput?.additionalContext;
    if (typeof ctx === 'string' && ctx.trim()) contexts.push(ctx.trim());
  }
  if (hasBlock) {
    const parts = [...blocks, ...contexts].filter(Boolean);
    return JSON.stringify({ decision: 'block', reason: parts.join(' | ') }) + '\n';
  }
  if (contexts.length > 0) {
    return JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: contexts.join('\n') } }) + '\n';
  }
  return '';
}

function runImpeccable(codexDir, workspaceRoot, rawStdin, stdinObj) {
  if (shouldBypassStop(stdinObj)) return;
  if (isNonApplyEditsMcpCall(stdinObj)) return;
  const isWin = process.platform === 'win32';
  const scriptPath = path.join(
    codexDir,
    'skills',
    'impeccable',
    'scripts',
    isWin ? 'impeccable.cmd' : 'impeccable'
  );
  if (!fs.existsSync(scriptPath)) return;

  if (isApplyEditsCall(stdinObj)) {
    const { effectiveCwd, files } = extractEditTargets(stdinObj, workspaceRoot);
    const uiFiles = files.filter(f => UI_EXTENSIONS.has(path.extname(f).toLowerCase()));
    if (uiFiles.length === 0) return;
    const chunks = uiFiles.map(absPath =>
      invokeImpeccableOnce(
        codexDir,
        effectiveCwd,
        JSON.stringify({ ...stdinObj, tool_name: 'Edit', tool_input: { file_path: absPath }, cwd: effectiveCwd })
      )
    );
    const merged = mergeJsonOutputs(chunks);
    if (merged) process.stdout.write(merged);
    return;
  }

  const out = invokeImpeccableOnce(codexDir, workspaceRoot, rawStdin);
  if (out) process.stdout.write(out);
}

function runCraftGate(codexDir, workspaceRoot, rawStdin, stdinObj, phase) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return;
  if (phase === 'post-edit' && isNonApplyEditsMcpCall(stdinObj)) return;
  const gatePath = path.join(codexDir, 'skills', 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs');
  if (!fs.existsSync(gatePath)) return;

  try {
    const gate = require(gatePath);
    if (typeof gate?.runGate === 'function') {
      const outcome = gate.runGate({ hook: HOOK_NAME, phase, files: [], json: false }, stdinObj, workspaceRoot);
      if (outcome && typeof outcome === 'object') {
        if (outcome.stdout) process.stdout.write(outcome.stdout);
        return;
      }
    }
  } catch {
    // Fall back to subprocess invocation below
  }

  const res = spawnSync(process.execPath, [gatePath, '--hook', HOOK_NAME, '--phase', phase], {
    cwd: workspaceRoot,
    input: rawStdin,
    encoding: 'utf8',
    windowsHide: true,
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
    windowsHide: true,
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
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true, maxBuffer: 5 * 1024 * 1024 }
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

module.exports = { main, isNonApplyEditsMcpCall, extractEditTargets };
