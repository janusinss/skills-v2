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
 *   harness-pre-edit-bundle  - In-process `sensor check-file` (scope/protected/worktree-escape) with Pre->Post dedup stamp
 *   harness-post-edit-bundle - Deduplicated in-process `sensor check-file` + in-process `harness-code-gate.cjs` (`post-edit`)
 *   harness-stop-bundle      - Deduplicated `swarm-stop-guard.cjs` + fast `verify status-check` + cached `harness-code-gate.cjs` (`stop`)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

let _os = null;
let _crypto = null;
let _spawnSync = null;
function getOs() { return _os || (_os = require('node:os')); }
function getCrypto() { return _crypto || (_crypto = require('node:crypto')); }
function getSpawnSync() { return _spawnSync || (_spawnSync = require('node:child_process').spawnSync); }

const HARNESS_DIR = '.harness';
const PRECHECK_STAMP_FILE = '.sensor-precheck.json';
const PRECHECK_TTL_MS = 15000;
const SWARM_DEDUP_TTL_MS = 1500;
const PROTECTED_GLOBS = [
  '.harness/receipts/**',
  '.harness/contracts/**',
  '.git/hooks/**',
  '.git/config',
];
const _globRegexCache = new Map();
const _swarmGuardMemCache = new WeakMap();
const _directImpeccableBinCache = new Map();

const KNOWN_EDIT_TOOLS = new Set([
  'edit_file',
  'write_file',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file',
  'apply_patch',
  'edit',
  'write',
  'multiedit',
  'notebookedit',
  'call_mcp_tool',
]);

const CODE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.go',
  '.rs',
  '.php',
  '.sql',
]);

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

function getHookContainers(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') {
    return { tcArgs: null, toolInput: null, inputObj: null };
  }
  return {
    tcArgs: parseMaybeJsonObject(stdinObj.toolCall?.args)
      || parseMaybeJsonObject(stdinObj.toolCall?.arguments),
    toolInput: parseMaybeJsonObject(stdinObj.tool_input),
    inputObj: parseMaybeJsonObject(stdinObj.input),
  };
}

function findWrappedMcpToolName(stdinObj, containers) {
  for (const obj of [containers.tcArgs, containers.toolInput, containers.inputObj, stdinObj]) {
    if (!obj || typeof obj !== 'object') continue;
    const wrapped = obj === stdinObj ? obj.ToolName : (obj.ToolName ?? obj.toolName ?? obj.tool_name);
    if (typeof wrapped === 'string' && wrapped.trim() && wrapped.trim().toLowerCase() !== 'call_mcp_tool') {
      return wrapped.trim();
    }
  }
  return '';
}

function parseHookMeta(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') {
    return {
      toolName: '',
      isCallMcp: false,
      wrappedMcpToolName: '',
      isApplyEdits: false,
      isNonApplyEditsMcp: false,
      isNonEditTool: false,
      getContainers: () => ({ tcArgs: null, toolInput: null, inputObj: null }),
    };
  }
  const toolName = String(stdinObj.tool_name || stdinObj.toolName || stdinObj.toolCall?.name || '').trim();
  let containers = null;
  const getContainers = () => {
    if (!containers) containers = getHookContainers(stdinObj);
    return containers;
  };
  if (!toolName) {
    return {
      toolName: '',
      isCallMcp: false,
      wrappedMcpToolName: '',
      isApplyEdits: false,
      isNonApplyEditsMcp: false,
      isNonEditTool: false,
      getContainers,
    };
  }
  const lower = toolName.toLowerCase();
  if (lower === 'call_mcp_tool') {
    const wrappedMcpToolName = findWrappedMcpToolName(stdinObj, getContainers());
    const isApplyEdits = /apply_edits$/i.test(wrappedMcpToolName);
    return {
      toolName,
      isCallMcp: true,
      wrappedMcpToolName,
      isApplyEdits,
      isNonApplyEditsMcp: !isApplyEdits,
      isNonEditTool: !isApplyEdits,
      getContainers,
    };
  }
  const isApplyEdits = /apply_edits$/i.test(toolName);
  return {
    toolName,
    isCallMcp: false,
    wrappedMcpToolName: '',
    isApplyEdits,
    isNonApplyEditsMcp: false,
    isNonEditTool: !KNOWN_EDIT_TOOLS.has(lower) && !isApplyEdits,
    getContainers,
  };
}

function getHookToolName(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return '';
  return String(stdinObj.tool_name || stdinObj.toolName || stdinObj.toolCall?.name || '').trim();
}

function isNonApplyEditsMcpCall(stdinObj, meta = null) {
  return (meta || parseHookMeta(stdinObj)).isNonApplyEditsMcp;
}

