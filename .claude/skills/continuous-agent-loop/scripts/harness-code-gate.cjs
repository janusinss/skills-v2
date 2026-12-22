#!/usr/bin/env node
/**
 * Cross-edition deterministic Harness Code Gate (16 checks)
 * (.agents/skills/continuous-agent-loop/scripts/harness-code-gate.cjs).
 *
 * Zero external dependencies. Fast (<60ms) static analysis across backend,
 * application, SQL, and test files (.js, .mjs, .cjs, .ts, .tsx, .jsx, .py,
 * .go, .rs, .php, .sql).
 *
 * Usage:
 *   node harness-code-gate.cjs --hook <antigravity|claude|codex> --phase <post-edit|stop> [--files f1,f2] [--json]
 *   node harness-code-gate.cjs --phase stop [--files f1,f2] [--json]
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STDIN_TIMEOUT_MS = 1200;
const MAX_STDIN_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 512 * 1024;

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

const IGNORED_SEGMENTS = new Set([
  '.agents',
  '.claude',
  '.codex',
  'node_modules',
  'dist',
  '.next',
  'build',
  'scratch',
  '.git',
  '.harness',
  '.agent_worktrees',
  '.impeccable',
  '.cache',
  'vendor',
  'target',
]);

const STOP_BYPASS_REASONS = new Set([
  'USER_CANCELED',
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
]);

const TEST_DIR_NAMES = new Set(['__tests__', 'test', 'tests']);
const JS_TS_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx']);

function parseCliArgs(argv) {
  const opts = { hook: null, phase: 'stop', files: [], json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--hook' && argv[i + 1]) {
      opts.hook = String(argv[++i]).trim().toLowerCase();
    } else if (arg === '--phase' && argv[i + 1]) {
      opts.phase = String(argv[++i]).trim().toLowerCase();
    } else if (arg === '--files' && argv[i + 1]) {
      while (i + 1 < argv.length && !String(argv[i + 1]).startsWith('--')) {
        const parts = String(argv[++i])
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        opts.files.push(...parts);
      }
    } else if (arg === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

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

function resolveWorkspaceRoot(stdinObj) {
  if (typeof stdinObj?.cwd === 'string' && stdinObj.cwd.trim()) {
    return path.resolve(stdinObj.cwd.trim());
  }
  if (
    Array.isArray(stdinObj?.workspacePaths) &&
    typeof stdinObj.workspacePaths[0] === 'string' &&
    stdinObj.workspacePaths[0].trim()
  ) {
    return path.resolve(stdinObj.workspacePaths[0].trim());
  }
  return process.cwd();
}

function shouldBypassStop(stdinObj) {
  if (!stdinObj || typeof stdinObj !== 'object') return false;
  const reason = stdinObj.terminationReason || stdinObj.stop_reason || stdinObj.stopReason;
  return (
    stdinObj.stop_hook_active === true ||
    stdinObj.continuationActive === true ||
    STOP_BYPASS_REASONS.has(reason)
  );
}

function isIgnoredRelativePath(relPath) {
  if (!relPath) return true;
  const posix = relPath.split(path.sep).join('/');
  const segments = posix.split('/').filter(Boolean);
  return segments.some(seg => IGNORED_SEGMENTS.has(seg));
}

function isCodeFile(filePath) {
  if (/\.min\.js$/i.test(filePath)) return false;
  return CODE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function isTestFile(filePath) {
  const posix = String(filePath || '').split(path.sep).join('/');
  return (
    /\.(?:test|spec)\.[a-z]+$/i.test(posix) ||
    /(?:^|\/)(?:__tests__|tests?)\//i.test(posix) ||
    /_test\.go$/i.test(posix) ||
    /(?:^|\/)test_[^/]+\.py$/i.test(posix)
  );
}

function normalizeCandidate(filePath, baseDir) {
  if (!filePath || typeof filePath !== 'string') return null;
  const abs = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(baseDir, filePath);
  if (!isCodeFile(abs)) return null;
  const rel = path.relative(baseDir, abs);
  const insideBase = Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
  if (insideBase) {
    if (isIgnoredRelativePath(rel)) return null;
  } else {
    const posix = abs.split(path.sep).join('/');
    if (
      /(?:^|\/)(?:\.agents|\.claude|\.codex|node_modules|dist|\.next|build|scratch|\.git|\.harness|\.agent_worktrees|\.impeccable|\.cache|vendor|target)\//.test(
        posix
      )
    ) {
      return null;
    }
  }
  try {
    const stat = fs.statSync(abs);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
  } catch {
    return null;
  }
  const display = (insideBase ? rel : path.basename(abs)).split(path.sep).join('/');
  const parentDir = path.basename(path.dirname(abs)).toLowerCase();
  const testHint = insideBase ? display : TEST_DIR_NAMES.has(parentDir) ? `${parentDir}/${display}` : display;
  return { abs, display, testHint };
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

function extractPostEditCandidates(stdinObj, fallbackRoot) {
  if (!stdinObj || typeof stdinObj !== 'object') return [];
  if (isNonApplyEditsMcpCall(stdinObj)) return [];
  const candidates = [];
  const pushCandidate = (filePath, baseDir) => {
    if (typeof filePath !== 'string') return;
    const trimmed = filePath.trim();
    if (!trimmed) return;
    candidates.push({ filePath: trimmed, baseDir: baseDir || fallbackRoot });
  };
  const topCwd = (typeof stdinObj.cwd === 'string' && stdinObj.cwd.trim())
    ? path.resolve(fallbackRoot, stdinObj.cwd.trim())
    : fallbackRoot;
  const inspectContainer = (obj, inheritedCwd) => {
    if (!obj || typeof obj !== 'object') return inheritedCwd;
    const localCwd = (typeof obj.cwd === 'string' && obj.cwd.trim())
      ? path.resolve(inheritedCwd, obj.cwd.trim())
      : inheritedCwd;
    for (const key of ['Path', 'TargetFile', 'file_path', 'path', 'File', 'AbsolutePath', 'notebook_path', 'notebookPath']) {
      pushCandidate(obj[key], localCwd);
    }
    if (Array.isArray(obj.paths)) {
      for (const p of obj.paths) pushCandidate(p, localCwd);
    } else if (typeof obj.paths === 'string') {
      pushCandidate(obj.paths, localCwd);
    }
    const edits = parseMaybeJsonArray(obj.edits);
    if (edits) {
      for (const entry of edits) {
        if (!entry || typeof entry !== 'object') continue;
        pushCandidate(entry.path ?? entry.Path ?? entry.file_path ?? entry.TargetFile, localCwd);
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
    const objCwd = inspectContainer(obj, obj === stdinObj ? fallbackRoot : topCwd);
    if (isCallMcp) {
      const mcpArgs = parseMaybeJsonObject(obj.Arguments) || parseMaybeJsonObject(obj.arguments);
      if (mcpArgs) inspectContainer(mcpArgs, objCwd);
    }
  }
  return candidates;
}

function discoverFiles(opts, stdinObj, workspaceRoot) {
  const seen = new Set();
  const out = [];
  const push = (filePath, baseDir) => {
    const norm = normalizeCandidate(filePath, baseDir);
    if (!norm) return;
    const key = process.platform === 'win32' ? norm.abs.toLowerCase() : norm.abs;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(norm);
  };

  if (opts.files.length > 0) {
    for (const f of opts.files) push(f, workspaceRoot);
    return out;
  }

  if (opts.phase === 'post-edit') {
    for (const c of extractPostEditCandidates(stdinObj, workspaceRoot)) {
      push(c.filePath, c.baseDir);
    }
    return out;
  }

  const repoRoot = findGitRootFast(workspaceRoot);
  if (!repoRoot) return out;

  let statusLines = null;
  if (Array.isArray(opts.statusLines)) {
    statusLines = opts.statusLines;
  } else {
    const st = spawnSync(
      'git',
      ['-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all'],
      { cwd: repoRoot, encoding: 'utf8', windowsHide: true }
    );
    if (st.status !== 0) return out;
    statusLines = String(st.stdout || '').split(/\r?\n/);
  }

  for (const line of statusLines) {
    if (line.length < 4) continue;
    const status = line.slice(0, 2);
    if (status.includes('D')) continue;
    const rel = line
      .slice(3)
      .split(' -> ')
      .pop()
      .trim()
      .replace(/^"|"$/g, '');
    if (rel) push(rel, repoRoot);
  }
  return out;
}

/**
 * Strip language-appropriate comments while keeping string literals intact and
 * preserving exact character offsets and newlines. Also returns extracted
 * comment tokens for comment-based rules (e.g. @ts-ignore, nolint, eslint-disable).
 */
