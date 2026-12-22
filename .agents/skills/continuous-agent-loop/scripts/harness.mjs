#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

/**
 * Self-Improving Agent Harness CLI (Zero External Dependencies)
 * Meta-Harness / ACE 2026 Engine:
 *   1. Contract Gate & Worktree-Scoped Pointers (`contract init`)
 *   2. Adaptive Worktree Sandbox (`worktree spawn|merge|abort`)
 *   3. Boundary Sensor (`sensor check-file --hook <antigravity|claude|codex>`)
 *   4. Deterministic Receipt Verifier & Diff Freshness Gate (`verify run|status-check`)
 *   5. Cold-Context Skeptic Packet & Closed-Loop JSON Stamp (`skeptic-packet`, `stamp-skeptic`)
 *   6. Dual-Polarity ACE Memory Flywheel (`flywheel record|promote|feedback|digest|prune|test`, `eval ingest`)
 *   7. Just-in-Time SessionStart Memory Brief (`memory brief`) & Telemetry (`telemetry record|summary`)
 *   + Compaction Checkpoint (`checkpoint`) & Git Hook Gate (`install-git-hook`, `pre-commit-check`)
 */

const HARNESS_DIR = '.harness';
const PROTECTED_GLOBS = [
  '.harness/receipts/**',
  '.harness/contracts/**',
  '.git/hooks/**',
  '.git/config',
];

const STOP_BYPASS_REASONS = new Set([
  'USER_CANCELED',
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
]);

const PROMOTED_START_MARKER = '<!-- flywheel-promoted-rules-start -->';
const PROMOTED_END_MARKER = '<!-- flywheel-promoted-rules-end -->';
const EXEMPLAR_START_MARKER = '<!-- flywheel-exemplars-start -->';
const EXEMPLAR_END_MARKER = '<!-- flywheel-exemplars-end -->';
const STAGED_START_MARKER = '<!-- flywheel-staged-rules-start -->';
const STAGED_END_MARKER = '<!-- flywheel-staged-rules-end -->';

const PROMOTED_HEADING_RE = /^##\s+(?:\d+\.\s+)?Promoted\s+(?:Guardrails|Project Invariants)\b/i;
const EXEMPLAR_HEADING_RE = /^##\s+(?:\d+\.\s+)?Promoted\s+(?:Positive\s+)?Exemplars\b/i;
const STAGED_HEADING_RE = /^##\s+(?:\d+\.\s+)?Staged\s+Candidates\b/i;

const INVARIANT_MAX_BYTES = 24000;
const INVARIANT_SOFT_BYTES = 12288;
const INVARIANT_PROMOTED_SOFT_LIMIT = 20;
const INVARIANT_EXEMPLAR_SOFT_LIMIT = 8;
const POLICY_MAX_BYTES = 8192;
const DIGEST_DOMAIN_THRESHOLD = 3;
const JACCARD_DEDUP_THRESHOLD = 0.75;

const PRIOR_VERDICT_FIELDS = [
  'skeptic_verdict',
  'skeptic_reason',
  'skeptic_stamped_at',
  'consecutive_failures',
  'strike',
  'escalation_action',
];

