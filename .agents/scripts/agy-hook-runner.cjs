#!/usr/bin/env node
/**
 * Cross-platform AGY native hook runner (.agents/scripts/agy-hook-runner.cjs).
 *
 * Works identically under Windows (`cmd /c`) and Unix (`sh -c`) when invoked by
 * AGY's hooks engine with CWD set to `.agents/`.
 *
 * Modes:
 *   impeccable               - Runs `.agents/skills/impeccable/scripts/impeccable(.cmd) hook` (direct verified exe on Windows)
 *   craft-gate-edit          - In-process `.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs` (`post-edit`)
 *   craft-gate-stop          - In-process `.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs` (`stop`)
 *   tasteskill-gate          - Runs `.agents/skills/design-taste-frontend/scripts/gate.mjs --hook antigravity`
 *   avoid-ai-writing         - Audits modified/untracked Markdown files outside edition dirs
 *   memory-brief             - Runs `harness.mjs memory brief --hook antigravity` (fails open if absent)
 *   craft-gate-edit-bundle   - Runs `impeccable` + in-process `craft-gate-edit` in 1 Node process
 *   craft-gate-stop-bundle   - Runs `impeccable` + `craft-gate-stop` + `tasteskill-gate` + `avoid-ai-writing` + `swarm-stop-guard.cjs` in 1 Node process
 *   harness-post-edit-bundle - Runs `harness.mjs sensor check-file` + in-process `harness-code-gate.cjs` (`post-edit`)
 *   harness-stop-bundle      - Runs in-process `swarm-stop-guard.cjs` + `harness.mjs verify status-check` + in-process `harness-code-gate.cjs` (`stop`)
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const UI_EXTENSIONS = new Set([
  '.tsx',
  '.jsx',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.sass',
  '.less',
  '.vue',
  '.svelte',
  '.astro',
]);

const STOP_BYPASS_REASONS = new Set([
  'USER_CANCELED',
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
]);

function readStdin(timeoutMs = 1500) {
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
      if (raw.length > 1024 * 1024) finish();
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

function resolveWorkspaceRoot(stdinObj, fallbackDir) {
  const candidate =
    (typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim())
      ? stdinObj.cwd.trim()
      : (Array.isArray(stdinObj?.workspacePaths) &&
          typeof stdinObj.workspacePaths[0] === 'string' &&
          stdinObj.workspacePaths[0].trim())
        ? stdinObj.workspacePaths[0].trim()
        : fallbackDir;
  return path.resolve(candidate);
}

function shouldBypassStop(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return false;
  const reason = stdinObj.terminationReason || stdinObj.stop_reason || stdinObj.stopReason;
  return (
    stdinObj.continuationActive === true ||
    stdinObj.stop_hook_active === true ||
    STOP_BYPASS_REASONS.has(reason)
  );
}

function emitJsonOrEmpty(stdoutText) {
  const cleaned = String(stdoutText || '').replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    process.stdout.write('{}\n');
    return;
  }
  const parsed = parseJsonSafe(cleaned);
  if (parsed && typeof parsed === 'object') {
    process.stdout.write(JSON.stringify(parsed) + '\n');
    return;
  }
  process.stdout.write('{}\n');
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
  const tcArgs = parseMaybeJsonObject(stdinObj.toolCall?.args)
    || parseMaybeJsonObject(stdinObj.toolCall?.arguments);
  const toolInput = parseMaybeJsonObject(stdinObj.tool_input);
  const inputObj = parseMaybeJsonObject(stdinObj.input);
  for (const obj of [tcArgs, toolInput, inputObj, stdinObj]) {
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
  if (toolName === 'call_mcp_tool') {
    return /apply_edits$/i.test(getWrappedMcpToolName(stdinObj));
  }
  return false;
}

function extractHookEditTargets(stdinObj, workspaceRoot) {
  if (!stdinObj || typeof stdinObj !== 'object') {
    return { isMcpSkip: false, isApplyEdits: false, effectiveCwd: workspaceRoot, files: [] };
  }
  if (isNonApplyEditsMcpCall(stdinObj)) {
    return { isMcpSkip: true, isApplyEdits: false, effectiveCwd: workspaceRoot, files: [] };
  }
  const seen = new Set();
  const files = [];
  let effectiveCwd = workspaceRoot;
  let effectiveCwdRank = 0;
  const topCwd = (typeof stdinObj.cwd === 'string' && stdinObj.cwd.trim())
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
    for (const key of ['Path', 'TargetFile', 'file_path', 'path', 'File', 'AbsolutePath', 'notebook_path', 'notebookPath']) {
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
  const tcArgs = parseMaybeJsonObject(stdinObj.toolCall?.args)
    || parseMaybeJsonObject(stdinObj.toolCall?.arguments);
  const toolInput = parseMaybeJsonObject(stdinObj.tool_input);
  const inputObj = parseMaybeJsonObject(stdinObj.input);
  const isCallMcp = getHookToolName(stdinObj) === 'call_mcp_tool';
  for (const obj of [tcArgs, toolInput, inputObj, stdinObj]) {
    if (!obj || typeof obj !== 'object') continue;
    const isRoot = obj === stdinObj;
    const objCwd = inspectContainer(obj, isRoot ? workspaceRoot : topCwd, isRoot ? 1 : 2);
    if (isCallMcp) {
      const mcpArgs = parseMaybeJsonObject(obj.Arguments) || parseMaybeJsonObject(obj.arguments);
      if (mcpArgs) inspectContainer(mcpArgs, objCwd, 3);
    }
  }
  return {
    isMcpSkip: false,
    isApplyEdits: isApplyEditsCall(stdinObj),
    effectiveCwd,
    files,
  };
}

function mergeHookOutputs(outputs, event = 'post-edit') {
  const denyReasons = [];
  const continueReasons = [];
  const contexts = [];
  let hasDeny = false;
  let hasContinue = false;
  let hasAllow = false;
  let extra = null;

  for (const obj of outputs) {
    if (!obj || typeof obj !== 'object') continue;
    if (obj.decision === 'deny') {
      hasDeny = true;
      const r = String(obj.reason || '').trim();
      if (r) denyReasons.push(r);
    } else if (obj.decision === 'continue' || obj.decision === 'block') {
      hasContinue = true;
      const r = String(obj.reason || '').trim();
      if (r) continueReasons.push(r);
    } else if (obj.decision === 'allow') {
      hasAllow = true;
    }
    const ctx = obj.hookSpecificOutput?.additionalContext;
    if (typeof ctx === 'string' && ctx.trim()) {
      contexts.push(ctx.trim());
    }
    if (!extra && !obj.decision && !obj.hookSpecificOutput && Object.keys(obj).length > 0) {
      extra = obj;
    }
  }

  if (hasDeny) {
    const parts = [...denyReasons, ...contexts].filter(Boolean);
    return { decision: 'deny', reason: parts.length > 0 ? parts.join(' | ') : 'Blocked by hook' };
  }
  if (hasContinue) {
    const parts = [...continueReasons, ...contexts].filter(Boolean);
    return { decision: 'continue', reason: parts.length > 0 ? parts.join(' | ') : 'Continue requested by hook' };
  }
  if (contexts.length > 0) {
    return {
      hookSpecificOutput: {
        hookEventName: event === 'stop' ? 'Stop' : 'PostToolUse',
        additionalContext: contexts.join('\n'),
      },
    };
  }
  if (hasAllow) return { decision: 'allow' };
  return extra || {};
}

function resolveDirectImpeccableBin(agentsDir) {
  if (process.platform !== 'win32' || process.env.IMPECCABLE_BIN) return null;
  const scriptsDir = path.join(agentsDir, 'skills', 'impeccable', 'scripts');
  const versionPath = path.join(scriptsDir, 'VERSION');
  const manifestPath = path.join(scriptsDir, 'engine-checksums.txt');
  if (!fs.existsSync(versionPath) || !fs.existsSync(manifestPath)) return null;
  const version = fs.readFileSync(versionPath, 'utf8').trim();
  if (!version) return null;
  const arch = (/^ARM64$/i.test(process.env.PROCESSOR_ARCHITECTURE || '') || process.arch === 'arm64') ? 'arm64' : 'x64';
  const home = process.env.IMPECCABLE_HOME || path.join(os.homedir(), '.impeccable');
  const exePath = path.join(home, 'bin', version, 'impeccable.exe');
  const stampPath = `${exePath}.verified`;
  let exeStat;
  let stampStat;
  try {
    exeStat = fs.statSync(exePath);
    stampStat = fs.statSync(stampPath);
  } catch {
    return null;
  }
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
}

function invokeImpeccableOnce(agentsDir, workspaceRoot, effectiveStdin) {
  const isWin = process.platform === 'win32';
  const skillDir = path.join(agentsDir, 'skills', 'impeccable');
  const scriptPath = path.join(skillDir, 'scripts', isWin ? 'impeccable.cmd' : 'impeccable');
  if (!fs.existsSync(scriptPath)) return {};

  const directExe = isWin ? resolveDirectImpeccableBin(agentsDir) : null;
  let res;
  if (directExe) {
    res = spawnSync(directExe, ['hook'], {
      cwd: workspaceRoot,
      input: effectiveStdin,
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
      input: effectiveStdin,
      encoding: 'utf8',
      windowsVerbatimArguments: true,
      maxBuffer: 5 * 1024 * 1024,
    });
  } else {
    res = spawnSync('sh', [scriptPath, 'hook'], {
      cwd: workspaceRoot,
      input: effectiveStdin,
      encoding: 'utf8',
      maxBuffer: 5 * 1024 * 1024,
    });
  }

  return parseJsonSafe(String(res.stdout || '').replace(/^\uFEFF/, '').trim()) || {};
}

function normalizeImpeccableStdin(rawStdin, stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return rawStdin;
  let changed = false;
  const normalized = { ...stdinObj };
  if (normalized.tool_name === 'write_file') {
    normalized.tool_name = 'Write';
    changed = true;
  } else if (normalized.tool_name === 'edit_file') {
    normalized.tool_name = 'Edit';
    changed = true;
  }
  if (normalized.tool_input && typeof normalized.tool_input === 'object') {
    const ti = { ...normalized.tool_input };
    if (!ti.file_path && (typeof ti.Path === 'string' || typeof ti.path === 'string')) {
      ti.file_path = ti.Path || ti.path;
      changed = true;
    }
    normalized.tool_input = ti;
  }
  return changed ? JSON.stringify(normalized) : rawStdin;
}

function runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop = false } = {}) {
  if (isStop && shouldBypassStop(stdinObj)) return {};
  if (!isStop && isNonApplyEditsMcpCall(stdinObj)) return {};

  const targets = !isStop ? extractHookEditTargets(stdinObj, workspaceRoot) : null;
  if (targets && targets.isApplyEdits) {
    const uiFiles = targets.files.filter(f => UI_EXTENSIONS.has(path.extname(f).toLowerCase()));
    if (uiFiles.length === 0) return {};
    const outputs = uiFiles.map(absPath =>
      invokeImpeccableOnce(
        agentsDir,
        targets.effectiveCwd,
        JSON.stringify({
          ...stdinObj,
          tool_name: 'Edit',
          tool_input: { file_path: absPath },
          cwd: targets.effectiveCwd,
        })
      )
    );
    return mergeHookOutputs(outputs, 'post-edit');
  }

  const effectiveStdin = normalizeImpeccableStdin(rawStdin, stdinObj);
  return invokeImpeccableOnce(agentsDir, workspaceRoot, effectiveStdin);
}

function runImpeccable(agentsDir, workspaceRoot, rawStdin, stdinObj) {
  const isStop = !getHookToolName(stdinObj);
  const result = runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop });
  process.stdout.write(JSON.stringify(result) + '\n');
}

function runCraftGateResult(agentsDir, workspaceRoot, stdinObj, phase) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return {};
  if (phase === 'post-edit' && isNonApplyEditsMcpCall(stdinObj)) return {};
  const gatePath = path.join(agentsDir, 'skills', 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs');
  if (!fs.existsSync(gatePath)) return {};
  const gate = require(gatePath);
  const outcome = gate.runGate({ hook: 'antigravity', phase, files: [], json: false }, stdinObj, workspaceRoot);
  return parseJsonSafe(outcome.stdout) || {};
}

function runCraftGate(agentsDir, workspaceRoot, _rawStdin, stdinObj, phase) {
  const result = runCraftGateResult(agentsDir, workspaceRoot, stdinObj, phase);
  process.stdout.write(JSON.stringify(result) + '\n');
}

function runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, phase) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return {};
  if (phase === 'post-edit' && isNonApplyEditsMcpCall(stdinObj)) return {};
  const gatePath = path.join(agentsDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness-code-gate.cjs');
  if (!fs.existsSync(gatePath)) return {};
  const gate = require(gatePath);
  const outcome = gate.runGate({ hook: 'antigravity', phase, files: [], json: false }, stdinObj, workspaceRoot);
  return parseJsonSafe(outcome.stdout) || {};
}

function runSwarmStopGuardResult(agentsDir, stdinObj) {
  if (shouldBypassStop(stdinObj)) return {};
  const guardPath = path.join(agentsDir, 'scripts', 'swarm-stop-guard.cjs');
  if (!fs.existsSync(guardPath)) return {};
  const guard = require(guardPath);
  return guard.evaluateStop(stdinObj) || {};
}

function runHarnessCliResult(agentsDir, workspaceRoot, rawStdin, args) {
  const harnessPath = path.join(agentsDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness.mjs');
  if (!fs.existsSync(harnessPath)) return {};
  const res = spawnSync(process.execPath, [harnessPath, ...args], {
    cwd: workspaceRoot,
    input: rawStdin,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024,
  });
  return parseJsonSafe(String(res.stdout || '').replace(/^\uFEFF/, '').trim()) || {};
}

function runTasteskillGateResult(agentsDir, workspaceRoot, rawStdin, stdinObj) {
  if (shouldBypassStop(stdinObj)) return {};
  const gatePath = path.join(agentsDir, 'skills', 'design-taste-frontend', 'scripts', 'gate.mjs');
  if (!fs.existsSync(gatePath)) return {};

  const res = spawnSync(process.execPath, [gatePath, '--hook', 'antigravity'], {
    cwd: workspaceRoot,
    input: rawStdin,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  });

  return parseJsonSafe(String(res.stdout || '').replace(/^\uFEFF/, '').trim()) || {};
}

function runTasteskillGate(agentsDir, workspaceRoot, rawStdin, stdinObj) {
  const result = runTasteskillGateResult(agentsDir, workspaceRoot, rawStdin, stdinObj);
  process.stdout.write(JSON.stringify(result) + '\n');
}

function runAvoidAiWritingResult(agentsDir, workspaceRoot, stdinObj) {
  if (shouldBypassStop(stdinObj)) return {};

  const gatePath = path.join(agentsDir, 'skills', 'avoid-ai-writing', 'bin', 'avoid-ai-writing-gate.js');
  if (!fs.existsSync(gatePath)) return {};

  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: workspaceRoot,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (top.status !== 0 || !String(top.stdout || '').trim()) return {};

  const repoRoot = path.resolve(top.stdout.trim());
  const st = spawnSync(
    'git',
    ['-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all'],
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true }
  );
  if (st.status !== 0) return {};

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

  if (files.length === 0) return {};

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

  if (res.status === 0) return {};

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

  return { decision: 'continue', reason };
}

function runAvoidAiWriting(agentsDir, workspaceRoot, stdinObj) {
  const result = runAvoidAiWritingResult(agentsDir, workspaceRoot, stdinObj);
  process.stdout.write(JSON.stringify(result) + '\n');
}

function truncateUtf8Bytes(text, maxBytes) {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text;
  let out = '';
  for (const ch of text) {
    if (Buffer.byteLength(out + ch + '...', 'utf8') > maxBytes) break;
    out += ch;
  }
  return `${out}...`;
}

function extractMarkerEntries(raw, startMarker, endMarker, label) {
  const lines = raw.split(/\r?\n/);
  const start = lines.findIndex(line => line.includes(startMarker));
  const end = start >= 0 ? lines.findIndex((line, idx) => idx > start && line.includes(endMarker)) : -1;
  if (start < 0 || end < 0) return [];
  const entries = [];
  for (let i = start + 1; i < end; i++) {
    const trimmed = lines[i].trim();
    const match = /^-\s+\*\*\[([^\]]+)\]\*\*:\s*(.+)$/.exec(trimmed);
    if (!match) continue;
    const domain = match[1].trim();
    const rule = match[2].replace(/\s*\(Source:[^)]+\)\s*\.?$/, '').trim();
    if (rule) entries.push({ label, domain, rule });
  }
  return entries;
}

function readDesignerMemoryBrief(agentsDir, workspaceRoot, maxBytes = 600) {
  const invPath = path.join(agentsDir, 'rules', 'learned-invariants.md');
  if (!fs.existsSync(invPath)) return '';
  const raw = fs.readFileSync(invPath, 'utf8');
  const entries = [
    ...extractMarkerEntries(raw, '<!-- flywheel-promoted-rules-start -->', '<!-- flywheel-promoted-rules-end -->', 'Rule'),
    ...extractMarkerEntries(raw, '<!-- flywheel-exemplars-start -->', '<!-- flywheel-exemplars-end -->', 'Exemplar'),
  ];
  if (entries.length === 0) return '';
  const gitTokens = new Set();
  const gitRes = spawnSync('git', ['status', '--porcelain'], { cwd: workspaceRoot, encoding: 'utf8' });
  if (gitRes.status === 0 && gitRes.stdout) {
    for (const part of gitRes.stdout.toLowerCase().split(/[^a-z0-9]+/)) {
      if (part.length >= 3) gitTokens.add(part);
    }
  }
  const scored = entries.map((entry, idx) => {
    let score = 0;
    const dom = entry.domain.toLowerCase();
    if (gitTokens.has(dom)) score += 100;
    for (const tok of `${dom} ${entry.rule.toLowerCase()}`.split(/[^a-z0-9]+/)) {
      if (tok.length >= 3 && gitTokens.has(tok)) score += 20;
    }
    return { entry, score, idx };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const parts = scored.slice(0, 3).map(({ entry }) => `${entry.label}[${entry.domain}]: ${entry.rule}`);
  return truncateUtf8Bytes(`[Project Memory] ${parts.join(' | ')}`, maxBytes);
}

function runMemoryBrief(agentsDir, workspaceRoot, rawStdin) {
  const harnessPath = path.join(agentsDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness.mjs');
  if (!fs.existsSync(harnessPath)) {
    const brief = readDesignerMemoryBrief(agentsDir, workspaceRoot, 600);
    if (!brief) {
      process.stdout.write('{}\n');
      return;
    }
    process.stdout.write(JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: brief,
          },
        },
      ],
    }) + '\n');
    return;
  }

  const res = spawnSync(
    process.execPath,
    [harnessPath, 'memory', 'brief', '--hook', 'antigravity'],
    {
      cwd: workspaceRoot,
      input: rawStdin,
      encoding: 'utf8',
      maxBuffer: 2 * 1024 * 1024,
    }
  );

  emitJsonOrEmpty(res.stdout);
}

async function main() {
  try {
    const mode = String(process.argv[2] || '').trim().toLowerCase();
    const rawStdin = await readStdin(1500);
    const stdinObj = parseJsonSafe(rawStdin);
    const agentsDir = path.resolve(__dirname, '..');
    const workspaceRoot = resolveWorkspaceRoot(stdinObj, path.resolve(agentsDir, '..'));

    if (mode === 'impeccable') {
      runImpeccable(agentsDir, workspaceRoot, rawStdin, stdinObj);
    } else if (mode === 'craft-gate-edit') {
      runCraftGate(agentsDir, workspaceRoot, rawStdin, stdinObj, 'post-edit');
    } else if (mode === 'craft-gate-stop') {
      runCraftGate(agentsDir, workspaceRoot, rawStdin, stdinObj, 'stop');
    } else if (mode === 'tasteskill-gate') {
      runTasteskillGate(agentsDir, workspaceRoot, rawStdin, stdinObj);
    } else if (mode === 'avoid-ai-writing') {
      runAvoidAiWriting(agentsDir, workspaceRoot, stdinObj);
    } else if (mode === 'memory-brief') {
      runMemoryBrief(agentsDir, workspaceRoot, rawStdin);
    } else if (mode === 'craft-gate-edit-bundle') {
      if (isNonApplyEditsMcpCall(stdinObj)) {
        process.stdout.write('{}\n');
      } else {
        const merged = mergeHookOutputs([
          runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop: false }),
          runCraftGateResult(agentsDir, workspaceRoot, stdinObj, 'post-edit'),
        ], 'post-edit');
        process.stdout.write(JSON.stringify(merged) + '\n');
      }
    } else if (mode === 'craft-gate-stop-bundle') {
      if (shouldBypassStop(stdinObj)) {
        process.stdout.write('{}\n');
      } else {
        const merged = mergeHookOutputs([
          runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop: true }),
          runCraftGateResult(agentsDir, workspaceRoot, stdinObj, 'stop'),
          runTasteskillGateResult(agentsDir, workspaceRoot, rawStdin, stdinObj),
          runAvoidAiWritingResult(agentsDir, workspaceRoot, stdinObj),
          runSwarmStopGuardResult(agentsDir, stdinObj),
        ], 'stop');
        process.stdout.write(JSON.stringify(merged) + '\n');
      }
    } else if (mode === 'harness-post-edit-bundle') {
      if (isNonApplyEditsMcpCall(stdinObj)) {
        process.stdout.write('{"decision":"allow"}\n');
      } else {
        const sensorRes = runHarnessCliResult(agentsDir, workspaceRoot, rawStdin, ['sensor', 'check-file', '--hook', 'antigravity']);
        const merged = sensorRes.decision === 'deny'
          ? sensorRes
          : mergeHookOutputs([sensorRes, runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, 'post-edit')], 'post-edit');
        process.stdout.write(JSON.stringify(merged) + '\n');
      }
    } else if (mode === 'harness-stop-bundle') {
      if (shouldBypassStop(stdinObj)) {
        process.stdout.write('{}\n');
      } else {
        const merged = mergeHookOutputs([
          runSwarmStopGuardResult(agentsDir, stdinObj),
          runHarnessCliResult(agentsDir, workspaceRoot, rawStdin, ['verify', 'status-check', '--hook', 'antigravity']),
          runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, 'stop'),
        ], 'stop');
        process.stdout.write(JSON.stringify(merged) + '\n');
      }
    } else {
      process.stdout.write('{}\n');
    }
  } catch {
    // Optional hook runners must fail open and emit valid AGY JSON
    process.stdout.write('{}\n');
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, resolveWorkspaceRoot, extractHookEditTargets, isNonApplyEditsMcpCall, mergeHookOutputs };