function stripCommentsAndExtract(source, ext) {
  const lowerExt = String(ext || '.js').toLowerCase();
  const isPy = lowerExt === '.py';
  const isSql = lowerExt === '.sql';
  const isGo = lowerExt === '.go';
  const isRust = lowerExt === '.rs';
  const isPhp = lowerExt === '.php';

  let out = '';
  const comments = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Python strings (triple-quoted and single/double-quoted)
    if (isPy) {
      if (ch === '#') {
        const end = source.indexOf('\n', i + 1);
        const stop = end === -1 ? len : end;
        comments.push({ text: source.slice(i, stop), start: i, end: stop });
        out += ' '.repeat(stop - i);
        i = stop;
        continue;
      }
      if ((ch === '"' || ch === "'") && source.slice(i, i + 3) === ch.repeat(3)) {
        const delim = ch.repeat(3);
        let j = i + 3;
        while (j < len) {
          if (source[j] === '\\' && j + 1 < len) {
            j += 2;
            continue;
          }
          if (source.slice(j, j + 3) === delim) {
            j += 3;
            break;
          }
          j++;
        }
        out += source.slice(i, j);
        i = j;
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < len) {
          if (source[j] === '\\' && j + 1 < len) {
            j += 2;
            continue;
          }
          if (source[j] === ch || source[j] === '\n') {
            j++;
            break;
          }
          j++;
        }
        out += source.slice(i, j);
        i = j;
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    // SQL comments (-- and /* */) and strings ('...' / "...")
    if (isSql) {
      if (ch === '-' && next === '-') {
        const end = source.indexOf('\n', i + 2);
        const stop = end === -1 ? len : end;
        comments.push({ text: source.slice(i, stop), start: i, end: stop });
        out += ' '.repeat(stop - i);
        i = stop;
        continue;
      }
      if (ch === '/' && next === '*') {
        const end = source.indexOf('*/', i + 2);
        const stop = end === -1 ? len : end + 2;
        comments.push({ text: source.slice(i, stop), start: i, end: stop });
        out += source.slice(i, stop).replace(/[^\n]/g, ' ');
        i = stop;
        continue;
      }
      if (ch === "'" || ch === '"') {
        let j = i + 1;
        while (j < len) {
          if (source[j] === ch) {
            if (source[j + 1] === ch) {
              j += 2;
              continue;
            }
            j++;
            break;
          }
          j++;
        }
        out += source.slice(i, j);
        i = j;
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    // Rust raw strings r#"..."# and char literals (avoid confusing lifetimes like 'a with strings)
    if (isRust) {
      if (ch === 'r' && (next === '"' || next === '#')) {
        let hashes = 0;
        let k = i + 1;
        while (k < len && source[k] === '#') {
          hashes++;
          k++;
        }
        if (k < len && source[k] === '"') {
          const closeSeq = '"' + '#'.repeat(hashes);
          const endIdx = source.indexOf(closeSeq, k + 1);
          const stop = endIdx === -1 ? len : endIdx + closeSeq.length;
          out += source.slice(i, stop);
          i = stop;
          continue;
        }
      }
      if (ch === "'") {
        const charLit = /^'(?:[^'\\\n]|\\(?:x[0-9a-fA-F]{2}|u\{[0-9a-fA-F_]+\}|.))'/.exec(source.slice(i, i + 16));
        if (charLit) {
          out += charLit[0];
          i += charLit[0].length;
          continue;
        }
        out += ch;
        i++;
        continue;
      }
    }

    // Block comments /* ... */ (nested for Rust)
    if (ch === '/' && next === '*') {
      if (isRust) {
        let depth = 1;
        let j = i + 2;
        while (j < len && depth > 0) {
          if (source[j] === '/' && source[j + 1] === '*') {
            depth++;
            j += 2;
          } else if (source[j] === '*' && source[j + 1] === '/') {
            depth--;
            j += 2;
          } else {
            j++;
          }
        }
        comments.push({ text: source.slice(i, j), start: i, end: j });
        out += source.slice(i, j).replace(/[^\n]/g, ' ');
        i = j;
        continue;
      }
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      comments.push({ text: source.slice(i, stop), start: i, end: stop });
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }

    // Line comments // ...
    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i + 2);
      const stop = end === -1 ? len : end;
      comments.push({ text: source.slice(i, stop), start: i, end: stop });
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }

    // PHP # line comment (preserve #[Attribute])
    if (isPhp && ch === '#' && next !== '[') {
      const end = source.indexOf('\n', i + 1);
      const stop = end === -1 ? len : end;
      comments.push({ text: source.slice(i, stop), start: i, end: stop });
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }

    // Go raw backtick strings (no backslash escaping)
    if (isGo && ch === '`') {
      const end = source.indexOf('`', i + 1);
      const stop = end === -1 ? len : end + 1;
      out += source.slice(i, stop);
      i = stop;
      continue;
    }

    // Standard quoted strings
    if (ch === '"' || ch === "'" || (!isRust && !isPhp && ch === '`')) {
      let j = i + 1;
      while (j < len) {
        if (source[j] === '\\' && j + 1 < len) {
          j += 2;
          continue;
        }
        if (source[j] === ch) {
          j++;
          break;
        }
        j++;
      }
      out += source.slice(i, j);
      i = j;
      continue;
    }

    out += ch;
    i++;
  }

  return { code: out, comments };
}

function stripComments(source, ext) {
  return stripCommentsAndExtract(source, ext).code;
}

/** Extract balanced delimiter blocks starting from openIndex ('{' or '('). */
function extractBalanced(text, openIndex, openChar = '{', closeChar = '}') {
  let depth = 0;
  let quote = null;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return { start: openIndex, end: i, content: text.slice(openIndex + 1, i) };
      }
    }
  }
  return null;
}

/** Split top-level comma-separated argument list, respecting nested delimiters and quotes. */
function splitTopLevelArgs(argStr) {
  const args = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') depth++;
    else if (ch === ')' || ch === '}' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      args.push(argStr.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = argStr.slice(start).trim();
  if (last) args.push(last);
  return args;
}

function isPureStringLiteral(expr) {
  const s = String(expr || '').trim();
  if (!s) return false;
  const quote = s[0];
  if (quote !== '"' && quote !== "'" && quote !== '`') return false;
  if (s[s.length - 1] !== quote || s.length < 2) return false;
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === quote) return false;
    if (quote === '`' && s[i] === '$' && s[i + 1] === '{') return false;
  }
  return true;
}