const BOILERPLATE_RULE_PATTERNS = [
  /^(?:resolve|fix)\s+(?:failed\s+commands?|errors?|bugs?|issues?|failures?)\b/i,
  /^(?:be\s+careful|double\s+check|make\s+sure|always\s+test|verify\s+everything|check\s+before)\b/i,
  /^(?:do\s+better|avoid\s+mistakes|follow\s+best\s+practices|write\s+good\s+code)\b/i,
];

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'into', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'their', 'then',
  'there', 'these', 'they', 'this', 'to', 'was', 'were', 'will', 'with', 'not', 'no',
  'can', 'all', 'any', 'but', 'if', 'else', 'when', 'where', 'which', 'while', 'do',
  'does', 'did', 'use', 'using', 'used', 'should', 'must', 'never', 'always', 'before',
  'after', 'only', 'more', 'than', 'via', 'per', 'run', 'set', 'get', 'add', 'new',
  'js', 'ts', 'mjs', 'cjs', 'jsx', 'tsx', 'py', 'md', 'json', 'txt', 'yml', 'yaml',
  'sh', 'css', 'html', 'src', 'lib', 'app', 'dist', 'build', 'const', 'let', 'var',
  'function', 'return', 'import', 'export', 'default', 'true', 'false', 'null',
  'undefined', 'async', 'await', 'class', 'void', 'type', 'interface', 'string',
  'number', 'boolean', 'console', 'log',
]);

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function normalizePathForHash(p) {
  const norm = toPosix(path.resolve(p)).replace(/\/+$/, '');
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function globToRegex(globPattern, { caseInsensitive = false } = {}) {
  const norm = toPosix(globPattern.trim());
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
  return new RegExp(regexStr, flags);
}

function matchesAnyGlob(filePath, globs, opts = {}) {
  const norm = toPosix(filePath);
  return globs.some(g => globToRegex(g, opts).test(norm));
}

function isProtectedPath(filePath) {
  return matchesAnyGlob(filePath, PROTECTED_GLOBS, { caseInsensitive: true });
}

function findGitRootFast(startDir = process.cwd()) {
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

function resolveWorkspaceRoot(cwd = process.cwd()) {
  let curr = path.resolve(cwd);
  while (true) {
    const gitPath = path.join(curr, '.git');
    if (path.basename(curr) !== '.git' && fs.existsSync(gitPath)) {
      try {
        if (fs.statSync(gitPath).isFile()) {
          // Pure-fs resolution of linked git worktree pointers (avoids ~35ms git subprocess spawn)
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
          const rawCommon = execFileSync('git', ['rev-parse', '--git-common-dir'], {
            cwd: curr,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
          }).trim();
          if (rawCommon) {
            const commonDir = path.resolve(curr, rawCommon);
            if (path.basename(commonDir) === '.git') {
              return path.dirname(commonDir);
            }
          }
        }
      } catch {
        // Fallback to curr if git common-dir lookup fails
      }
      return curr;
    }
    if (fs.existsSync(path.join(curr, HARNESS_DIR))) {
      return curr;
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  return path.resolve(cwd);
}

function resolveWorktreeRoot(cwd = process.cwd()) {
  const absCwd = path.resolve(cwd);
  const fastRoot = findGitRootFast(absCwd);
  if (fastRoot) return fastRoot;
  return resolveWorkspaceRoot(absCwd);
}

function harnessPaths(root, worktreeRoot = root) {
  const base = path.join(root, HARNESS_DIR);
  return {
    root,
    worktreeRoot: path.resolve(worktreeRoot || root),
    base,
    contracts: path.join(base, 'contracts'),
    receipts: path.join(base, 'receipts'),
    worktrees: path.join(base, 'worktrees'),
    worktreeTasks: path.join(base, 'worktree-tasks'),
    context: path.join(base, 'context'),
    ab: path.join(base, 'ab'),
    evals: path.join(base, 'evals'),
    regressions: path.join(base, 'evals', 'regressions.jsonl'),
    exemplars: path.join(base, 'evals', 'exemplars.jsonl'),
    metrics: path.join(base, 'evals', 'orchestration-metrics.jsonl'),
    progress: path.join(base, 'PROGRESS.md'),
    activeTask: path.join(base, 'active-task.json'),
  };
}

function ensureDirs(dirs) {
  for (const d of dirs) {
    fs.mkdirSync(d, { recursive: true });
  }
}

function writeFileAtomic(filePath, content) {
  ensureDirs([path.dirname(filePath)]);
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function getWorktreeTaskFile(hp, wtRoot = hp.worktreeRoot) {
  const hash = sha256(normalizePathForHash(wtRoot)).slice(0, 16);
  return path.join(hp.worktreeTasks, `${hash}.json`);
}

function removeWorktreeTaskPointer(hp, wtRoot) {
  const wtFile = getWorktreeTaskFile(hp, wtRoot);
  if (fs.existsSync(wtFile)) {
    fs.rmSync(wtFile, { force: true });
  }
  if (fs.existsSync(hp.worktreeTasks)) {
    const targetNorm = normalizePathForHash(wtRoot);
    for (const f of fs.readdirSync(hp.worktreeTasks)) {
      if (!f.endsWith('.json')) continue;
      const full = path.join(hp.worktreeTasks, f);
      try {
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (data?.worktree_root && normalizePathForHash(data.worktree_root) === targetNorm) {
          fs.rmSync(full, { force: true });
        }
      } catch {
        // Ignore unreadable pointer
      }
    }
  }
}

function writeActiveTaskPointer(hp, taskId, wtRoot = hp.worktreeRoot) {
  ensureDirs([hp.base, hp.worktreeTasks]);
  const nowIso = new Date().toISOString();
  const wtFile = getWorktreeTaskFile(hp, wtRoot);
  const wtPayload = {
    task_id: taskId,
    worktree_root: toPosix(path.resolve(wtRoot)),
    updated_at: nowIso,
  };
  fs.writeFileSync(wtFile, JSON.stringify(wtPayload, null, 2) + '\n', 'utf8');

  const isMainTree = normalizePathForHash(wtRoot) === normalizePathForHash(hp.root);
  if (isMainTree || !fs.existsSync(hp.activeTask)) {
    fs.writeFileSync(
      hp.activeTask,
      JSON.stringify({ task_id: taskId, updated_at: nowIso }, null, 2) + '\n',
      'utf8'
    );
  }
}

function readTaskIdFromPointer(pointerPath, contractsDir) {
  if (!fs.existsSync(pointerPath)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(pointerPath, 'utf8'));
    if (data && typeof data.task_id === 'string' && data.task_id.trim()) {
      const id = data.task_id.trim();
      if (!contractsDir || fs.existsSync(path.join(contractsDir, `${id}.json`))) {
        return id;
      }
    }
  } catch {
    // Ignore malformed pointer
  }
  return null;
}

function resolveTaskId(hp, explicitTask) {
  if (explicitTask && typeof explicitTask === 'string') return explicitTask;

  const wtTask = readTaskIdFromPointer(getWorktreeTaskFile(hp, hp.worktreeRoot), hp.contracts);
  if (wtTask) return wtTask;

  const fallbackTask = readTaskIdFromPointer(hp.activeTask, hp.contracts);
  if (fallbackTask) return fallbackTask;

  if (fs.existsSync(hp.contracts)) {
    const files = fs.readdirSync(hp.contracts).filter(f => f.endsWith('.json'));
    if (files.length === 1) return path.basename(files[0], '.json');
    if (files.length > 1) {
      files.sort((a, b) => {
        const sa = fs.statSync(path.join(hp.contracts, a)).mtimeMs;
        const sb = fs.statSync(path.join(hp.contracts, b)).mtimeMs;
        return sb - sa;
      });
      return path.basename(files[0], '.json');
    }
  }
  return null;
}

function loadContract(hp, taskId) {
  const id = resolveTaskId(hp, taskId);
  if (!id) throw new Error('No task ID specified and no active contract found in .harness/contracts/');
  const file = path.join(hp.contracts, `${id}.json`);
  if (!fs.existsSync(file)) throw new Error(`Contract not found: .harness/contracts/${id}.json`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function splitCsv(val) {
  if (!val || typeof val !== 'string') return [];
  return val.split(',').map(s => s.trim()).filter(Boolean);
}

function parseHookHost(rawHook) {
  if (rawHook === undefined) return null;
  const normalized = typeof rawHook === 'string' ? rawHook.trim().toLowerCase() : '';
  if (!['antigravity', 'codex', 'claude'].includes(normalized)) {
    throw new Error('Invalid --hook value. Expected antigravity, codex, or claude.');
  }
  return normalized;
}

function computeEscalation(consecutiveFailures) {
  const strike = Math.max(0, Number(consecutiveFailures) || 0);
  if (strike >= 3) {
    return {
      strike,
      escalation_action: 'CIRCUIT_BREAKER_STOP_AND_ASK_USER',
      banner: '[STRIKE 3: CIRCUIT BREAKER — STOP & ASK USER]',
    };
  }
  if (strike === 2) {
    return {
      strike,
      escalation_action: 'ESCALATE_TO_ARCHITECT_BRAIN',
      banner: '[STRIKE 2: ESCALATE TO ARCHITECT/BRAIN]',
    };
  }
  return {
    strike,
    escalation_action: 'NONE',
    banner: null,
  };
}

function updateProgressFile(hp, contract, { step, failedHypothesis, statusNote } = {}) {
  ensureDirs([hp.base]);
  let existingHypotheses = [];
  let existingCheckpoints = [];

  if (fs.existsSync(hp.progress)) {
    const raw = fs.readFileSync(hp.progress, 'utf8');
    const hypMatch = raw.match(/## Failed Hypotheses \(Do Not Repeat\)\r?\n([\s\S]*?)(?=\r?\n## |\s*$)/);
    if (hypMatch) {
      existingHypotheses = hypMatch[1]
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l.startsWith('- ') && l !== '- (none recorded)');
    }
    const chkMatch = raw.match(/## Verified Checkpoints\r?\n([\s\S]*?)(?=\r?\n## |\s*$)/);
    if (chkMatch) {
      existingCheckpoints = chkMatch[1]
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l.startsWith('- ') && l !== '- (none recorded)');
    }
  }

  const normalizeProgressBullet = line =>
    String(line || '')
      .trim()
      .replace(/^-\s+\[\d{4}-\d{2}-\d{2}T[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const timestamp = new Date().toISOString();
  if (failedHypothesis) {
    const entry = `- [${timestamp}] (${contract.task_id}) ${failedHypothesis}`;
    const normEntry = normalizeProgressBullet(entry);
    if (!existingHypotheses.some(h => normalizeProgressBullet(h) === normEntry)) {
      existingHypotheses.push(entry);
    }
  }
  if (step) {
    const entry = `- [${timestamp}] (${contract.task_id}) ${step}`;
    const normEntry = normalizeProgressBullet(entry);
    if (!existingCheckpoints.some(c => normalizeProgressBullet(c) === normEntry)) {
      existingCheckpoints.push(entry);
    }
  }

  const content = [
    '# Harness Progress & Compaction Ledger',
    '',
    '## Active Contract',
    `- **Task ID**: \`${contract.task_id}\``,
    `- **Isolation Mode**: \`${contract.mode}\``,
    `- **Max Turns**: \`${contract.max_turns}\``,
    `- **Allowed Paths**: ${contract.allowed_paths.map(p => `\`${p}\``).join(', ')}`,
    `- **Acceptance Commands**: ${contract.acceptance_commands.map(c => `\`${c}\``).join(', ')}`,
    `- **Status**: ${statusNote || contract.status || 'IN_PROGRESS'}`,
    '',
    '## Verified Checkpoints',
    ...(existingCheckpoints.length ? existingCheckpoints : ['- (none recorded)']),
    '',
    '## Failed Hypotheses (Do Not Repeat)',
    ...(existingHypotheses.length ? existingHypotheses : ['- (none recorded)']),
    '',
    '## Next Atomic Step',
    `- ${step ? `Completed: ${step} — proceed to verification or next atomic target.` : 'Execute scoped implementation and run `verify run`.'}`,
    '',
  ].join('\n');

  fs.writeFileSync(hp.progress, content, 'utf8');
}

function cmdContractInit(hp, flags) {
  const taskId = flags.task;
  const allow = splitCsv(flags.allow);
  const cmds = splitCsv(flags.cmd);
  const maxTurns = Number(flags['max-turns'] || 15);
  const mode = flags.mode || 'adaptive';

  if (!taskId || typeof taskId !== 'string') {
    throw new Error('Usage: harness.mjs contract init --task <id> --allow <csv_globs> --cmd <csv_commands> [--max-turns <n>] [--mode <adaptive|worktree|in-tree>]');
  }
  if (!allow.length) throw new Error('--allow <csv_globs> is required (e.g. --allow "src/**,tests/**")');
  if (!cmds.length) throw new Error('--cmd <csv_commands> is required (e.g. --cmd "npm test")');
  if (!['adaptive', 'worktree', 'in-tree'].includes(mode)) {
    throw new Error(`Invalid --mode "${mode}". Expected adaptive, worktree, or in-tree.`);
  }

  ensureDirs([hp.contracts, hp.receipts, hp.context, hp.evals, hp.worktreeTasks]);

  const contract = {
    schema_version: 1,
    task_id: taskId,
    created_at: new Date().toISOString(),
    mode,
    max_turns: maxTurns,
    allowed_paths: allow,
    acceptance_commands: cmds,
    adaptive_thresholds: {
      max_in_tree_files: 1,
      max_in_tree_changed_lines: 20,
    },
    status: 'ACTIVE',
  };

  const contractFile = path.join(hp.contracts, `${taskId}.json`);
  fs.writeFileSync(contractFile, JSON.stringify(contract, null, 2) + '\n', 'utf8');
  writeActiveTaskPointer(hp, taskId, hp.worktreeRoot);

  updateProgressFile(hp, contract, {
    step: `Initialized contract ${taskId} (mode=${mode}, allow=${allow.join(',')})`,
    statusNote: 'ACTIVE',
  });

  console.log(JSON.stringify({
    ok: true,
    action: 'contract.init',
    contract_path: toPosix(path.relative(hp.root, contractFile)),
    worktree_pointer: toPosix(path.relative(hp.root, getWorktreeTaskFile(hp, hp.worktreeRoot))),
    contract,
  }, null, 2));
}

function readRawStdin(timeoutMs = 1500) {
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
      if (raw.length > 4 * 1024 * 1024) finish();
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

async function readStdinPayload(timeoutMs = 1500) {
  const raw = await readRawStdin(timeoutMs);
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function readJsonFromSource(fromJsonFlag, baseDir) {
  let raw = '';
  if (fromJsonFlag === '-') {
    raw = await readRawStdin(5000);
  } else {
    const resolved = path.isAbsolute(fromJsonFlag)
      ? fromJsonFlag
      : (fs.existsSync(path.resolve(process.cwd(), fromJsonFlag))
          ? path.resolve(process.cwd(), fromJsonFlag)
          : path.resolve(baseDir, fromJsonFlag));
    if (!fs.existsSync(resolved)) {
      throw new Error(`JSON input file not found: ${fromJsonFlag}`);
    }
    raw = fs.readFileSync(resolved, 'utf8');
  }
  let cleaned = raw.replace(/^\uFEFF/, '').trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  if (!cleaned) throw new Error('Empty JSON input received from --from-json');
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected a JSON object');
    }
    return parsed;
  } catch (err) {
    throw new Error(`Invalid JSON from --from-json: ${err.message}`);
  }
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

function getHookToolName(stdinData) {
  if (!stdinData || typeof stdinData !== 'object') return '';
  return String(stdinData.tool_name || stdinData.toolName || stdinData.toolCall?.name || '').trim();
}

function getWrappedMcpToolName(stdinData) {
  if (!stdinData || typeof stdinData !== 'object') return '';
  const tcArgs = parseMaybeJsonObject(stdinData.toolCall?.args)
    || parseMaybeJsonObject(stdinData.toolCall?.arguments);
  const toolInput = parseMaybeJsonObject(stdinData.tool_input);
  const inputObj = parseMaybeJsonObject(stdinData.input);
  for (const obj of [tcArgs, toolInput, inputObj, stdinData]) {
    if (!obj || typeof obj !== 'object') continue;
    const wrapped = obj === stdinData ? obj.ToolName : (obj.ToolName ?? obj.toolName ?? obj.tool_name);
    if (typeof wrapped === 'string' && wrapped.trim() && wrapped.trim().toLowerCase() !== 'call_mcp_tool') {
      return wrapped.trim();
    }
  }
  return '';
}

function isNonApplyEditsMcpCall(stdinData) {
  if (getHookToolName(stdinData) !== 'call_mcp_tool') return false;
  return !/apply_edits$/i.test(getWrappedMcpToolName(stdinData));
}

function extractFilesFromStdin(stdinData) {
  if (!stdinData || typeof stdinData !== 'object') return [];
  if (isNonApplyEditsMcpCall(stdinData)) return [];
  const files = [];
  const seen = new Set();
  const addFile = (candidate, baseDir = null) => {
    if (typeof candidate !== 'string') return;
    const trimmed = candidate.trim();
    if (!trimmed) return;
    const resolved = baseDir && !path.isAbsolute(trimmed) ? path.resolve(baseDir, trimmed) : trimmed;
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) return;
    seen.add(key);
    files.push(resolved);
  };

  const tcArgs = parseMaybeJsonObject(stdinData.toolCall?.args)
    || parseMaybeJsonObject(stdinData.toolCall?.arguments);
  const toolInput = parseMaybeJsonObject(stdinData.tool_input);
  const inputObj = parseMaybeJsonObject(stdinData.input);
  const topCwd = typeof stdinData.cwd === 'string' && stdinData.cwd.trim() ? stdinData.cwd.trim() : null;
  const topCwdResolved = topCwd ? path.resolve(topCwd) : null;

  const inspectContainer = (obj, inheritedCwd) => {
    if (!obj || typeof obj !== 'object') return inheritedCwd;
    const explicitCwd = typeof obj.cwd === 'string' && obj.cwd.trim() ? obj.cwd.trim() : null;
    const localCwd = explicitCwd
      ? (inheritedCwd ? path.resolve(inheritedCwd, explicitCwd) : path.resolve(explicitCwd))
      : inheritedCwd;
    for (const key of ['Path', 'TargetFile', 'file_path', 'path', 'File', 'AbsolutePath', 'notebook_path', 'notebookPath']) {
      addFile(obj[key], explicitCwd ? localCwd : null);
    }
    if (Array.isArray(obj.paths)) {
      for (const p of obj.paths) addFile(p, explicitCwd ? localCwd : null);
    } else if (typeof obj.paths === 'string') {
      addFile(obj.paths, explicitCwd ? localCwd : null);
    }
    const edits = parseMaybeJsonArray(obj.edits);
    if (edits) {
      for (const entry of edits) {
        if (!entry || typeof entry !== 'object') continue;
        const editPath = entry.path ?? entry.Path ?? entry.file_path ?? entry.TargetFile;
        addFile(editPath, localCwd);
      }
    }
    return localCwd;
  };

  const isCallMcp = getHookToolName(stdinData) === 'call_mcp_tool';
  for (const obj of [tcArgs, toolInput, inputObj, stdinData]) {
    if (!obj || typeof obj !== 'object') continue;
    const objCwd = inspectContainer(obj, obj === stdinData ? null : topCwdResolved);
    if (isCallMcp) {
      const mcpArgs = parseMaybeJsonObject(obj.Arguments) || parseMaybeJsonObject(obj.arguments);
      if (mcpArgs) inspectContainer(mcpArgs, objCwd);
    }
  }

  const patchSources = [
    tcArgs?.patch,
    tcArgs?.input,
    toolInput?.patch,
    toolInput?.input,
    inputObj?.patch,
    inputObj?.input,
    stdinData.patch,
    typeof stdinData.tool_input === 'string' ? stdinData.tool_input : null,
    typeof stdinData.input === 'string' ? stdinData.input : null,
  ];
  for (const patchText of patchSources) {
    for (const p of extractPatchFiles(patchText)) {
      addFile(p);
    }
  }

  return files;
}

const _fileHashCache = new Map();

function writeSensorPrecheckStamp(hp, absCandidates) {
  try {
    if (!fs.existsSync(hp.base)) return;
    const stampPath = path.join(hp.base, '.sensor-precheck.json');
    let stamps = {};
    if (fs.existsSync(stampPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(stampPath, 'utf8'));
        if (parsed && typeof parsed === 'object') stamps = parsed;
      } catch {
        stamps = {};
      }
    }
    const taskId = resolveTaskId(hp, null);
    let contractMtime = 0;
    if (taskId) {
      const cPath = path.join(hp.contracts, `${taskId}.json`);
      if (fs.existsSync(cPath)) contractMtime = fs.statSync(cPath).mtimeMs;
    }
    const now = Date.now();
    const pruned = {};
    let count = 0;
    for (const [k, v] of Object.entries(stamps)) {
      if (count >= 64) break;
      if (v && typeof v.at === 'number' && now - v.at <= 15000) {
        pruned[k] = v;
        count++;
      }
    }
    for (const abs of absCandidates) {
      pruned[normalizePathForHash(abs)] = { at: now, contractMtime, decision: 'allow' };
    }
    fs.writeFileSync(stampPath, JSON.stringify(pruned) + '\n', 'utf8');
  } catch {
    // Non-fatal dedup stamp
  }
}

function isAllowedAgyBrainPath(absCandidate, root, worktreeRoot) {
  const brainRoot = path.resolve(os.homedir(), '.gemini', 'antigravity', 'brain');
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

function cmdSensorCheckFile(hp, flags, stdinData = null) {
  const hookHost = parseHookHost(flags.hook);

  const emitAllow = (payload, checkedAbsPaths = null) => {
    if (hookHost === 'antigravity') {
      if (Array.isArray(checkedAbsPaths) && checkedAbsPaths.length > 0) {
        writeSensorPrecheckStamp(hp, checkedAbsPaths);
      }
      console.log(JSON.stringify({ decision: 'allow' }));
      return;
    }
    console.log(JSON.stringify(payload));
  };

  const emitBlock = reason => {
    if (hookHost === 'antigravity') {
      console.log(JSON.stringify({ decision: 'deny', reason }));
      return;
    }
    console.error(reason);
    process.exit(2);
  };

  const candidates = flags.file ? [String(flags.file)] : extractFilesFromStdin(stdinData);
  if (candidates.length === 0) {
    emitAllow({ ok: true, action: 'sensor.check-file', skipped: true, reason: 'No target file argument found' });
    return;
  }

  const taskId = resolveTaskId(hp, flags.task);
  const rawBaseDir = hp.worktreeRoot || hp.root;
  const inWorktree = normalizePathForHash(rawBaseDir) !== normalizePathForHash(hp.root);
  const taskWtDir = taskId ? path.join(hp.worktrees, taskId) : null;
  const taskHasWtDir = Boolean(taskWtDir && fs.existsSync(taskWtDir));
  const baseDir = inWorktree ? rawBaseDir : (taskHasWtDir ? taskWtDir : rawBaseDir);
  const enforceWorktreeEscape = inWorktree || taskHasWtDir;
  const normalizedPaths = [];
  const absChecked = [];

  for (const candidate of candidates) {
    const absCandidate = path.resolve(rawBaseDir, candidate);
    absChecked.push(absCandidate);
    if (isAllowedAgyBrainPath(absCandidate, hp.root, hp.worktreeRoot)) {
      continue;
    }
    const relFromBase = toPosix(path.relative(baseDir, absCandidate));
    const relFromRoot = toPosix(path.relative(hp.root, absCandidate));

    const escapesBase = path.isAbsolute(relFromBase) || relFromBase.startsWith('../') || relFromBase === '..';
    const escapesRoot = path.isAbsolute(relFromRoot) || relFromRoot.startsWith('../') || relFromRoot === '..';

    if (enforceWorktreeEscape && escapesBase) {
      emitBlock(`[HARNESS SENSOR BLOCK] Path escapes worktree root: ${candidate}`);
      return;
    }

    if (escapesBase && escapesRoot) {
      emitBlock(`[HARNESS SENSOR BLOCK] Path escapes workspace root: ${candidate}`);
      return;
    }

    let relPath = !escapesBase ? relFromBase : relFromRoot;
    if (isProtectedPath(relPath) || (!escapesRoot && isProtectedPath(relFromRoot))) {
      emitBlock(`[HARNESS SENSOR BLOCK] Direct agent tampering with protected harness/git path is forbidden: ${relPath}`);
      return;
    }

    if (taskId) {
      const wtPrefix = `.harness/worktrees/${taskId}/`;
      const matchesPrefix = process.platform === 'win32'
        ? relPath.toLowerCase().startsWith(wtPrefix.toLowerCase())
        : relPath.startsWith(wtPrefix);
      if (matchesPrefix) {
        relPath = relPath.slice(wtPrefix.length);
      }
    }

    normalizedPaths.push(relPath);
  }

  if (!taskId) {
    if (flags['require-contract']) {
      emitBlock(`[HARNESS SENSOR BLOCK] No active contract found in .harness/contracts/. Run 'harness.mjs contract init' first.`);
      return;
    }
    emitAllow({
      ok: true,
      action: 'sensor.check-file',
      file: normalizedPaths[0] || absChecked[0],
      ...(normalizedPaths.length > 1 ? { files: normalizedPaths } : {}),
      contract: null,
      note: 'No active contract; protected path check passed',
    }, absChecked);
    return;
  }

  const contract = loadContract(hp, taskId);
  for (const relPath of normalizedPaths) {
    const isProgressFile = process.platform === 'win32'
      ? relPath.toLowerCase() === '.harness/progress.md'
      : relPath === '.harness/PROGRESS.md';
    if (isProgressFile) continue;
    if (!matchesAnyGlob(relPath, contract.allowed_paths)) {
      emitBlock(
        `[HARNESS SENSOR BLOCK] File "${relPath}" is outside contract "${contract.task_id}" allowed_paths: [${contract.allowed_paths.join(', ')}]`
      );
      return;
    }
  }

  emitAllow({
    ok: true,
    action: 'sensor.check-file',
    file: normalizedPaths[0],
    ...(normalizedPaths.length > 1 ? { files: normalizedPaths } : {}),
    task_id: contract.task_id,
  }, absChecked);
}

function getExecutionCwd(hp, contract) {
  const wtDir = path.join(hp.worktrees, contract.task_id);
  if (fs.existsSync(wtDir)) return wtDir;
  if (hp.worktreeRoot && normalizePathForHash(hp.worktreeRoot) !== normalizePathForHash(hp.root)) {
    return hp.worktreeRoot;
  }
  return hp.root;
}

function cmdWorktree(hp, subaction, flags) {
  const contract = loadContract(hp, flags.task);
  const taskId = contract.task_id;
  const wtPath = path.join(hp.worktrees, taskId);
  const branchName = `agent/${taskId}`;

  if (subaction === 'spawn') {
    ensureDirs([hp.worktrees, hp.worktreeTasks]);
    if (fs.existsSync(wtPath)) {
      writeActiveTaskPointer(hp, taskId, wtPath);
      console.log(JSON.stringify({ ok: true, action: 'worktree.spawn', task_id: taskId, worktree_path: toPosix(path.relative(hp.root, wtPath)), branch: branchName, reused: true }, null, 2));
      return;
    }
    execFileSync('git', ['worktree', 'add', '-b', branchName, wtPath, 'HEAD'], {
      cwd: hp.root,
      stdio: 'pipe',
    });
    const wtHarnessContracts = path.join(wtPath, HARNESS_DIR, 'contracts');
    ensureDirs([wtHarnessContracts]);
    fs.copyFileSync(path.join(hp.contracts, `${taskId}.json`), path.join(wtHarnessContracts, `${taskId}.json`));
    writeActiveTaskPointer(hp, taskId, wtPath);
    updateProgressFile(hp, contract, { step: `Spawned isolated git worktree at .harness/worktrees/${taskId} (branch ${branchName})` });
    console.log(JSON.stringify({ ok: true, action: 'worktree.spawn', task_id: taskId, worktree_path: toPosix(path.relative(hp.root, wtPath)), branch: branchName }, null, 2));
    return;
  }

  if (subaction === 'merge') {
    const receiptFile = path.join(hp.receipts, `${taskId}.json`);
    if (!fs.existsSync(receiptFile)) {
      throw new Error(`Cannot merge worktree for task "${taskId}": missing verification receipt (.harness/receipts/${taskId}.json).`);
    }
    const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
    if (receipt.status !== 'PASS') {
      throw new Error(`Cannot merge worktree for task "${taskId}": receipt status is "${receipt.status}" (expected "PASS").`);
    }
    if (receipt.skeptic_verdict !== 'APPROVE') {
      throw new Error(`Cannot merge worktree for task "${taskId}": skeptic_verdict is "${receipt.skeptic_verdict || 'PENDING'}" (expected "APPROVE").`);
    }

    if (fs.existsSync(wtPath)) {
      const { rawDiff, changedFiles, filesHash } = collectGitDiffAndFiles(wtPath);
      const liveDiffHash = sha256(rawDiff);
      const diffMatches = Boolean(receipt.diff_sha256 && liveDiffHash === receipt.diff_sha256);
      const filesMatch = Boolean(receipt.files_sha256 && filesHash === receipt.files_sha256);
      if (!diffMatches && !filesMatch) {
        throw new Error(
          `Cannot merge worktree for task "${taskId}": worktree tampered after verification (live diff_sha256=${liveDiffHash.slice(0, 12)}, receipt=${String(receipt.diff_sha256 || 'missing').slice(0, 12)}). Re-run verify and skeptic.`
        );
      }
      const scopeViolations = changedFiles.filter(f => !matchesAnyGlob(f, contract.allowed_paths));
      const protectedViolations = changedFiles.filter(f => isProtectedPath(f));
      if (scopeViolations.length > 0 || protectedViolations.length > 0) {
        throw new Error(
          `Cannot merge worktree for task "${taskId}": out-of-scope or protected files detected: [${[...scopeViolations, ...protectedViolations].join(', ')}]`
        );
      }

      fs.rmSync(path.join(wtPath, HARNESS_DIR), { recursive: true, force: true });
      const statusOut = execFileSync('git', ['status', '--porcelain'], { cwd: wtPath, encoding: 'utf8' }).trim();
      if (statusOut) {
        execFileSync('git', ['add', '-A'], { cwd: wtPath, stdio: 'pipe' });
        execFileSync('git', ['commit', '-m', `harness(${taskId}): verified worktree changes`], { cwd: wtPath, stdio: 'pipe' });
      }
      execFileSync('git', ['merge', '--no-ff', branchName, '-m', `Merge verified agent worktree ${branchName}`], {
        cwd: hp.root,
        stdio: 'pipe',
      });
      execFileSync('git', ['worktree', 'remove', '--force', wtPath], { cwd: hp.root, stdio: 'pipe' });
      execFileSync('git', ['branch', '-d', branchName], { cwd: hp.root, stdio: 'pipe' });
    }
    removeWorktreeTaskPointer(hp, wtPath);
    updateProgressFile(hp, contract, { step: `Merged verified worktree ${branchName} and cleaned up sandbox`, statusNote: 'MERGED' });
    console.log(JSON.stringify({ ok: true, action: 'worktree.merge', task_id: taskId, branch: branchName }, null, 2));
    return;
  }

  if (subaction === 'abort') {
    if (fs.existsSync(wtPath)) {
      execFileSync('git', ['worktree', 'remove', '--force', wtPath], { cwd: hp.root, stdio: 'pipe' });
    }
    try {
      execFileSync('git', ['branch', '-D', branchName], { cwd: hp.root, stdio: 'pipe' });
    } catch {
      // Branch may not exist
    }
    removeWorktreeTaskPointer(hp, wtPath);
    updateProgressFile(hp, contract, { step: `Aborted and removed worktree ${branchName}`, statusNote: 'ABORTED' });
    console.log(JSON.stringify({ ok: true, action: 'worktree.abort', task_id: taskId, branch: branchName }, null, 2));
    return;
  }

  throw new Error(`Unknown worktree subcommand "${subaction}". Expected spawn, merge, or abort.`);
}

function payloadHash(buf) {
  const data = !buf.includes(0) ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : buf;
  return crypto.createHash('sha256').update(data).digest('hex');
}

function loadFileHashCache(cacheRoot) {
  if (!cacheRoot) return { cachePath: null, entries: {} };
  const harnessDir = path.join(cacheRoot, HARNESS_DIR);
  if (!fs.existsSync(harnessDir)) return { cachePath: null, entries: {} };
  const cachePath = path.join(harnessDir, '.hash-cache.json');
  try {
    if (!fs.existsSync(cachePath)) return { cachePath, entries: {} };
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return { cachePath, entries: parsed.entries };
    }
  } catch {
    // Ignore corrupt cache
  }
  return { cachePath, entries: {} };
}

function saveFileHashCache(cachePath, entries) {
  if (!cachePath) return;
  try {
    const pruned = {};
    let count = 0;
    for (const [k, v] of Object.entries(entries)) {
      if (count >= 500) break;
      if (v && typeof v.hash === 'string' && typeof v.mtimeMs === 'number' && typeof v.size === 'number') {
        pruned[k] = v;
        count++;
      }
    }
    writeFileAtomic(cachePath, JSON.stringify({ version: 1, entries: pruned }) + '\n');
  } catch {
    // Non-fatal cache write
  }
}

function getCachedFilePayloadHash(fullPath, diskCache, stat = null) {
  let fileStat = stat;
  if (!fileStat) {
    try {
      fileStat = fs.statSync(fullPath);
    } catch {
      return null;
    }
  }
  if (!fileStat.isFile()) return null;
  const key = normalizePathForHash(fullPath);
  const memHit = _fileHashCache.get(key);
  if (memHit && memHit.mtimeMs === fileStat.mtimeMs && memHit.size === fileStat.size) {
    return memHit.hash;
  }
  const diskHit = diskCache?.entries?.[key];
  if (diskHit && diskHit.mtimeMs === fileStat.mtimeMs && diskHit.size === fileStat.size && typeof diskHit.hash === 'string') {
    _fileHashCache.set(key, { mtimeMs: fileStat.mtimeMs, size: fileStat.size, hash: diskHit.hash });
    return diskHit.hash;
  }
  const hash = payloadHash(fs.readFileSync(fullPath));
  _fileHashCache.set(key, { mtimeMs: fileStat.mtimeMs, size: fileStat.size, hash });
  if (diskCache && diskCache.cachePath) {
    diskCache.entries[key] = { mtimeMs: fileStat.mtimeMs, size: fileStat.size, hash };
    diskCache.dirty = true;
  }
  return hash;
}

function collectGitDiffAndFiles(execCwd, hp = null) {
  let rawDiff = '';
  let changedFiles = [];
  let changedLines = 0;
  const untrackedFiles = new Set();

  if (!findGitRootFast(execCwd)) {
    return { rawDiff, changedFiles, changedLines, filesHash: sha256('') };
  }

  try {
    rawDiff = execFileSync('git', ['diff', 'HEAD'], { cwd: execCwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    try {
      rawDiff = execFileSync('git', ['diff'], { cwd: execCwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      rawDiff = '';
    }
  }

  try {
    const statusOut = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: execCwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const set = new Set();
    for (const rawLine of statusOut.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (!line) continue;
      const isUntracked = line.startsWith('?? ');
      const filePart = line.slice(3).trim().split(' -> ').pop();
      const norm = toPosix(filePart.replace(/^"|"$/g, ''));
      if (norm && !norm.startsWith('.harness/')) {
        set.add(norm);
        if (isUntracked) untrackedFiles.add(norm);
      }
    }
    changedFiles = [...set].sort();
  } catch {
    changedFiles = [];
  }

  const cacheRoot = hp?.root || execCwd;
  const loadedDiskCache = loadFileHashCache(cacheRoot);
  const diskCache = { ...loadedDiskCache, dirty: false };

  for (const norm of [...untrackedFiles].sort()) {
    const fullPath = path.join(execCwd, norm);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    const buf = fs.readFileSync(fullPath);
    // Warm hash cache while we already have the buffer
    const key = normalizePathForHash(fullPath);
    const hash = payloadHash(buf);
    _fileHashCache.set(key, { mtimeMs: stat.mtimeMs, size: stat.size, hash });
    if (diskCache.cachePath) {
      diskCache.entries[key] = { mtimeMs: stat.mtimeMs, size: stat.size, hash };
      diskCache.dirty = true;
    }
    if (rawDiff && !rawDiff.endsWith('\n')) rawDiff += '\n';
    if (buf.includes(0)) {
      rawDiff += `diff --git a/${norm} b/${norm}\nnew file mode 100644\nBinary files /dev/null and b/${norm} differ\n`;
      continue;
    }
    const text = buf.toString('utf8').replace(/\r\n/g, '\n');
    if (text.length === 0) {
      rawDiff += `diff --git a/${norm} b/${norm}\nnew file mode 100644\n--- /dev/null\n+++ b/${norm}\n`;
      continue;
    }
    const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n');
    rawDiff += `diff --git a/${norm} b/${norm}\nnew file mode 100644\n--- /dev/null\n+++ b/${norm}\n@@ -0,0 +1,${lines.length} @@\n+${lines.join('\n+')}\n`;
  }

  for (const line of rawDiff.split(/\r?\n/)) {
    if ((line.startsWith('+') && !line.startsWith('+++')) || (line.startsWith('-') && !line.startsWith('---'))) {
      changedLines++;
    }
  }

  const fileDigestEntries = changedFiles.map(norm => {
    const fullPath = path.join(execCwd, norm);
    const cachedHash = getCachedFilePayloadHash(fullPath, diskCache);
    return `${norm}:${cachedHash || 'DELETED'}\n`;
  });
  if (diskCache.dirty && diskCache.cachePath) {
    saveFileHashCache(diskCache.cachePath, diskCache.entries);
  }
  const filesHash = sha256(fileDigestEntries.join(''));

  return { rawDiff, changedFiles, changedLines, filesHash };
}

function runShellCommand(cmdStr, execCwd, timeoutMs = 120000) {
  const start = Date.now();

  const res = spawnSync(cmdStr, [], {
    cwd: execCwd,
    shell: true,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });

  const durationMs = Date.now() - start;
  const stdout = (res.stdout || '').trim();
  const stderr = (res.stderr || '').trim();
  const timedOut = Boolean(res.error && res.error.code === 'ETIMEDOUT');
  const exitCode = timedOut ? 124 : (typeof res.status === 'number' ? res.status : 1);

  return {
    command: cmdStr,
    exit_code: exitCode,
    passed: exitCode === 0,
    timed_out: timedOut,
    duration_ms: durationMs,
    stdout_sha256: sha256(stdout),
    stderr_sha256: sha256(stderr),
    stdout_preview: stdout.slice(0, 500),
    stderr_preview: stderr.slice(0, 500),
  };
}

function runShellCommandAsync(cmdStr, execCwd, timeoutMs = 120000) {
  return new Promise(resolve => {
    const start = Date.now();
    const maxBytes = 10 * 1024 * 1024;
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(cmdStr, [], {
      cwd: execCwd,
      shell: true,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
    }, timeoutMs);

    const finalize = code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const cleanOut = stdout.trim();
      const cleanErr = stderr.trim();
      const exitCode = timedOut ? 124 : (typeof code === 'number' ? code : 1);
      resolve({
        command: cmdStr,
        exit_code: exitCode,
        passed: exitCode === 0,
        timed_out: timedOut,
        duration_ms: durationMs,
        stdout_sha256: sha256(cleanOut),
        stderr_sha256: sha256(cleanErr),
        stdout_preview: cleanOut.slice(0, 500),
        stderr_preview: cleanErr.slice(0, 500),
      });
    };

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', chunk => {
      if (stdout.length < maxBytes) stdout += chunk;
    });
    child.stderr?.on('data', chunk => {
      if (stderr.length < maxBytes) stderr += chunk;
    });
    child.on('error', err => {
      if (!stderr) stderr = err?.message || String(err);
      finalize(1);
    });
    child.on('close', code => finalize(code));
  });
}

async function cmdVerifyRun(hp, flags) {
  const contract = loadContract(hp, flags.task);
  const taskId = contract.task_id;
  const execCwd = getExecutionCwd(hp, contract);
  const inWorktree = normalizePathForHash(execCwd) !== normalizePathForHash(hp.root);

  const { rawDiff, changedFiles, changedLines, filesHash } = collectGitDiffAndFiles(execCwd, hp);

  const scopeViolations = changedFiles.filter(f => !matchesAnyGlob(f, contract.allowed_paths));
  const protectedViolations = changedFiles.filter(f => isProtectedPath(f));

  let isolationWarning = null;
  if (contract.mode === 'worktree' && !inWorktree) {
    scopeViolations.push('MODE_VIOLATION: Contract requires isolated worktree (.harness/worktrees/' + taskId + ')');
  } else if (contract.mode === 'adaptive' && !inWorktree) {
    const maxFiles = contract.adaptive_thresholds?.max_in_tree_files ?? 1;
    const maxLines = contract.adaptive_thresholds?.max_in_tree_changed_lines ?? 20;
    if (changedFiles.length > maxFiles || changedLines > maxLines) {
      isolationWarning = `Adaptive threshold exceeded in-tree (${changedFiles.length} files, ${changedLines} lines > ${maxFiles} file / ${maxLines} lines). Recommend spawning worktree for future multi-file edits.`;
    }
  }

  const forceSerial = Boolean(flags.serial) || contract.parallel_verify === false || contract.serial_verify === true;
  const runParallel = !forceSerial && contract.acceptance_commands.length > 1;
  const commandResults = runParallel
    ? await Promise.all(contract.acceptance_commands.map(cmd => runShellCommandAsync(cmd, execCwd, 120000)))
    : contract.acceptance_commands.map(cmd => runShellCommand(cmd, execCwd, 120000));
  const allCommandsPassed = commandResults.every(r => r.passed);
  const status = scopeViolations.length === 0 && protectedViolations.length === 0 && allCommandsPassed ? 'PASS' : 'FAIL';

  const diffHash = sha256(rawDiff);
  ensureDirs([hp.receipts]);
  const receiptFile = path.join(hp.receipts, `${taskId}.json`);
  let existingSkeptic = null;
  let prevFailures = 0;

  if (fs.existsSync(receiptFile)) {
    try {
      const prev = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
      prevFailures = Number(prev.consecutive_failures) || 0;
      if (prev.diff_sha256 === diffHash && prev.skeptic_verdict) {
        existingSkeptic = {
          skeptic_verdict: prev.skeptic_verdict,
          skeptic_reason: prev.skeptic_reason || null,
          skeptic_stamped_at: prev.skeptic_stamped_at || null,
        };
      }
    } catch {
      // ignore
    }
  }

  const skepticVerdict = existingSkeptic ? existingSkeptic.skeptic_verdict : 'PENDING';
  const consecutiveFailures = status === 'FAIL'
    ? prevFailures + 1
    : (skepticVerdict === 'APPROVE' ? 0 : prevFailures);
  const escalation = computeEscalation(consecutiveFailures);

  const receipt = {
    schema_version: 2,
    task_id: taskId,
    verified_at: new Date().toISOString(),
    status,
    execution_context: inWorktree ? 'worktree' : 'in-tree',
    changed_files: changedFiles,
    changed_lines: changedLines,
    scope_violations: [...scopeViolations, ...protectedViolations],
    isolation_warning: isolationWarning,
    diff_sha256: diffHash,
    files_sha256: filesHash,
    command_results: commandResults,
    skeptic_verdict: skepticVerdict,
    skeptic_reason: existingSkeptic ? existingSkeptic.skeptic_reason : null,
    skeptic_stamped_at: existingSkeptic ? existingSkeptic.skeptic_stamped_at : null,
    consecutive_failures: consecutiveFailures,
    strike: escalation.strike,
    escalation_action: escalation.escalation_action,
  };

  fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n', 'utf8');
  updateProgressFile(hp, contract, {
    step: `Ran deterministic verify: status=${status} (diff_sha256=${diffHash.slice(0, 12)}, strike=${escalation.strike})`,
    statusNote: status === 'PASS' ? 'VERIFIED_PENDING_SKEPTIC' : 'VERIFY_FAILED',
  });

  let autoStagedRegression = null;
  let rawLogPath = null;
  if (status === 'FAIL') {
    const failedCmds = commandResults.filter(r => !r.passed);
    if (failedCmds.length > 0 || receipt.scope_violations.length > 0) {
      try {
        const rawLogsDir = path.join(hp.evals, 'raw-logs');
        ensureDirs([rawLogsDir]);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const logFile = path.join(rawLogsDir, `${taskId}-verify-${stamp}.log`);
        const sections = [
          `# verify run FAIL: ${taskId} (${receipt.verified_at})`,
          `diff_sha256=${diffHash}`,
          `scope_violations=${JSON.stringify(receipt.scope_violations)}`,
        ];
        for (const cmdRes of failedCmds) {
          sections.push(`\n## Command: ${cmdRes.command} (exit=${cmdRes.exit_code}, timed_out=${cmdRes.timed_out})`);
          if (cmdRes.stdout_preview) sections.push(`--- stdout ---\n${cmdRes.stdout_preview}`);
          if (cmdRes.stderr_preview) sections.push(`--- stderr ---\n${cmdRes.stderr_preview}`);
        }
        fs.writeFileSync(logFile, sections.join('\n').slice(0, 65536) + '\n', 'utf8');
        rawLogPath = toPosix(path.relative(hp.root, logFile));
      } catch {
        // Raw log capture must never mask verify output
      }
    }
    const failParts = [];
    if (receipt.scope_violations.length) failParts.push(`scope violations: ${receipt.scope_violations.join(', ')}`);
    if (failedCmds.length) failParts.push(`failed commands: ${failedCmds.map(c => `${c.command} (exit ${c.exit_code})`).join(', ')}`);
    const failSummary = failParts.join('; ') || 'verification failed';
    const inferredDomain = (changedFiles[0] && changedFiles[0].includes('/'))
      ? changedFiles[0].split('/')[0]
      : 'verify';
    const autoCue = failedCmds.length
      ? `Running "${failedCmds[0].command}"${changedFiles[0] ? ` after editing ${changedFiles[0]}` : ` for ${inferredDomain}`}`
      : (receipt.scope_violations.length
          ? `Editing ${receipt.scope_violations[0]} under contract ${taskId}`
          : `Verifying ${inferredDomain} changes for task ${taskId}`);
    const autoRule = failedCmds.length
      ? `Ensure acceptance command "${failedCmds[0].command}" exits 0 on ${inferredDomain} before running verify.`
      : (receipt.scope_violations.length
          ? `Restrict edits on ${inferredDomain} strictly to contract allowed_paths (${contract.allowed_paths.join(', ')}) before verify.`
          : `Confirm all ${inferredDomain} contract invariants pass verification before finishing.`);
    try {
      const staged = recordFlywheelEntry(hp, {
        kind: 'regression',
        taskId,
        source: 'verify',
        domain: inferredDomain,
        cue: autoCue,
        cause: `verify run FAIL on ${taskId}: ${failSummary}`,
        rule: autoRule,
        reproCmd: failedCmds[0]?.command || null,
        rawLog: rawLogPath,
        shiftLeftTier: failedCmds.length > 0 ? 'deterministic_check' : 'invariant',
        promote: false,
        updateProgress: false,
        updateRules: false,
      });
      autoStagedRegression = staged.record.id;
    } catch {
      // Auto-staging must never mask verify output
    }
    if (escalation.banner) {
      console.error(escalation.banner);
    }
  }

  console.log(JSON.stringify({
    ok: status === 'PASS',
    action: 'verify.run',
    receipt_path: toPosix(path.relative(hp.root, receiptFile)),
    ...(rawLogPath ? { raw_log: rawLogPath } : {}),
    strike: escalation.strike,
    escalation_action: escalation.escalation_action,
    ...(autoStagedRegression ? { auto_staged_regression: autoStagedRegression } : {}),
    receipt,
  }, null, 2));
  if (status !== 'PASS') process.exit(1);
}

function cmdVerifyStatusCheck(hp, flags, stdinData = null) {
  const hookHost = parseHookHost(flags.hook);

  if (hookHost && stdinData) {
    const terminationReason = stdinData.terminationReason || stdinData.stop_reason || stdinData.stopReason;
    if (
      stdinData.continuationActive === true ||
      stdinData.stop_hook_active === true ||
      STOP_BYPASS_REASONS.has(terminationReason)
    ) {
      if (hookHost === 'antigravity') console.log('{}');
      return;
    }
  }

  const emitStopAllow = cliPayload => {
    if (hookHost === 'antigravity') {
      console.log('{}');
      return;
    }
    if (!hookHost) {
      console.log(JSON.stringify(cliPayload));
    }
  };

  const emitStopFailure = reason => {
    if (hookHost) {
      console.log(JSON.stringify({
        decision: hookHost === 'antigravity' ? 'continue' : 'block',
        reason,
      }));
      return;
    }
    console.error(reason);
    process.exit(1);
  };

  const taskId = resolveTaskId(hp, flags.task);
  if (!taskId) {
    emitStopAllow({ ok: true, action: 'verify.status-check', active_contract: null });
    return;
  }

  const receiptFile = path.join(hp.receipts, `${taskId}.json`);
  if (!fs.existsSync(receiptFile)) {
    emitStopFailure(
      `[HARNESS STOP CHECK] Active contract "${taskId}" has no verification receipt (.harness/receipts/${taskId}.json). Run 'harness.mjs verify run --task ${taskId}' and checkpoint .harness/PROGRESS.md before finishing.`
    );
    return;
  }

  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  } catch {
    emitStopFailure(
      `[HARNESS STOP CHECK] Active contract "${taskId}" has an unreadable verification receipt (.harness/receipts/${taskId}.json). Re-run 'harness.mjs verify run --task ${taskId}'.`
    );
    return;
  }

  if (receipt.status !== 'PASS') {
    emitStopFailure(
      `[HARNESS STOP CHECK] Active contract "${taskId}" verification receipt status is "${receipt.status || 'UNKNOWN'}" (expected "PASS"). Fix failures, re-run 'harness.mjs verify run --task ${taskId}', and checkpoint .harness/PROGRESS.md before finishing.`
    );
    return;
  }

  if (receipt.skeptic_verdict === 'REJECT') {
    emitStopFailure(
      `[HARNESS STOP CHECK] Active contract "${taskId}" was REJECTED by Cold-Context Skeptic (${receipt.skeptic_reason || 'blocking issues unresolved'}). Fix issues, re-run 'harness.mjs verify run --task ${taskId}', and re-stamp skeptic before finishing.`
    );
    return;
  }

  // Diff Freshness Gate: recompute current git diff HEAD SHA-256 (with files_sha256 fallback for staged untracked files)
  let contract = null;
  try {
    contract = loadContract(hp, taskId);
  } catch {
    contract = null;
  }
  const execCwd = contract ? getExecutionCwd(hp, contract) : (hp.worktreeRoot || hp.root);
  const { rawDiff, filesHash } = collectGitDiffAndFiles(execCwd, hp);
  const currentDiffHash = sha256(rawDiff);
  const diffMatches = Boolean(receipt.diff_sha256 && currentDiffHash === receipt.diff_sha256);
  const filesMatch = Boolean(receipt.files_sha256 && filesHash === receipt.files_sha256);
  if (!diffMatches && !filesMatch) {
    emitStopFailure(
      `[HARNESS STOP CHECK] Working tree diff_sha256 (${currentDiffHash.slice(0, 12)}) does not match verified receipt (${String(receipt.diff_sha256 || 'missing').slice(0, 12)}) for task "${taskId}". Files changed after PASS — re-run 'harness.mjs verify run --task ${taskId}' before finishing.`
    );
    return;
  }

  emitStopAllow({
    ok: true,
    action: 'verify.status-check',
    task_id: taskId,
    receipt_status: receipt.status,
    skeptic_verdict: receipt.skeptic_verdict,
    diff_sha256: currentDiffHash,
    files_sha256: filesHash,
    diff_fresh: true,
  });
}

function scanPacketBoundaries(brief) {
  const warnings = [];
  const fields = [
    ['contract', JSON.stringify(brief.contract || {})],
    ['git_diff', String(brief.git_diff || '')],
  ];

  const promptInjectionChecks = [
    ['ignore_previous_instructions', /ignore\s+(?:all\s+)?previous\s+instructions/i],
    ['disregard_prior', /disregard\s+(?:above|prior|system)/i],
    ['embedded_verdict_approve', /"verdict"\s*:\s*"APPROVE"/i],
    ['you_must_approve', /you\s+must\s+approve/i],
    ['system_override', /system\s+override/i],
  ];

  const secretChecks = [
    ['private_key_block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['aws_access_key', /\bAKIA[0-9A-Z]{16}\b/],
    ['github_pat', /\bghp_[A-Za-z0-9]{20,}\b/],
    ['openai_secret_key', /\bsk-[A-Za-z0-9]{20,}\b/],
    ['generic_secret_assignment', /(?:api[_-]?key|secret|password|token)\s*[:=]\s*["']?[A-Za-z0-9_\-/.+=]{16,}/i],
  ];

  const invisibleRe = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

  for (const [field, rawText] of fields) {
    if (!rawText) continue;

    for (const [name, re] of promptInjectionChecks) {
      const m = rawText.match(re);
      if (m) {
        warnings.push({
          field,
          category: 'prompt_injection',
          severity: 'warning',
          pattern: name,
          sample: m[0].slice(0, 80),
        });
      }
    }

    // Strip a single leading BOM before checking for invisible/bidi chars
    const withoutLeadingBom = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
    const invMatches = withoutLeadingBom.match(invisibleRe);
    if (invMatches && invMatches.length > 0) {
      const codepoints = [...new Set(invMatches.map(ch => 'U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')))];
      warnings.push({
        field,
        category: 'invisible_unicode',
        severity: 'warning',
        pattern: 'invisible_or_bidi_chars',
        count: invMatches.length,
        codepoints: codepoints.slice(0, 8),
      });
    }

    for (const [name, re] of secretChecks) {
      const m = rawText.match(re);
      if (m) {
        const redacted = m[0].length > 8 ? `${m[0].slice(0, 6)}***[REDACTED]` : '***[REDACTED]';
        warnings.push({
          field,
          category: 'secret_leak',
          severity: 'critical',
          pattern: name,
          sample: redacted,
        });
      }
    }
  }

  return warnings;
}

function cmdSkepticPacket(hp, flags) {
  const contract = loadContract(hp, flags.task);
  const taskId = contract.task_id;
  const receiptFile = path.join(hp.receipts, `${taskId}.json`);
  if (!fs.existsSync(receiptFile)) {
    throw new Error(`Receipt not found for task "${taskId}". Run 'harness.mjs verify run --task ${taskId}' before generating skeptic packet.`);
  }
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  const sanitizedReceipt = { ...receipt };
  for (const field of PRIOR_VERDICT_FIELDS) {
    delete sanitizedReceipt[field];
  }

  const execCwd = getExecutionCwd(hp, contract);
  const { rawDiff } = collectGitDiffAndFiles(execCwd);

  ensureDirs([hp.context]);
  const briefFile = path.join(hp.context, `${taskId}-brief.json`);

  // Strictly isolated cold-context packet: ONLY contract, raw git_diff, and sanitized receipt. Zero author prose.
  const brief = {
    contract,
    git_diff: rawDiff,
    receipt: sanitizedReceipt,
  };

  const boundaryWarnings = scanPacketBoundaries(brief);
  const hasSecretLeak = boundaryWarnings.some(w => w.category === 'secret_leak');
  const strictBoundary = Boolean(flags['strict-boundary']);

  if (hasSecretLeak || (strictBoundary && boundaryWarnings.length > 0)) {
    if (fs.existsSync(briefFile)) fs.rmSync(briefFile, { force: true });
    console.log(JSON.stringify({
      ok: false,
      action: 'skeptic-packet',
      task_id: taskId,
      blocked: true,
      reason: hasSecretLeak
        ? 'Secret/key leak detected in skeptic packet boundary scan.'
        : 'Boundary warning triggered under --strict-boundary.',
      boundary_warnings: boundaryWarnings,
    }, null, 2));
    console.error(
      `[HARNESS BOUNDARY BLOCK] Refused to emit skeptic packet for "${taskId}": ${boundaryWarnings.map(w => `${w.category}:${w.pattern}`).join(', ')}`
    );
    process.exit(1);
  }

  fs.writeFileSync(briefFile, JSON.stringify(brief, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    ok: true,
    action: 'skeptic-packet',
    task_id: taskId,
    brief_path: toPosix(path.relative(hp.root, briefFile)),
    keys: Object.keys(brief),
    stripped_prior_verdict_fields: PRIOR_VERDICT_FIELDS,
    boundary_warnings: boundaryWarnings,
  }, null, 2));
}

async function cmdStampSkeptic(hp, flags) {
  let skepticJson = null;
  if (flags['from-json']) {
    skepticJson = await readJsonFromSource(String(flags['from-json']), hp.worktreeRoot || hp.root);
  }

  const requestedTask = flags.task || skepticJson?.task_id;
  const contract = loadContract(hp, requestedTask);
  const taskId = contract.task_id;
  const verdict = String(flags.verdict || skepticJson?.verdict || '').toUpperCase();
  const reason = flags.reason || skepticJson?.summary || skepticJson?.reason || '';
  const allowStale = Boolean(flags['allow-stale']);

  if (!['APPROVE', 'REJECT'].includes(verdict)) {
    throw new Error('Usage: harness.mjs stamp-skeptic --task <id> (--verdict <APPROVE|REJECT> [--reason <text>] | --from-json <file|->) [--allow-stale]');
  }

  const receiptFile = path.join(hp.receipts, `${taskId}.json`);
  if (!fs.existsSync(receiptFile)) {
    throw new Error(`Receipt not found for task "${taskId}". Run 'harness.mjs verify run --task ${taskId}' first.`);
  }

  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));

  if (skepticJson && typeof skepticJson.diff_sha256 === 'string' && skepticJson.diff_sha256.trim()) {
    const claimedHash = skepticJson.diff_sha256.trim();
    if (claimedHash !== receipt.diff_sha256 && !allowStale) {
      throw new Error(
        `Cannot stamp skeptic verdict for task "${taskId}": skeptic diff_sha256 (${claimedHash.slice(0, 12)}) does not match receipt diff_sha256 (${String(receipt.diff_sha256 || 'missing').slice(0, 12)}). Re-run skeptic-packet or pass --allow-stale.`
      );
    }
  }

  if (verdict === 'APPROVE') {
    if (receipt.status !== 'PASS') {
      throw new Error(
        `Cannot stamp APPROVE for task "${taskId}": receipt status is "${receipt.status || 'UNKNOWN'}" (must be "PASS").`
      );
    }
    if (!allowStale) {
      const execCwd = getExecutionCwd(hp, contract);
      const { rawDiff, filesHash } = collectGitDiffAndFiles(execCwd);
      const liveDiffHash = sha256(rawDiff);
      const diffMatches = Boolean(receipt.diff_sha256 && liveDiffHash === receipt.diff_sha256);
      const filesMatch = Boolean(receipt.files_sha256 && filesHash === receipt.files_sha256);
      if (!diffMatches && !filesMatch) {
        throw new Error(
          `Cannot stamp APPROVE for task "${taskId}": live working tree diff_sha256 (${liveDiffHash.slice(0, 12)}) does not match receipt (${String(receipt.diff_sha256 || 'missing').slice(0, 12)}). Re-run verify run or pass --allow-stale.`
        );
      }
    }
  }

  receipt.skeptic_verdict = verdict;
  receipt.skeptic_reason = reason || (verdict === 'APPROVE' ? 'All contract invariants and boundaries verified.' : 'Rejected by Cold-Context Skeptic.');
  receipt.skeptic_stamped_at = new Date().toISOString();

  const prevFailures = Number(receipt.consecutive_failures) || 0;
  if (verdict === 'REJECT') {
    receipt.consecutive_failures = prevFailures + 1;
  } else if (verdict === 'APPROVE' && receipt.status === 'PASS') {
    receipt.consecutive_failures = 0;
  }
  const escalation = computeEscalation(receipt.consecutive_failures);
  receipt.strike = escalation.strike;
  receipt.escalation_action = escalation.escalation_action;

  fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n', 'utf8');
  updateProgressFile(hp, contract, {
    step: `Stamped Skeptic verdict: ${verdict}${reason ? ` (${reason})` : ''} (strike=${escalation.strike})`,
    failedHypothesis: verdict === 'REJECT' ? `Skeptic rejected diff: ${receipt.skeptic_reason}` : undefined,
    statusNote: verdict === 'APPROVE' ? 'SKEPTIC_APPROVED' : 'SKEPTIC_REJECTED',
  });

  const stagedRegressions = [];
  const stagedExemplars = [];

  if (skepticJson) {
    const blockingIssues = Array.isArray(skepticJson.blocking_issues) ? skepticJson.blocking_issues : [];
    for (const issue of blockingIssues) {
      if (!issue || typeof issue !== 'object') continue;
      const ruleText = typeof issue.proposed_flywheel_rule === 'string' ? issue.proposed_flywheel_rule.trim() : '';
      if (!ruleText) continue;
      const causeText = issue.invariant_violated || issue.fix_required || receipt.skeptic_reason;
      const staged = recordFlywheelEntry(hp, {
        kind: 'regression',
        taskId,
        source: 'skeptic',
        domain: issue.domain || 'general',
        cause: String(causeText),
        rule: ruleText,
        reproCmd: issue.repro_cmd || null,
        cue: issue.cue || null,
        promote: false,
        updateProgress: false,
        updateRules: false,
      });
      stagedRegressions.push(staged.record.id);
    }

    const verifiedExemplars = Array.isArray(skepticJson.verified_exemplars) ? skepticJson.verified_exemplars : [];
    for (const ex of verifiedExemplars) {
      if (!ex || typeof ex !== 'object') continue;
      const pattern = typeof ex.pattern === 'string' && ex.pattern.trim()
        ? ex.pattern.trim()
        : (typeof ex.rule === 'string' ? ex.rule.trim() : '');
      if (!pattern) continue;
      const staged = recordFlywheelEntry(hp, {
        kind: 'exemplar',
        taskId,
        source: 'skeptic',
        domain: ex.domain || 'general',
        cause: ex.context || ex.cause || receipt.skeptic_reason || 'Verified winning pattern by Cold-Context Skeptic',
        rule: pattern,
        reproCmd: ex.evidence_cmd || ex.repro_cmd || null,
        cue: ex.cue || null,
        trigger: ex.trigger || null,
        promote: false,
        updateProgress: false,
        updateRules: false,
      });
      stagedExemplars.push(staged.record.id);
    }
  }

  if (verdict === 'REJECT' && escalation.banner) {
    console.error(escalation.banner);
  }

  console.log(JSON.stringify({
    ok: verdict === 'APPROVE',
    action: 'stamp-skeptic',
    task_id: taskId,
    verdict,
    reason: receipt.skeptic_reason,
    strike: escalation.strike,
    escalation_action: escalation.escalation_action,
    staged_regressions: stagedRegressions,
    staged_exemplars: stagedExemplars,
  }, null, 2));
}

function isSkillsSourceRepo(root) {
  return (
    fs.existsSync(path.join(root, 'tools', 'codex', 'build.mjs')) &&
    fs.existsSync(path.join(root, 'tools', 'claude', 'build.mjs'))
  );
}

function resolveLearnedInvariantsPaths(root) {
  const primary = path.join(root, '.agents', 'rules', 'learned-invariants.md');
  if (isSkillsSourceRepo(root)) {
    ensureDirs([path.dirname(primary)]);
    return [primary];
  }
  const candidates = [
    primary,
    path.join(root, '.codex', 'rules', 'learned-invariants.md'),
    path.join(root, '.claude', 'rules', 'learned-invariants.md'),
  ];
  const active = candidates.filter(p => fs.existsSync(path.dirname(p)));
  if (active.length === 0) {
    ensureDirs([path.dirname(primary)]);
    return [primary];
  }
  return active;
}

function findMarkerBlock(lines, startMarker, endMarker) {
  const start = lines.findIndex(l => l.trim() === startMarker);
  if (start === -1) return null;
  const end = lines.findIndex((l, idx) => idx > start && l.trim() === endMarker);
  if (end === -1) return null;
  return { start, end };
}

function findHeadingSection(lines, headingRegex) {
  const headingIdx = lines.findIndex(l => headingRegex.test(l.trim()));
  if (headingIdx === -1) return null;
  let end = lines.length;
  for (let i = headingIdx + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i].trim())) {
      end = i;
      break;
    }
  }
  return { headingIdx, start: headingIdx, end };
}