function isNonMatchingEditTool(stdinObj, meta = null) {
  return (meta || parseHookMeta(stdinObj)).isNonEditTool;
}

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function normalizePathForKey(p) {
  const norm = toPosix(path.resolve(p)).replace(/\/+$/, '');
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function globToRegex(globPattern, caseInsensitive = false) {
  const cacheKey = `${caseInsensitive ? 'i' : 's'}:${globPattern}`;
  const cached = _globRegexCache.get(cacheKey);
  if (cached) return cached;
  const norm = toPosix(String(globPattern || '').trim());
  let regexStr = '^';
  let i = 0;
  while (i < norm.length) {
    const ch = norm[i];
    if (ch === '*') {
      if (norm[i + 1] === '*') {
        if (norm[i + 2] === '/') {
          regexStr += '(?:.+/)?';
          i += 3;
          continue;
        }
        regexStr += '.*';
        i += 2;
        continue;
      }
      regexStr += '[^/]*';
      i++;
    } else if (ch === '?') {
      regexStr += '[^/]';
      i++;
    } else if ('.+^${}()|[]\\'.includes(ch)) {
      regexStr += '\\' + ch;
      i++;
    } else {
      regexStr += ch;
      i++;
    }
  }
  regexStr += '$';
  const flags = (caseInsensitive || process.platform === 'win32') ? 'i' : '';
  const re = new RegExp(regexStr, flags);
  _globRegexCache.set(cacheKey, re);
  return re;
}

function matchesAnyGlob(filePath, globs, caseInsensitive = false) {
  const norm = toPosix(filePath);
  return Array.isArray(globs) && globs.some(g => globToRegex(g, caseInsensitive).test(norm));
}

function isProtectedPath(filePath) {
  return matchesAnyGlob(filePath, PROTECTED_GLOBS, true);
}

function findGitRootFast(startDir) {
  let curr = path.resolve(startDir);
  for (;;) {
    if (path.basename(curr) !== '.git' && fs.existsSync(path.join(curr, '.git'))) {
      return curr;
    }
    const parent = path.dirname(curr);
    if (parent === curr) return null;
    curr = parent;
  }
}

function resolveGitCommonRoot(curr, gitPath) {
  try {
    if (fs.statSync(gitPath).isFile()) {
      const rawPtr = fs.readFileSync(gitPath, 'utf8');
      const ptrMatch = /^gitdir:\s*(.+)$/im.exec(rawPtr);
      if (ptrMatch) {
        const gitDir = path.resolve(curr, ptrMatch[1].trim());
        const commonDirFile = path.join(gitDir, 'commondir');
        if (fs.existsSync(commonDirFile)) {
          const commonDir = path.resolve(gitDir, fs.readFileSync(commonDirFile, 'utf8').trim());
          if (path.basename(commonDir) === '.git') {
            return path.dirname(commonDir);
          }
        }
      }
      const res = getSpawnSync()('git', ['rev-parse', '--git-common-dir'], {
        cwd: curr,
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const rawCommon = res.status === 0 ? String(res.stdout || '').trim() : '';
      if (rawCommon) {
        const commonDir = path.resolve(curr, rawCommon);
        if (path.basename(commonDir) === '.git') {
          return path.dirname(commonDir);
        }
      }
    }
  } catch {
    // Fallback to curr
  }
  return curr;
}

function resolveHarnessRoots(absRawCwd) {
  const start = path.resolve(absRawCwd);
  let curr = start;
  let firstHarnessRoot = null;
  for (;;) {
    const gitPath = path.join(curr, '.git');
    if (path.basename(curr) !== '.git' && fs.existsSync(gitPath)) {
      const root = firstHarnessRoot || resolveGitCommonRoot(curr, gitPath);
      return { root, worktreeRoot: curr };
    }
    if (!firstHarnessRoot && fs.existsSync(path.join(curr, HARNESS_DIR))) {
      firstHarnessRoot = curr;
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  const fallback = firstHarnessRoot || start;
  return { root: fallback, worktreeRoot: fallback };
}

function extractPatchFiles(patchText) {
  if (!patchText || typeof patchText !== 'string') return [];
  const files = [];
  for (const line of patchText.split(/\r?\n/)) {
    const fileMatch = line.match(/^\*\*\*\s+(?:Add|Update|Delete)\s+File:\s+(.+?)\s*$/);
    if (fileMatch && fileMatch[1]) {
      files.push(fileMatch[1]);
      continue;
    }
    const moveMatch = line.match(/^\*\*\*\s+Move to:\s+(.+?)\s*$/);
    if (moveMatch && moveMatch[1]) {
      files.push(moveMatch[1]);
    }
  }
  return files;
}

function resolveActiveTaskIdInProc(harnessBase, worktreeRoot, contractsDir, explicitTask) {
  if (!fs.existsSync(contractsDir)) return null;
  if (typeof explicitTask === 'string' && explicitTask.trim()) {
    const candidate = explicitTask.trim();
    if (fs.existsSync(path.join(contractsDir, `${candidate}.json`))) return candidate;
    return null;
  }
  const wtHash = getCrypto().createHash('sha256').update(normalizePathForKey(worktreeRoot), 'utf8').digest('hex').slice(0, 16);
  const wtPointer = path.join(harnessBase, 'worktree-tasks', `${wtHash}.json`);
  for (const ptr of [wtPointer, path.join(harnessBase, 'active-task.json')]) {
    if (!fs.existsSync(ptr)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(ptr, 'utf8'));
      const id = typeof data?.task_id === 'string' ? data.task_id.trim() : '';
      if (id && fs.existsSync(path.join(contractsDir, `${id}.json`))) return id;
    } catch {
      // Ignore malformed pointer
    }
  }
  return null;
}

function readPrecheckStamps(stampPath) {
  try {
    if (!fs.existsSync(stampPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(stampPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePrecheckStamps(stampPath, stamps) {
  try {
    const now = Date.now();
    const pruned = {};
    let count = 0;
    for (const [k, v] of Object.entries(stamps)) {
      if (count >= 64) break;
      if (v && typeof v.at === 'number' && now - v.at <= PRECHECK_TTL_MS) {
        pruned[k] = v;
        count++;
      }
    }
    fs.writeFileSync(stampPath, JSON.stringify(pruned) + '\n', 'utf8');
  } catch {
    // Non-fatal dedup cache write
  }
}

function isAllowedAgyBrainPath(absCandidate, root, worktreeRoot) {
  const brainRoot = path.resolve(getOs().homedir(), '.gemini', 'antigravity', 'brain');
  const normCandidate = path.resolve(absCandidate);
  const relBrain = toPosix(path.relative(brainRoot, normCandidate));
  if (!relBrain || relBrain === '.' || relBrain === '..' || relBrain.startsWith('../') || path.isAbsolute(relBrain)) {
    return false;
  }
  const relRoot = toPosix(path.relative(path.resolve(root), normCandidate));
  if (!path.isAbsolute(relRoot) && relRoot !== '..' && !relRoot.startsWith('../')) return false;
  if (worktreeRoot) {
    const relWt = toPosix(path.relative(path.resolve(worktreeRoot), normCandidate));
    if (!path.isAbsolute(relWt) && relWt !== '..' && !relWt.startsWith('../')) return false;
  }
  return true;
}

function mergeTargetAndPatchFiles(stdinObj, targets, workspaceRoot, meta) {
  const baseRoot = targets.effectiveCwd || workspaceRoot;
  const patchFiles = extractPatchEditTargets(stdinObj, baseRoot, meta);
  if (patchFiles.length === 0) return targets.files;
  const files = [...targets.files];
  const seen = new Set(files.map(f => normalizePathForKey(f)));
  for (const abs of patchFiles) {
    const key = normalizePathForKey(abs);
    if (!seen.has(key)) {
      seen.add(key);
      files.push(abs);
    }
  }
  return files;
}

function runSensorCheckFileFast(workspaceRoot, stdinObj, { phase = 'pre-edit', meta = null, targets = null, allFiles = null } = {}) {
  if (!stdinObj || typeof stdinObj !== 'object') return { decision: 'allow' };
  const resolvedMeta = meta || parseHookMeta(stdinObj);
  if (resolvedMeta.isNonEditTool) return { decision: 'allow' };

  const resolvedTargets = targets || extractHookEditTargets(stdinObj, workspaceRoot, resolvedMeta);
  const files = Array.isArray(allFiles)
    ? allFiles
    : mergeTargetAndPatchFiles(stdinObj, resolvedTargets, workspaceRoot, resolvedMeta);
  if (files.length === 0) return { decision: 'allow' };

  const probeDir = resolvedTargets.effectiveCwd || workspaceRoot;
  const { root, worktreeRoot } = resolveHarnessRoots(probeDir);
  const harnessBase = path.join(root, HARNESS_DIR);
  const hasHarness = fs.existsSync(harnessBase);
  const contractsDir = path.join(harnessBase, 'contracts');
  const taskId = hasHarness ? resolveActiveTaskIdInProc(harnessBase, worktreeRoot, contractsDir, null) : null;
  let contract = null;
  let contractMtime = 0;
  if (taskId) {
    try {
      const cPath = path.join(contractsDir, `${taskId}.json`);
      contractMtime = fs.statSync(cPath).mtimeMs;
      contract = JSON.parse(fs.readFileSync(cPath, 'utf8'));
    } catch {
      contract = null;
    }
  }

  // Post-edit dedup: if PreToolUse already allowed these exact normalized paths for the same contract mtime within TTL, skip re-running sensor checks
  const stampPath = path.join(harnessBase, PRECHECK_STAMP_FILE);
  if (phase === 'post-edit' && hasHarness && taskId && fs.existsSync(stampPath)) {
    const stamps = readPrecheckStamps(stampPath);
    const now = Date.now();
    const allFresh = files.every(f => {
      const rec = stamps[normalizePathForKey(f)];
      return rec && rec.decision === 'allow' && rec.contractMtime === contractMtime && now - rec.at <= PRECHECK_TTL_MS;
    });
    if (allFresh) return { decision: 'allow' };
  }

  const inWorktree = normalizePathForKey(worktreeRoot) !== normalizePathForKey(root);
  const taskWtDir = taskId ? path.join(harnessBase, 'worktrees', taskId) : null;
  const taskHasWtDir = Boolean(taskWtDir && fs.existsSync(taskWtDir));
  const effectiveWtBase = inWorktree ? worktreeRoot : (taskHasWtDir ? taskWtDir : worktreeRoot);
  const enforceWorktreeEscape = inWorktree || taskHasWtDir;
  const normalizedPaths = [];

  for (const absCandidate of files) {
    if (isAllowedAgyBrainPath(absCandidate, root, worktreeRoot)) {
      continue;
    }
    const relFromBase = toPosix(path.relative(effectiveWtBase, absCandidate));
    const relFromRoot = toPosix(path.relative(root, absCandidate));
    const escapesBase = path.isAbsolute(relFromBase) || relFromBase.startsWith('../') || relFromBase === '..';
    const escapesRoot = path.isAbsolute(relFromRoot) || relFromRoot.startsWith('../') || relFromRoot === '..';

    if (enforceWorktreeEscape && escapesBase) {
      return { decision: 'deny', reason: `[HARNESS SENSOR BLOCK] Path escapes worktree root: ${absCandidate}` };
    }
    if (escapesBase && escapesRoot) {
      return { decision: 'deny', reason: `[HARNESS SENSOR BLOCK] Path escapes workspace root: ${absCandidate}` };
    }

    let relPath = !escapesBase ? relFromBase : relFromRoot;
    if (isProtectedPath(relPath) || (!escapesRoot && isProtectedPath(relFromRoot))) {
      return {
        decision: 'deny',
        reason: `[HARNESS SENSOR BLOCK] Direct agent tampering with protected harness/git path is forbidden: ${relPath}`,
      };
    }

    if (taskId) {
      const wtPrefix = `.harness/worktrees/${taskId}/`;
      const matchesPrefix = process.platform === 'win32'
        ? relPath.toLowerCase().startsWith(wtPrefix.toLowerCase())
        : relPath.startsWith(wtPrefix);
      if (matchesPrefix) relPath = relPath.slice(wtPrefix.length);
    }
    normalizedPaths.push(relPath);
  }

  if (contract && Array.isArray(contract.allowed_paths)) {
    for (const relPath of normalizedPaths) {
      const isProgressFile = process.platform === 'win32'
        ? relPath.toLowerCase() === '.harness/progress.md'
        : relPath === '.harness/PROGRESS.md';
      if (isProgressFile) continue;
      if (!matchesAnyGlob(relPath, contract.allowed_paths)) {
        return {
          decision: 'deny',
          reason: `[HARNESS SENSOR BLOCK] File "${relPath}" is outside contract "${contract.task_id}" allowed_paths: [${contract.allowed_paths.join(', ')}]`,
        };
      }
    }
  }

  if (phase === 'pre-edit' && hasHarness && taskId) {
    const stamps = readPrecheckStamps(stampPath);
    const now = Date.now();
    for (const absCandidate of files) {
      stamps[normalizePathForKey(absCandidate)] = { at: now, contractMtime, decision: 'allow' };
    }
    writePrecheckStamps(stampPath, stamps);
  }

  return { decision: 'allow' };
}

function extractHookEditTargets(stdinObj, workspaceRoot, meta = null) {
  if (!stdinObj || typeof stdinObj !== 'object') {
    return { isMcpSkip: false, isApplyEdits: false, effectiveCwd: workspaceRoot, files: [] };
  }
  const resolvedMeta = meta || parseHookMeta(stdinObj);
  if (resolvedMeta.isNonApplyEditsMcp) {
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
  const { tcArgs, toolInput, inputObj } = resolvedMeta.getContainers();
  const isCallMcp = resolvedMeta.isCallMcp;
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
    isApplyEdits: resolvedMeta.isApplyEdits,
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

function verifyDirectImpeccableBin(agentsDir) {
  const scriptsDir = path.join(agentsDir, 'skills', 'impeccable', 'scripts');
  const versionPath = path.join(scriptsDir, 'VERSION');
  const manifestPath = path.join(scriptsDir, 'engine-checksums.txt');
  if (!fs.existsSync(versionPath) || !fs.existsSync(manifestPath)) return null;
  const version = fs.readFileSync(versionPath, 'utf8').trim();
  if (!version) return null;
  const arch = (/^ARM64$/i.test(process.env.PROCESSOR_ARCHITECTURE || '') || process.arch === 'arm64') ? 'arm64' : 'x64';
  const home = process.env.IMPECCABLE_HOME || path.join(getOs().homedir(), '.impeccable');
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

function resolveDirectImpeccableBin(agentsDir) {
  if (process.platform !== 'win32' || process.env.IMPECCABLE_BIN) return null;
  const cacheKey = `${agentsDir}|${process.env.IMPECCABLE_HOME || ''}`;
  if (_directImpeccableBinCache.has(cacheKey)) {
    return _directImpeccableBinCache.get(cacheKey);
  }
  const resolved = verifyDirectImpeccableBin(agentsDir);
  _directImpeccableBinCache.set(cacheKey, resolved);
  return resolved;
}

function invokeImpeccableOnce(agentsDir, workspaceRoot, effectiveStdin) {
  const isWin = process.platform === 'win32';
  const skillDir = path.join(agentsDir, 'skills', 'impeccable');
  const scriptPath = path.join(skillDir, 'scripts', isWin ? 'impeccable.cmd' : 'impeccable');
  if (!fs.existsSync(scriptPath)) return {};

  const directExe = isWin ? resolveDirectImpeccableBin(agentsDir) : null;
  let res;
  if (directExe) {
    res = getSpawnSync()(directExe, ['hook'], {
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
    res = getSpawnSync()(comspec, ['/d', '/s', '/c', `""${scriptPath}" hook"`], {
      cwd: workspaceRoot,
      input: effectiveStdin,
      encoding: 'utf8',
      windowsVerbatimArguments: true,
      maxBuffer: 5 * 1024 * 1024,
    });
  } else {
    res = getSpawnSync()('sh', [scriptPath, 'hook'], {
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

const TASTESKILL_SKIP_DIR = /^(node_modules|\.git|\.taste-skill|\.next|\.astro|\.svelte-kit|\.cache|\.agents|\.claude|\.codex|\.harness)$/;

function hasDirtyMatchingFile(lines, extSet) {
  if (!Array.isArray(lines)) return true;
  for (const line of lines) {
    if (!line || line.length < 4) continue;
    const st = line.slice(0, 2);
    if (st.includes('D')) continue;
    const rel = line.slice(3).split(' -> ').pop().trim().replace(/^"|"$/g, '');
    if (rel && extSet.has(path.extname(rel).toLowerCase())) {
      return true;
    }
  }
  return false;
}

function hasTasteSkillMarkerIn(dir) {
  const dot = path.join(dir, '.taste-skill');
  try {
    if (!fs.existsSync(dot)) return false;
    return fs.existsSync(path.join(dot, 'build.json')) || fs.existsSync(path.join(dot, 'gate.json'));
  } catch {
    return true;
  }
}

function hasArmedTasteSkillProject(workspaceRoot) {
  const base = path.resolve(workspaceRoot);
  if (hasTasteSkillMarkerIn(base)) return true;
  let level = [base];
  let visited = 0;
  for (let i = 0; i < 2; i++) {
    const next = [];
    for (const d of level) {
      let entries;
      try {
        entries = fs.readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        if (TASTESKILL_SKIP_DIR.test(e.name)) continue;
        if (i > 0 && e.name.startsWith('.')) continue;
        if (visited >= 400) return false;
        visited++;
        const child = path.join(d, e.name);
        if (hasTasteSkillMarkerIn(child)) return true;
        if (i === 0) next.push(child);
      }
    }
    level = next;
    if (level.length === 0) break;
  }
  return false;
}

function extractPatchEditTargets(stdinObj, baseRoot, meta = null) {
  const resolvedMeta = meta || parseHookMeta(stdinObj);
  const { tcArgs, toolInput, inputObj } = resolvedMeta.getContainers();
  const patchSources = [
    tcArgs?.patch, tcArgs?.input,
    toolInput?.patch, toolInput?.input,
    inputObj?.patch, inputObj?.input,
    stdinObj?.patch,
    typeof stdinObj?.tool_input === 'string' ? stdinObj.tool_input : null,
    typeof stdinObj?.input === 'string' ? stdinObj.input : null,
  ];
  const out = [];
  for (const patchText of patchSources) {
    for (const p of extractPatchFiles(patchText)) {
      out.push(path.isAbsolute(p) ? path.resolve(p) : path.resolve(baseRoot, p));
    }
  }
  return out;
}

function resolveUiEditTargets(stdinObj, workspaceRoot, meta = null) {
  const resolvedMeta = meta || parseHookMeta(stdinObj);
  const targets = extractHookEditTargets(stdinObj, workspaceRoot, resolvedMeta);
  if (targets.isMcpSkip) return { skip: true, effectiveCwd: targets.effectiveCwd, isApplyEdits: false, uiFiles: [] };
  const allFiles = targets.files.length > 0
    ? targets.files
    : extractPatchEditTargets(stdinObj, targets.effectiveCwd || workspaceRoot, resolvedMeta);
  const uiFiles = allFiles.filter(f => UI_EXTENSIONS.has(path.extname(f).toLowerCase()));
  if (targets.isApplyEdits && uiFiles.length === 0) {
    return { skip: true, effectiveCwd: targets.effectiveCwd, isApplyEdits: true, uiFiles: [] };
  }
  if (allFiles.length > 0 && uiFiles.length === 0) {
    return { skip: true, effectiveCwd: targets.effectiveCwd, isApplyEdits: targets.isApplyEdits, uiFiles: [] };
  }
  return { skip: false, effectiveCwd: targets.effectiveCwd, isApplyEdits: targets.isApplyEdits, uiFiles };
}

function runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop = false, uiTargetInfo = null, meta = null } = {}) {
  if (isStop && shouldBypassStop(stdinObj)) return {};
  if (!isStop && !uiTargetInfo && isNonMatchingEditTool(stdinObj, meta)) return {};

  const info = !isStop ? (uiTargetInfo || resolveUiEditTargets(stdinObj, workspaceRoot, meta)) : null;
  if (info && info.skip) return {};
  if (info && info.isApplyEdits) {
    if (info.uiFiles.length === 0) return {};
    const outputs = info.uiFiles.map(absPath =>
      invokeImpeccableOnce(
        agentsDir,
        info.effectiveCwd,
        JSON.stringify({
          ...stdinObj,
          tool_name: 'Edit',
          tool_input: { file_path: absPath },
          cwd: info.effectiveCwd,
        })
      )
    );
    return mergeHookOutputs(outputs, 'post-edit');
  }

  const effectiveStdin = normalizeImpeccableStdin(rawStdin, stdinObj);
  return invokeImpeccableOnce(agentsDir, workspaceRoot, effectiveStdin);
}

function runImpeccable(agentsDir, workspaceRoot, rawStdin, stdinObj) {
  const isStop = !getHookToolName(stdinObj) || stdinObj?.hook_event_name === 'Stop';
  if (isStop && shouldBypassStop(stdinObj)) {
    process.stdout.write('{}\n');
    return;
  }
  const result = runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop });
  process.stdout.write(JSON.stringify(result) + '\n');
}

function runCraftGateResult(agentsDir, workspaceRoot, stdinObj, phase, optsExtra = {}) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return {};
  if (phase === 'post-edit' && !optsExtra.uiTargetInfo && isNonMatchingEditTool(stdinObj, optsExtra.meta)) return {};
  let files = [];
  if (phase === 'post-edit') {
    const info = optsExtra.uiTargetInfo || resolveUiEditTargets(stdinObj, workspaceRoot, optsExtra.meta);
    if (info.skip) return {};
    if (info.uiFiles.length > 0) files = info.uiFiles;
  } else if (phase === 'stop' && optsExtra.statusInfo && optsExtra.statusInfo.ok) {
    if (!hasDirtyMatchingFile(optsExtra.statusInfo.lines, UI_EXTENSIONS)) return {};
  }
  const gatePath = path.join(agentsDir, 'skills', 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs');
  if (!fs.existsSync(gatePath)) return {};
  const gate = require(gatePath);
  const gateOpts = { hook: 'antigravity', phase, files, json: false };
  if (phase === 'stop' && optsExtra.statusInfo && optsExtra.statusInfo.ok) {
    gateOpts.statusLines = optsExtra.statusInfo.lines;
    gateOpts.repoRoot = optsExtra.statusInfo.repoRoot;
  }
  const outcome = gate.runGate(gateOpts, stdinObj, workspaceRoot);
  return parseJsonSafe(outcome.stdout) || {};
}

function runCraftGate(agentsDir, workspaceRoot, _rawStdin, stdinObj, phase, meta = null) {
  const statusInfo = phase === 'stop' ? collectGitStatusLinesOnce(workspaceRoot) : null;
  const result = runCraftGateResult(agentsDir, workspaceRoot, stdinObj, phase, { statusInfo, meta });
  process.stdout.write(JSON.stringify(result) + '\n');
}

function runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, phase, statusLines = null, optsExtra = {}) {
  if (phase === 'stop' && shouldBypassStop(stdinObj)) return {};
  if (phase === 'post-edit') {
    const resolvedMeta = optsExtra.meta || parseHookMeta(stdinObj);
    if (resolvedMeta.isNonEditTool) return {};
    const files = Array.isArray(optsExtra.allFiles)
      ? optsExtra.allFiles
      : (optsExtra.targets || extractHookEditTargets(stdinObj, workspaceRoot, resolvedMeta)).files;
    if (files.length > 0 && !files.some(f => CODE_EXTENSIONS.has(path.extname(f).toLowerCase()))) {
      return {};
    }
  } else if (phase === 'stop' && Array.isArray(statusLines)) {
    const hasCodeFile = statusLines.some(line => {
      if (!line || line.length < 4) return false;
      const st = line.slice(0, 2);
      if (st.includes('D')) return false;
      const rel = line.slice(3).split(' -> ').pop().trim().replace(/^"|"$/g, '');
      return Boolean(rel) && CODE_EXTENSIONS.has(path.extname(rel).toLowerCase());
    });
    if (!hasCodeFile) return {};
  }
  const gatePath = path.join(agentsDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness-code-gate.cjs');
  if (!fs.existsSync(gatePath)) return {};
  const gate = require(gatePath);
  const opts = { hook: 'antigravity', phase, files: [], json: false };
  if (Array.isArray(statusLines)) opts.statusLines = statusLines;
  const outcome = gate.runGate(opts, stdinObj, workspaceRoot);
  return parseJsonSafe(outcome.stdout) || {};
}

function getSwarmDedupFile() {
  return path.join(getOs().tmpdir(), 'agy-swarm-stop-dedup.json');
}

function runSwarmStopGuardMeta(agentsDir, stdinObj) {
  if (shouldBypassStop(stdinObj)) return { verdict: {}, isWaitPark: false };
  const transcriptPath = stdinObj?.transcriptPath || stdinObj?.transcript_path;
  if (!transcriptPath || typeof transcriptPath !== 'string') return { verdict: {}, isWaitPark: false };
  if (stdinObj && typeof stdinObj === 'object' && _swarmGuardMemCache.has(stdinObj)) {
    return _swarmGuardMemCache.get(stdinObj);
  }
  let dedupKey = null;
  let dedupStore = null;
  try {
    const st = fs.statSync(transcriptPath);
    dedupKey = `${normalizePathForKey(transcriptPath)}|${Math.floor(st.mtimeMs)}|${st.size}`;
  } catch {
    // Missing transcript: skip swarm guard without loading module
    return { verdict: {}, isWaitPark: false };
  }
  try {
    const dedupFile = getSwarmDedupFile();
    if (fs.existsSync(dedupFile)) {
      dedupStore = JSON.parse(fs.readFileSync(dedupFile, 'utf8'));
      const cached = dedupStore && dedupStore[dedupKey];
      if (cached && typeof cached.at === 'number' && Date.now() - cached.at <= SWARM_DEDUP_TTL_MS) {
        const meta = { verdict: cached.verdict || {}, isWaitPark: Boolean(cached.isWaitPark) };
        if (stdinObj && typeof stdinObj === 'object') _swarmGuardMemCache.set(stdinObj, meta);
        return meta;
      }
    }
  } catch {
    // Corrupt/unreadable dedup cache: ignore cache and evaluate guard fail-closed
    dedupStore = null;
  }
  const guardPath = path.join(agentsDir, 'scripts', 'swarm-stop-guard.cjs');
  if (!fs.existsSync(guardPath)) return { verdict: {}, isWaitPark: false };
  const guard = require(guardPath);
  const rawRes = typeof guard.evaluateStopWithMeta === 'function'
    ? guard.evaluateStopWithMeta(stdinObj)
    : { verdict: guard.evaluateStop(stdinObj), isWaitPark: false };
  const meta = { verdict: rawRes?.verdict || {}, isWaitPark: Boolean(rawRes?.isWaitPark) };
  if (stdinObj && typeof stdinObj === 'object') _swarmGuardMemCache.set(stdinObj, meta);
  if (dedupKey) {
    try {
      const now = Date.now();
      const next = {};
      let count = 0;
      if (dedupStore && typeof dedupStore === 'object') {
        for (const [k, v] of Object.entries(dedupStore)) {
          if (count >= 31) break;
          if (v && typeof v.at === 'number' && now - v.at <= SWARM_DEDUP_TTL_MS) {
            next[k] = v;
            count++;
          }
        }
      }
      next[dedupKey] = { at: now, verdict: meta.verdict, isWaitPark: meta.isWaitPark };
      fs.writeFileSync(getSwarmDedupFile(), JSON.stringify(next), 'utf8');
    } catch {
      // Non-fatal dedup write
    }
  }
  return meta;
}

function runSwarmStopGuardResult(agentsDir, stdinObj) {
  return runSwarmStopGuardMeta(agentsDir, stdinObj).verdict;
}

function collectGitStatusLinesOnce(workspaceRoot) {
  const repoRoot = findGitRootFast(workspaceRoot);
  if (!repoRoot) return null;
  const st = getSpawnSync()(
    'git',
    ['-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all'],
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true }
  );
  if (st.status !== 0) return null;
  return {
    ok: true,
    repoRoot,
    lines: String(st.stdout || '').split(/\r?\n/),
  };
}

function runVerifyStatusCheckFast(agentsDir, workspaceRoot, rawStdin, stdinObj) {
  if (shouldBypassStop(stdinObj)) return {};
  const { root, worktreeRoot } = resolveHarnessRoots(workspaceRoot);
  const harnessBase = path.join(root, HARNESS_DIR);
  if (!fs.existsSync(harnessBase)) return {};
  const taskId = resolveActiveTaskIdInProc(harnessBase, worktreeRoot, path.join(harnessBase, 'contracts'), null);
  if (!taskId) return {};
  const receiptFile = path.join(harnessBase, 'receipts', `${taskId}.json`);
  if (!fs.existsSync(receiptFile)) {
    return {
      decision: 'continue',
      reason: `[HARNESS STOP CHECK] Active contract "${taskId}" has no verification receipt (.harness/receipts/${taskId}.json). Run 'harness.mjs verify run --task ${taskId}' and checkpoint .harness/PROGRESS.md before finishing.`,
    };
  }
  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  } catch {
    return {
      decision: 'continue',
      reason: `[HARNESS STOP CHECK] Active contract "${taskId}" has an unreadable verification receipt (.harness/receipts/${taskId}.json). Re-run 'harness.mjs verify run --task ${taskId}'.`,
    };
  }
  if (receipt.status !== 'PASS') {
    return {
      decision: 'continue',
      reason: `[HARNESS STOP CHECK] Active contract "${taskId}" verification receipt status is "${receipt.status || 'UNKNOWN'}" (expected "PASS"). Fix failures, re-run 'harness.mjs verify run --task ${taskId}', and checkpoint .harness/PROGRESS.md before finishing.`,
    };
  }
  if (receipt.skeptic_verdict === 'REJECT') {
    return {
      decision: 'continue',
      reason: `[HARNESS STOP CHECK] Active contract "${taskId}" was REJECTED by Cold-Context Skeptic (${receipt.skeptic_reason || 'blocking issues unresolved'}). Fix issues, re-run 'harness.mjs verify run --task ${taskId}', and re-stamp skeptic before finishing.`,
    };
  }
  return runHarnessCliResult(agentsDir, workspaceRoot, rawStdin, ['verify', 'status-check', '--hook', 'antigravity']);
}

function runHarnessCliResult(agentsDir, workspaceRoot, rawStdin, args) {
  const harnessPath = path.join(agentsDir, 'skills', 'continuous-agent-loop', 'scripts', 'harness.mjs');
  if (!fs.existsSync(harnessPath)) return {};
  const res = getSpawnSync()(process.execPath, [harnessPath, ...args], {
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
  if (!hasArmedTasteSkillProject(workspaceRoot)) return {};

  const res = getSpawnSync()(process.execPath, [gatePath, '--hook', 'antigravity'], {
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

function runAvoidAiWritingResult(agentsDir, workspaceRoot, stdinObj, statusInfo = undefined) {
  if (shouldBypassStop(stdinObj)) return {};

  const gatePath = path.join(agentsDir, 'skills', 'avoid-ai-writing', 'bin', 'avoid-ai-writing-gate.js');
  if (!fs.existsSync(gatePath)) return {};

  const resolvedStatus = statusInfo === undefined ? collectGitStatusLinesOnce(workspaceRoot) : statusInfo;
  if (!resolvedStatus || !resolvedStatus.ok) return {};
  const { repoRoot, lines } = resolvedStatus;

  const files = lines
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

  const res = getSpawnSync()(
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
  const gitRes = getSpawnSync()('git', ['status', '--porcelain'], { cwd: workspaceRoot, encoding: 'utf8', windowsHide: true });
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

  const res = getSpawnSync()(
    process.execPath,
    [harnessPath, 'memory', 'brief', '--hook', 'antigravity'],
    {
      cwd: workspaceRoot,
      input: rawStdin,
      encoding: 'utf8',
      windowsHide: true,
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
    const isCraftEdit = mode === 'craft-gate-edit-bundle' || mode === 'craft-gate-edit';
    const isHarnessEdit = mode === 'harness-pre-edit-bundle' || mode === 'harness-post-edit-bundle';
    const meta = (isCraftEdit || isHarnessEdit) ? parseHookMeta(stdinObj) : null;
    if (meta && meta.isNonEditTool) {
      process.stdout.write(isHarnessEdit ? '{"decision":"allow"}\n' : '{}\n');
      return;
    }

    const agentsDir = path.resolve(__dirname, '..');
    const workspaceRoot = resolveWorkspaceRoot(stdinObj, path.resolve(agentsDir, '..'));

    if (mode === 'impeccable') {
      runImpeccable(agentsDir, workspaceRoot, rawStdin, stdinObj);
    } else if (mode === 'craft-gate-edit') {
      runCraftGate(agentsDir, workspaceRoot, rawStdin, stdinObj, 'post-edit', meta);
    } else if (mode === 'craft-gate-stop') {
      runCraftGate(agentsDir, workspaceRoot, rawStdin, stdinObj, 'stop');
    } else if (mode === 'tasteskill-gate') {
      runTasteskillGate(agentsDir, workspaceRoot, rawStdin, stdinObj);
    } else if (mode === 'avoid-ai-writing') {
      runAvoidAiWriting(agentsDir, workspaceRoot, stdinObj);
    } else if (mode === 'memory-brief') {
      runMemoryBrief(agentsDir, workspaceRoot, rawStdin);
    } else if (mode === 'craft-gate-edit-bundle') {
      const uiTargetInfo = resolveUiEditTargets(stdinObj, workspaceRoot, meta);
      if (uiTargetInfo.skip) {
        process.stdout.write('{}\n');
      } else {
        const merged = mergeHookOutputs([
          runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop: false, uiTargetInfo, meta }),
          runCraftGateResult(agentsDir, workspaceRoot, stdinObj, 'post-edit', { uiTargetInfo, meta }),
        ], 'post-edit');
        process.stdout.write(JSON.stringify(merged) + '\n');
      }
    } else if (mode === 'craft-gate-stop-bundle') {
      if (shouldBypassStop(stdinObj)) {
        process.stdout.write('{}\n');
      } else {
        const swarmMeta = runSwarmStopGuardMeta(agentsDir, stdinObj);
        if (swarmMeta.isWaitPark) {
          process.stdout.write('{}\n');
        } else {
          const statusInfo = collectGitStatusLinesOnce(workspaceRoot);
          const hasUiDirty = !statusInfo || !statusInfo.ok || hasDirtyMatchingFile(statusInfo.lines, UI_EXTENSIONS);
          const merged = mergeHookOutputs([
            hasUiDirty ? runImpeccableResult(agentsDir, workspaceRoot, rawStdin, stdinObj, { isStop: true }) : {},
            hasUiDirty ? runCraftGateResult(agentsDir, workspaceRoot, stdinObj, 'stop', { statusInfo }) : {},
            runTasteskillGateResult(agentsDir, workspaceRoot, rawStdin, stdinObj),
            runAvoidAiWritingResult(agentsDir, workspaceRoot, stdinObj, statusInfo),
            swarmMeta.verdict,
          ], 'stop');
          process.stdout.write(JSON.stringify(merged) + '\n');
        }
      }
    } else if (mode === 'harness-pre-edit-bundle') {
      const targets = extractHookEditTargets(stdinObj, workspaceRoot, meta);
      const sensorRes = runSensorCheckFileFast(workspaceRoot, stdinObj, { phase: 'pre-edit', meta, targets });
      process.stdout.write(JSON.stringify(sensorRes) + '\n');
    } else if (mode === 'harness-post-edit-bundle') {
      const targets = extractHookEditTargets(stdinObj, workspaceRoot, meta);
      const allFiles = mergeTargetAndPatchFiles(stdinObj, targets, workspaceRoot, meta);
      const sensorRes = runSensorCheckFileFast(workspaceRoot, stdinObj, { phase: 'post-edit', meta, targets, allFiles });
      const merged = sensorRes.decision === 'deny'
        ? sensorRes
        : mergeHookOutputs([
            sensorRes,
            runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, 'post-edit', null, { meta, targets, allFiles }),
          ], 'post-edit');
      process.stdout.write(JSON.stringify(merged) + '\n');
    } else if (mode === 'harness-stop-bundle') {
      if (shouldBypassStop(stdinObj)) {
        process.stdout.write('{}\n');
      } else {
        const swarmMeta = runSwarmStopGuardMeta(agentsDir, stdinObj);
        if (swarmMeta.isWaitPark) {
          process.stdout.write('{}\n');
        } else {
          const statusInfo = collectGitStatusLinesOnce(workspaceRoot);
          const merged = mergeHookOutputs([
            swarmMeta.verdict,
            runVerifyStatusCheckFast(agentsDir, workspaceRoot, rawStdin, stdinObj),
            runHarnessCodeGateResult(agentsDir, workspaceRoot, stdinObj, 'stop', statusInfo ? statusInfo.lines : null),
          ], 'stop');
          process.stdout.write(JSON.stringify(merged) + '\n');
        }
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

module.exports = {
  main,
  resolveWorkspaceRoot,
  extractHookEditTargets,
  isNonApplyEditsMcpCall,
  isNonMatchingEditTool,
  runSensorCheckFileFast,
  runSwarmStopGuardMeta,
  hasArmedTasteSkillProject,
  hasDirtyMatchingFile,
  resolveUiEditTargets,
  resolveDirectImpeccableBin,
  mergeHookOutputs,
};