function isPureLiteralArgs(argContent) {
  const parts = splitTopLevelArgs(argContent);
  if (parts.length === 0) return true;
  return parts.every(isPureStringLiteral);
}

// ============================================================================
// 16 Deterministic 0%-FP Rules
// ============================================================================

const SQL_CLAUSE_RE =
  /\b(?:SELECT\s+(?:DISTINCT\s+)?[\w.*`",()\s]+?\s+FROM\b|INSERT\s+INTO\b|UPDATE\s+[\w."`]+\s+SET\b|DELETE\s+FROM\b|ORDER\s+BY\b)/i;

const SQL_VERB_RE = /\b(?:SELECT|INSERT|UPDATE|DELETE|ORDER\s+BY)\b/i;

function checkSqlInjection(code) {
  // 1. Call-site checks: .query(, .execute(, .raw(, .prepare(
  const callRe = /\.(?:query|execute|raw|prepare)\s*\(/g;
  let m;
  while ((m = callRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    const firstArg = splitTopLevelArgs(call.content)[0] || '';
    if (!firstArg || !SQL_VERB_RE.test(firstArg)) continue;

    // Template literal interpolation `${...}`
    if (/`[\s\S]*\$\{[\s\S]*`/.test(firstArg)) {
      return 'SQL query uses template literal interpolation (${...})';
    }
    // Python f-string `f"SELECT ... {x}"`
    if (/\bf(?:r|u)?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"[^"\n]*"|'[^'\n]*')/.test(firstArg) && /\{[^}]+\}/.test(firstArg)) {
      return 'SQL query uses Python f-string interpolation';
    }
    // Python % or .format() interpolation
    if (/['"]\s*%\s*(?:\(|[a-zA-Z_])/.test(firstArg) || /\.format\s*\(/.test(firstArg)) {
      return 'SQL query uses string formatting interpolation';
    }
    // String concatenation with dynamic expression (ignore pure literal + literal)
    if (/(?:['"`]\s*\+\s*(?!['"`])|(?<!['"`])\b[a-zA-Z0-9_$)\]]+\s*\+\s*['"`])/.test(firstArg)) {
      return 'SQL query concatenates dynamic expression';
    }
    // PHP double-quoted variable interpolation or `.` concatenation
    if (/"[^"]*\$[a-zA-Z_]/.test(firstArg) || /['"]\s*\.\s*\$/.test(firstArg)) {
      return 'SQL query interpolates/concatenates PHP variable';
    }
  }

  // 2. Standalone SQL template literals with `${...}`
  const tplRe = /`(?:\\[\s\S]|[^`\\])*`/g;
  while ((m = tplRe.exec(code)) !== null) {
    const lit = m[0];
    if (lit.includes('${') && SQL_CLAUSE_RE.test(lit)) {
      return 'SQL template literal interpolates ${...} (use parameterized placeholders)';
    }
  }

  // 3. Standalone Python f-strings with SQL clauses
  const pyFRe = /\bf(?:r|u)?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"[^"\n]*"|'[^'\n]*')/g;
  while ((m = pyFRe.exec(code)) !== null) {
    const lit = m[0];
    if (/\{[^}]+\}/.test(lit) && SQL_CLAUSE_RE.test(lit)) {
      return 'Python f-string interpolates values into SQL query';
    }
  }

  // 4. Standalone SQL string concatenation with req./params./user/query/body
  const concatRe =
    /['"][^'"\n]*(?:\bSELECT\b[^'"\n]*\bFROM\b|\bINSERT\s+INTO\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|\bORDER\s+BY\b)[^'"\n]*['"]\s*(?:\+|\.)\s*(?:req\.|params\.|query\.|body\.|user\b|user[A-Z_]\w*|\$_(?:GET|POST|REQUEST))/i;
  if (concatRe.test(code)) {
    return 'SQL query concatenates request/user input (use parameterized placeholders)';
  }

  return null;
}

function checkUnsanitizedXss(code) {
  const hasSanitizer = /\b(?:DOMPurify\.sanitize|sanitizeHtml|escapeHtml)\s*\(/.test(code);
  if (hasSanitizer) return null;

  if (/\bdangerouslySetInnerHTML\b/.test(code)) {
    return 'dangerouslySetInnerHTML without DOMPurify.sanitize/sanitizeHtml/escapeHtml';
  }
  if (/\.innerHTML\s*=(?!=)\s*(?!['"`]\s*['"`]\s*[;,\n})])/.test(code)) {
    return '.innerHTML assignment without DOMPurify.sanitize/sanitizeHtml/escapeHtml';
  }
  if (/\bv-html\s*=/.test(code)) {
    return 'v-html directive without DOMPurify.sanitize/sanitizeHtml/escapeHtml';
  }
  if (/\bdocument\.write\s*\(/.test(code)) {
    return 'document.write() without DOMPurify.sanitize/sanitizeHtml/escapeHtml';
  }
  return null;
}