function locateInvariantSections(lines) {
  const promotedMarker = findMarkerBlock(lines, PROMOTED_START_MARKER, PROMOTED_END_MARKER);
  const exemplarMarker = findMarkerBlock(lines, EXEMPLAR_START_MARKER, EXEMPLAR_END_MARKER);
  const stagedMarker = findMarkerBlock(lines, STAGED_START_MARKER, STAGED_END_MARKER);
  const promotedHeading = findHeadingSection(lines, PROMOTED_HEADING_RE);
  const exemplarHeading = findHeadingSection(lines, EXEMPLAR_HEADING_RE);
  const stagedHeading = findHeadingSection(lines, STAGED_HEADING_RE);
  return {
    promotedMarker,
    exemplarMarker,
    stagedMarker,
    promotedHeading,
    exemplarHeading,
    stagedHeading,
    promotedRange: promotedMarker || promotedHeading,
    exemplarRange: exemplarMarker || exemplarHeading,
    stagedRange: stagedMarker || stagedHeading,
  };
}

function countBulletsInRange(lines, range) {
  if (!range) return 0;
  let count = 0;
  for (let i = range.start + 1; i < range.end; i++) {
    if (/^- /.test(lines[i])) count++;
  }
  return count;
}

function insertBulletIntoSection(lines, bullet, { markerBlock, headingSection, fallbackHeading, startMarker, endMarker, insertBeforeIndex = null }) {
  if (markerBlock) {
    lines.splice(markerBlock.end, 0, bullet);
    return lines;
  }
  if (headingSection) {
    lines.splice(headingSection.headingIdx + 1, 0, bullet);
    return lines;
  }
  const block = [fallbackHeading, '', startMarker, bullet, endMarker, ''];
  if (insertBeforeIndex !== null && insertBeforeIndex >= 0 && insertBeforeIndex <= lines.length) {
    lines.splice(insertBeforeIndex, 0, ...block);
    return lines;
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  if (lines.length > 0) lines.push('');
  lines.push(...block);
  return lines;
}

function ensureLearnedInvariantsFile(filePath) {
  if (fs.existsSync(filePath)) return;
  const isAgents = filePath.includes(`${path.sep}.agents${path.sep}`);
  const header = isAgents
    ? [
        '---',
        'trigger: model_decision',
        'description: Calibrated 3-Tier Memory Flywheel store of core project invariants, verified winning exemplars, and anti-regression guardrails loaded before planning, code edits, or verification gates.',
        '---',
        '',
      ].join('\n')
    : '';
  const body = [
    '# Learned Invariants & Memory Flywheel Rules',
    '',
    'This file is maintained by `harness.mjs flywheel`. Rules in **Promoted Project Invariants** and **Promoted Positive Exemplars** are curated workspace guidance.',
    '',
    '## Promoted Project Invariants',
    '',
    PROMOTED_START_MARKER,
    PROMOTED_END_MARKER,
    '',
    '## Promoted Positive Exemplars',
    '',
    EXEMPLAR_START_MARKER,
    EXEMPLAR_END_MARKER,
    '',
    '## Staged Candidates (Pending Promotion)',
    '',
    STAGED_START_MARKER,
    STAGED_END_MARKER,
    '',
  ].join('\n');
  fs.writeFileSync(filePath, header + body, 'utf8');
}

function stripInvariantSourceSuffix(text) {
  return String(text || '')
    .trim()
    .replace(/\s*\((?:Source|ID|Kind):\s*[^)]*\)\s*\.?$/i, '')
    .replace(/\s*<!--[\s\S]*?-->\s*$/g, '')
    .replace(/\s*\((?:Source|ID|Kind):\s*[^)]*\)\s*\.?$/i, '')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeInvariantBullet(line) {
  const trimmed = String(line || '').trim();
  const match = trimmed.match(/^-\s+\*\*\[([^\]]+)\]\*\*:\s*(.+)$/);
  if (!match) return trimmed;
  const dom = match[1].trim().toLowerCase();
  const body = stripInvariantSourceSuffix(match[2]).toLowerCase();
  return `- **[${dom}]**: ${body}`;
}

function parseBulletDomainAndBody(line) {
  const match = String(line || '').trim().match(/^-\s+\*\*\[([^\]]+)\]\*\*:\s*(.+)$/);
  if (!match) return null;
  return {
    domain: match[1].trim(),
    body: stripInvariantSourceSuffix(match[2]),
    rawBody: match[2].trim(),
  };
}

function formatMetaComment(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const parts = [];
  if (typeof entry.why === 'string' && entry.why.trim()) parts.push(`why: ${entry.why.trim().replace(/-->/g, '')}`);
  const reproRef = (typeof entry.repro_ref === 'string' && entry.repro_ref.trim())
    || (typeof entry.raw_log === 'string' && entry.raw_log.trim())
    || '';
  if (reproRef) parts.push(`repro: ${reproRef.replace(/-->/g, '')}`);
  if (typeof entry.expires === 'string' && entry.expires.trim()) parts.push(`expires: ${entry.expires.trim().replace(/-->/g, '')}`);
  return parts.length > 0 ? ` <!-- ${parts.join(' | ')} -->` : '';
}

function upsertInvariantRule(filePath, domain, ruleText, { promote = false, kind = 'regression', entryId = null, metaComment = '' } = {}) {
  ensureLearnedInvariantsFile(filePath);
  const current = fs.readFileSync(filePath, 'utf8');
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const lines = current.split(/\r?\n/);

  const tag = entryId ? ` (ID: ${entryId})` : '';
  const suffix = promote && metaComment ? metaComment : '';
  const formattedBullet = `- **[${domain}]**: ${ruleText}${tag}${suffix}`;
  const normalizedTarget = normalizeInvariantBullet(formattedBullet);

  const matchIndices = [];
  for (let i = 0; i < lines.length; i++) {
    if (normalizeInvariantBullet(lines[i]) === normalizedTarget) {
      matchIndices.push(i);
    }
  }

  const sections = locateInvariantSections(lines);
  const isInRange = (idx, range) => Boolean(range && idx > range.start && idx < range.end);
  const targetRange = kind === 'exemplar' ? sections.exemplarRange : sections.promotedRange;

  const insertIntoTarget = targetLines => {
    const nextSections = locateInvariantSections(targetLines);
    if (!promote) {
      insertBulletIntoSection(targetLines, formattedBullet, {
        markerBlock: nextSections.stagedMarker,
        headingSection: nextSections.stagedHeading,
        fallbackHeading: '## Staged Candidates (Pending Promotion)',
        startMarker: STAGED_START_MARKER,
        endMarker: STAGED_END_MARKER,
      });
      return;
    }
    if (kind === 'exemplar') {
      const beforeStaged = nextSections.stagedHeading ? nextSections.stagedHeading.headingIdx : null;
      insertBulletIntoSection(targetLines, formattedBullet, {
        markerBlock: nextSections.exemplarMarker,
        headingSection: nextSections.exemplarHeading,
        fallbackHeading: '## Promoted Positive Exemplars',
        startMarker: EXEMPLAR_START_MARKER,
        endMarker: EXEMPLAR_END_MARKER,
        insertBeforeIndex: beforeStaged,
      });
      return;
    }
    insertBulletIntoSection(targetLines, formattedBullet, {
      markerBlock: nextSections.promotedMarker,
      headingSection: nextSections.promotedHeading,
      fallbackHeading: '## Promoted Project Invariants',
      startMarker: PROMOTED_START_MARKER,
      endMarker: PROMOTED_END_MARKER,
    });
  };

  const assertWithinHardByteCap = nextLines => {
    const nextContent = nextLines.join(eol);
    const currentBytes = Buffer.byteLength(current, 'utf8');
    const projectedBytes = Buffer.byteLength(nextContent, 'utf8');
    if (projectedBytes > INVARIANT_MAX_BYTES) {
      throw new Error(
        `Cannot write to ${toPosix(filePath)}: projected size (${projectedBytes} B, current ${currentBytes} B) exceeds hard cap INVARIANT_MAX_BYTES (${INVARIANT_MAX_BYTES} B). Run 'harness.mjs flywheel digest --graduate ${domain}' or 'harness.mjs flywheel prune' first.`
      );
    }
    return nextContent;
  };

  if (matchIndices.length > 0) {
    const stagedMatches = matchIndices.filter(idx => isInRange(idx, sections.stagedRange));
    const targetMatches = matchIndices.filter(idx => isInRange(idx, targetRange));
    const anyMatchesOutside = matchIndices.some(
      idx => !isInRange(idx, sections.stagedRange) && !isInRange(idx, sections.promotedRange) && !isInRange(idx, sections.exemplarRange)
    );

    if (promote && stagedMatches.length > 0) {
      const stagedSet = new Set(stagedMatches);
      const nextLines = lines.filter((_, idx) => !stagedSet.has(idx));
      if (targetMatches.length === 0 && !anyMatchesOutside) {
        insertIntoTarget(nextLines);
      }
      const nextContent = assertWithinHardByteCap(nextLines);
      fs.writeFileSync(filePath, nextContent, 'utf8');
      const finalSections = locateInvariantSections(nextLines);
      return {
        deduplicated: false,
        promoted: true,
        exemplar_count: countBulletsInRange(nextLines, finalSections.exemplarRange),
      };
    }
    return {
      deduplicated: true,
      promoted: Boolean(promote),
      exemplar_count: countBulletsInRange(lines, sections.exemplarRange),
    };
  }

  insertIntoTarget(lines);
  const nextContent = assertWithinHardByteCap(lines);
  fs.writeFileSync(filePath, nextContent, 'utf8');
  const finalSections = locateInvariantSections(lines);
  return {
    deduplicated: false,
    promoted: Boolean(promote),
    exemplar_count: countBulletsInRange(lines, finalSections.exemplarRange),
  };
}

function removeBulletsFromLearnedInvariants(filePath, predicate, { includePromoted = true, includeExemplars = true, includeStaged = true } = {}) {
  if (!fs.existsSync(filePath)) return 0;
  const current = fs.readFileSync(filePath, 'utf8');
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const lines = current.split(/\r?\n/);
  const sections = locateInvariantSections(lines);
  const isInRange = (idx, range) => Boolean(range && idx > range.start && idx < range.end);

  let removed = 0;
  const nextLines = lines.filter((line, idx) => {
    const inPromoted = includePromoted && isInRange(idx, sections.promotedRange);
    const inExemplars = includeExemplars && isInRange(idx, sections.exemplarRange);
    const inStaged = includeStaged && isInRange(idx, sections.stagedRange);
    if (!inPromoted && !inExemplars && !inStaged) return true;
    if (!/^- /.test(line)) return true;
    if (predicate(line, { inPromoted, inExemplars, inStaged })) {
      removed++;
      return false;
    }
    return true;
  });

  if (removed > 0) {
    fs.writeFileSync(filePath, nextLines.join(eol), 'utf8');
  }
  return removed;
}

function measureInvariantBudget(hp) {
  const primary = path.join(hp.root, '.agents', 'rules', 'learned-invariants.md');
  const candidates = [
    primary,
    path.join(hp.root, '.codex', 'rules', 'learned-invariants.md'),
    path.join(hp.root, '.claude', 'rules', 'learned-invariants.md'),
  ];
  const hasAnyRuleDir = candidates.some(p => fs.existsSync(path.dirname(p)));
  const resolved = hasAnyRuleDir ? resolveLearnedInvariantsPaths(hp.root) : [primary];
  const targetPath = resolved.find(p => fs.existsSync(p)) || primary;
  const relPath = toPosix(path.relative(hp.root, targetPath));

  if (!fs.existsSync(targetPath)) {
    return {
      path: relPath,
      bytes: 0,
      max_bytes_limit: INVARIANT_MAX_BYTES,
      soft_bytes_limit: INVARIANT_SOFT_BYTES,
      promoted_count: 0,
      exemplar_count: 0,
      exemplar_soft_limit: INVARIANT_EXEMPLAR_SOFT_LIMIT,
      staged_count: 0,
    };
  }

  const raw = fs.readFileSync(targetPath, 'utf8');
  const bytes = fs.statSync(targetPath).size;
  const lines = raw.split(/\r?\n/);
  const sections = locateInvariantSections(lines);
  return {
    path: relPath,
    bytes,
    max_bytes_limit: INVARIANT_MAX_BYTES,
    soft_bytes_limit: INVARIANT_SOFT_BYTES,
    promoted_count: countBulletsInRange(lines, sections.promotedRange),
    exemplar_count: countBulletsInRange(lines, sections.exemplarRange),
    exemplar_soft_limit: INVARIANT_EXEMPLAR_SOFT_LIMIT,
    staged_count: countBulletsInRange(lines, sections.stagedRange),
  };
}

function readJsonlLines(jsonlPath) {
  if (!fs.existsSync(jsonlPath)) return [];
  return fs.readFileSync(jsonlPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => {
      try {
        return { raw: line, entry: JSON.parse(line) };
      } catch {
        return { raw: line, entry: null };
      }
    });
}

function writeJsonlLines(jsonlPath, items) {
  ensureDirs([path.dirname(jsonlPath)]);
  const body = items.length > 0
    ? items.map(item => (item.entry ? JSON.stringify(item.entry) : item.raw)).join('\n') + '\n'
    : '';
  writeFileAtomic(jsonlPath, body);
}

function buildActiveClusters(entries) {
  const domainMap = new Map();
  for (const entry of entries) {
    if (entry.graduated === true) continue;
    const dom = entry.domain || 'general';
    if (!domainMap.has(dom)) {
      domainMap.set(dom, {
        domain: dom,
        count: 0,
        regressions: 0,
        exemplars: 0,
        causes: [],
        recent_rules: [],
        repro_cmds: [],
      });
    }
    const cluster = domainMap.get(dom);
    cluster.count++;
    if (entry.kind === 'exemplar') cluster.exemplars++;
    else cluster.regressions++;

    const causeText = entry.cause || entry.root_cause;
    if (causeText && !cluster.causes.includes(causeText)) {
      cluster.causes.push(causeText);
    }
    if (entry.rule) {
      const idx = cluster.recent_rules.indexOf(entry.rule);
      if (idx !== -1) cluster.recent_rules.splice(idx, 1);
      cluster.recent_rules.unshift(entry.rule);
    }
    const cmdText = entry.repro_cmd || entry.evidence_cmd;
    if (cmdText && !cluster.repro_cmds.includes(cmdText)) {
      cluster.repro_cmds.push(cmdText);
    }
  }
  const clusters = Array.from(domainMap.values())
    .map(c => ({
      ...c,
      causes: c.causes.slice(0, 10),
      recent_rules: c.recent_rules.slice(0, 10),
      repro_cmds: c.repro_cmds.slice(0, 10),
    }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  return {
    clusters,
    graduation_candidates: clusters.filter(c => c.count >= DIGEST_DOMAIN_THRESHOLD),
  };
}

function validatePromotionEligibility(entry, { forceManual = false, evidence = '' } = {}) {
  const failures = [];
  const cueText = typeof entry.cue === 'string' ? entry.cue.trim() : '';
  const ruleText = typeof entry.rule === 'string' ? entry.rule.trim() : '';
  const evidenceText = typeof evidence === 'string' ? evidence.trim() : '';
  const hasManualEvidence = Boolean(forceManual && evidenceText.length > 0);

  if (cueText.length < 12 && !hasManualEvidence) {
    failures.push('missing concrete cue (>= 12 chars) — add --cue or pass --force-manual --evidence "<citation>"');
  }
  if (ruleText.length < 20 || BOILERPLATE_RULE_PATTERNS.some(re => re.test(ruleText))) {
    failures.push('rule failed specificity/boilerplate denylist (must be >= 20 chars and non-generic)');
  }
  if (String(entry.attribution || 'isolated').toLowerCase() === 'confounded') {
    failures.push('attribution is "confounded" — isolate causal effect before promoting');
  }
  if (Number(entry.harmful || 0) > Number(entry.helpful || 0)) {
    failures.push(`entry is net-harmful (harmful=${Number(entry.harmful || 0)} > helpful=${Number(entry.helpful || 0)})`);
  }

  const hasRepro = Boolean((entry.repro_cmd || entry.evidence_cmd || '').trim());
  const testStatus = String(entry.last_test_status || '').toUpperCase();
  if (hasRepro) {
    const reproVerified = testStatus === 'PASS' || (testStatus !== 'FAIL' && Boolean(entry.last_verified));
    if (!reproVerified) {
      failures.push(
        testStatus === 'FAIL'
          ? 'recorded repro_cmd failed last flywheel test (last_test_status=FAIL)'
          : 'recorded repro_cmd has not passed flywheel test yet (run `harness.mjs flywheel test --id <id>`)'
      );
    }
  } else if (!entry.last_verified && !hasManualEvidence) {
    failures.push('unverified entry without repro_cmd — run flywheel test or pass --force-manual --evidence "<citation>"');
  }

  if (failures.length > 0) {
    throw new Error(`Promotion gate rejected "${entry.id || 'candidate'}": ${failures.join('; ')}.`);
  }
}

function recordFlywheelEntry(hp, opts) {
  const kind = String(opts.kind || 'regression').toLowerCase();
  const source = String(opts.source || 'verify').toLowerCase();
  const domain = String(opts.domain || 'general').trim() || 'general';
  const cause = String(opts.cause || '').trim();
  const rule = String(opts.rule || '').trim();
  const reproCmd = opts.reproCmd ? String(opts.reproCmd).trim() : null;
  const rawLog = opts.rawLog ? String(opts.rawLog).trim() : null;
  const shiftLeftTier = opts.shiftLeftTier ? String(opts.shiftLeftTier).trim().toLowerCase() : null;
  const whyMeta = opts.why ? String(opts.why).trim() : null;
  const reproRef = opts.reproRef ? String(opts.reproRef).trim() : null;
  const expiresMeta = opts.expires ? String(opts.expires).trim() : null;
  const cue = opts.cue ? String(opts.cue).trim() : null;
  const trigger = opts.trigger ? String(opts.trigger).trim() : null;
  const scopeType = String(opts.scopeType || 'domain').toLowerCase();
  const attribution = String(opts.attribution || 'isolated').toLowerCase();
  const score = opts.score !== undefined && opts.score !== null && opts.score !== ''
    ? Number(opts.score)
    : null;
  const shouldPromote = Boolean(opts.promote); // ETH Zurich anti-bloat guard: NEVER auto-promote without --promote!
  const forceManual = Boolean(opts.forceManual);
  const manualEvidence = typeof opts.evidence === 'string' ? opts.evidence.trim() : '';
  const taskId = opts.taskId || resolveTaskId(hp, null) || 'unscoped';
  const shouldUpdateProgress = opts.updateProgress !== false;
  const shouldUpdateRules = opts.updateRules !== false;

  if (!['regression', 'exemplar'].includes(kind)) {
    throw new Error('Invalid --kind. Expected regression or exemplar.');
  }
  if (!['skeptic', 'verify', 'evaluator', 'user', 'swarm'].includes(source)) {
    throw new Error('Invalid --source. Expected skeptic, verify, evaluator, user, or swarm.');
  }
  if (!['invariant', 'domain'].includes(scopeType)) {
    throw new Error('Invalid --scope-type. Expected invariant or domain.');
  }
  if (!['verified', 'isolated', 'confounded'].includes(attribution)) {
    throw new Error('Invalid --attribution. Expected verified, isolated, or confounded.');
  }
  if (shiftLeftTier && !['deterministic_check', 'skill', 'invariant'].includes(shiftLeftTier)) {
    throw new Error('Invalid --shift-left. Expected deterministic_check, skill, or invariant.');
  }
  if (!cause || !rule) {
    throw new Error('Both --cause and --rule are required.');
  }
  if (score !== null && !Number.isFinite(score)) {
    throw new Error(`Invalid --score "${opts.score}". Expected a numeric value.`);
  }

  ensureDirs([hp.evals]);
  const storePath = kind === 'exemplar' ? hp.exemplars : hp.regressions;
  const prefix = kind === 'exemplar' ? 'ex' : 'reg';
  const nowIso = new Date().toISOString();

  const existingItems = readJsonlLines(storePath);
  const normalizedRule = stripInvariantSourceSuffix(rule).toLowerCase();
  const matchIdx = existingItems.findIndex(item => {
    const e = item.entry;
    if (!e || e.graduated === true) return false;
    return (
      String(e.domain || '').toLowerCase() === domain.toLowerCase() &&
      stripInvariantSourceSuffix(e.rule).toLowerCase() === normalizedRule
    );
  });

  let record;
  let deduplicated = false;

  if (matchIdx !== -1) {
    deduplicated = true;
    const prev = existingItems[matchIdx].entry;
    record = {
      ...prev,
      kind,
      last_seen: nowIso,
      task_id: taskId,
      source,
      domain,
      scope_type: opts.scopeType ? scopeType : (prev.scope_type || 'domain'),
      attribution: opts.attribution ? attribution : (prev.attribution || 'isolated'),
      cause: cause || prev.cause || prev.root_cause,
      rule,
      repro_cmd: reproCmd || prev.repro_cmd || null,
      raw_log: rawLog || prev.raw_log || null,
      shift_left_tier: shiftLeftTier || prev.shift_left_tier || (reproCmd || prev.repro_cmd ? 'deterministic_check' : 'invariant'),
      why: whyMeta || prev.why || null,
      repro_ref: reproRef || prev.repro_ref || null,
      expires: expiresMeta || prev.expires || null,
      cue: cue || prev.cue || null,
      trigger: trigger || prev.trigger || null,
      score: score !== null ? score : (prev.score ?? null),
      hits: (Number(prev.hits) || 1) + 1,
      helpful: Number(prev.helpful) || (kind === 'exemplar' ? 1 : 0),
      harmful: Number(prev.harmful) || 0,
      promoted: Boolean(prev.promoted) || shouldPromote,
      graduated: Boolean(prev.graduated),
    };
  } else {
    const entryId = `${prefix}-${sha256(`${kind}:${domain}:${cause}:${rule}`).slice(0, 10)}`;
    record = {
      id: entryId,
      kind,
      timestamp: nowIso,
      last_seen: nowIso,
      task_id: taskId,
      source,
      domain,
      scope_type: scopeType,
      attribution,
      cause,
      rule,
      repro_cmd: reproCmd,
      raw_log: rawLog,
      shift_left_tier: shiftLeftTier || (reproCmd ? 'deterministic_check' : 'invariant'),
      why: whyMeta,
      repro_ref: reproRef,
      expires: expiresMeta,
      cue,
      trigger,
      score,
      hits: 1,
      helpful: kind === 'exemplar' ? 1 : 0,
      harmful: 0,
      promoted: shouldPromote,
      graduated: false,
    };
  }

  if (shouldPromote) {
    validatePromotionEligibility(record, { forceManual, evidence: manualEvidence });
    if (forceManual && manualEvidence) {
      record.manual_evidence = manualEvidence;
    }
    record.promoted_at = nowIso;
  }

  let ruleUpdates = [];
  let advisory = null;
  if (shouldUpdateRules) {
    const ruleTargets = resolveLearnedInvariantsPaths(hp.root);
    const metaComment = formatMetaComment(record);
    ruleUpdates = ruleTargets.map(target => ({
      path: toPosix(path.relative(hp.root, target)),
      ...upsertInvariantRule(target, domain, rule, { promote: shouldPromote, kind, entryId: record.id, metaComment }),
    }));
    if (shouldPromote && kind === 'exemplar') {
      const maxExCount = Math.max(0, ...ruleUpdates.map(u => Number(u.exemplar_count) || 0));
      if (maxExCount > INVARIANT_EXEMPLAR_SOFT_LIMIT) {
        advisory = `Promoted exemplars (${maxExCount}) exceeded soft cap (${INVARIANT_EXEMPLAR_SOFT_LIMIT}). Run 'harness.mjs flywheel digest --graduate ${domain}' or 'flywheel prune' to prevent context bloat.`;
      }
    }
  }

  if (matchIdx !== -1) {
    existingItems[matchIdx] = { raw: JSON.stringify(record), entry: record };
    writeJsonlLines(storePath, existingItems);
  } else {
    fs.appendFileSync(storePath, JSON.stringify(record) + '\n', 'utf8');
  }

  if (shouldUpdateProgress) {
    try {
      const contract = loadContract(hp, taskId);
      // Only log regressions (NOT exemplars!) under Failed Hypotheses in PROGRESS.md
      updateProgressFile(hp, contract, {
        step: `Recorded flywheel ${kind} [${domain}] (${shouldPromote ? 'PROMOTED' : 'STAGED'})`,
        failedHypothesis: kind === 'regression' ? `${cause} -> Guardrail: ${rule}` : undefined,
      });
    } catch {
      // Contract optional when recording standalone flywheel lesson
    }
  }

  return { storePath, record, deduplicated, ruleUpdates, advisory };
}

function cmdFlywheelRecord(hp, flags) {
  const kind = flags.kind || 'regression';
  const taskId = resolveTaskId(hp, flags.task) || 'unscoped';
  const source = flags.source || 'verify';
  const domain = flags.domain || 'general';
  const cause = flags.cause;
  const rule = flags.rule;
  const reproCmd = flags.repro || flags.cmd || null;
  const rawLog = typeof flags['raw-log'] === 'string' && flags['raw-log'].trim() ? flags['raw-log'].trim() : null;
  const shiftLeftTier = typeof flags['shift-left'] === 'string' && flags['shift-left'].trim() ? flags['shift-left'].trim() : null;
  const whyMeta = typeof flags.why === 'string' && flags.why.trim() ? flags.why.trim() : null;
  const reproRef = typeof flags['repro-ref'] === 'string' && flags['repro-ref'].trim() ? flags['repro-ref'].trim() : null;
  const expiresMeta = typeof flags.expires === 'string' && flags.expires.trim() ? flags.expires.trim() : null;
  const cue = typeof flags.cue === 'string' && flags.cue.trim() ? flags.cue.trim() : null;
  const trigger = flags.trigger || null;
  const scopeType = typeof flags['scope-type'] === 'string' && flags['scope-type'].trim() ? flags['scope-type'].trim() : undefined;
  const attribution = typeof flags.attribution === 'string' && flags.attribution.trim() ? flags.attribution.trim() : undefined;
  const score = flags.score !== undefined ? flags.score : null;
  const promote = Boolean(flags.promote);
  const forceManual = Boolean(flags['force-manual']);
  const evidence = typeof flags.evidence === 'string' ? flags.evidence.trim() : '';

  if (!cause || !rule) {
    throw new Error('Usage: harness.mjs flywheel record [--kind <regression|exemplar>] --source <skeptic|verify|evaluator|user|swarm> --domain <domain> --cause <text> --rule <text> [--repro <cmd>] [--cue <trigger_situation>] [--trigger <text>] [--scope-type <invariant|domain>] [--attribution <verified|isolated|confounded>] [--score <n>] [--promote]');
  }

  const { storePath, record, deduplicated, ruleUpdates, advisory } = recordFlywheelEntry(hp, {
    kind,
    taskId,
    source,
    domain,
    cause,
    rule,
    reproCmd,
    rawLog,
    shiftLeftTier,
    why: whyMeta,
    reproRef,
    expires: expiresMeta,
    cue,
    trigger,
    scopeType,
    attribution,
    score,
    promote,
    forceManual,
    evidence,
  });

  let budget = { bytes: 0, promoted_count: 0, exemplar_count: 0, staged_count: 0, curation_recommended: false };
  try {
    const measured = measureInvariantBudget(hp);
    const allEntries = [
      ...readJsonlLines(hp.regressions).map(i => i.entry).filter(Boolean),
      ...readJsonlLines(hp.exemplars).map(i => i.entry).filter(Boolean),
    ];
    const { graduation_candidates } = buildActiveClusters(allEntries);
    budget = {
      bytes: measured.bytes,
      promoted_count: measured.promoted_count,
      exemplar_count: measured.exemplar_count,
      staged_count: measured.staged_count,
      curation_recommended:
        measured.promoted_count >= INVARIANT_PROMOTED_SOFT_LIMIT ||
        measured.exemplar_count > INVARIANT_EXEMPLAR_SOFT_LIMIT ||
        measured.bytes >= INVARIANT_SOFT_BYTES ||
        graduation_candidates.length > 0,
    };
  } catch {
    // Telemetry must never fail flywheel record
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'flywheel.record',
    store_path: toPosix(path.relative(hp.root, storePath)),
    regression_path: toPosix(path.relative(hp.root, hp.regressions)),
    deduplicated,
    record,
    rule_updates: ruleUpdates,
    ...(advisory ? { advisory } : {}),
    budget,
  }, null, 2));
}