function checkCommandInjection(code, isTest) {
  if (isTest) return null;

  const hasChildProcess = /\bchild_process\b|\bexecSync\s*\(/.test(code);
  if (hasChildProcess) {
    // Match bare exec(/execSync( or child_process/cp.exec(/execSync( (avoid regex.exec())
    const execRe = /(?:(?<![.\w$])|\b(?:child_process|childProcess|cp)\.)(exec|execSync)\s*\(/g;
    let m;
    while ((m = execRe.exec(code)) !== null) {
      const openIdx = m.index + m[0].length - 1;
      const call = extractBalanced(code, openIdx, '(', ')');
      if (!call) continue;
      const firstArg = splitTopLevelArgs(call.content)[0] || '';
      if (/`[\s\S]*\$\{[\s\S]*`/.test(firstArg) || /\+/.test(firstArg)) {
        return `child_process.${m[1]}() with interpolated/concatenated command`;
      }
      if (/\bshell\s*:\s*true\b/.test(call.content)) {
        return `child_process.${m[1]}() with shell: true`;
      }
    }
  }

  // spawn/spawnSync/execFile/execFileSync with shell: true
  const spawnRe = /\b(?:spawn|spawnSync|execFile|execFileSync)\s*\(/g;
  let m;
  while ((m = spawnRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (call && /\bshell\s*:\s*true\b/.test(call.content)) {
      return 'spawn/execFile with shell: true (command injection risk)';
    }
  }

  // Python subprocess.* with shell=True
  const subprocRe = /\bsubprocess\.(?:run|Popen|call|check_call|check_output)\s*\(/g;
  while ((m = subprocRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (call && /\bshell\s*=\s*True\b/.test(call.content)) {
      return 'subprocess call with shell=True';
    }
  }

  if (/\bos\.system\s*\(/.test(code)) {
    return 'os.system() invokes shell (use subprocess.run with argument list)';
  }

  if (/(?<![.\w$])shell_exec\s*\(/.test(code)) {
    return 'PHP shell_exec() call detected';
  }

  return null;
}

function checkUnsafeDeserialization(code, isTest) {
  if (isTest) return null;

  if (/\bpickle\.loads?\s*\(/.test(code)) {
    return 'pickle.load/loads() unsafe deserialization';
  }

  const yamlRe = /\byaml\.load\s*\(/g;
  let m;
  while ((m = yamlRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (call && !/\b(?:SafeLoader|CSafeLoader|BaseLoader|CBaseLoader|FullLoader|CFullLoader)\b/.test(call.content)) {
      return 'yaml.load() without SafeLoader/BaseLoader/FullLoader';
    }
  }

  const unserializeRe = /(?<![.\w$])unserialize\s*\(/g;
  while ((m = unserializeRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call || !/allowed_classes['"]?\s*=>\s*false\b/i.test(call.content)) {
      return 'PHP unserialize() unsafe deserialization';
    }
  }

  if (/\b(?:LIBXML_NOENT|LIBXML_DTDLOAD)\b/.test(code)) {
    return 'XXE-enabling XML flag (LIBXML_NOENT/LIBXML_DTDLOAD)';
  }

  const evalRe = /(?:(?<![.\w$])eval|\bnew\s+Function)\s*\(/g;
  while ((m = evalRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (call && !isPureLiteralArgs(call.content)) {
      return 'eval()/new Function() with non-literal input';
    }
  }

  return null;
}

function checkCorsWildcardCredentials(code) {
  const hasWildcardOrigin =
    /['"`]Access-Control-Allow-Origin['"`]\s*[,:]\s*['"`]\*['"`]/i.test(code) ||
    /Access-Control-Allow-Origin\s*:\s*\*/i.test(code) ||
    /\borigin\s*:\s*(?:['"`]\*['"`]|true\b)/.test(code) ||
    /\ballow_origins\s*=\s*\[\s*['"]\*['"]\s*\]/.test(code);

  if (!hasWildcardOrigin) return null;

  const hasCredentials =
    /\bcredentials\s*:\s*true\b/.test(code) ||
    /\ballow_credentials\s*=\s*True\b/.test(code) ||
    /Access-Control-Allow-Credentials[^\n]*\btrue\b/i.test(code);

  if (hasCredentials) {
    return 'wildcard/reflected CORS origin paired with credentials: true';
  }
  return null;
}

function checkSecretOrWeakCrypto(code, isTest) {
  if (isTest) return null;

  // 1. Hardcoded live-format secrets
  if (/\bAKIA[0-9A-Z]{16}\b/.test(code)) {
    return 'hardcoded AWS access key (AKIA...)';
  }
  if (/\bsk_live_[0-9a-zA-Z]{16,}\b/.test(code)) {
    return 'hardcoded live secret key (sk_live_...)';
  }
  if (/\bghp_[0-9a-zA-Z]{20,}\b/.test(code)) {
    return 'hardcoded GitHub personal access token (ghp_...)';
  }
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(code)) {
    return 'hardcoded private key block';
  }

  // 2. Math.random() near security-sensitive identifiers (camelCase & snake_case aware)
  const mathRandRe = /\bMath\.random\s*\(\s*\)/g;
  const secIdentRe =
    /(?:(?<![a-zA-Z])(?:token|secret|password|passwd|session|nonce|csrf|api[_-]?[kK]ey|salt|auth[_-]?[kK]ey|jwt|otp|TOKEN|SECRET|PASSWORD|PASSWD|SESSION|NONCE|CSRF|API_KEY|SALT|AUTH_KEY|JWT|OTP)|(?:Token|Secret|Password|Passwd|Session|Nonce|Csrf|ApiKey|Salt|AuthKey|Jwt|Otp)(?![a-z]))/;
  let m;
  while ((m = mathRandRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 140), Math.min(code.length, m.index + 140));
    if (secIdentRe.test(win)) {
      return 'Math.random() used for security-sensitive token/secret/key (use crypto.randomBytes)';
    }
  }

  // 3. Weak hash (md5/sha1) near password/secret
  const weakHashRe = /\b(?:createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)|hashlib\.(?:md5|sha1)\s*\()/gi;
  const pwdIdentRe =
    /(?:(?<![a-zA-Z])(?:password|passwd|pwd|secret|passphrase|PASSWORD|PASSWD|PWD|SECRET|PASSPHRASE)|(?:Password|Passwd|Pwd|Secret|Passphrase)(?![a-z]))/;
  while ((m = weakHashRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 180), Math.min(code.length, m.index + 180));
    if (pwdIdentRe.test(win)) {
      return 'weak hash (md5/sha1) used for password/secret';
    }
  }

  // 4. Timing-unsafe direct comparison on signature/hmac/digest
  if (!/\b(?:timingSafeEqual|compare_digest)\b/.test(code)) {
    const lhsRe =
      /(?<!\btypeof\s)\b[a-zA-Z0-9_$.]*(?:signature|hmac|digest)\b\s*(?:===|!==|==|!=)\s*(?!null\b|undefined\b|None\b|true\b|false\b|['"`]\s*['"`])[^\s;,)\]}]+/gi;
    const rhsRe =
      /\b(?!null\b|undefined\b|None\b|true\b|false\b|typeof\b)[a-zA-Z0-9_$.[\]'"]+\s*(?:===|!==|==|!=)\s*[a-zA-Z0-9_$.]*(?:signature|hmac|digest)\b/gi;
    if (lhsRe.test(code) || rhsRe.test(code)) {
      return 'non-constant-time comparison on signature/hmac/digest (use timingSafeEqual/hmac.compare_digest)';
    }
  }

  return null;
}

function checkHttpCookieOrHeaderHygiene(code) {
  // 1. res.cookie(name, val, { ... })
  const cookieRe = /\bres\.cookie\s*\(/g;
  let m;
  while ((m = cookieRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    const args = splitTopLevelArgs(call.content);
    const optArg = args.find(a => a.startsWith('{') && a.endsWith('}'));
    if (!optArg) continue;
    if (/\bhttpOnly\s*:\s*false\b/.test(optArg)) {
      return 'res.cookie() sets httpOnly: false';
    }
    if (!/\bhttpOnly\s*:\s*true\b/.test(optArg)) {
      return 'res.cookie() options missing httpOnly: true';
    }
    if (/\bsameSite\s*:\s*['"]none['"]/i.test(optArg) && !/\bsecure\s*:\s*true\b/.test(optArg)) {
      return "res.cookie() sets sameSite: 'none' without secure: true";
    }
  }

  // 2. Stack trace leak in HTTP response
  const resSendRe = /\bres\.(?:status\s*\([^)]*\)\s*\.)?(?:send|json)\s*\(/g;
  while ((m = resSendRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (call && /\b(?:err|error)\.stack\b/.test(call.content)) {
      return 'HTTP response leaks err.stack/error.stack';
    }
  }

  return null;
}

function checkBackendDataAntipattern(code, raw, isTest) {
  if (isTest) return null;

  // 1. SELECT * FROM (COUNT(*) does not match)
  if (/\bSELECT\s+\*\s+FROM\b/i.test(code)) {
    return 'SELECT * FROM query (specify explicit columns)';
  }

  // 2. Empty catch block (verify raw slice is truly empty so documented intentional catches pass)
  const catchRe = /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/g;
  let m;
  while ((m = catchRe.exec(code)) !== null) {
    const openBrace = code.indexOf('{', m.index);
    const closeBrace = code.indexOf('}', openBrace);
    if (openBrace !== -1 && closeBrace !== -1 && raw.slice(openBrace + 1, closeBrace).trim() === '') {
      return 'empty catch {} block swallows error silently';
    }
  }

  const promiseCatchRe = /\.catch\s*\(\s*\(\s*\)\s*=>\s*(\{\s*\}|\[\s*\]|null|undefined)\s*\)/g;
  while ((m = promiseCatchRe.exec(code)) !== null) {
    const body = m[1];
    if (body.startsWith('{')) {
      const openBrace = code.indexOf('{', m.index);
      const closeBrace = code.indexOf('}', openBrace);
      if (openBrace !== -1 && closeBrace !== -1 && raw.slice(openBrace + 1, closeBrace).trim() !== '') {
        continue;
      }
    }
    return '.catch() silently swallows promise rejection';
  }

  // 3. Mass assignment from req.body
  const massAssignRe =
    /\.(?:create|update|insert|findByIdAndUpdate|updateOne)\s*\(\s*(?:[^,)]*,\s*)?(?:req\.body|\{\s*\.\.\.req\.body\s*\})\s*\)/;
  if (massAssignRe.test(code)) {
    return 'mass assignment passing raw req.body directly to persistence layer';
  }

  return null;
}

const LOOP_LENGTH_GUARD_RE =
  /\bexpect\s*\([^)]*\.length\b|\btoHaveLength\s*\(|\bexpect\.assertions\s*\(|\bexpect\.hasAssertions\s*\(|\bassert\.[^(]+\([^)]*\.length\b/;

function hasUnguardedLoopAssertion(blockText) {
  const forRe = /\bfor\s*\(/g;
  let m;
  while ((m = forRe.exec(blockText)) !== null) {
    const cond = extractBalanced(blockText, m.index + m[0].length - 1, '(', ')');
    if (!cond) continue;
    let braceIdx = cond.end + 1;
    while (braceIdx < blockText.length && /\s/.test(blockText[braceIdx])) braceIdx++;
    if (blockText[braceIdx] !== '{') continue;
    const body = extractBalanced(blockText, braceIdx, '{', '}');
    if (!body) continue;
    if (/\b(?:expect|assert\.\w+)\s*\(/.test(body.content)) {
      if (!LOOP_LENGTH_GUARD_RE.test(blockText)) {
        return true;
      }
    }
  }
  return false;
}

function checkVacuousOrGamedTest(code, isTest) {
  if (!isTest) return null;

  // 1. Skipped / focused tests
  const skipHit =
    /(?:\b(?:describe|it|test|context|suite)\.(skip|todo|only)\s*\(|\b(xit|xdescribe|fit|fdescribe)\s*\()/.exec(
      code
    );
  if (skipHit) {
    return `skipped or focused test (${skipHit[1] ? `.${skipHit[1]}()` : `${skipHit[2]}()`})`;
  }

  // 2. Tautological assertions
  if (
    /\bexpect\s*\(\s*true\s*\)\s*\.(?:toBe|toEqual|toStrictEqual)\s*\(\s*true\s*\)/.test(code) ||
    /\bassert\.(?:ok|strictEqual)\s*\(\s*true\s*,\s*true\s*\)/.test(code)
  ) {
    return 'tautological assertion (expect(true).toBe(true) / assert(true, true))';
  }

  // 3. Empty it() / test() body
  if (
    /\b(?:it|test)\s*\(\s*(?:'[^']*'|"[^"]*"|`[^`]*`)\s*,\s*(?:async\s*)?(?:\(\s*[^)]*\)\s*=>|function\s*\([^)]*\))\s*\{\s*\}\s*\)/.test(
      code
    )
  ) {
    return 'empty it()/test() body with zero assertions';
  }

  // 4. Unguarded loop assertions inside test blocks
  const testCallRe = /\b(?:it|test)\s*\(/g;
  let foundTestBlock = false;
  let m;
  while ((m = testCallRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    foundTestBlock = true;
    if (hasUnguardedLoopAssertion(call.content)) {
      return 'unguarded for-loop assertion without .length/toHaveLength/expect.assertions() guard';
    }
  }
  if (!foundTestBlock && hasUnguardedLoopAssertion(code)) {
    return 'unguarded for-loop assertion without .length/toHaveLength/expect.assertions() guard';
  }

  // 5. Flaky E2E waits
  if (/\bwaitForTimeout\s*\(/.test(code)) {
    return 'flaky waitForTimeout() in test (wait on deterministic locator/state)';
  }
  if (
    /\bwaitUntil\s*:\s*['"]networkidle['"]/.test(code) ||
    /\bwaitForLoadState\s*\(\s*['"]networkidle['"]/.test(code)
  ) {
    return "flaky 'networkidle' wait in E2E test";
  }

  return null;
}

function checkBuildSuppressionHack(code, comments, ext, isTest) {
  if (isTest) return null;

  for (const c of comments) {
    const text = c.text;
    if (/@ts-ignore\b/.test(text)) {
      return '@ts-ignore suppresses TypeScript errors';
    }
    if (/@ts-expect-error[ \t]*(?:\*\/)?[ \t]*$/m.test(text)) {
      return 'bare @ts-expect-error without explanation comment';
    }
    if (/\/\/[ \t]*nolint(?::[a-zA-Z0-9_,-]+)?[ \t]*$/m.test(text)) {
      return '// nolint directive without explanation';
    }
    if (/\beslint-disable[ \t]*(?:\*\/)?[ \t]*$/m.test(text)) {
      return 'blanket eslint-disable file suppression';
    }
  }

  if (String(ext || '').toLowerCase() === '.rs' && /#\[!?allow\([^)]*\)\]/.test(code)) {
    return 'broad Rust #[allow(...)] lint suppression';
  }

  return null;
}

function checkMissingSecurityHeaders(code, ext, filePath, isTest) {
  const lowerExt = String(ext || '').toLowerCase();
  if (isTest || !JS_TS_EXTENSIONS.has(lowerExt)) return null;

  const baseName = path.basename(String(filePath || ''));
  if (/(?:mock|fixture|static|dev[-_]?server)/i.test(baseName)) return null;

  const createsHttpServer =
    /\bhttps?\.createServer\s*\(/.test(code) ||
    (/['"](?:node:)?https?['"]/.test(code) && /\bcreateServer\s*\(/.test(code)) ||
    /\bexpress\s*\(\s*\)|\bfastify\s*\(/.test(code);
  if (!createsHttpServer) return null;

  const hasApiOrAuthRoutes =
    /['"`]\/(?:api|auth|login|logout|session|sessions|users|tasks|webhooks|admin|v\d+)\b/i.test(code);
  const hasJsonResponse =
    /(?:content-type['"]?\s*[:,]\s*['"`]application\/json|\bres\.json\s*\(|\bres\.end\s*\(\s*JSON\.stringify\b)/i.test(
      code
    );
  const hasFrameworkRoute =
    /\b(?:app|router|server|fastify)\.(?:get|post|put|patch|delete|all|route)\s*\(/i.test(code);

  const isStaticOnly =
    /\b(?:createReadStream|express\.static)\b/.test(code) &&
    !hasApiOrAuthRoutes &&
    !hasJsonResponse &&
    !hasFrameworkRoute;
  if (isStaticOnly) return null;

  const checkUnconditionalPlainHttpHsts = () => {
    const usesPlainNodeHttp =
      (/\bhttp\.createServer\s*\(/.test(code) ||
        (/['"](?:node:)?http['"]/.test(code) && /\bcreateServer\s*\(/.test(code))) &&
      !/['"](?:node:)?https['"]/.test(code) &&
      !/\bhttps\.createServer\s*\(/.test(code);
    if (!usesPlainNodeHttp) return null;
    if (!/['"`]strict-transport-security['"`]/i.test(code)) return null;
    const hasTlsGuard =
      /\b(?:encrypted|isHttps|useHttps|enableHsts|tls)\b/i.test(code) ||
      /x-forwarded-proto/i.test(code) ||
      /\bhttps\b(?!:\/\/)/i.test(code) ||
      /\bNODE_ENV\s*===?\s*['"`]production['"`]/.test(code);
    if (!hasTlsGuard) {
      return 'unconditional Strict-Transport-Security (HSTS) header on plain node:http server without TLS/HTTPS guard';
    }
    return null;
  };

  if (!hasApiOrAuthRoutes && !hasJsonResponse && !hasFrameworkRoute) {
    return checkUnconditionalPlainHttpHsts();
  }

  const hasHelmet = /\bhelmet\s*\(/.test(code) || /@fastify\/helmet/i.test(code);
  if (hasHelmet) return null;

  const hasNoSniff = /x-content-type-options/i.test(code) && /\bnosniff\b/i.test(code);
  const hasClickjackDefense =
    /x-frame-options/i.test(code) ||
    /content-security-policy/i.test(code) ||
    /\bframe-ancestors\b/i.test(code);

  if (!hasNoSniff || !hasClickjackDefense) {
    return 'HTTP server missing security headers (require helmet or X-Content-Type-Options: nosniff + X-Frame-Options/Content-Security-Policy)';
  }

  return checkUnconditionalPlainHttpHsts();
}

function checkUnsafeReqDestroyOnData(code, ext, isTest) {
  const lowerExt = String(ext || '').toLowerCase();
  if (isTest || !JS_TS_EXTENSIONS.has(lowerExt)) return null;

  const dataOnRe = /\b(req|request)\.(?:on|addListener)\s*\(\s*['"]data['"]/g;
  let m;
  while ((m = dataOnRe.exec(code)) !== null) {
    const openIdx = code.indexOf('(', m.index);
    if (openIdx === -1) continue;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    const destroyRe = new RegExp(`\\b(?:${m[1]}|req|request)\\.destroy\\s*\\(`);
    if (destroyRe.test(call.content)) {
      return 'req.destroy() inside req.on("data") tears down socket before 413 response flushes (use req.pause()/req.resume() draining)';
    }
  }

  const hasBodyReadContext =
    /\b(?:req|request)\.(?:on|addListener)\s*\(\s*['"]data['"]/.test(code) ||
    (/content-length/i.test(code) && /\b413\b/.test(code));
  if (hasBodyReadContext) {
    const pauseRe = /\b(req|request)\.pause\s*\(/g;
    while ((m = pauseRe.exec(code)) !== null) {
      const varName = m[1];
      const win = code.slice(Math.max(0, m.index - 280), Math.min(code.length, m.index + 280));
      const hasDrainResume = new RegExp(`\\b(?:${varName}|req|request)\\.resume\\s*\\(`).test(win);
      if (hasDrainResume) continue;
      const hasRemoveErrorListener = new RegExp(
        `\\b(?:${varName}|req|request)\\.(?:removeListener|off)\\s*\\(\\s*['"]error['"]`
      ).test(win);
      const has413 = /\b413\b/.test(win);
      if (hasRemoveErrorListener) {
        return 'req.pause() paired with req.removeListener("error") without req.resume() draining causes unhandled stream errors/TCP RST';
      }
      if (has413) {
        return 'req.pause() on 413 payload limit without req.resume() draining leaves unread bytes in TCP buffer (use req.resume() to drain)';
      }
    }
  }

  return null;
}

function checkUnsafeSsrfFetchOrDateRollover(code, ext, isTest) {
  const lowerExt = String(ext || '').toLowerCase();
  if (isTest || !JS_TS_EXTENSIONS.has(lowerExt)) return null;

  // (a) SSRF-validated fetch()/fetchImpl() without redirect: 'manual' | 'error'
  const hasSsrfContext = /isPrivate|isBlocked|ssrf|169\.254|webhook.*url|allowlist.*url/i.test(code);
  if (hasSsrfContext) {
    const hasSafeRedirect = /\bredirect\s*:\s*['"`](?:manual|error)['"`]/i.test(code);
    if (!hasSafeRedirect) {
      const fetchRe = /(?<!\bfunction\s+)(?<![\w$])(?:fetch|fetchImpl)\s*\(/g;
      let m;
      while ((m = fetchRe.exec(code)) !== null) {
        const openIdx = m.index + m[0].length - 1;
        const call = extractBalanced(code, openIdx, '(', ')');
        if (!call) continue;
        // Skip function/method declarations (`fetchImpl(url) {` or `fetchImpl(url): Promise<...> {`)
        const afterParen = code.slice(call.end + 1).trimStart();
        if (afterParen.startsWith('{') || /^:\s*[\w$<>,\s|[\]]+\s*\{/.test(afterParen)) continue;
        const firstArg = splitTopLevelArgs(call.content)[0] || '';
        if (firstArg && !isPureStringLiteral(firstArg)) {
          return 'SSRF-validated fetch()/fetchImpl() without redirect: "manual" or "error" (3xx redirect bypass risk)';
        }
      }
    }
  }

  // (b) Bare Date.parse() on calendar date vars without strict YYYY-MM-DD round-trip check
  const dateParseRe = /\bDate\.parse\s*\(/g;
  let m;
  while ((m = dateParseRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    if (/\b(?:due_?date|birth_?date|date_?str|iso_?date)\b/i.test(call.content)) {
      const hasIsoDatePattern = /\\d\{4\}[^/\n]{0,6}\\d\{2\}[^/\n]{0,6}\\d\{2\}|YYYY-MM-DD/.test(code);
      const hasCalendarRoundTrip =
        /\b(?:getUTCFullYear|getUTCMonth|getUTCDate)\b/.test(code) ||
        /\.toISOString\s*\(\s*\)\s*(?:\.\s*(?:slice|startsWith|substring|split)\s*\(|===|!==)/.test(code);
      if (!hasIsoDatePattern || !hasCalendarRoundTrip) {
        return 'bare Date.parse() on calendar date without YYYY-MM-DD round-trip check (V8 silent rollover bug)';
      }
    }
  }

  return null;
}

function checkServerFingerprintOrStackLeak(code, ext, isTest) {
  if (isTest) return null;

  // 1. Production HTTP responses leaking raw .stack (err.stack / error.stack / e.stack / stack: x.stack)
  const resLeakRe = /\bres\.(?:status\s*\([^)]*\)\s*\.)?(?:json|send|end)\s*\(/g;
  let m;
  while ((m = resLeakRe.exec(code)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (
      call &&
      (/\b(?:[a-zA-Z_$][\w$]*(?:err|error|ex|exc|exception)|e|err|error)\.stack\b/i.test(call.content) ||
        /\bstack\s*:\s*[a-zA-Z_$][\w$]*\.stack\b/i.test(call.content))
    ) {
      return 'HTTP response leaks stack trace (.stack) in production response';
    }
  }

  // 2. Express server entrypoints calling express() without disabling x-powered-by
  const lowerExt = String(ext || '').toLowerCase();
  if (JS_TS_EXTENSIONS.has(lowerExt) && /\bexpress\s*\(\s*\)/.test(code)) {
    const bindsServer =
      /\b[a-zA-Z_$][\w$]*\.listen\s*\(/.test(code) ||
      /\bcreateServer\s*\(\s*(?:[^,)]+,\s*)?[a-zA-Z_$][\w$]*\s*\)/.test(code);
    if (bindsServer) {
      const disablesPoweredBy =
        /\.disable\s*\(\s*['"]x-powered-by['"]\s*\)/i.test(code) ||
        /\.set\s*\(\s*['"]x-powered-by['"]\s*,\s*false\s*\)/i.test(code) ||
        /\bhelmet\s*\(/.test(code);
      if (!disablesPoweredBy) {
        return "Express server calls express() without app.disable('x-powered-by') or helmet()";
      }
    }
  }

  return null;
}

const SECRET_COMPARE_NAME =
  '(?:signature|expected[_]?sig|computed[_]?sig|hmac|digest|webhook[_]?secret|api[_]?key|expected[_]?token|provided[_]?token)';

function checkTimingUnsafeSecretCompare(code, isTest) {
  if (isTest) return null;

  const lhsRe = new RegExp(
    `(?<!\\btypeof\\s)(?<![\\w$.])(?:[a-zA-Z0-9_$.]*?(?:${SECRET_COMPARE_NAME}))\\b\\s*(?:===|!==|==(?!=)|!=(?!=))(?!\\s*(?:null\\b|undefined\\b|None\\b|true\\b|false\\b|''|""|\`\`))\\s*([^\\s;,\\)\\]}]+)`,
    'gi'
  );
  let m;
  while ((m = lhsRe.exec(code)) !== null) {
    const prefix = code.slice(Math.max(0, m.index - 12), m.index);
    if (/\btypeof\s*$/.test(prefix)) continue;
    return 'timing-unsafe secret/token comparison using ==/=== (use timingSafeEqual / compare_digest / hash_equals)';
  }

  const rhsRe = new RegExp(
    `\\b(?!null\\b|undefined\\b|None\\b|true\\b|false\\b|typeof\\b)(?:[a-zA-Z0-9_$.[\\]'"\`]+)\\s*(?:===|!==|==(?!=)|!=(?!=))\\s*(?:[a-zA-Z0-9_$.]*?(?:${SECRET_COMPARE_NAME}))\\b(?!\\s*\\.)`,
    'gi'
  );
  while ((m = rhsRe.exec(code)) !== null) {
    const raw = m[0].trim();
    if (/^(?:''|""|``)\s*(?:===|!==|==|!=)/.test(raw)) continue;
    const prefix = code.slice(Math.max(0, m.index - 12), m.index);
    if (/\btypeof\s*$/.test(prefix)) continue;
    return 'timing-unsafe secret/token comparison using ==/=== (use timingSafeEqual / compare_digest / hash_equals)';
  }

  return null;
}

function isInsideTryBlock(code, targetIndex) {
  const tryRe = /\btry\s*\{/g;
  let m;
  while ((m = tryRe.exec(code)) !== null) {
    if (m.index > targetIndex) break;
    const openBrace = m.index + m[0].length - 1;
    const block = extractBalanced(code, openBrace, '{', '}');
    if (block && targetIndex > block.start && targetIndex < block.end) {
      return true;
    }
  }
  return false;
}

function checkUncaughtUrlParseOrMissingCt(code, ext, isTest) {
  const lowerExt = String(ext || '').toLowerCase();
  if (isTest || !JS_TS_EXTENSIONS.has(lowerExt)) return null;

  // Applies ONLY to raw node:http / http.createServer files (not Express/Fastify/Koa/Hono)
  if (!/\bcreateServer\s*\(/.test(code)) return null;
  const usesHttpFramework =
    /['"](?:express|fastify|koa|@koa\/router|hono)(?:\/[^'"]*)?['"]/i.test(code) ||
    /\b(?:express|fastify)\s*\(|\bnew\s+(?:Koa|Hono)\s*\(/.test(code);
  if (usesHttpFramework) return null;
  if (
    /\b(?:net|tls)\.createServer\s*\(/.test(code) &&
    !/\bhttps?\.createServer\s*\(|['"](?:node:)?https?['"]/.test(code)
  ) {
    return null;
  }

  // Sub-check A: Uncaught new URL(req.url, ...) outside try { ... }
  const newUrlRe = /\bnew\s+URL\s*\(\s*(?:req|request)\.url\b/g;
  let m;
  while ((m = newUrlRe.exec(code)) !== null) {
    if (!isInsideTryBlock(code, m.index)) {
      return 'raw node:http new URL(req.url, ...) outside try/catch throws uncaught TypeError (500 instead of 400)';
    }
  }

  // Sub-check B: Missing Content-Type check before JSON.parse on mutating raw HTTP body (POST/PATCH/PUT)
  const handlesMutatingMethod = /['"`](?:POST|PATCH|PUT)['"`]/.test(code);
  const callsJsonParse = /\bJSON\.parse\s*\(/.test(code);
  if (handlesMutatingMethod && callsJsonParse) {
    const checksIncomingContentType =
      /\b(?:req|request)\.headers\??\.?\[\s*['"`]content-type['"`]\s*\]/i.test(code) ||
      /['"`]content-type['"`]\s*:\s*[a-zA-Z_$][\w$]*[^;}\n]*\}\s*=\s*(?:req|request)\.headers\b/i.test(code) ||
      /\bheaders\??\.?\[\s*['"`]content-type['"`]\s*\](?!\s*=(?!=))/i.test(code) ||
      /(?:includes|startsWith|match|test|indexOf)\s*\(\s*['"`\/][^)\n]*application\/json/i.test(code) ||
      /\/[^/\n]*application\\\/json[^/\n]*\/[a-z]*\s*\.(?:test|exec)\s*\(/i.test(code) ||
      /(?:===|!==|==|!=)\s*['"`]application\/json['"`]/i.test(code) ||
      /['"`]application\/json['"`]\s*(?:===|!==|==|!=)/i.test(code) ||
      /\b(?:check|assert|require|validate|verify|is|has|parse)[\w]*ContentType\s*\(/i.test(code);
    if (!checksIncomingContentType) {
      return 'raw node:http mutating handler (POST/PATCH/PUT) calls JSON.parse() without checking incoming Content-Type header';
    }
  }

  return null;
}

function scanFileContent(content, ext, filePath = '') {
  const isTest = isTestFile(filePath);
  const { code, comments } = stripCommentsAndExtract(content, ext);
  const checks = [
    ['sql-injection', checkSqlInjection(code)],
    ['unsanitized-xss', checkUnsanitizedXss(code)],
    ['command-injection', checkCommandInjection(code, isTest)],
    ['unsafe-deserialization', checkUnsafeDeserialization(code, isTest)],
    ['cors-wildcard-credentials', checkCorsWildcardCredentials(code)],
    ['secret-or-weak-crypto', checkSecretOrWeakCrypto(code, isTest)],
    ['http-cookie-or-header-hygiene', checkHttpCookieOrHeaderHygiene(code)],
    ['backend-data-antipattern', checkBackendDataAntipattern(code, content, isTest)],
    ['vacuous-or-gamed-test', checkVacuousOrGamedTest(code, isTest)],
    ['build-suppression-hack', checkBuildSuppressionHack(code, comments, ext, isTest)],
    ['missing-security-headers', checkMissingSecurityHeaders(code, ext, filePath, isTest)],
    ['unsafe-req-destroy-on-data', checkUnsafeReqDestroyOnData(code, ext, isTest)],
    ['unsafe-ssrf-fetch-or-date-rollover', checkUnsafeSsrfFetchOrDateRollover(code, ext, isTest)],
    ['server-fingerprint-or-stack-leak', checkServerFingerprintOrStackLeak(code, ext, isTest)],
    ['timing-unsafe-secret-compare', checkTimingUnsafeSecretCompare(code, isTest)],
    ['uncaught-url-parse-or-missing-ct', checkUncaughtUrlParseOrMissingCt(code, ext, isTest)],
  ];
  const findings = [];
  for (const [rule, detail] of checks) {
    if (detail) findings.push({ rule, detail });
  }
  return findings;
}

function formatSummary(fileFindings) {
  return fileFindings
    .slice(0, 6)
    .map(entry => `${entry.file} [${entry.rules.map(r => `${r.rule}: ${r.detail}`).join('; ')}]`)
    .join(' | ');
}

function formatCleanOutput(opts) {
  if (opts.json) {
    return JSON.stringify({ ok: true, phase: opts.phase, hook: opts.hook, filesScanned: 0, findings: [] }) + '\n';
  }
  if (opts.hook === 'antigravity') return '{}\n';
  if (!opts.hook) return 'harness-code-gate: PASS (0 files scanned)\n';
  return '';
}

const _memScanCache = new Map();
let _cachedRuleHash = null;

function getRuleHash() {
  if (_cachedRuleHash) return _cachedRuleHash;
  try {
    const crypto = require('node:crypto');
    _cachedRuleHash = crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex').slice(0, 16);
  } catch {
    _cachedRuleHash = 'unknown';
  }
  return _cachedRuleHash;
}

function loadDiskScanCache(workspaceRoot) {
  const harnessDir = path.join(workspaceRoot, '.harness');
  if (!fs.existsSync(harnessDir)) return { cachePath: null, data: {} };
  const cachePath = path.join(harnessDir, '.code-gate-cache.json');
  try {
    if (!fs.existsSync(cachePath)) return { cachePath, data: {} };
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.ruleHash === getRuleHash() && parsed.entries && typeof parsed.entries === 'object') {
      return { cachePath, data: parsed.entries };
    }
  } catch {
    // Ignore corrupt cache
  }
  return { cachePath, data: {} };
}

function saveDiskScanCache(cachePath, entries) {
  if (!cachePath) return;
  try {
    const pruned = {};
    let count = 0;
    for (const [k, v] of Object.entries(entries)) {
      if (count >= 500) break;
      if (v && Array.isArray(v.rules)) {
        pruned[k] = v;
        count++;
      }
    }
    fs.writeFileSync(cachePath, JSON.stringify({ ruleHash: getRuleHash(), entries: pruned }) + '\n', 'utf8');
  } catch {
    // Non-fatal cache write
  }
}

function runGate(rawOpts, stdinObj = null, workspaceRootOverride = null) {
  const opts = {
    hook: rawOpts?.hook ?? null,
    phase: rawOpts?.phase ?? 'stop',
    files: Array.isArray(rawOpts?.files) ? rawOpts.files : [],
    json: Boolean(rawOpts?.json),
    statusLines: Array.isArray(rawOpts?.statusLines) ? rawOpts.statusLines : null,
  };
  try {
    if (opts.phase === 'stop' && opts.files.length === 0 && shouldBypassStop(stdinObj)) {
      return {
        exitCode: 0,
        stdout: formatCleanOutput(opts),
        result: { ok: true, phase: opts.phase, hook: opts.hook, filesScanned: 0, findings: [] },
      };
    }
    if (opts.phase === 'post-edit' && opts.files.length === 0 && isNonApplyEditsMcpCall(stdinObj)) {
      return {
        exitCode: 0,
        stdout: formatCleanOutput(opts),
        result: { ok: true, phase: opts.phase, hook: opts.hook, filesScanned: 0, findings: [] },
      };
    }

    const workspaceRoot = workspaceRootOverride ? path.resolve(workspaceRootOverride) : resolveWorkspaceRoot(stdinObj);
    const targets = discoverFiles(opts, stdinObj, workspaceRoot);

    const fileFindings = [];
    const ruleHash = targets.length > 0 ? getRuleHash() : null;
    const diskCache = targets.length > 0 ? loadDiskScanCache(workspaceRoot) : { cachePath: null, data: {} };
    let diskCacheDirty = false;

    for (const target of targets) {
      let stat;
      try {
        stat = fs.statSync(target.abs);
      } catch {
        continue;
      }
      const cacheKey = `${process.platform === 'win32' ? target.abs.toLowerCase() : target.abs}|${target.testHint}`;
      const memHit = _memScanCache.get(cacheKey);
      let rules = null;
      if (memHit && memHit.ruleHash === ruleHash && memHit.mtimeMs === stat.mtimeMs && memHit.size === stat.size) {
        rules = memHit.rules;
      } else {
        const diskHit = diskCache.data[cacheKey];
        if (diskHit && diskHit.mtimeMs === stat.mtimeMs && diskHit.size === stat.size && Array.isArray(diskHit.rules)) {
          rules = diskHit.rules;
          _memScanCache.set(cacheKey, { ruleHash, mtimeMs: stat.mtimeMs, size: stat.size, rules });
        }
      }
      if (!rules) {
        let content;
        try {
          content = fs.readFileSync(target.abs, 'utf8');
        } catch {
          continue;
        }
        const ext = path.extname(target.abs).toLowerCase();
        rules = scanFileContent(content, ext, target.testHint);
        _memScanCache.set(cacheKey, { ruleHash, mtimeMs: stat.mtimeMs, size: stat.size, rules });
        if (diskCache.cachePath) {
          diskCache.data[cacheKey] = { mtimeMs: stat.mtimeMs, size: stat.size, rules };
          diskCacheDirty = true;
        }
      }
      if (rules.length > 0) {
        fileFindings.push({ file: target.display, rules });
      }
    }
    if (diskCacheDirty && diskCache.cachePath) {
      saveDiskScanCache(diskCache.cachePath, diskCache.data);
    }

    const result = {
      ok: fileFindings.length === 0,
      phase: opts.phase,
      hook: opts.hook,
      filesScanned: targets.length,
      findings: fileFindings,
    };

    if (opts.json) {
      return {
        exitCode: opts.hook ? 0 : fileFindings.length === 0 ? 0 : 1,
        stdout: JSON.stringify(result, null, 2) + '\n',
        result,
      };
    }

    if (fileFindings.length === 0) {
      let stdout = '';
      if (opts.hook === 'antigravity') stdout = '{}\n';
      else if (!opts.hook) {
        stdout = `harness-code-gate: PASS (${targets.length} file${targets.length === 1 ? '' : 's'} scanned)\n`;
      }
      return { exitCode: 0, stdout, result };
    }

    const summary = formatSummary(fileFindings);

    if (!opts.hook) {
      return {
        exitCode: 1,
        stdout: `harness-code-gate: FAIL (${fileFindings.length} file${fileFindings.length === 1 ? '' : 's'}): ${summary}\n`,
        result,
      };
    }

    if (opts.phase === 'post-edit') {
      const payload = {
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `harness-code-gate: ${summary}`,
        },
      };
      return { exitCode: 0, stdout: JSON.stringify(payload) + '\n', result: { ...result, ...payload } };
    }

    // Stop phase (blocking)
    const decision = opts.hook === 'antigravity' ? 'continue' : 'block';
    const payload = {
      decision,
      reason: `harness-code-gate failed: ${summary}`,
    };
    return { exitCode: 0, stdout: JSON.stringify(payload) + '\n', result: { ...result, ...payload } };
  } catch {
    return {
      exitCode: 0,
      stdout: opts.hook === 'antigravity' ? '{}\n' : '',
      result: { ok: true, phase: opts.phase, hook: opts.hook, filesScanned: 0, findings: [] },
    };
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  try {
    const rawStdin = (!opts.hook || opts.files.length > 0) ? '' : await readStdin(STDIN_TIMEOUT_MS);
    const stdinObj = parseJsonSafe(rawStdin);
    const outcome = runGate(opts, stdinObj);
    if (outcome.stdout) process.stdout.write(outcome.stdout);
    process.exit(outcome.exitCode);
  } catch {
    if (opts.hook === 'antigravity') {
      process.stdout.write('{}\n');
    }
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  scanFileContent,
  stripComments,
  stripCommentsAndExtract,
  isTestFile,
  isNonApplyEditsMcpCall,
  extractPostEditCandidates,
  runGate,
  main,
};