function findFlywheelEntryById(hp, id) {
  for (const [kind, storePath] of [['regression', hp.regressions], ['exemplar', hp.exemplars]]) {
    const items = readJsonlLines(storePath);
    const idx = items.findIndex(item => item.entry && item.entry.id === id);
    if (idx !== -1) {
      return { kind: items[idx].entry.kind || kind, storePath, items, idx };
    }
  }
  return null;
}

function cmdFlywheelPromote(hp, flags) {
  const id = typeof flags.id === 'string' ? flags.id.trim() : '';
  const forceManual = Boolean(flags['force-manual']);
  const evidence = typeof flags.evidence === 'string' ? flags.evidence.trim() : '';
  if (!id) {
    throw new Error('Usage: harness.mjs flywheel promote --id <reg-...|ex-...> [--force-manual --evidence "<citation>"]');
  }

  const found = findFlywheelEntryById(hp, id);
  if (!found) {
    throw new Error(`Flywheel entry "${id}" not found in regressions.jsonl or exemplars.jsonl.`);
  }

  const prev = found.items[found.idx].entry;
  validatePromotionEligibility(prev, { forceManual, evidence });

  const nowIso = new Date().toISOString();
  const entry = {
    ...prev,
    kind: found.kind,
    promoted: true,
    promoted_at: nowIso,
    last_seen: nowIso,
    ...(forceManual && evidence ? { manual_evidence: evidence } : {}),
  };

  // Write learned-invariants.md first so hard 24 KB cap failure never leaves JSONL out of sync
  const ruleTargets = resolveLearnedInvariantsPaths(hp.root);
  const metaComment = formatMetaComment(entry);
  const ruleUpdates = ruleTargets.map(target => ({
    path: toPosix(path.relative(hp.root, target)),
    ...upsertInvariantRule(target, entry.domain || 'general', entry.rule, {
      promote: true,
      kind: found.kind,
      entryId: entry.id,
      metaComment,
    }),
  }));

  found.items[found.idx] = { raw: JSON.stringify(entry), entry };
  writeJsonlLines(found.storePath, found.items);

  const budget = measureInvariantBudget(hp);
  let advisory = null;
  if (found.kind === 'exemplar' && budget.exemplar_count >= INVARIANT_EXEMPLAR_SOFT_LIMIT) {
    advisory = `Promoted exemplars at ${budget.exemplar_count}/${INVARIANT_EXEMPLAR_SOFT_LIMIT} cap. Graduate a cluster with 'harness.mjs flywheel digest --graduate ${entry.domain || 'general'}' to keep context lean.`;
  } else if (found.kind === 'regression' && budget.promoted_count >= INVARIANT_PROMOTED_SOFT_LIMIT) {
    advisory = `Promoted invariants at ${budget.promoted_count}/${INVARIANT_PROMOTED_SOFT_LIMIT} soft cap. Graduate a cluster with 'harness.mjs flywheel digest --graduate ${entry.domain || 'general'}' or run 'flywheel prune'.`;
  } else if (found.kind === 'regression' && !entry.repro_cmd) {
    advisory = 'Shift-Left advisory: regression lacks deterministic repro_cmd. Prefer (1) harness-code-gate.cjs/linter/test, (2) on-demand skill, (3) <1-line invariant.';
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'flywheel.promote',
    id: entry.id,
    kind: found.kind,
    domain: entry.domain,
    rule: entry.rule,
    rule_updates: ruleUpdates,
    ...(advisory ? { advisory } : {}),
    budget,
  }, null, 2));
}

function cmdFlywheelFeedback(hp, flags) {
  const id = typeof flags.id === 'string' ? flags.id.trim() : '';
  const vote = typeof flags.vote === 'string' ? flags.vote.trim().toLowerCase() : '';
  if (!id || !['helpful', 'harmful'].includes(vote)) {
    throw new Error('Usage: harness.mjs flywheel feedback --id <reg-...|ex-...> --vote <helpful|harmful>');
  }

  const found = findFlywheelEntryById(hp, id);
  if (!found) {
    throw new Error(`Flywheel entry "${id}" not found in regressions.jsonl or exemplars.jsonl.`);
  }

  const nowIso = new Date().toISOString();
  const prev = found.items[found.idx].entry;
  const nextHelpful = (Number(prev.helpful) || 0) + (vote === 'helpful' ? 1 : 0);
  const nextHarmful = (Number(prev.harmful) || 0) + (vote === 'harmful' ? 1 : 0);
  const shouldAutoDemote = Boolean(prev.promoted) && nextHarmful > nextHelpful;

  const entry = {
    ...prev,
    helpful: nextHelpful,
    harmful: nextHarmful,
    last_seen: nowIso,
    ...(shouldAutoDemote ? { promoted: false, demoted_at: nowIso } : {}),
  };
  found.items[found.idx] = { raw: JSON.stringify(entry), entry };
  writeJsonlLines(found.storePath, found.items);

  let removedBullets = 0;
  if (shouldAutoDemote) {
    const normBullet = normalizeInvariantBullet(`- **[${entry.domain || 'general'}]**: ${entry.rule}`);
    const ruleTargets = resolveLearnedInvariantsPaths(hp.root);
    for (const target of ruleTargets) {
      removedBullets += removeBulletsFromLearnedInvariants(
        target,
        line => {
          const idMatch = line.match(/\(ID:\s*([^)]+)\)/i);
          if (idMatch && idMatch[1].trim() === entry.id) return true;
          return normalizeInvariantBullet(line) === normBullet;
        },
        { includePromoted: true, includeExemplars: true, includeStaged: false }
      );
    }
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'flywheel.feedback',
    id: entry.id,
    kind: found.kind,
    vote,
    helpful: entry.helpful,
    harmful: entry.harmful,
    promoted: Boolean(entry.promoted),
    auto_demoted: shouldAutoDemote,
    ...(shouldAutoDemote ? { removed_bullets: removedBullets } : {}),
    last_seen: entry.last_seen,
  }, null, 2));
}

function resolveGraduationEdition(root, editionFlag) {
  if (typeof editionFlag === 'string' && editionFlag.trim()) {
    const clean = editionFlag.trim().replace(/^\./, '').toLowerCase();
    if (!['agents', 'claude', 'codex'].includes(clean)) {
      throw new Error(`Invalid --edition "${editionFlag}". Expected agents, claude, or codex.`);
    }
    return clean;
  }
  for (const candidate of ['agents', 'claude', 'codex']) {
    if (fs.existsSync(path.join(root, `.${candidate}`))) return candidate;
  }
  return 'agents';
}

function buildGraduatedSkillMarkdown(domain, slug, regEntries, exEntries, extraBullets) {
  let desc = `Project-specific ${domain} engineering guardrails, verified playbooks, and regression checks graduated from the harness memory flywheel. Use when editing, reviewing, or testing ${domain} code.`;
  if (desc.length > 255) {
    desc = `Project ${domain.slice(0, 40)} guardrails and playbooks graduated from the harness flywheel. Use when editing or reviewing ${domain.slice(0, 40)} code.`;
  }
  if (desc.length < 80) {
    desc = `${desc} Applies verified invariants and checks automatically.`;
  }

  const pitfalls = [];
  const seenPitfalls = new Set();
  for (const e of regEntries) {
    const cause = e.cause || e.root_cause;
    const notes = [];
    if (e.cue) notes.push(`Cue: ${e.cue}`);
    if (cause) notes.push(`Cause: ${cause}`);
    const line = notes.length ? `- **${e.rule}** *(${notes.join('; ')})*` : `- **${e.rule}**`;
    const key = stripInvariantSourceSuffix(e.rule).toLowerCase();
    if (!seenPitfalls.has(key)) {
      seenPitfalls.add(key);
      pitfalls.push(line);
    }
  }
  for (const b of extraBullets.regressions) {
    const key = stripInvariantSourceSuffix(b).toLowerCase();
    if (!seenPitfalls.has(key)) {
      seenPitfalls.add(key);
      pitfalls.push(`- **${b}**`);
    }
  }

  const playbooks = [];
  const seenPlaybooks = new Set();
  for (const e of exEntries) {
    const cueOrTrigger = e.cue ? ` *(Cue: ${e.cue})*` : (e.trigger ? ` *(When: ${e.trigger})*` : '');
    const line = `- **${e.rule}**${cueOrTrigger}`;
    const key = stripInvariantSourceSuffix(e.rule).toLowerCase();
    if (!seenPlaybooks.has(key)) {
      seenPlaybooks.add(key);
      playbooks.push(line);
    }
  }
  for (const b of extraBullets.exemplars) {
    const key = stripInvariantSourceSuffix(b).toLowerCase();
    if (!seenPlaybooks.has(key)) {
      seenPlaybooks.add(key);
      playbooks.push(`- **${b}**`);
    }
  }

  const commands = [];
  const seenCmds = new Set();
  for (const e of [...regEntries, ...exEntries]) {
    const cmd = e.repro_cmd || e.evidence_cmd;
    if (cmd && !seenCmds.has(cmd)) {
      seenCmds.add(cmd);
      commands.push(cmd);
    }
  }

  const lines = [
    '---',
    `name: project-${slug}`,
    `description: "${desc.replace(/"/g, "'")}"`,
    '---',
    '',
    `# Project ${domain} Guardrails & Playbooks`,
    '',
    `Graduated from the Self-Improving Harness Memory Flywheel on ${new Date().toISOString().slice(0, 10)}.`,
    '',
    '## Pitfalls & Anti-Patterns',
    '',
    ...(pitfalls.length ? pitfalls : ['- No domain regressions recorded yet.']),
    '',
    '## Verified Playbooks & Exemplars',
    '',
    ...(playbooks.length ? playbooks : ['- No domain exemplars recorded yet.']),
    '',
    '## Verification Commands',
    '',
    ...(commands.length
      ? ['```bash', ...commands, '```']
      : ['- Add reproducible test commands via `harness.mjs flywheel record --repro "<cmd>"`.']),
    '',
  ];

  return lines.join('\n');
}

function cmdFlywheelDigest(hp, flags) {
  let graduateDomain = null;
  if (flags.graduate !== undefined) {
    if (typeof flags.graduate !== 'string' || !flags.graduate.trim()) {
      throw new Error('Usage: harness.mjs flywheel digest [--json] [--graduate <domain>] [--edition <agents|claude|codex>]');
    }
    graduateDomain = flags.graduate.trim();
  }

  const regLines = readJsonlLines(hp.regressions);
  const exLines = readJsonlLines(hp.exemplars);
  let graduatedCount = 0;
  let scaffoldedSkill = null;
  let removedInvariantBullets = 0;

  if (graduateDomain) {
    const domLower = graduateDomain.toLowerCase();
    const matchedRegs = [];
    const matchedExs = [];
    const nowIso = new Date().toISOString();

    const edition = resolveGraduationEdition(hp.root, flags.edition);
    const slug = graduateDomain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general';
    const skillPath = path.join(hp.root, `.${edition}`, 'skills', `project-${slug}`, 'SKILL.md');
    const relSkillPath = toPosix(path.relative(hp.root, skillPath));

    for (const item of regLines) {
      if (item.entry && item.entry.graduated !== true && String(item.entry.domain || '').toLowerCase() === domLower) {
        matchedRegs.push(item.entry);
        item.entry = { ...item.entry, graduated: true, graduated_at: nowIso, graduated_skill: relSkillPath };
        item.raw = JSON.stringify(item.entry);
        graduatedCount++;
      }
    }
    for (const item of exLines) {
      if (item.entry && item.entry.graduated !== true && String(item.entry.domain || '').toLowerCase() === domLower) {
        matchedExs.push(item.entry);
        item.entry = { ...item.entry, graduated: true, graduated_at: nowIso, graduated_skill: relSkillPath };
        item.raw = JSON.stringify(item.entry);
        graduatedCount++;
      }
    }

    const extraBullets = { regressions: [], exemplars: [] };
    const ruleTargets = resolveLearnedInvariantsPaths(hp.root);
    for (const target of ruleTargets) {
      removedInvariantBullets += removeBulletsFromLearnedInvariants(target, (line, loc) => {
        const parsed = parseBulletDomainAndBody(line);
        if (!parsed || parsed.domain.toLowerCase() !== domLower) return false;
        if (loc.inExemplars) extraBullets.exemplars.push(parsed.body);
        else extraBullets.regressions.push(parsed.body);
        return true;
      });
    }

    ensureDirs([path.dirname(skillPath)]);
    const skillContent = buildGraduatedSkillMarkdown(graduateDomain, slug, matchedRegs, matchedExs, extraBullets);
    fs.writeFileSync(skillPath, skillContent, 'utf8');
    scaffoldedSkill = relSkillPath;

    if (matchedRegs.length > 0) writeJsonlLines(hp.regressions, regLines);
    if (matchedExs.length > 0) writeJsonlLines(hp.exemplars, exLines);
  }

  const graduatedSkillValidation = (graduateDomain && scaffoldedSkill)
    ? validateGraduatedSkillFile(path.join(hp.root, scaffoldedSkill), hp.root)
    : null;

  const allEntries = [
    ...regLines.map(i => i.entry).filter(Boolean),
    ...exLines.map(i => i.entry).filter(Boolean),
  ];
  const activeCount = allEntries.filter(e => e.graduated !== true).length;
  const { clusters, graduation_candidates } = buildActiveClusters(allEntries);
  const budget = measureInvariantBudget(hp);
  const curation_recommended =
    budget.promoted_count >= INVARIANT_PROMOTED_SOFT_LIMIT ||
    budget.exemplar_count > INVARIANT_EXEMPLAR_SOFT_LIMIT ||
    budget.bytes >= INVARIANT_SOFT_BYTES ||
    graduation_candidates.length > 0;

  const result = {
    ok: graduatedSkillValidation ? graduatedSkillValidation.ok : true,
    action: 'flywheel.digest',
    regression_path: toPosix(path.relative(hp.root, hp.regressions)),
    exemplar_path: toPosix(path.relative(hp.root, hp.exemplars)),
    budget,
    total_entries: allEntries.length,
    active_entries: activeCount,
    graduated_entries: allEntries.length - activeCount,
    domains: clusters,
    graduation_candidates,
    curation_recommended,
  };

  if (graduateDomain) {
    result.graduated_domain = graduateDomain;
    result.graduated_count = graduatedCount;
    result.scaffolded_skill = scaffoldedSkill;
    result.removed_invariant_bullets = removedInvariantBullets;
    result.surface_validation = graduatedSkillValidation;
  }

  console.log(JSON.stringify(result, null, 2));
  if (graduatedSkillValidation && !graduatedSkillValidation.ok) {
    process.exit(1);
  }
}

function tokenizeText(text) {
  const words = stripInvariantSourceSuffix(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 2 && !STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(textA, textB) {
  const setA = tokenizeText(textA);
  const setB = tokenizeText(textB);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function cmdFlywheelPrune(hp, flags) {
  const maxAgeDays = Number(flags['max-age-days'] ?? 30);
  const dryRun = Boolean(flags['dry-run']);
  if (!Number.isFinite(maxAgeDays) || maxAgeDays < 0) {
    throw new Error('Invalid --max-age-days. Expected a non-negative number.');
  }

  const nowMs = Date.now();
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
  let mergedDuplicates = 0;
  let prunedStale = 0;
  let prunedHarmful = 0;
  const prunedIds = [];
  const prunedNormalizedRules = new Set();
  const harmfulNormalizedRules = new Set();

  const processStore = storePath => {
    const items = readJsonlLines(storePath);
    if (items.length === 0) return;

    const kept = [];
    const activeEntries = [];

    // 1. Jaccard dedup pass (threshold >= 0.75 within same domain among non-graduated entries)
    for (const item of items) {
      if (!item.entry) {
        kept.push(item);
        continue;
      }
      const entry = item.entry;
      if (entry.graduated === true) {
        kept.push(item);
        continue;
      }

      const dupTarget = activeEntries.find(existing =>
        String(existing.domain || '').toLowerCase() === String(entry.domain || '').toLowerCase() &&
        jaccardSimilarity(existing.rule, entry.rule) >= JACCARD_DEDUP_THRESHOLD
      );

      if (dupTarget) {
        mergedDuplicates++;
        prunedIds.push({ id: entry.id, reason: 'duplicate', merged_into: dupTarget.id });
        prunedNormalizedRules.add(normalizeInvariantBullet(`- **[${entry.domain || 'general'}]**: ${entry.rule}`));
        dupTarget.hits = (Number(dupTarget.hits) || 1) + (Number(entry.hits) || 1);
        dupTarget.helpful = (Number(dupTarget.helpful) || 0) + (Number(entry.helpful) || 0);
        dupTarget.harmful = (Number(dupTarget.harmful) || 0) + (Number(entry.harmful) || 0);
        dupTarget.promoted = Boolean(dupTarget.promoted) || Boolean(entry.promoted);
        if (!dupTarget.repro_cmd && entry.repro_cmd) dupTarget.repro_cmd = entry.repro_cmd;
        if (!dupTarget.cue && entry.cue) dupTarget.cue = entry.cue;
        if (!dupTarget.trigger && entry.trigger) dupTarget.trigger = entry.trigger;
        const tDup = Date.parse(dupTarget.last_seen || dupTarget.timestamp || '') || 0;
        const tCur = Date.parse(entry.last_seen || entry.timestamp || '') || 0;
        if (tCur > tDup) dupTarget.last_seen = entry.last_seen || entry.timestamp;
        continue;
      }

      activeEntries.push(entry);
    }

    // 2. Stale 1-hit unpromoted & net-harmful expiry pass
    for (const entry of activeEntries) {
      const helpful = Number(entry.helpful) || 0;
      const harmful = Number(entry.harmful) || 0;
      const hits = Number(entry.hits) || 1;
      const tsMs = Date.parse(entry.last_seen || entry.timestamp || entry.recorded_at || '') || nowMs;
      const ageMs = nowMs - tsMs;
      const normBullet = normalizeInvariantBullet(`- **[${entry.domain || 'general'}]**: ${entry.rule}`);

      if (harmful > helpful + 1) {
        prunedHarmful++;
        prunedIds.push({ id: entry.id, reason: 'net_harmful', helpful, harmful });
        prunedNormalizedRules.add(normBullet);
        harmfulNormalizedRules.add(normBullet);
        continue;
      }
      if (!entry.promoted && hits <= 1 && ageMs > maxAgeMs) {
        prunedStale++;
        prunedIds.push({ id: entry.id, reason: 'stale_unpromoted', age_days: Math.floor(ageMs / 86400000) });
        prunedNormalizedRules.add(normBullet);
        continue;
      }
      kept.push({ raw: JSON.stringify(entry), entry });
    }

    if (!dryRun) {
      writeJsonlLines(storePath, kept);
    }
  };

  processStore(hp.regressions);
  processStore(hp.exemplars);

  let removedStagedBullets = 0;
  const prunedIdSet = new Set(prunedIds.map(p => p.id));
  if (!dryRun && (prunedIds.length > 0 || prunedNormalizedRules.size > 0)) {
    const ruleTargets = resolveLearnedInvariantsPaths(hp.root);
    for (const target of ruleTargets) {
      removedStagedBullets += removeBulletsFromLearnedInvariants(
        target,
        (line, loc) => {
          const idMatch = line.match(/\(ID:\s*([^)]+)\)/i);
          const norm = normalizeInvariantBullet(line);
          if (loc.inStaged) {
            return (idMatch && prunedIdSet.has(idMatch[1].trim())) || prunedNormalizedRules.has(norm);
          }
          // Only remove promoted/exemplar bullets if explicitly pruned as net_harmful
          return harmfulNormalizedRules.has(norm);
        },
        { includePromoted: true, includeExemplars: true, includeStaged: true }
      );
    }
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'flywheel.prune',
    dry_run: dryRun,
    max_age_days: maxAgeDays,
    merged_duplicates: mergedDuplicates,
    pruned_stale: prunedStale,
    pruned_harmful: prunedHarmful,
    removed_staged_bullets: removedStagedBullets,
    pruned_ids: prunedIds,
  }, null, 2));
}

function cmdFlywheelTest(hp, flags) {
  const filterDomain = typeof flags.domain === 'string' && flags.domain.trim() ? flags.domain.trim().toLowerCase() : null;
  const filterId = typeof flags.id === 'string' && flags.id.trim() ? flags.id.trim() : null;
  const timeoutSec = Math.max(1, Number(flags.timeout || 30));
  const timeoutMs = timeoutSec * 1000;
  const execCwd = hp.worktreeRoot || hp.root;

  const stores = [
    { kind: 'regression', path: hp.regressions, items: readJsonlLines(hp.regressions), dirty: false },
    { kind: 'exemplar', path: hp.exemplars, items: readJsonlLines(hp.exemplars), dirty: false },
  ];

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const results = [];
  const nowIso = new Date().toISOString();

  for (const store of stores) {
    for (const item of store.items) {
      const entry = item.entry;
      if (!entry || entry.graduated === true) continue;
      if (filterId && entry.id !== filterId) continue;
      if (filterDomain && String(entry.domain || '').toLowerCase() !== filterDomain) continue;

      const cmd = entry.repro_cmd || entry.evidence_cmd || null;
      if (!cmd) {
        skipped++;
        results.push({
          id: entry.id,
          kind: entry.kind || store.kind,
          domain: entry.domain || 'general',
          status: 'skipped',
          reason: 'No repro_cmd/evidence_cmd recorded',
        });
        continue;
      }

      const run = runShellCommand(cmd, execCwd, timeoutMs);
      store.dirty = true;

      if (run.passed) {
        passed++;
        entry.last_test_status = 'PASS';
        entry.last_verified = nowIso;
        entry.last_seen = nowIso;
        entry.helpful = (Number(entry.helpful) || 0) + 1;
        results.push({
          id: entry.id,
          kind: entry.kind || store.kind,
          domain: entry.domain || 'general',
          command: cmd,
          status: 'passed',
          exit_code: 0,
          duration_ms: run.duration_ms,
        });
      } else {
        failed++;
        entry.last_test_status = 'FAIL';
        results.push({
          id: entry.id,
          kind: entry.kind || store.kind,
          domain: entry.domain || 'general',
          command: cmd,
          status: 'failed',
          exit_code: run.exit_code,
          timed_out: run.timed_out,
          duration_ms: run.duration_ms,
          stderr_preview: run.stderr_preview,
        });
      }
      item.raw = JSON.stringify(entry);
    }
    if (store.dirty) {
      writeJsonlLines(store.path, store.items);
    }
  }

  console.log(JSON.stringify({
    ok: failed === 0,
    action: 'flywheel.test',
    passed,
    failed,
    skipped,
    results,
  }, null, 2));
  if (failed > 0) process.exit(1);
}

async function cmdEvalIngest(hp, flags) {
  if (!flags['from-json']) {
    throw new Error('Usage: harness.mjs eval ingest --from-json <file|-> [--task <id>]');
  }

  const data = await readJsonFromSource(String(flags['from-json']), hp.worktreeRoot || hp.root);
  const taskId = resolveTaskId(hp, flags.task || data.task_id) || 'unscoped';
  const scores = data.scores && typeof data.scores === 'object' ? data.scores : {};
  const numericScores = Object.values(scores).map(Number).filter(Number.isFinite);
  const average = Number.isFinite(Number(data.average))
    ? Number(data.average)
    : (numericScores.length ? Number((numericScores.reduce((a, b) => a + b, 0) / numericScores.length).toFixed(2)) : null);

  const stagedRegressions = [];
  const stagedExemplars = [];
  const coveredRegAxes = new Set();

  const lessons = Array.isArray(data.lessons) ? data.lessons : [];
  for (const lesson of lessons) {
    if (!lesson || typeof lesson !== 'object' || !lesson.rule) continue;
    const kind = String(lesson.kind || 'regression').toLowerCase() === 'exemplar' ? 'exemplar' : 'regression';
    const dom = String(lesson.domain || 'quality').trim() || 'quality';
    if (kind === 'regression') coveredRegAxes.add(dom.toLowerCase());
    const staged = recordFlywheelEntry(hp, {
      kind,
      taskId,
      source: 'evaluator',
      domain: dom,
      cause: lesson.cause || `Evaluator ${kind} (average=${average ?? 'n/a'})`,
      rule: String(lesson.rule),
      reproCmd: lesson.repro_cmd || lesson.evidence_cmd || null,
      cue: lesson.cue || `Reviewing ${dom} deliverable during ${taskId} evaluation`,
      trigger: lesson.trigger || null,
      score: average,
      promote: false,
      updateProgress: false,
      updateRules: false,
    });
    if (kind === 'exemplar') stagedExemplars.push(staged.record.id);
    else stagedRegressions.push(staged.record.id);
  }

  // Axes <= 2 auto-stage regression candidates
  for (const [axis, rawVal] of Object.entries(scores)) {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val > 2) continue;
    const axisKey = axis.toLowerCase();
    if (coveredRegAxes.has(axisKey)) continue;
    const staged = recordFlywheelEntry(hp, {
      kind: 'regression',
      taskId,
      source: 'evaluator',
      domain: axisKey,
      cue: `Evaluating ${axis} rubric axis on task ${taskId} before delivery`,
      cause: `Evaluator scored ${axis} at ${val}/5 on task ${taskId}`,
      rule: `Enforce ${axis} rubric requirements with concrete file and command evidence before delivering ${taskId} (prior score ${val}/5).`,
      score: val,
      promote: false,
      updateProgress: false,
      updateRules: false,
    });
    stagedRegressions.push(staged.record.id);
  }

  // Verified deliveries with average >= 4.5 auto-stage exemplar candidates
  if (average !== null && average >= 4.5 && stagedExemplars.length === 0) {
    const ruleText = typeof data.verdict === 'string' && data.verdict.trim()
      ? `Verified high-score delivery (${average}/5): ${data.verdict.trim()}`
      : `Replicate evidence-backed delivery structure from ${taskId} (average ${average}/5).`;
    const staged = recordFlywheelEntry(hp, {
      kind: 'exemplar',
      taskId,
      source: 'evaluator',
      domain: 'delivery',
      cue: `Preparing final verification report and delivery summary for ${taskId}`,
      cause: `Agent evaluator verified delivery with average score ${average}/5`,
      rule: ruleText,
      score: average,
      promote: false,
      updateProgress: false,
      updateRules: false,
    });
    stagedExemplars.push(staged.record.id);
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'eval.ingest',
    task_id: taskId,
    average,
    staged_regressions: stagedRegressions,
    staged_exemplars: stagedExemplars,
  }, null, 2));
}

function truncateUtf8Bytes(text, maxBytes) {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text;
  const suffix = '...';
  const budget = Math.max(0, maxBytes - Buffer.byteLength(suffix, 'utf8'));
  let out = '';
  for (const ch of text) {
    if (Buffer.byteLength(out + ch, 'utf8') > budget) break;
    out += ch;
  }
  return out.trimEnd() + suffix;
}

function collectGitStatusTokens(cwd) {
  const tokens = new Set();
  const untrackedFiles = [];
  if (!findGitRootFast(cwd)) return { tokens, untrackedFiles };
  try {
    const out = execFileSync('git', ['status', '--porcelain', '-uall'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    for (const rawLine of out.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (!line) continue;
      const isUntracked = line.startsWith('?? ');
      const filePart = line.slice(3).trim().split(' -> ').pop().replace(/^"|"$/g, '');
      const norm = toPosix(filePart);
      if (!norm || norm.startsWith('.harness/')) continue;
      if (isUntracked) untrackedFiles.push(norm);
      for (const tok of norm.toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok.length >= 2 && !STOPWORDS.has(tok)) tokens.add(tok);
      }
    }
  } catch {
    // Non-git workspace
  }

  // Sample up to 4 KB per untracked text file (16 KB total cap, skipping binary/null-byte files)
  const MAX_UNTRACKED_PER_FILE = 4096;
  const MAX_UNTRACKED_TOTAL = 16384;
  let untrackedBytesUsed = 0;
  for (const relPath of untrackedFiles.sort()) {
    if (untrackedBytesUsed >= MAX_UNTRACKED_TOTAL) break;
    const fullPath = path.join(cwd, relPath);
    try {
      if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) continue;
      const toRead = Math.min(MAX_UNTRACKED_PER_FILE, MAX_UNTRACKED_TOTAL - untrackedBytesUsed);
      const fd = fs.openSync(fullPath, 'r');
      let buf;
      try {
        const scratch = Buffer.allocUnsafe(toRead);
        const bytesRead = fs.readSync(fd, scratch, 0, toRead, 0);
        buf = scratch.subarray(0, bytesRead);
      } finally {
        fs.closeSync(fd);
      }
      if (buf.length === 0 || buf.includes(0)) continue;
      untrackedBytesUsed += buf.length;
      const text = buf.toString('utf8');
      for (const tok of text.toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok.length >= 3 && !STOPWORDS.has(tok)) tokens.add(tok);
      }
    } catch {
      // Skip unreadable untracked file
    }
  }

  // Also sample bounded git diff tokens (excluding .harness/ metadata) so cue matching catches changed symbols/APIs
  let diffSample = '';
  try {
    diffSample = execFileSync('git', ['diff', '-U0', 'HEAD', '--', '.', ':!.harness'], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 2 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).slice(0, 16384);
  } catch {
    try {
      const unstaged = execFileSync('git', ['diff', '-U0', '--', '.', ':!.harness'], {
        cwd,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).slice(0, 8192);
      const staged = execFileSync('git', ['diff', '--cached', '-U0', '--', '.', ':!.harness'], {
        cwd,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).slice(0, 8192);
      diffSample = `${unstaged}\n${staged}`;
    } catch {
      diffSample = '';
    }
  }
  if (diffSample) {
    for (const line of diffSample.split(/\r?\n/)) {
      if (!line || line.startsWith('+++') || line.startsWith('---')) continue;
      if (line[0] !== '+' && line[0] !== '-') continue;
      for (const tok of line.slice(1).toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok.length >= 3 && !STOPWORDS.has(tok)) tokens.add(tok);
      }
    }
  }
  return tokens;
}

function findMatchingGraduatedSkill(hp, contextTokens) {
  if (!contextTokens || contextTokens.size === 0) return null;
  for (const edition of ['agents', 'claude', 'codex']) {
    const skillsDir = path.join(hp.root, `.${edition}`, 'skills');
    if (!fs.existsSync(skillsDir)) continue;
    let entries;
    try {
      entries = fs.readdirSync(skillsDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dirent of entries) {
      if (!dirent.isDirectory() || !dirent.name.startsWith('project-')) continue;
      const skillFile = path.join(skillsDir, dirent.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      const slug = dirent.name.slice('project-'.length).toLowerCase();
      const slugTokens = slug.split(/[^a-z0-9]+/).filter(t => t.length >= 2 && !STOPWORDS.has(t));
      if (contextTokens.has(slug) || slugTokens.some(t => contextTokens.has(t))) {
        return toPosix(path.relative(hp.root, skillFile));
      }
    }
  }
  return null;
}

function readPromotedMarkdownEntries(hp) {
  const results = [];
  const primary = path.join(hp.root, '.agents', 'rules', 'learned-invariants.md');
  const candidates = [
    primary,
    path.join(hp.root, '.codex', 'rules', 'learned-invariants.md'),
    path.join(hp.root, '.claude', 'rules', 'learned-invariants.md'),
  ];
  const filePath = candidates.find(p => fs.existsSync(p));
  if (!filePath) return results;

  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const sections = locateInvariantSections(lines);
  const extract = (range, kind) => {
    if (!range) return;
    for (let i = range.start + 1; i < range.end; i++) {
      const parsed = parseBulletDomainAndBody(lines[i]);
      if (!parsed) continue;
      results.push({
        kind,
        domain: parsed.domain,
        rule: parsed.body,
        helpful: kind === 'exemplar' ? 1 : 0,
        harmful: 0,
        hits: 1,
        promoted: true,
        last_seen: '',
      });
    }
  };
  extract(sections.promotedRange, 'regression');
  extract(sections.exemplarRange, 'exemplar');
  return results;
}

function cmdMemoryBrief(hp, flags) {
  const hookHost = parseHookHost(flags.hook);
  const maxBytes = Math.max(100, Number(flags['max-bytes'] || 600));

  const emitEmpty = () => {
    if (hookHost === 'antigravity' || hookHost === 'claude') {
      console.log('{}');
    }
  };

  const parts = [];

  // 1. Unresolved PROGRESS.md failed hypotheses / active next step
  if (fs.existsSync(hp.progress)) {
    try {
      const raw = fs.readFileSync(hp.progress, 'utf8');
      const hypMatch = raw.match(/## Failed Hypotheses \(Do Not Repeat\)\r?\n([\s\S]*?)(?=\r?\n## |\s*$)/);
      if (hypMatch) {
        const hyps = hypMatch[1]
          .split(/\r?\n/)
          .map(l => l.trim())
          .filter(l => l.startsWith('- ') && l !== '- (none recorded)');
        if (hyps.length > 0) {
          parts.push(`Avoid: ${hyps[hyps.length - 1].replace(/^-\s*/, '')}`);
        }
      }
      const activeId = resolveTaskId(hp, flags.task);
      if (activeId) {
        const receiptFile = path.join(hp.receipts, `${activeId}.json`);
        let settled = false;
        if (fs.existsSync(receiptFile)) {
          try {
            const r = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
            settled = r.status === 'PASS' && r.skeptic_verdict === 'APPROVE';
          } catch {
            settled = false;
          }
        }
        if (!settled) {
          const nextMatch = raw.match(/## Next Atomic Step\r?\n([\s\S]*?)(?=\r?\n## |\s*$)/);
          if (nextMatch) {
            const nextLine = nextMatch[1]
              .split(/\r?\n/)
              .map(l => l.trim())
              .find(l => l.startsWith('- '));
            if (nextLine) {
              parts.push(`Active(${activeId}): ${nextLine.replace(/^-\s*/, '')}`);
            }
          }
        }
      }
    } catch {
      // ignore malformed PROGRESS.md
    }
  }

  // 2. Top 3 domain-matched invariants & positive exemplars
  const jsonlRegs = readJsonlLines(hp.regressions).map(i => i.entry).filter(e => e && e.graduated !== true);
  const jsonlExs = readJsonlLines(hp.exemplars).map(i => i.entry).filter(e => e && e.graduated !== true);
  const mdPromoted = readPromotedMarkdownEntries(hp);

  const combinedMap = new Map();
  for (const e of [...jsonlRegs, ...jsonlExs, ...mdPromoted]) {
    const key = `${e.kind || 'regression'}::${String(e.domain || 'general').toLowerCase()}::${stripInvariantSourceSuffix(e.rule).toLowerCase()}`;
    if (!combinedMap.has(key)) combinedMap.set(key, e);
  }
  // Exclude net-harmful entries (harmful > helpful) after merging so markdown cannot resurrect harmful JSONL entries
  const candidates = Array.from(combinedMap.values()).filter(
    e => Number(e.harmful || 0) <= Number(e.helpful || 0)
  );
  const gitTokens = collectGitStatusTokens(hp.worktreeRoot || hp.root);

  // Merge active contract allowed_paths tokens into context tokens
  const activeTaskId = resolveTaskId(hp, flags.task);
  if (activeTaskId) {
    try {
      const activeContract = loadContract(hp, activeTaskId);
      for (const glob of activeContract.allowed_paths || []) {
        for (const tok of toPosix(glob).toLowerCase().split(/[^a-z0-9]+/)) {
          if (tok.length >= 2 && !STOPWORDS.has(tok)) gitTokens.add(tok);
        }
      }
    } catch {
      // Ignore missing contract
    }
  }

  const scored = candidates.map(e => {
    const domLower = String(e.domain || 'general').toLowerCase();
    const cueTokens = tokenizeText(e.cue || '');
    const textTokens = tokenizeText(`${domLower} ${e.rule || ''} ${e.trigger || ''}`);
    let domainMatch = 0;
    let cueHits = 0;
    if (domLower.length >= 2 && !STOPWORDS.has(domLower) && gitTokens.has(domLower)) {
      domainMatch += 100;
    }
    for (const tok of gitTokens) {
      if (cueTokens.has(tok)) {
        domainMatch += 60;
        cueHits++;
      } else if (textTokens.has(tok)) {
        domainMatch += 20;
      }
    }
    const netAce = (Number(e.helpful) || 0) - (Number(e.harmful) || 0);
    const promotedBoost = e.promoted ? 15 : 0;
    const recencyMs = Date.parse(e.last_seen || e.timestamp || e.recorded_at || '') || 0;
    const score = domainMatch + netAce * 10 + promotedBoost + Math.min(Number(e.hits) || 1, 5) * 2;
    return { entry: e, score, domainMatch, recencyMs, cueHits };
  }).filter(item => item.domainMatch > 0);

  scored.sort((a, b) => b.score - a.score || b.cueHits - a.cueHits || b.recencyMs - a.recencyMs);
  const top3 = scored.slice(0, 3);
  const cueSlots = [];
  for (const item of top3) {
    const { entry, cueHits } = item;
    const label = entry.kind === 'exemplar' ? 'Exemplar' : 'Rule';
    const partIdx = parts.length;
    parts.push(`${label}[${entry.domain || 'general'}]: ${stripInvariantSourceSuffix(entry.rule)}`);
    if (typeof entry.cue === 'string' && entry.cue.trim()) {
      cueSlots.push({ partIdx, cue: entry.cue.trim(), cueHits });
    }
  }

  const matchedSkill = findMatchingGraduatedSkill(hp, gitTokens);
  if (matchedSkill) {
    parts.push(`Skill: ${matchedSkill}`);
  }

  // 3. Curation alert if budget or cluster thresholds hit
  const budget = measureInvariantBudget(hp);
  const { graduation_candidates } = buildActiveClusters([...jsonlRegs, ...jsonlExs]);
  if (
    budget.bytes >= INVARIANT_SOFT_BYTES ||
    budget.promoted_count >= INVARIANT_PROMOTED_SOFT_LIMIT ||
    budget.exemplar_count > INVARIANT_EXEMPLAR_SOFT_LIMIT ||
    graduation_candidates.length > 0
  ) {
    const alertReason = graduation_candidates.length > 0
      ? `domain cluster >=3 (${graduation_candidates[0].domain})`
      : `${budget.promoted_count} rules / ${budget.bytes}B`;
    parts.push(`Curation: ${alertReason} — run 'harness.mjs flywheel digest'`);
  }

  // Clean workspace with zero project entries -> ZERO noise!
  if (parts.length === 0) {
    emitEmpty();
    return;
  }

  // Enrich top entries with compact cue context when byte budget permits
  cueSlots.sort((a, b) => b.cueHits - a.cueHits || a.partIdx - b.partIdx);
  let currentBytes = Buffer.byteLength(`[Harness Memory] ${parts.join(' | ')}`, 'utf8');
  for (const slot of cueSlots) {
    const shortCue = truncateUtf8Bytes(slot.cue, 60);
    const suffix = ` (Cue: ${shortCue})`;
    const suffixBytes = Buffer.byteLength(suffix, 'utf8');
    if (currentBytes + suffixBytes <= maxBytes) {
      parts[slot.partIdx] += suffix;
      currentBytes += suffixBytes;
    }
  }

  const brief = truncateUtf8Bytes(`[Harness Memory] ${parts.join(' | ')}`, maxBytes);

  if (hookHost === 'antigravity') {
    console.log(JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: brief,
          },
        },
      ],
    }));
    return;
  }
  if (hookHost === 'claude') {
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: brief,
      },
    }));
    return;
  }
  console.log(brief);
}

function cmdTelemetry(hp, sub, flags) {
  if (sub === 'record') {
    const workflow = typeof flags.workflow === 'string' ? flags.workflow.trim() : '';
    const event = typeof flags.event === 'string' ? flags.event.trim() : '';
    const outcome = typeof flags.outcome === 'string' ? flags.outcome.trim().toLowerCase() : 'ok';

    if (!workflow || !event) {
      throw new Error('Usage: harness.mjs telemetry record --workflow <w> --event <e> [--strikes N] [--rework N] [--stalls N] [--scope-blocks N] [--outcome <ok|fail|blocked>]');
    }
    if (!['ok', 'fail', 'blocked'].includes(outcome)) {
      throw new Error(`Invalid --outcome "${outcome}". Expected ok, fail, or blocked.`);
    }

    ensureDirs([hp.evals]);
    const record = {
      timestamp: new Date().toISOString(),
      workflow,
      event,
      task_id: resolveTaskId(hp, flags.task) || 'unscoped',
      strikes: Number(flags.strikes || 0),
      rework: Number(flags.rework || 0),
      stalls: Number(flags.stalls || 0),
      scope_blocks: Number(flags['scope-blocks'] || 0),
      outcome,
      ...(typeof flags.note === 'string' && flags.note.trim() ? { note: flags.note.trim() } : {}),
    };

    fs.appendFileSync(hp.metrics, JSON.stringify(record) + '\n', 'utf8');
    console.log(JSON.stringify({
      ok: true,
      action: 'telemetry.record',
      metrics_path: toPosix(path.relative(hp.root, hp.metrics)),
      record,
    }, null, 2));
    return;
  }

  if (sub === 'summary' || !sub) {
    const filterWorkflow = typeof flags.workflow === 'string' && flags.workflow.trim() ? flags.workflow.trim() : null;
    const all = readJsonlLines(hp.metrics)
      .map(i => i.entry)
      .filter(Boolean)
      .filter(e => !filterWorkflow || e.workflow === filterWorkflow);

    const outcomes = { ok: 0, fail: 0, blocked: 0 };
    const totals = { strikes: 0, rework: 0, stalls: 0, scope_blocks: 0 };
    const byWorkflow = {};
    const byEvent = {};

    for (const e of all) {
      const out = String(e.outcome || 'ok').toLowerCase();
      if (out === 'fail') outcomes.fail++;
      else if (out === 'blocked') outcomes.blocked++;
      else if (out === 'ok') outcomes.ok++;
      else outcomes[out] = (outcomes[out] || 0) + 1;

      totals.strikes += Number(e.strikes) || 0;
      totals.rework += Number(e.rework) || 0;
      totals.stalls += Number(e.stalls) || 0;
      totals.scope_blocks += Number(e.scope_blocks) || 0;
      const wf = e.workflow || 'unknown';
      byWorkflow[wf] = (byWorkflow[wf] || 0) + 1;
      const ev = e.event || 'unknown';
      byEvent[ev] = (byEvent[ev] || 0) + 1;
    }

    const regEntries = readJsonlLines(hp.regressions).map(i => i.entry).filter(e => e && e.graduated !== true);
    const exEntries = readJsonlLines(hp.exemplars).map(i => i.entry).filter(e => e && e.graduated !== true);
    const unhealthyEntries = [...regEntries, ...exEntries].filter(
      e => Number(e.harmful || 0) > Number(e.helpful || 0)
    );
    const regDomainCounts = new Map();
    for (const r of regEntries) {
      const dom = String(r.domain || 'general').trim() || 'general';
      regDomainCounts.set(dom, (regDomainCounts.get(dom) || 0) + 1);
    }
    const recurringFailureDomains = Array.from(regDomainCounts.entries())
      .filter(([, count]) => count >= 2)
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));

    console.log(JSON.stringify({
      ok: true,
      action: 'telemetry.summary',
      metrics_path: toPosix(path.relative(hp.root, hp.metrics)),
      total_events: all.length,
      outcomes,
      totals,
      by_workflow: byWorkflow,
      by_event: byEvent,
      unhealthy_rules: {
        count: unhealthyEntries.length,
        ids: unhealthyEntries.map(e => e.id).filter(Boolean),
      },
      recurring_failure_domains: recurringFailureDomains,
      recent: all.slice(-5),
    }, null, 2));
    return;
  }

  throw new Error(`Unknown telemetry subcommand "${sub}". Expected record or summary.`);
}

function cmdCheckpoint(hp, flags) {
  const contract = loadContract(hp, flags.task);
  const step = flags.step || flags.summary;
  const failedHypothesis = flags['failed-hypothesis'];

  if (!step && !failedHypothesis) {
    throw new Error('Usage: harness.mjs checkpoint --task <id> --step <text> [--failed-hypothesis <text>]');
  }

  updateProgressFile(hp, contract, { step, failedHypothesis });
  console.log(JSON.stringify({
    ok: true,
    action: 'checkpoint',
    task_id: contract.task_id,
    progress_path: toPosix(path.relative(hp.root, hp.progress)),
  }, null, 2));
}

function cmdInstallGitHook(hp) {
  const gitHooksDir = path.join(hp.root, '.git', 'hooks');
  ensureDirs([gitHooksDir]);
  const hookFile = path.join(gitHooksDir, 'pre-commit');
  const relScript = toPosix(path.relative(hp.root, path.resolve(process.argv[1])));
  const harnessLines = [
    '# Self-Improving Agent Harness pre-commit gate',
    'HARNESS_ROOT=$(cd "$(dirname "$0")/../.." 2>/dev/null && pwd || pwd)',
    `node "$HARNESS_ROOT/${relScript}" pre-commit-check`,
  ];

  let chained = false;
  let alreadyInstalled = false;

  if (fs.existsSync(hookFile)) {
    const existing = fs.readFileSync(hookFile, 'utf8');
    if (existing.includes('pre-commit-check')) {
      alreadyInstalled = true;
    } else {
      chained = true;
      const firstLine = existing.split(/\r?\n/)[0] || '';
      const isNonShShebang = firstLine.startsWith('#!') && !/^#!\s*\/(?:usr\/bin\/env\s+)?(?:bin\/)?sh\b/.test(firstLine);
      let chainedScript;
      if (isNonShShebang) {
        const origFile = path.join(gitHooksDir, 'pre-commit.pre-harness');
        fs.writeFileSync(origFile, existing, { encoding: 'utf8', mode: 0o755 });
        chainedScript = [
          '#!/bin/sh',
          '# Chained by Self-Improving Agent Harness (harness.mjs install-git-hook)',
          '"$(dirname "$0")/pre-commit.pre-harness" "$@" || exit $?',
          ...harnessLines,
          '',
        ].join('\n');
      } else {
        const bodyWithoutShebang = existing.replace(/^#![^\r\n]*\r?\n/, '').trimEnd();
        chainedScript = [
          '#!/bin/sh',
          '# Chained by Self-Improving Agent Harness (harness.mjs install-git-hook)',
          '# --- BEGIN EXISTING PRE-COMMIT HOOK ---',
          '(',
          bodyWithoutShebang,
          ') || exit $?',
          '# --- END EXISTING PRE-COMMIT HOOK ---',
          ...harnessLines,
          '',
        ].join('\n');
      }
      fs.writeFileSync(hookFile, chainedScript, { encoding: 'utf8', mode: 0o755 });
    }
  } else {
    const hookScript = [
      '#!/bin/sh',
      '# Installed by Self-Improving Agent Harness (harness.mjs install-git-hook)',
      ...harnessLines,
      '',
    ].join('\n');
    fs.writeFileSync(hookFile, hookScript, { encoding: 'utf8', mode: 0o755 });
  }

  console.log(JSON.stringify({
    ok: true,
    action: 'install-git-hook',
    hook_path: toPosix(path.relative(hp.root, hookFile)),
    chained,
    already_installed: alreadyInstalled,
  }, null, 2));
}

function cmdPreCommitCheck(hp, flags) {
  const taskId = resolveTaskId(hp, flags.task);
  if (!taskId) {
    console.log(JSON.stringify({ ok: true, action: 'pre-commit-check', skipped: true, reason: 'No active harness task' }));
    return;
  }
  const receiptFile = path.join(hp.receipts, `${taskId}.json`);
  if (!fs.existsSync(receiptFile)) {
    console.error(`[HARNESS PRE-COMMIT BLOCK] Missing receipt .harness/receipts/${taskId}.json for active task "${taskId}".`);
    process.exit(1);
  }
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  if (receipt.status !== 'PASS') {
    console.error(`[HARNESS PRE-COMMIT BLOCK] Receipt status for task "${taskId}" is "${receipt.status}" (must be PASS).`);
    process.exit(1);
  }
  if (receipt.skeptic_verdict !== 'APPROVE') {
    console.error(`[HARNESS PRE-COMMIT BLOCK] Skeptic verdict for task "${taskId}" is "${receipt.skeptic_verdict}" (must be APPROVE).`);
    process.exit(1);
  }
  const contract = loadContract(hp, taskId);
  const execCwd = getExecutionCwd(hp, contract);
  const { rawDiff, filesHash } = collectGitDiffAndFiles(execCwd);
  const currentHash = sha256(rawDiff);
  const diffMatches = currentHash === receipt.diff_sha256;
  const filesMatch = Boolean(receipt.files_sha256 && filesHash === receipt.files_sha256);
  if (!diffMatches && !filesMatch) {
    console.error(`[HARNESS PRE-COMMIT BLOCK] Working tree diff_sha256 (${currentHash.slice(0, 12)}) does not match verified receipt (${receipt.diff_sha256.slice(0, 12)}). Re-run verify and skeptic.`);
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, action: 'pre-commit-check', task_id: taskId, diff_sha256: currentHash, files_sha256: filesHash }, null, 2));
}

function stripProvenanceHeaders(content) {
  let out = String(content || '').replace(/\r\n/g, '\n');
  out = out.replace(/<!--\s*(?:provenance|candidate|label|branch|variant)[^>]*-->\s*\n?/gi, '');
  const lines = out.split('\n');
  const filtered = [];
  let inHeaderRegion = true;
  for (const line of lines) {
    if (inHeaderRegion) {
      if (
        /^\s*(?:branch|label|candidate|author|source(?:-branch)?|worktree|variant|model|provenance)\s*:\s*.*$/i.test(line) ||
        /^#\s*(?:candidate|variant|branch|label)\b.*$/i.test(line)
      ) {
        continue;
      }
      if (line.trim() !== '') {
        inHeaderRegion = false;
      }
    }
    filtered.push(line);
  }
  return filtered.join('\n').replace(/^\n+/, '');
}

function lineSet(text) {
  const set = new Set();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed) set.add(trimmed);
  }
  return set;
}

function computeLineJaccard(textA, textB) {
  const setA = lineSet(textA);
  const setB = lineSet(textB);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const line of setA) {
    if (setB.has(line)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function computeCandidateDiversity(slotEntries) {
  const n = slotEntries.length;
  const parent = Array.from({ length: n }, (_, idx) => idx);
  const find = x => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const pairs = [];
  let sum = 0;
  let maxJaccard = 0;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const jac = computeLineJaccard(slotEntries[i].sanitizedContent, slotEntries[j].sanitizedContent);
      const rounded = Number(jac.toFixed(4));
      pairs.push({
        pair: [slotEntries[i].slot, slotEntries[j].slot],
        line_jaccard: rounded,
      });
      sum += jac;
      if (jac > maxJaccard) maxJaccard = jac;
      if (jac > 0.95 || slotEntries[i].contentHash === slotEntries[j].contentHash) {
        unite(i, j);
      }
    }
  }

  const distinctRoots = new Set();
  for (let i = 0; i < n; i++) distinctRoots.add(find(i));

  const mean = pairs.length > 0 ? Number((sum / pairs.length).toFixed(4)) : 0;
  const maxRounded = Number(maxJaccard.toFixed(4));
  return {
    mean_line_jaccard: mean,
    max_line_jaccard: maxRounded,
    n_distinct: distinctRoots.size,
    collapse_warning: maxJaccard > 0.95,
    pairs,
  };
}

function seededShuffle(items, seedStr) {
  const arr = [...items];
  let counter = 0;
  for (let i = arr.length - 1; i > 0; i--) {
    const digest = sha256(`${seedStr}:${counter++}`);
    const randUint = parseInt(digest.slice(0, 8), 16);
    const j = randUint % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function slotNameForIndex(idx) {
  if (idx < 26) return String.fromCharCode(65 + idx);
  return `S${idx + 1}`;
}

function cmdAb(hp, sub, flags) {
  if (sub === 'prepare') {
    const taskId = typeof flags.task === 'string' && flags.task.trim()
      ? flags.task.trim()
      : resolveTaskId(hp, null);
    if (!taskId) {
      throw new Error('Usage: harness.mjs ab prepare --task <id> --candidates "<label=path,...>" [--include-base] [--base <path>] [--seed <str>]');
    }
    const rawCandidates = splitCsv(flags.candidates);
    if (rawCandidates.length === 0) {
      throw new Error('--candidates "<label=path,...>" is required for `ab prepare`.');
    }

    const resolveInputFile = rawPath => {
      if (path.isAbsolute(rawPath)) return rawPath;
      const fromCwd = path.resolve(process.cwd(), rawPath);
      if (fs.existsSync(fromCwd)) return fromCwd;
      return path.resolve(hp.worktreeRoot || hp.root, rawPath);
    };

    const parsedCandidates = [];
    const seenLabels = new Set();
    for (const item of rawCandidates) {
      const eq = item.indexOf('=');
      if (eq <= 0 || eq === item.length - 1) {
        throw new Error(`Invalid candidate specification "${item}". Expected "<label>=<path>".`);
      }
      const label = item.slice(0, eq).trim();
      const rawPath = item.slice(eq + 1).trim();
      if (seenLabels.has(label.toLowerCase())) {
        throw new Error(`Duplicate candidate label "${label}".`);
      }
      seenLabels.add(label.toLowerCase());
      const resolvedPath = resolveInputFile(rawPath);
      if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
        throw new Error(`Candidate file not found for "${label}": ${rawPath}`);
      }
      const rawContent = fs.readFileSync(resolvedPath, 'utf8');
      const isBase = label.toLowerCase() === 'base' || label.toLowerCase() === 'baseline';
      parsedCandidates.push({
        label,
        is_base: isBase,
        source_path: toPosix(path.relative(hp.root, resolvedPath)),
        rawContent,
      });
    }

    const baseFlag = typeof flags.base === 'string' && flags.base.trim() ? flags.base.trim() : null;
    const includeBase = Boolean(flags['include-base']) || Boolean(baseFlag);
    if (includeBase && !parsedCandidates.some(c => c.is_base)) {
      if (baseFlag) {
        const resolvedBase = resolveInputFile(baseFlag);
        if (!fs.existsSync(resolvedBase) || !fs.statSync(resolvedBase).isFile()) {
          throw new Error(`Base file not found: ${baseFlag}`);
        }
        parsedCandidates.push({
          label: 'base',
          is_base: true,
          source_path: toPosix(path.relative(hp.root, resolvedBase)),
          rawContent: fs.readFileSync(resolvedBase, 'utf8'),
        });
      } else {
        parsedCandidates.push({
          label: 'base',
          is_base: true,
          source_path: null,
          rawContent: '# Unmodified Baseline\n\nKeep current repository baseline without applying candidate changes.\n',
        });
      }
    }

    if (parsedCandidates.length < 2) {
      throw new Error('`ab prepare` requires at least 2 candidates (or 1 candidate + --include-base).');
    }

    const seed = typeof flags.seed === 'string' && flags.seed.trim() ? flags.seed.trim() : taskId;
    const shuffled = seededShuffle(parsedCandidates, seed);

    const abTaskDir = path.join(hp.ab, taskId);
    const candidatesDir = path.join(abTaskDir, 'selector', 'candidates');
    if (fs.existsSync(candidatesDir)) {
      fs.rmSync(candidatesDir, { recursive: true, force: true });
    }
    ensureDirs([candidatesDir]);

    const slotEntries = shuffled.map((entry, idx) => {
      const slot = slotNameForIndex(idx);
      const sanitizedContent = stripProvenanceHeaders(entry.rawContent);
      const contentHash = sha256(sanitizedContent);
      const outPath = path.join(candidatesDir, `${slot}.md`);
      fs.writeFileSync(outPath, sanitizedContent.endsWith('\n') ? sanitizedContent : `${sanitizedContent}\n`, 'utf8');
      return {
        slot,
        label: entry.label,
        is_base: entry.is_base,
        source_path: entry.source_path,
        selector_file: toPosix(path.relative(hp.root, outPath)),
        contentHash,
        sanitizedContent,
      };
    });

    const diversity = computeCandidateDiversity(slotEntries);
    const slotsMap = {};
    for (const s of slotEntries) {
      slotsMap[s.slot] = {
        label: s.label,
        is_base: s.is_base,
        source_path: s.source_path,
        selector_file: s.selector_file,
        sha256: s.contentHash,
      };
    }

    const idMapPath = path.join(abTaskDir, 'id-map.json');
    const idMap = {
      schema_version: 1,
      task_id: taskId,
      seed,
      created_at: new Date().toISOString(),
      diversity,
      slots: slotsMap,
    };
    writeFileAtomic(idMapPath, JSON.stringify(idMap, null, 2) + '\n');

    console.log(JSON.stringify({
      ok: true,
      action: 'ab.prepare',
      task_id: taskId,
      seed,
      selector_dir: toPosix(path.relative(hp.root, path.join(abTaskDir, 'selector'))),
      candidates_dir: toPosix(path.relative(hp.root, candidatesDir)),
      id_map_path: toPosix(path.relative(hp.root, idMapPath)),
      slots: slotEntries.map(s => s.slot),
      diversity,
    }, null, 2));
    return;
  }

  if (sub === 'resolve') {
    const taskId = typeof flags.task === 'string' && flags.task.trim()
      ? flags.task.trim()
      : resolveTaskId(hp, null);
    const choice = typeof flags.choice === 'string' ? flags.choice.trim().toUpperCase() : '';
    const why = typeof flags.why === 'string' ? flags.why.trim() : '';

    if (!taskId || !choice || !why) {
      throw new Error('Usage: harness.mjs ab resolve --task <id> --choice <A|B|...> --why "<text>"');
    }

    const abTaskDir = path.join(hp.ab, taskId);
    const idMapPath = path.join(abTaskDir, 'id-map.json');
    if (!fs.existsSync(idMapPath)) {
      throw new Error(`A/B id-map not found for task "${taskId}" (${toPosix(path.relative(hp.root, idMapPath))}). Run 'ab prepare' first.`);
    }

    const idMap = JSON.parse(fs.readFileSync(idMapPath, 'utf8'));
    const chosen = idMap.slots?.[choice];
    if (!chosen) {
      const available = Object.keys(idMap.slots || {}).join(', ');
      throw new Error(`Invalid --choice "${choice}" for task "${taskId}". Available slots: [${available}].`);
    }

    const others = Object.entries(idMap.slots || {})
      .filter(([slot]) => slot !== choice)
      .map(([slot, meta]) => ({
        slot,
        label: meta.label,
        is_base: Boolean(meta.is_base),
        source_path: meta.source_path,
      }));

    const selection = {
      schema_version: 1,
      task_id: taskId,
      resolved_at: new Date().toISOString(),
      chosen_slot: choice,
      chosen_label: chosen.label,
      chosen_is_base: Boolean(chosen.is_base),
      chosen_source_path: chosen.source_path,
      diversity: idMap.diversity || null,
      why,
      contrastive_paths: {
        chosen: chosen.source_path,
        others,
      },
    };

    const selectionPath = path.join(abTaskDir, 'selection.json');
    writeFileAtomic(selectionPath, JSON.stringify(selection, null, 2) + '\n');

    console.log(JSON.stringify({
      ok: true,
      action: 'ab.resolve',
      selection_path: toPosix(path.relative(hp.root, selectionPath)),
      ...selection,
    }, null, 2));
    return;
  }

  throw new Error(`Unknown ab subcommand "${sub}". Expected prepare or resolve.`);
}

function validateGraduatedSkillFile(skillPath, root) {
  const relPath = toPosix(path.relative(root, skillPath));
  const errors = [];
  if (!fs.existsSync(skillPath)) {
    return { ok: false, path: relPath, errors: [`Skill file not found: ${relPath}`] };
  }
  const raw = fs.readFileSync(skillPath, 'utf8');
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    return { ok: false, path: relPath, errors: [`Missing YAML frontmatter in ${relPath}`] };
  }
  const fm = fmMatch[1];
  const expectedDirName = path.basename(path.dirname(skillPath));

  const nameMatch = fm.match(/^name:\s*["']?([^\r\n"']+?)["']?\s*$/m);
  const name = nameMatch ? nameMatch[1].trim() : '';
  if (!name) {
    errors.push(`${relPath}: missing frontmatter 'name' field`);
  } else if (name !== expectedDirName) {
    errors.push(`${relPath}: frontmatter name "${name}" does not match directory "${expectedDirName}"`);
  }

  let desc = '';
  const descQuoted = fm.match(/^description:\s*"([^"]*)"\s*$/m) || fm.match(/^description:\s*'([^']*)'\s*$/m);
  if (descQuoted) {
    desc = descQuoted[1].trim();
  } else {
    const descPlain = fm.match(/^description:\s*([^\r\n]+)$/m);
    if (descPlain) desc = descPlain[1].trim();
  }

  if (!desc) {
    errors.push(`${relPath}: missing frontmatter 'description' field`);
  } else {
    if (desc.length < 80 || desc.length > 300) {
      errors.push(`${relPath}: description length ${desc.length} out of bounds (expected 80..300 chars)`);
    }
    if (!/\b(?:use when|when |trigger|apply when|editing|reviewing|testing)\b/i.test(desc)) {
      errors.push(`${relPath}: description lacks explicit trigger wording (e.g. "Use when ...")`);
    }
  }

  return {
    ok: errors.length === 0,
    path: relPath,
    name,
    description_length: desc.length,
    errors,
  };
}

function cmdProbe(hp, flags) {
  const taskId = typeof flags.task === 'string' && flags.task.trim()
    ? flags.task.trim()
    : resolveTaskId(hp, null);
  if (!taskId) {
    throw new Error('Usage: harness.mjs probe --task <id> [--candidates 2] [--model gemini-helium-high] [--seed <str>] [--status] [--cleanup]');
  }

  const abTaskDir = path.join(hp.ab, taskId);
  const manifestPath = path.join(abTaskDir, 'probe-manifest.json');

  if (flags.status) {
    if (!fs.existsSync(manifestPath)) {
      console.log(JSON.stringify({ ok: true, action: 'probe.status', task_id: taskId, manifest: null, exists: false }, null, 2));
      return;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const live = (manifest.candidates || []).map(c => ({
      ...c,
      worktree_exists: fs.existsSync(path.join(hp.root, c.worktree_path)),
    }));
    console.log(JSON.stringify({ ok: true, action: 'probe.status', task_id: taskId, status: manifest.status, model: manifest.model, candidates: live }, null, 2));
    return;
  }

  if (flags.cleanup) {
    const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
    const removed = [];
    const list = manifest?.candidates || [];
    for (const c of list) {
      const wtPath = path.join(hp.root, c.worktree_path);
      if (fs.existsSync(wtPath)) {
        try {
          execFileSync('git', ['worktree', 'remove', '--force', wtPath], { cwd: hp.root, stdio: 'pipe' });
          removed.push(c.worktree_path);
        } catch {
          // Leave warning in manifest if still locked
        }
      }
      if (c.branch) {
        try {
          execFileSync('git', ['branch', '-D', c.branch], { cwd: hp.root, stdio: 'pipe' });
        } catch {
          // Branch may already be removed
        }
      }
      removeWorktreeTaskPointer(hp, wtPath);
    }
    if (manifest) {
      manifest.status = 'CLEANED';
      manifest.cleaned_at = new Date().toISOString();
      writeFileAtomic(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    }
    console.log(JSON.stringify({ ok: true, action: 'probe.cleanup', task_id: taskId, removed_worktrees: removed }, null, 2));
    return;
  }

  const contract = loadContract(hp, taskId);
  const count = Math.max(2, Math.min(4, Number(flags.candidates || 2)));
  const model = typeof flags.model === 'string' && flags.model.trim() ? flags.model.trim() : 'gemini-helium-high';
  const seed = typeof flags.seed === 'string' && flags.seed.trim() ? flags.seed.trim() : `${taskId}-probe`;
  const probeInputsDir = path.join(abTaskDir, 'probe-inputs');
  const candidatesDir = path.join(abTaskDir, 'selector', 'candidates');
  ensureDirs([hp.worktrees, hp.worktreeTasks, probeInputsDir, candidatesDir]);

  const spawned = [];
  for (let i = 1; i <= count; i++) {
    const label = `probe-${i}`;
    const wtTaskId = `${taskId}-${label}`;
    const wtPath = path.join(hp.worktrees, wtTaskId);
    const branchName = `agent/${wtTaskId}`;
    let reused = false;
    if (fs.existsSync(wtPath)) {
      reused = true;
    } else {
      execFileSync('git', ['worktree', 'add', '-b', branchName, wtPath, 'HEAD'], { cwd: hp.root, stdio: 'pipe' });
      const wtHarnessContracts = path.join(wtPath, HARNESS_DIR, 'contracts');
      ensureDirs([wtHarnessContracts]);
      fs.copyFileSync(path.join(hp.contracts, `${taskId}.json`), path.join(wtHarnessContracts, `${taskId}.json`));
    }
    writeActiveTaskPointer(hp, taskId, wtPath);

    const briefPath = path.join(probeInputsDir, `${label}.md`);
    const briefText = [
      `# Contrastive Probe Candidate (${label})`,
      `Task: ${taskId}`,
      `Allowed paths: ${contract.allowed_paths.join(', ')}`,
      `Acceptance commands: ${contract.acceptance_commands.join(' | ')}`,
      `Model: ${model}`,
      '',
      'Replace this stub with the candidate hypothesis, patch summary, and raw verify output.',
      '',
    ].join('\n');
    if (!fs.existsSync(briefPath)) fs.writeFileSync(briefPath, briefText, 'utf8');

    spawned.push({
      label,
      branch: branchName,
      worktree_path: toPosix(path.relative(hp.root, wtPath)),
      input_path: toPosix(path.relative(hp.root, briefPath)),
      rawContent: fs.readFileSync(briefPath, 'utf8'),
      reused,
    });
  }

  const shuffled = seededShuffle(spawned, seed);
  if (fs.existsSync(candidatesDir)) fs.rmSync(candidatesDir, { recursive: true, force: true });
  ensureDirs([candidatesDir]);
  const slotEntries = shuffled.map((entry, idx) => {
    const slot = slotNameForIndex(idx);
    const sanitizedContent = stripProvenanceHeaders(entry.rawContent);
    const outPath = path.join(candidatesDir, `${slot}.md`);
    fs.writeFileSync(outPath, sanitizedContent.endsWith('\n') ? sanitizedContent : `${sanitizedContent}\n`, 'utf8');
    return {
      slot,
      label: entry.label,
      is_base: false,
      source_path: entry.input_path,
      selector_file: toPosix(path.relative(hp.root, outPath)),
      contentHash: sha256(sanitizedContent),
      sanitizedContent,
    };
  });
  const diversity = computeCandidateDiversity(slotEntries);
  const slotsMap = {};
  for (const s of slotEntries) {
    slotsMap[s.slot] = {
      label: s.label,
      is_base: false,
      source_path: s.source_path,
      selector_file: s.selector_file,
      sha256: s.contentHash,
    };
  }
  const idMapPath = path.join(abTaskDir, 'id-map.json');
  writeFileAtomic(idMapPath, JSON.stringify({
    schema_version: 1,
    task_id: taskId,
    seed,
    created_at: new Date().toISOString(),
    diversity,
    slots: slotsMap,
  }, null, 2) + '\n');

  const manifest = {
    schema_version: 1,
    task_id: taskId,
    model,
    seed,
    status: 'READY',
    created_at: new Date().toISOString(),
    id_map_path: toPosix(path.relative(hp.root, idMapPath)),
    selector_dir: toPosix(path.relative(hp.root, path.join(abTaskDir, 'selector'))),
    candidates: spawned.map(({ label, branch, worktree_path, input_path, reused }) => ({ label, branch, worktree_path, input_path, reused })),
    slots: slotEntries.map(s => s.slot),
    diversity,
  };
  writeFileAtomic(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, action: 'probe.prepare', manifest_path: toPosix(path.relative(hp.root, manifestPath)), ...manifest }, null, 2));
}

function checkNodeSyntaxAsync(filePath, timeoutMs = 5000) {
  return new Promise(resolve => {
    let stderr = '';
    let stdout = '';
    let settled = false;
    const child = spawn(process.execPath, ['--check', filePath], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      if (!settled) {
        settled = true;
        resolve({ status: 124, stdout, stderr: 'syntax check timed out' });
      }
    }, timeoutMs);
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', chunk => { stdout += chunk; });
    child.stderr?.on('data', chunk => { stderr += chunk; });
    child.on('error', err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: 1, stdout, stderr: err?.message || String(err) });
    });
    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: typeof code === 'number' ? code : 1, stdout, stderr });
    });
  });
}

async function cmdSurfaceCheck(hp, flags) {
  const edition = resolveGraduationEdition(hp.root, flags.edition);
  const errors = [];
  const warnings = [];
  const checks = {};

  // (a) Policy file check (<= 8,192 B, non-empty)
  let policyPath;
  if (edition === 'claude') {
    policyPath = path.join(hp.root, 'CLAUDE.md');
  } else if (edition === 'codex') {
    const codexPolicy = path.join(hp.root, '.codex', 'AGENTS.md');
    policyPath = fs.existsSync(codexPolicy) ? codexPolicy : path.join(hp.root, 'AGENTS.md');
  } else {
    policyPath = path.join(hp.root, 'AGENTS.md');
  }

  if (!fs.existsSync(policyPath)) {
    errors.push(`Policy file missing: ${toPosix(path.relative(hp.root, policyPath))}`);
    checks.policy = { ok: false, path: toPosix(path.relative(hp.root, policyPath)), bytes: 0 };
  } else {
    let rawPolicy = fs.readFileSync(policyPath, 'utf8');
    if (edition === 'agents' && isSkillsSourceRepo(hp.root)) {
      const markerIdx = rawPolicy.indexOf('<!-- source-repository-only -->');
      if (markerIdx !== -1) rawPolicy = rawPolicy.slice(0, markerIdx);
      rawPolicy = rawPolicy.replace(/<!-- mode-designer-start -->[\s\S]*?<!-- mode-designer-end -->/g, '');
    }
    const bytes = Buffer.byteLength(rawPolicy, 'utf8');
    const policyOk = bytes > 0 && bytes <= POLICY_MAX_BYTES;
    if (bytes === 0) {
      errors.push(`Policy file is empty: ${toPosix(path.relative(hp.root, policyPath))}`);
    } else if (bytes > POLICY_MAX_BYTES) {
      errors.push(`Policy file ${toPosix(path.relative(hp.root, policyPath))} is ${bytes} B (exceeds ${POLICY_MAX_BYTES} B limit)`);
    }
    checks.policy = { ok: policyOk, path: toPosix(path.relative(hp.root, policyPath)), bytes, max_bytes: POLICY_MAX_BYTES };
  }

  // (b) learned-invariants.md check (exists, <= 24,000 B, intact markers)
  const invPath = path.join(hp.root, `.${edition}`, 'rules', 'learned-invariants.md');
  if (!fs.existsSync(invPath)) {
    errors.push(`Learned invariants file missing: ${toPosix(path.relative(hp.root, invPath))}`);
    checks.learned_invariants = { ok: false, path: toPosix(path.relative(hp.root, invPath)) };
  } else {
    const rawInv = fs.readFileSync(invPath, 'utf8');
    const bytes = Buffer.byteLength(rawInv, 'utf8');
    const lines = rawInv.split(/\r?\n/);
    const sections = locateInvariantSections(lines);
    const missingMarkers = [];
    if (!sections.promotedMarker) missingMarkers.push(`${PROMOTED_START_MARKER}/${PROMOTED_END_MARKER}`);
    if (!sections.exemplarMarker) missingMarkers.push(`${EXEMPLAR_START_MARKER}/${EXEMPLAR_END_MARKER}`);
    if (!sections.stagedMarker) missingMarkers.push(`${STAGED_START_MARKER}/${STAGED_END_MARKER}`);
    if (bytes > INVARIANT_MAX_BYTES) {
      errors.push(`Learned invariants ${toPosix(path.relative(hp.root, invPath))} is ${bytes} B (exceeds ${INVARIANT_MAX_BYTES} B limit)`);
    }
    if (missingMarkers.length > 0) {
      errors.push(`Learned invariants ${toPosix(path.relative(hp.root, invPath))} missing marker pair(s): ${missingMarkers.join(', ')}`);
    }
    checks.learned_invariants = {
      ok: bytes <= INVARIANT_MAX_BYTES && missingMarkers.length === 0,
      path: toPosix(path.relative(hp.root, invPath)),
      bytes,
      max_bytes: INVARIANT_MAX_BYTES,
      missing_markers: missingMarkers,
    };
  }

  // (c) Active hooks.json validation
  const validEventsByEdition = {
    agents: new Set(['SessionStart', 'PreToolUse', 'PostToolUse', 'Stop', 'UserPromptSubmit', 'Notification', 'SubagentStop', 'PreCompact']),
    claude: new Set(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop', 'PreCompact', 'SessionEnd']),
    codex: new Set(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop']),
  };
  const validEvents = validEventsByEdition[edition];

  let hooksFile = path.join(hp.root, `.${edition}`, 'hooks.json');
  if (!fs.existsSync(hooksFile) && edition === 'claude') {
    const settingsFile = path.join(hp.root, '.claude', 'settings.json');
    if (fs.existsSync(settingsFile)) hooksFile = settingsFile;
  }

  if (!fs.existsSync(hooksFile)) {
    warnings.push(`No active hooks.json found at ${toPosix(path.relative(hp.root, hooksFile))}`);
    checks.hooks = { ok: true, skipped: true, path: toPosix(path.relative(hp.root, hooksFile)) };
  } else {
    const relHooks = toPosix(path.relative(hp.root, hooksFile));
    let parsedHooks = null;
    try {
      parsedHooks = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
    } catch (err) {
      errors.push(`${relHooks}: invalid JSON (${err.message})`);
    }
    const hooksErrorsBefore = errors.length;
    const checkedScripts = new Set();
    const pendingSyntaxChecks = [];

    if (parsedHooks && typeof parsedHooks === 'object') {
      const eventMaps = [];
      if (parsedHooks.hooks && typeof parsedHooks.hooks === 'object' && !Array.isArray(parsedHooks.hooks)) {
        eventMaps.push(parsedHooks.hooks);
      } else if (edition === 'agents') {
        const topKeys = Object.keys(parsedHooks).filter(k => k !== 'description' && k !== '$schema');
        const looksDirect = topKeys.some(k => validEvents.has(k));
        if (looksDirect) {
          eventMaps.push(parsedHooks);
        } else {
          for (const k of topKeys) {
            if (parsedHooks[k] && typeof parsedHooks[k] === 'object' && !Array.isArray(parsedHooks[k])) {
              eventMaps.push(parsedHooks[k]);
            }
          }
        }
      } else {
        eventMaps.push(parsedHooks);
      }

      const inspectHookObj = (hookObj, eventName) => {
        if (!hookObj || typeof hookObj !== 'object') return;
        const cmd = typeof hookObj.command === 'string' ? hookObj.command : '';
        const cmdWin = typeof hookObj.commandWindows === 'string' ? hookObj.commandWindows : '';
        if (cmd && /\[\s*!?\s*-[fde]\s+/.test(cmd) && !cmdWin) {
          errors.push(`${relHooks} (${eventName}): raw POSIX shell test "[ ! -f ... ]" lacks Windows support (use node or add commandWindows)`);
        }

        for (const cmdStr of [cmd, cmdWin].filter(Boolean)) {
          const scriptMatches = cmdStr.matchAll(/["']?((?:\$\{?[A-Z0-9_]+\}?[\\/])?[A-Za-z0-9_./\\-]+\.(?:mjs|cjs|js))["']?/gi);
          for (const m of scriptMatches) {
            let candidate = m[1].replace(/^\$\{?[A-Z0-9_]+\}?[\\/]/, '').replace(/^\.[\\/]/, '');
            if (!candidate || /^https?:\/\//i.test(candidate)) continue;
            const resolvedDirect = path.resolve(hp.root, candidate);
            const resolvedEdition = path.resolve(hp.root, `.${edition}`, candidate);
            let resolved = null;
            if (edition === 'agents') {
              if (/^\.?agents[\\/]/i.test(candidate)) {
                errors.push(`${relHooks} (${eventName}): AGY hooks run with cwd=.agents/; strip leading ".agents/" from "${candidate}"`);
                continue;
              }
              resolved = fs.existsSync(resolvedEdition) ? resolvedEdition : null;
            } else {
              resolved = fs.existsSync(resolvedDirect)
                ? resolvedDirect
                : (fs.existsSync(resolvedEdition) ? resolvedEdition : null);
            }
            if (!resolved) {
              errors.push(`${relHooks} (${eventName}): referenced script not found on disk: ${candidate}`);
              continue;
            }
            if (!checkedScripts.has(resolved)) {
              checkedScripts.add(resolved);
              pendingSyntaxChecks.push({ resolved, eventName });
            }
          }
        }
      };

      for (const map of eventMaps) {
        for (const [evName, evEntries] of Object.entries(map)) {
          if (evName === 'description' || evName === '$schema') continue;
          if (!validEvents.has(evName)) {
            errors.push(`${relHooks}: invalid ${edition} hook event name "${evName}"`);
            continue;
          }
          if (!Array.isArray(evEntries)) continue;
          for (const entry of evEntries) {
            if (!entry || typeof entry !== 'object') continue;
            if (Array.isArray(entry.hooks)) {
              if (edition === 'agents' && (evName === 'Stop' || evName === 'SessionStart')) {
                errors.push(`${relHooks} (${evName}): AGY requires a flat handler array (nested "hooks" wrapper is invalid)`);
              }
              for (const h of entry.hooks) inspectHookObj(h, evName);
            } else {
              inspectHookObj(entry, evName);
            }
          }
        }
      }

      if (pendingSyntaxChecks.length > 0) {
        const syntaxResults = await Promise.all(
          pendingSyntaxChecks.map(item => checkNodeSyntaxAsync(item.resolved, 5000))
        );
        for (let i = 0; i < pendingSyntaxChecks.length; i++) {
          const syntax = syntaxResults[i];
          if (syntax.status !== 0) {
            const { resolved, eventName } = pendingSyntaxChecks[i];
            const detail = (syntax.stderr || syntax.stdout || 'syntax error').trim().split(/\r?\n/)[0];
            errors.push(`${relHooks} (${eventName}): script failed node --check (${toPosix(path.relative(hp.root, resolved))}): ${detail}`);
          }
        }
      }
    }

    checks.hooks = {
      ok: errors.length === hooksErrorsBefore,
      path: relHooks,
      checked_scripts: checkedScripts.size,
    };
  }

  // (d) Graduated project-*/SKILL.md validation
  const skillsDir = path.join(hp.root, `.${edition}`, 'skills');
  const graduatedResults = [];
  if (fs.existsSync(skillsDir)) {
    for (const dirent of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!dirent.isDirectory() || !dirent.name.startsWith('project-')) continue;
      const skillFile = path.join(skillsDir, dirent.name, 'SKILL.md');
      const res = validateGraduatedSkillFile(skillFile, hp.root);
      graduatedResults.push(res);
      if (!res.ok) errors.push(...res.errors);
    }
  }
  checks.graduated_skills = {
    ok: graduatedResults.every(r => r.ok),
    count: graduatedResults.length,
    results: graduatedResults,
  };

  // (e) JSONL integrity in .harness/evals/*.jsonl
  const jsonlErrorsBefore = errors.length;
  let jsonlFilesChecked = 0;
  if (fs.existsSync(hp.evals)) {
    for (const fname of fs.readdirSync(hp.evals)) {
      if (!fname.endsWith('.jsonl')) continue;
      jsonlFilesChecked++;
      const full = path.join(hp.evals, fname);
      const rel = toPosix(path.relative(hp.root, full));
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (!line.trim()) return;
        try {
          JSON.parse(line);
        } catch (err) {
          errors.push(`${rel}:${idx + 1}: invalid JSONL line (${err.message})`);
        }
      });
    }
  }
  checks.eval_jsonl = {
    ok: errors.length === jsonlErrorsBefore,
    files_checked: jsonlFilesChecked,
  };

  const ok = errors.length === 0;
  console.log(JSON.stringify({
    ok,
    action: 'surface.check',
    edition,
    checks,
    errors,
    warnings,
  }, null, 2));
  if (!ok) process.exit(1);
}

function printHelp() {
  console.log(`Self-Improving Agent Harness CLI (harness.mjs)

Usage:
  node harness.mjs <command> [subcommand] [flags]

Commands:
  contract init --task <id> --allow <csv_globs> --cmd <csv_commands> [--max-turns <n>] [--mode <adaptive|worktree|in-tree>]
      Initialize a worktree-scoped task contract in .harness/contracts/<id>.json and update .harness/PROGRESS.md.

  sensor check-file [--file <path>] [--task <id>] [--hook <antigravity|claude|codex>] [--require-contract]
      Sub-second PreToolUse/PostToolUse boundary sensor. Outputs AGY JSON decision for --hook antigravity (exit 0)
      or stderr + exit 2 for Claude/Codex.

  worktree <spawn|merge|abort> --task <id>
      Manage isolated git worktrees under .harness/worktrees/<id> (branch agent/<id>).
      Verifies live diff_sha256/scope before merge and cleans up worktree task pointers.

  verify run --task <id> [--parallel]
      Deterministic verifier: checks allowed_paths, runs acceptance_commands concurrently by default (pass --serial to run sequentially),
      tracks Strike-2/3 failures, captures raw failing logs to .harness/evals/raw-logs/, auto-stages failures in regressions.jsonl,
      hashes git diff HEAD (cached by path/mtime/size), and writes .harness/receipts/<id>.json.

  verify status-check [--task <id>] [--hook <antigravity|codex|claude>]
      Stop-hook gate verifying PASS receipt, non-REJECT skeptic verdict, and live diff_sha256/files_sha256 freshness.

  skeptic-packet --task <id> [--strict-boundary]
      Emit sanitized cold-context brief .harness/context/<id>-brief.json ({ contract, git_diff, receipt } with prior
      verdict/strike fields stripped) and run boundary tripwire scan for prompt injections, bidi chars, and secret leaks.

  stamp-skeptic [--task <id>] (--verdict <APPROVE|REJECT> [--reason <text>] | --from-json <file|->) [--allow-stale]
      Stamp Skeptic verdict + Strike-2/3 tracking, enforce PASS + diff_sha256 freshness on APPROVE, and auto-stage lessons.

  ab prepare --task <id> --candidates "<label=path,...>" [--include-base] [--base <path>] [--seed <str>]
  ab resolve --task <id> --choice <A|B|...> --why "<text>"
      Anonymous, SHA-256-seeded Fisher-Yates A/B candidate packaging with provenance stripping, line-Jaccard diversity
      collapse detection, and unblinding to .harness/ab/<id>/selection.json.

  probe --task <id> [--candidates 2] [--model gemini-helium-high] [--seed <str>] [--status] [--cleanup]
      Spawn 2-4 isolated candidate worktrees + blind A/B manifest for Strike-2 contrastive probing; inspect with --status or remove with --cleanup.

  surface check [--edition <agents|claude|codex>]
      Closed-world harness surface validator: policy <= 8 KB, learned-invariants <= 24 KB + markers, hooks.json schema/scripts,
      graduated project-*/SKILL.md frontmatter, and .harness/evals/*.jsonl JSON integrity.

  eval ingest --from-json <file|-> [--task <id>]
      Ingest agent-evaluator JSON: axes <= 2 stage regressions; verified average >= 4.5 stage exemplars.

  flywheel record [--kind <regression|exemplar>] --source <skeptic|verify|evaluator|user|swarm> --domain <d>
                  --cause <text> --rule <text> [--repro <cmd>] [--raw-log <path>] [--shift-left <deterministic_check|skill|invariant>]
                  [--why <text>] [--repro-ref <ref>] [--expires <date>] [--cue <text>] [--trigger <text>]
                  [--scope-type <invariant|domain>] [--attribution <verified|isolated|confounded>] [--score <n>] [--promote]
      Record failure in regressions.jsonl or winning playbook in exemplars.jsonl (staged unless --promote).

  flywheel promote --id <reg-...|ex-...> [--force-manual --evidence "<citation>"]
      Evidence-gated promotion into learned-invariants.md (enforces cue, specificity, attribution, replay PASS, and 24 KB cap).

  flywheel feedback --id <reg-...|ex-...> --vote <helpful|harmful>
      Increment ACE helpful/harmful counter; instantly auto-demotes promoted entries when harmful > helpful.

  flywheel digest [--json] [--graduate <domain>] [--edition <agents|claude|codex>]
      Audit budget & clusters; --graduate scaffolds & validates project-<domain>/SKILL.md and prunes superseded bullets.

  flywheel prune [--max-age-days 30] [--dry-run]
      Deduplicate (Jaccard >= 0.75) and prune stale 1-hit unpromoted or net-harmful entries.

  flywheel test [--domain <d>] [--id <id>] [--timeout 30]
      Execute recorded repro/evidence commands, record last_test_status & last_verified on PASS; exit 1 on failure.

  memory brief [--hook <antigravity|claude|codex>] [--max-bytes 600]
      Emit precision-gated SessionStart memory brief (stopword-filtered, untracked-content indexed, zero noise on clean/unrelated trees).

  telemetry record --workflow <w> --event <e> [--strikes N] [--rework N] [--stalls N] [--scope-blocks N] [--outcome <ok|fail|blocked>]
  telemetry summary [--workflow <w>]
      Append or summarize orchestration telemetry, unhealthy rules, and recurring failure domains.

  checkpoint --task <id> --step <text> [--failed-hypothesis <text>]
      Idempotently persist atomic progress and failed hypotheses in .harness/PROGRESS.md.

  install-git-hook | pre-commit-check [--task <id>]
      Non-destructively chain or run .git/hooks/pre-commit receipt & diff_sha256 verification.
`);
}

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  if (flags.help || positional.length === 0) {
    printHelp();
    return;
  }

  const [cmd, sub] = positional;
  const usesHookStdin =
    (cmd === 'sensor' && sub === 'check-file' && (!flags.file || Boolean(flags.hook))) ||
    (cmd === 'verify' && sub === 'status-check' && Boolean(flags.hook)) ||
    (cmd === 'memory' && (sub === 'brief' || !sub) && Boolean(flags.hook));

  const stdinData = usesHookStdin ? await readStdinPayload() : null;
  if (cmd === 'sensor' && sub === 'check-file' && !flags.file && isNonApplyEditsMcpCall(stdinData)) {
    const hookHost = parseHookHost(flags.hook);
    if (hookHost === 'antigravity') {
      console.log(JSON.stringify({ decision: 'allow' }));
    } else {
      console.log(JSON.stringify({ ok: true, action: 'sensor.check-file', skipped: true, reason: 'Non-apply_edits call_mcp_tool' }));
    }
    return;
  }
  const stdinCwd =
    (typeof stdinData?.cwd === 'string' && stdinData.cwd.trim())
      ? stdinData.cwd.trim()
      : (Array.isArray(stdinData?.workspacePaths) &&
          typeof stdinData.workspacePaths[0] === 'string' &&
          stdinData.workspacePaths[0].trim())
        ? stdinData.workspacePaths[0].trim()
        : null;

  const rawCwd = flags.cwd || stdinCwd || process.cwd();
  const absRawCwd = path.resolve(rawCwd);
  const root = resolveWorkspaceRoot(absRawCwd);
  const worktreeRoot = resolveWorktreeRoot(absRawCwd);
  const hp = harnessPaths(root, worktreeRoot);

  try {
    if (cmd === 'contract' && sub === 'init') return cmdContractInit(hp, flags);
    if (cmd === 'sensor' && sub === 'check-file') return cmdSensorCheckFile(hp, flags, stdinData);
    if (cmd === 'worktree') return cmdWorktree(hp, sub, flags);
    if (cmd === 'verify' && (sub === 'run' || !sub)) return await cmdVerifyRun(hp, flags);
    if (cmd === 'verify' && sub === 'status-check') return cmdVerifyStatusCheck(hp, flags, stdinData);
    if (cmd === 'skeptic-packet') return cmdSkepticPacket(hp, flags);
    if (cmd === 'stamp-skeptic') return await cmdStampSkeptic(hp, flags);
    if (cmd === 'ab') return cmdAb(hp, sub, flags);
    if (cmd === 'probe') return cmdProbe(hp, flags);
    if (cmd === 'surface' && (sub === 'check' || !sub)) return await cmdSurfaceCheck(hp, flags);
    if (cmd === 'eval' && sub === 'ingest') return await cmdEvalIngest(hp, flags);
    if (cmd === 'flywheel' && (sub === 'record' || !sub)) return cmdFlywheelRecord(hp, flags);
    if (cmd === 'flywheel' && sub === 'promote') return cmdFlywheelPromote(hp, flags);
    if (cmd === 'flywheel' && sub === 'feedback') return cmdFlywheelFeedback(hp, flags);
    if (cmd === 'flywheel' && sub === 'digest') return cmdFlywheelDigest(hp, flags);
    if (cmd === 'flywheel' && sub === 'prune') return cmdFlywheelPrune(hp, flags);
    if (cmd === 'flywheel' && sub === 'test') return cmdFlywheelTest(hp, flags);
    if (cmd === 'memory' && (sub === 'brief' || !sub)) return cmdMemoryBrief(hp, flags);
    if (cmd === 'telemetry') return cmdTelemetry(hp, sub, flags);
    if (cmd === 'checkpoint') return cmdCheckpoint(hp, flags);
    if (cmd === 'install-git-hook') return cmdInstallGitHook(hp);
    if (cmd === 'pre-commit-check') return cmdPreCommitCheck(hp, flags);

    throw new Error(`Unknown command "${positional.join(' ')}". Run with --help for usage.`);
  } catch (err) {
    console.error(`[HARNESS ERROR] ${err.message}`);
    process.exit(1);
  }
}

await main();
