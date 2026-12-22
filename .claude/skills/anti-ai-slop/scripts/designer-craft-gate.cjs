#!/usr/bin/env node
/**
 * Cross-edition deterministic Designer Craft & Slop Gate (32 checks)
 * (.agents/skills/anti-ai-slop/scripts/designer-craft-gate.cjs).
 *
 * Zero external dependencies. Fast (<60ms) static analysis across UI files
 * (.tsx, .jsx, .html, .htm, .css, .scss, .vue, .svelte, .astro).
 *
 * Usage:
 *   node designer-craft-gate.cjs --hook <antigravity|claude|codex> --phase <post-edit|stop> [--files f1,f2] [--json]
 *   node designer-craft-gate.cjs --phase stop [--files f1,f2] [--json]
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STDIN_TIMEOUT_MS = 1200;
const MAX_STDIN_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 512 * 1024;
const SCAN_CACHE_MAX_ENTRIES = 500;
const SCAN_CACHE_FILE = path.join(os.tmpdir(), 'agy-designer-craft-gate-cache.json');
const _scanMemCache = new Map();
let _diskCacheLoaded = false;
let _diskCache = null;
let _cachedRuleHash = null;
let _cachedRuleHashAt = 0;

const UI_EXTENSIONS = new Set([
  '.tsx',
  '.jsx',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.vue',
  '.svelte',
  '.astro',
]);

const MARKUP_EXTENSIONS = new Set([
  '.tsx',
  '.jsx',
  '.html',
  '.htm',
  '.vue',
  '.svelte',
  '.astro',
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
  'taste',
]);

const STOP_BYPASS_REASONS = new Set([
  'USER_CANCELED',
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
]);

const AI_CLICHE_PATTERNS = [
  { label: 'elevate', re: /\belevate(?:s|d|ing)?\b/gi },
  { label: 'seamless', re: /\bseamless(?:ly)?\b/gi },
  { label: 'delve', re: /\bdelve(?:s|d|ing)?\b/gi },
  { label: 'unleash', re: /\bunleash(?:es|ed|ing)?\b/gi },
  { label: 'revolutionize', re: /\brevolutioniz(?:e|es|ed|ing)\b/gi },
  { label: 'supercharge', re: /\bsupercharg(?:e|es|ed|ing)\b/gi },
  { label: 'game-changer', re: /\bgame[\s-]changer\b/gi },
  { label: 'cutting-edge', re: /\bcutting[\s-]edge\b/gi },
  { label: 'next-gen', re: /\bnext[\s-]gen\b/gi },
  { label: 'empower your', re: /\bempower\s+your\b/gi },
  { label: 'transform your', re: /\btransform\s+your\b/gi },
  { label: 'unlock the power', re: /\bunlock\s+the\s+power\b/gi },
  { label: 'reimagine', re: /\breimagin(?:e|es|ed|ing)\b/gi },
];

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

function isUiFile(filePath) {
  return UI_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function normalizeCandidate(filePath, baseDir) {
  if (!filePath || typeof filePath !== 'string') return null;
  const abs = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(baseDir, filePath);
  if (!isUiFile(abs)) return null;
  const rel = path.relative(baseDir, abs);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    if (isIgnoredRelativePath(rel)) return null;
  } else {
    const posix = abs.split(path.sep).join('/');
    if (/(?:^|\/)(?:\.agents|\.claude|\.codex|node_modules|dist|\.next|build|scratch|taste)\//.test(posix)) {
      return null;
    }
  }
  let stat;
  try {
    stat = fs.statSync(abs);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
  } catch {
    return null;
  }
  return {
    abs,
    display: (rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(abs))
      .split(path.sep)
      .join('/'),
    mtimeMs: stat.mtimeMs,
    size: stat.size,
  };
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

  // Stop phase: collect git-modified & untracked UI files (pure-fs git root lookup avoids extra git spawn)
  const repoRoot = opts.repoRoot ? path.resolve(opts.repoRoot) : findGitRootFast(workspaceRoot);
  if (!repoRoot) {
    return out;
  }
  let statusLines;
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
 * Strip JS/CSS/HTML comments while keeping string literals (such as https:// URLs) intact.
 * Preserves newlines so line offsets remain stable.
 */
function stripComments(source, isMarkup) {
  let out = '';
  const len = source.length;
  let i = 0;
  let quote = null;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (isMarkup && ch === '<' && source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }

    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }

    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i + 2);
      const stop = end === -1 ? len : end;
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

/** Extract balanced delimiter blocks starting from the index of openChar ('{' or '('). */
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

/** Extract JSX/HTML opening tags accurately even when attributes contain arrow functions (`=>`). */
function extractOpenTags(code, tagNameSet) {
  const tags = [];
  const tagStartRe = /<([a-zA-Z][a-zA-Z0-9-]*)(?=[\s/>])/g;
  let m;
  while ((m = tagStartRe.exec(code)) !== null) {
    const tagName = m[1].toLowerCase();
    if (!tagNameSet.has(tagName)) continue;
    let i = m.index + m[0].length;
    let braceDepth = 0;
    let quote = null;
    while (i < code.length) {
      const ch = code[i];
      if (quote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        i++;
        continue;
      }
      if (ch === '{') {
        braceDepth++;
        i++;
        continue;
      }
      if (ch === '}') {
        if (braceDepth > 0) braceDepth--;
        i++;
        continue;
      }
      if (ch === '>' && braceDepth === 0) {
        const raw = code.slice(m.index, i + 1);
        const selfClosing = raw.endsWith('/>');
        tags.push({
          name: tagName,
          start: m.index,
          end: i + 1,
          attrs: code.slice(m.index + m[0].length, selfClosing ? i - 1 : i),
          raw,
          selfClosing,
        });
        break;
      }
      i++;
    }
  }
  return tags;
}

/** Strip `@media (...prefers-reduced-motion...) { ... }` blocks from CSS/SCSS. */
function stripReducedMotionMediaBlocks(code) {
  const re = /@media\s*\([^)]*prefers-reduced-motion[^)]*\)\s*\{/gi;
  let result = '';
  let lastIdx = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    const braceIdx = m.index + m[0].length - 1;
    const block = extractBalanced(code, braceIdx, '{', '}');
    if (!block) break;
    result += code.slice(lastIdx, m.index);
    lastIdx = block.end + 1;
    re.lastIndex = lastIdx;
  }
  result += code.slice(lastIdx);
  return result;
}

const LAYOUT_CSS_PROP_RE =
  /(?<![a-zA-Z0-9_-])(?:width|height|top|left|right|bottom|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?)\s*:/i;

const LAYOUT_JS_PROP_RE =
  /(?<![a-zA-Z0-9_$-])(?:width|height|top|left|right|bottom|margin(?:Top|Right|Bottom|Left)?|padding(?:Top|Right|Bottom|Left)?)\s*:/;

const LAYOUT_TRANSITION_PROP_RE =
  /\btransition(?:-property)?\s*:\s*[^;}\n]*(?<![a-zA-Z0-9_-])(?:width|height|top|left|right|bottom|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?)(?![a-zA-Z0-9_-])/i;

// ============================================================================
// 32 Deterministic 0%-FP Rules
// ============================================================================

function checkAiNeonSlop(code) {
  const neonColorRe =
    /(?:(?:bg|from|via|to|shadow|border|ring)-(?:purple|violet|fuchsia|indigo)-(?:[4-9]00)|#(?:8b5cf6|a855f7|9333ea|7c3aed|6366f1|d946ef|c084fc|a78bfa)\b|rgba?\(\s*(?:139,\s*92,\s*246|168,\s*85,\s*247|147,\s*51,\s*234|124,\s*58,\s*237|99,\s*102,\s*241|217,\s*70,\s*239))/i;

  // 1. Neon purple/violet/fuchsia glow orb
  const blurOrbRe = /(?:blur-(?:2xl|3xl|\[(?:[4-9]\d|\d{3,})px\])|filter\s*:\s*blur\((?:[4-9]\d|\d{3,})px\))/gi;
  let m;
  while ((m = blurOrbRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 220), Math.min(code.length, m.index + 260));
    if (neonColorRe.test(win)) {
      return 'neon purple/violet glow orb detected';
    }
  }

  // 2. Rainbow/neon gradient text
  const clipTextRe = /(?:\bbg-clip-text\b|(?:(?:-webkit-)?background-clip)\s*:\s*text\b)/gi;
  const neonGradRe =
    /(?:(?:from|via|to)-(?:purple|violet|fuchsia|pink|indigo|cyan)-(?:[3-9]00)|#(?:8b5cf6|a855f7|9333ea|7c3aed|6366f1|d946ef|ec4899|06b6d4)\b)/i;
  while ((m = clipTextRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 260), Math.min(code.length, m.index + 260));
    if (neonGradRe.test(win)) {
      return 'neon/rainbow gradient text (bg-clip-text) detected';
    }
  }

  // 3. Dark neon purple glassmorphism
  const glassRe = /(?:\bbackdrop-blur(?:-\w+)?\b|backdrop-filter\s*:\s*blur\()/gi;
  while ((m = glassRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 260), Math.min(code.length, m.index + 260));
    if (neonColorRe.test(win)) {
      return 'neon purple glassmorphism detected';
    }
  }

  return null;
}

function checkBannedGenericFont(code) {
  if (
    /family=(?:Inter|Roboto|Open\+Sans|Open%20Sans|Lato)\b/i.test(code) ||
    /import\s*\{[^}]*\b(?:Inter|Roboto|Open_Sans|Lato)\b[^}]*\}\s*from\s*['"]next\/font\/google['"]/.test(code) ||
    /@fontsource\/(?:inter|roboto|open-sans|lato)\b/i.test(code) ||
    /font-family\s*:\s*['"]?(?:Inter|Roboto|Open Sans|Lato|Arial)\b/i.test(code) ||
    /fontFamily\s*:\s*['"`]['"]?(?:Inter|Roboto|Open Sans|Lato|Arial)\b/i.test(code) ||
    /font-\[['"]?(?:Inter|Roboto|Open_Sans|Lato|Arial)\b/i.test(code)
  ) {
    return 'banned generic font (Inter/Roboto/Open Sans/Lato/Arial)';
  }

  const hasSpaceGrotesk = /\bSpace[\s_+]+Grotesk\b/i.test(code);
  const hasThreeColGrid =
    /\bgrid-cols-3\b/.test(code) || /grid-template-columns\s*:\s*repeat\(\s*3\s*,/i.test(code);
  const hasCardBoilerplate =
    /\brounded-(?:lg|xl|2xl)\b/.test(code) && /\b(?:border|shadow)\b/.test(code);

  if (hasSpaceGrotesk && hasThreeColGrid && hasCardBoilerplate) {
    return 'Space Grotesk paired with generic 3-column SaaS card grid';
  }

  return null;
}

function checkStarkBwOrClicheCopy(code, isMarkup) {
  const hasPureBlack = /#000000(?![0-9a-fA-F])|#000(?![0-9a-fA-F])|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)/i.test(code);
  const hasPureWhite = /#ffffff(?![0-9a-fA-F])|#fff(?![0-9a-fA-F])|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)/i.test(code);
  if (hasPureBlack && hasPureWhite) {
    return 'pure #000/#000000 paired with pure #fff/#ffffff (use warm/tinted surfaces)';
  }

  if (!isMarkup) return null;

  // Strip import lines and JSX/HTML tags so code identifiers do not false-positive
  const visible = code
    .replace(/^\s*import\s+[^\n]*$/gm, '')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ');

  const hits = [];
  for (const { label, re } of AI_CLICHE_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(visible)) hits.push(label);
  }
  if (hits.length >= 2) {
    return `AI-slop marketing cliches in UI copy (${hits.slice(0, 4).join(', ')})`;
  }
  return null;
}

function checkLayoutThrashMotion(code) {
  if (/\btransition\s*:\s*['"]?all\b/i.test(code) || /\btransition-all\b/.test(code)) {
    return 'transition: all / transition-all (animate compositor properties only)';
  }

  if (LAYOUT_TRANSITION_PROP_RE.test(code)) {
    return 'CSS transition animates layout property (width/height/top/left/margin/padding)';
  }

  // @keyframes blocks
  const kfRe = /@keyframes\s+[\w-]+\s*\{/gi;
  let m;
  while ((m = kfRe.exec(code)) !== null) {
    const block = extractBalanced(code, m.index + m[0].length - 1, '{', '}');
    if (block && LAYOUT_CSS_PROP_RE.test(block.content)) {
      return '@keyframes animates layout property (width/height/top/left/margin/padding)';
    }
  }

  // gsap.to / gsap.from / gsap.fromTo
  const gsapRe = /\bgsap\.(?:to|from|fromTo)\s*\(/g;
  while ((m = gsapRe.exec(code)) !== null) {
    const call = extractBalanced(code, m.index + m[0].length - 1, '(', ')');
    if (call && LAYOUT_JS_PROP_RE.test(call.content)) {
      return 'GSAP tween animates layout property (use x/y/scale/opacity)';
    }
  }

  // Motion animate={{ ... }}
  const animateRe = /\banimate\s*=\s*\{\s*\{/g;
  while ((m = animateRe.exec(code)) !== null) {
    const braceIdx = code.indexOf('{', m.index + m[0].length - 1);
    const obj = extractBalanced(code, braceIdx, '{', '}');
    if (obj && LAYOUT_JS_PROP_RE.test(obj.content)) {
      return 'Motion animate={{ ... }} animates layout property (use transform/opacity)';
    }
  }

  return null;
}

function checkMissingReducedMotion(code) {
  const runsAnimation =
    /\bgsap\.(?:to|from|fromTo|timeline)\s*\(|<motion\.[A-Za-z]|\buseAnimate\s*\(|@keyframes\s+[\w-]+|\banimate\s*=\s*\{\s*\{/.test(
      code
    );
  if (!runsAnimation) return null;

  const hasGuard =
    /prefers-reduced-motion|\breducedMotion\b|\buseReducedMotion\b|\bMotionConfig\b|\bgsap\.matchMedia\b|\bm-enter\b|\bdata-m-loop\b/.test(
      code
    );
  if (!hasGuard) {
    return 'active animation without reduced-motion guard (prefers-reduced-motion / MotionConfig / useReducedMotion / gsap.matchMedia)';
  }
  return null;
}

function checkViewportOrScrollTrap(code) {
  const has100vh =
    /\b(?:min-|max-)?h-\[100vh\]|:\s*['"`]?100vh\b/i.test(code);
  const hasModernVh = /\b100[ds]vh\b/i.test(code);
  if (has100vh && !hasModernVh) {
    return '100vh viewport trap without 100dvh/100svh';
  }

  const hasScrollListener = /\baddEventListener\s*\(\s*['"]scroll['"]/.test(code);
  if (hasScrollListener && !/\brequestAnimationFrame\b/.test(code)) {
    const readsLayout =
      /\b(?:offsetTop|offsetHeight|offsetWidth|offsetLeft|getBoundingClientRect|scrollHeight|clientHeight)\b/.test(
        code
      );
    const mutatesStyle = /\.style\./.test(code);
    if (readsLayout || mutatesStyle) {
      return 'unguarded scroll listener reading layout or mutating .style without requestAnimationFrame';
    }
  }
  return null;
}

function checkA11yDefect(code, isMarkup) {
  const defects = [];

  // 1. outline-none / outline: none without focus-visible
  if (/\boutline-none\b/.test(code) && !/focus-visible:/.test(code)) {
    defects.push('outline-none without focus-visible');
  } else if (/\boutline\s*:\s*['"]?(?:none|0)\b/i.test(code) && !/:focus-visible\b/.test(code)) {
    defects.push('outline: none/0 without :focus-visible');
  }

  if (isMarkup) {
    const tags = extractOpenTags(code, new Set(['div', 'span', 'img', 'button', 'a']));

    for (const tag of tags) {
      if (tag.name === 'div' || tag.name === 'span') {
        if (/\bonClick\s*=|\bonclick\s*=/i.test(tag.attrs)) {
          const hasRole = /\brole\s*=/i.test(tag.attrs);
          const hasKey = /\b(?:onKeyDown|onKeyUp|onkeydown|onkeyup)\s*=/i.test(tag.attrs);
          if (!hasRole || !hasKey) {
            defects.push(`<${tag.name} onClick> missing role or keyboard handler`);
            break;
          }
        }
      }
    }

    for (const tag of tags) {
      if (tag.name === 'img') {
        if (!/\balt\s*=/i.test(tag.attrs) && !/\{\s*\.\.\./.test(tag.attrs)) {
          defects.push('<img> missing alt attribute');
          break;
        }
      }
    }

    let flaggedTinyButton = false;
    let flaggedTinyLink = false;
    for (const tag of tags) {
      if (tag.name !== 'button' && tag.name !== 'a') continue;
      if (tag.name === 'button' && flaggedTinyButton) continue;
      if (tag.name === 'a' && flaggedTinyLink) continue;

      // Undersized explicit button or <a> interactive link (< 44px touch target)
      const hasMin44 =
        /\bmin-[wh]-\[(?:4[4-9]|[5-9]\d)px\]|\bmin-[wh]-1[1-9]\b|min-?(?:width|height)\s*:\s*['"]?(?:4[4-9]|[5-9]\d)px|min(?:Width|Height)\s*:\s*(?:['"]?(?:4[4-9]|[5-9]\d)px|\b(?:4[4-9]|[5-9]\d)\b)/i.test(
          tag.attrs
        );
      if (!hasMin44) {
        const tinyBoxTw =
          /\b(?:w-[456]|size-[456])\b/.test(tag.attrs) && /\b(?:h-[456]|size-[456])\b/.test(tag.attrs);
        const tinyTw =
          tinyBoxTw ||
          /\bh-\[(?:1\d|2\d|3[0-6])px\]/.test(tag.attrs) ||
          /\bw-\[(?:1\d|2[0-8])px\]/.test(tag.attrs);
        const tinyInline =
          /(?<![a-zA-Z0-9_-])height\s*:\s*(?:['"]?(?:1\d|2\d|3[0-6])px['"]?|\b(?:1\d|2\d|3[0-6])\b(?!\s*%))/i.test(
            tag.attrs
          ) ||
          (tag.name === 'button' &&
            /(?<![a-zA-Z0-9_-])width\s*:\s*(?:['"]?(?:1\d|2[0-8])px['"]?|\b(?:1\d|2[0-8])\b(?!\s*%))/i.test(
              tag.attrs
            ));
        if (tinyTw || tinyInline) {
          if (tag.name === 'button') {
            defects.push('undersized button (<44px touch target)');
            flaggedTinyButton = true;
          } else {
            defects.push('undersized <a> link (<44px touch target)');
            flaggedTinyLink = true;
          }
        }
      }
    }

    for (const tag of tags) {
      if (tag.name !== 'button' || tag.selfClosing) continue;
      if (/\b(?:aria-label|aria-labelledby|title)\s*=/i.test(tag.attrs)) continue;
      const closeIdx = code.indexOf('</button>', tag.end);
      if (closeIdx === -1) continue;
      const inner = code.slice(tag.end, closeIdx);
      if (/\bsr-only\b/.test(inner)) continue;
      const hasIcon = /<svg\b|<[A-Z][A-Za-z0-9]*Icon\b|<i\b/i.test(inner);
      if (!hasIcon) continue;
      const strippedInner = inner
        .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (!strippedInner) {
        defects.push('icon-only <button> missing aria-label/title');
        break;
      }
    }
  }

  return defects.length > 0 ? defects.slice(0, 3).join('; ') : null;
}

function checkFakePlaceholderMedia(code) {
  const m = /(via\.placeholder\.com|picsum\.photos|placehold\.co|\blorem\s+ipsum\b|\bhref\s*=\s*["']#["'])/i.exec(
    code
  );
  if (!m) return null;
  return `placeholder media/copy or dead link (${m[1]})`;
}

function checkCssAntiPattern(code) {
  const outsideReduced = stripReducedMotionMediaBlocks(code);
  const importantHits = outsideReduced.match(/!important\b/gi);
  if (importantHits && importantHits.length >= 3) {
    return `${importantHits.length}x !important outside prefers-reduced-motion`;
  }

  if (/\bz-index\s*:\s*(?:9999\d*|[1-9]\d{4,})\b|\bz-\[(?:9999\d*|[1-9]\d{4,})\]|\bzIndex\s*:\s*(?:9999\d*|[1-9]\d{4,})\b/.test(code)) {
    return 'excessive z-index (>= 9999)';
  }

  // overflow-x: hidden on html/body in CSS or markup
  const rootOverflowCssRe = /(?:^|[},;])\s*(?:html|body)(?:\s*,\s*(?:html|body))*\s*\{/gim;
  let m;
  while ((m = rootOverflowCssRe.exec(code)) !== null) {
    const block = extractBalanced(code, m.index + m[0].length - 1, '{', '}');
    if (block && /\boverflow-x\s*:\s*hidden\b/i.test(block.content)) {
      return 'overflow-x: hidden on html/body (use overflow-x: clip)';
    }
  }
  if (/<(?:html|body)\b[^>]*\boverflow-x-hidden\b/i.test(code)) {
    return 'overflow-x-hidden on html/body (use overflow-x-clip)';
  }

  return null;
}

function checkGsapMemoryLeak(code) {
  const hasUseEffect = /\buseEffect\s*\(/.test(code);
  const hasGsapCall = /(?:gsap\.(?:to|from|fromTo|timeline)|ScrollTrigger\.create)\s*\(/.test(code);
  if (!hasUseEffect || !hasGsapCall) return null;
  const hasCleanup = /\bgsap\.context\s*\(|\.revert\s*\(|\buseGSAP\s*\(/.test(code);
  if (!hasCleanup) {
    return 'GSAP/ScrollTrigger in useEffect without gsap.context()/revert()/useGSAP cleanup';
  }
  return null;
}

function checkLegacyMotionOrBloatedInline(code) {
  if (/\bfrom\s+['"]framer-motion['"]|\brequire\s*\(\s*['"]framer-motion['"]\s*\)/.test(code)) {
    return 'legacy framer-motion import (use motion/react)';
  }
  if (/\bstyle\s*=\s*\{\s*\{[^}]{220,}\}\s*\}/.test(code)) {
    return 'bloated inline style={{ ... }} (>=220 chars; move to CSS/tokens)';
  }
  return null;
}

const SYNTHETIC_PLACEHOLDER_RE =
  /\b(?:Sarah\s+Chen|Marcus\s+Williams|Elena\s+Rostova|Alex\s+Rivera|Jane\s+Doe|John\s+Doe|Acme\s+Corp|Nexus\s+AI|SmartFlow|Aura\s+Studio)\b/i;

const UNICODE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const GEOMETRIC_SYMBOL_EXEMPT_RE = /[→←↑↓×✓✔✕✖•—–]/g;

function checkEyebrowPillOrPing(code, isMarkup) {
  if (!isMarkup) return null;

  // 1. Floating rounded-full kicker/badge pill immediately preceding <h1 or <h2
  const headingRe = /<h[12](?=[\s>])/gi;
  let m;
  while ((m = headingRe.exec(code)) !== null) {
    const win = code.slice(Math.max(0, m.index - 400), m.index);
    const pillTags = extractOpenTags(win, new Set(['span', 'div', 'p']));
    for (const tag of pillTags) {
      if (/\bavatar\b/i.test(tag.attrs)) continue;
      const hasRoundedFull = /\brounded-full\b/.test(tag.attrs);
      const hasInline = /\binline-(?:flex|block)\b/.test(tag.attrs);
      const hasPx = /\bpx-[^\s"'`]+/.test(tag.attrs);
      const hasSurface = /\b(?:bg-|border(?:\b|-))/.test(tag.attrs);
      if (hasRoundedFull && hasInline && hasPx && hasSurface) {
        return 'floating rounded-full eyebrow/kicker pill immediately preceding <h1>/<h2>';
      }
    }
  }

  // 2. animate-ping / animate-pulse status dots inside hero/header/h1-h2/badge spans
  const pingRe = /\banimate-(?:ping|pulse)\b/g;
  while ((m = pingRe.exec(code)) !== null) {
    const localWin = code.slice(Math.max(0, m.index - 220), Math.min(code.length, m.index + 220));
    if (/\b(?:skeleton|loading|placeholder|shimmer)\b/i.test(localWin)) continue;

    const wideWin = code.slice(Math.max(0, m.index - 360), Math.min(code.length, m.index + 360));
    const isDot = /\b(?:rounded-full|w-[1-3]|h-[1-3]|size-[1-3])\b/.test(localWin);
    const isHeroOrBadge =
      /<(?:header|h1|h2)\b|\b(?:hero|badge|eyebrow|kicker|pill|status|live|available)\b/i.test(wideWin);
    if (m[0] === 'animate-ping' || (isDot && isHeroOrBadge)) {
      return `${m[0]} status dot in hero/header/badge (remove decorative pulsing dot)`;
    }
  }

  return null;
}

function checkSideTabAccentStripe(code, isMarkup) {
  const twStripeRe = /\b(?:border-l-[248]|border-l-\[[3-8]px\]|border-t-4)\b/;
  const cssStripeRe = /\bborder-left\s*:\s*[3-8]px\s+solid\b/i;
  const exemptAttrRe = /\brole\s*=\s*["'](?:alert|status)["']|\b(?:toast|callout|notice)\b/i;
  const exemptSelectorRe = /\b(?:blockquote|alert|toast|callout|notice)\b|role\s*=\s*["']?(?:alert|status)/i;

  if (isMarkup) {
    const containerTags = extractOpenTags(code, new Set(['div', 'article', 'section', 'aside', 'li']));
    for (const tag of containerTags) {
      if (twStripeRe.test(tag.attrs) || cssStripeRe.test(tag.attrs)) {
        if (exemptAttrRe.test(tag.attrs)) continue;
        return 'side-tab accent stripe (border-l-2/4/8 or border-t-4) on non-alert card/container';
      }
    }
  }

  // Check CSS blocks (standalone CSS/SCSS or inline <style> blocks in HTML)
  const cssSources = [];
  if (!isMarkup) {
    cssSources.push(code);
  } else {
    const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
    let sm;
    while ((sm = styleRe.exec(code)) !== null) {
      cssSources.push(sm[1]);
    }
  }

  for (const css of cssSources) {
    const ruleRe = /([^{}@]+)\{/g;
    let rm;
    while ((rm = ruleRe.exec(css)) !== null) {
      const braceIdx = rm.index + rm[0].length - 1;
      const block = extractBalanced(css, braceIdx, '{', '}');
      if (!block) break;
      if (cssStripeRe.test(block.content)) {
        const selector = rm[1].trim();
        if (!exemptSelectorRe.test(selector)) {
          return 'side-tab accent stripe (border-left: 3-8px solid) on non-alert container';
        }
      }
      ruleRe.lastIndex = block.end + 1;
    }
  }

  return null;
}

function checkUnicodeEmojiUi(code, isMarkup) {
  if (!isMarkup) return null;

  const tags = extractOpenTags(code, new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'button', 'nav', 'a']));
  for (const tag of tags) {
    if (tag.selfClosing) continue;
    const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
    const rest = code.slice(tag.end);
    const closeMatch = closeRe.exec(rest);
    if (!closeMatch) continue;
    const inner = rest.slice(0, closeMatch.index);
    const visible = inner
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ')
      .replace(GEOMETRIC_SYMBOL_EXEMPT_RE, '');
    const emojiMatch = UNICODE_EMOJI_RE.exec(visible);
    if (emojiMatch) {
      return `raw Unicode emoji (${emojiMatch[0]}) inside <${tag.name}> label (use SVG icons)`;
    }
  }
  return null;
}

function checkSecondOrderSlopPalette(code) {
  const hasEmerald = /#10b981(?![0-9a-fA-F])|\bemerald-(?:400|500)\b/i.test(code);
  const hasDarkSlate = /\bslate-(?:900|950)\b|#(?:0f172a|020617)(?![0-9a-fA-F])/i.test(code);
  if (hasEmerald && hasDarkSlate) {
    return 'emerald (#10b981/emerald-400/500) paired with dark slate (second-order slop palette)';
  }
  if (/#808080(?![0-9a-fA-F])/i.test(code)) {
    return 'untinted neutral #808080 gray (use tinted neutral surfaces/text)';
  }
  return null;
}

function checkMonoUnderscoreButton(code, isMarkup) {
  if (!isMarkup) return null;

  const tags = extractOpenTags(code, new Set(['button', 'a']));
  for (const tag of tags) {
    if (
      tag.name === 'button' &&
      /\bfont-mono\b/.test(tag.attrs) &&
      /\buppercase\b/.test(tag.attrs) &&
      /\btracking-widest\b/.test(tag.attrs)
    ) {
      return 'generic terminal-slop <button> (font-mono + uppercase + tracking-widest)';
    }

    if (tag.selfClosing) continue;
    const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
    const rest = code.slice(tag.end);
    const closeMatch = closeRe.exec(rest);
    if (!closeMatch) continue;
    const inner = rest.slice(0, closeMatch.index);
    const visible = inner
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ');
    const underscoreMatch = /\b[A-Z]{2,}_[A-Z]{2,}(?:_[A-Z0-9]+)*\b/.exec(visible);
    if (underscoreMatch) {
      return `UPPERCASE_WITH_UNDERSCORE CTA label (${underscoreMatch[0]}) inside <${tag.name}>`;
    }
  }
  return null;
}

function checkSyntheticPlaceholderData(code, isMarkup) {
  if (!isMarkup) return null;

  const visible = code
    .replace(/^\s*import\s+[^\n]*$/gm, '')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ');
  const m = SYNTHETIC_PLACEHOLDER_RE.exec(visible);
  if (m) {
    return `synthetic AI placeholder persona/brand in UI copy (${m[0]})`;
  }
  return null;
}

function checkIosInputAutozoom(code, isMarkup) {
  if (!isMarkup) return null;

  const tags = extractOpenTags(code, new Set(['input', 'select', 'textarea']));
  for (const tag of tags) {
    if (tag.name === 'input' && /\btype\s*=\s*["'](?:checkbox|radio|hidden|range)["']/i.test(tag.attrs)) {
      continue;
    }
    const hasBaseSmallTw =
      /(?<![a-zA-Z0-9_:-])(?:text-xs|text-sm|text-\[(?:1[0-5]|[89])px\])(?![a-zA-Z0-9_-])/.test(tag.attrs);
    const hasInlineSmallCss = /\bfont-size\s*:\s*(?:1[0-5]|[89])px\b/i.test(tag.attrs);
    const hasInlineSmallJs = /\bfontSize\s*:\s*(?:['"](?:1[0-5]|[89])px['"]|(?:1[0-5]|[89])\b)/.test(tag.attrs);
    if (hasBaseSmallTw || hasInlineSmallCss || hasInlineSmallJs) {
      return `<${tag.name}> font size <16px triggers iOS auto-zoom (use text-base / >=16px on mobile)`;
    }
  }
  return null;
}

function checkFormButtonMissingType(code, isMarkup) {
  if (!isMarkup) return null;

  const formTags = extractOpenTags(code, new Set(['form']));
  for (const formTag of formTags) {
    if (formTag.selfClosing) continue;
    const rest = code.slice(formTag.end);
    const closeMatch = /<\/form\s*>/i.exec(rest);
    if (!closeMatch) continue;
    const formBody = rest.slice(0, closeMatch.index);
    const buttons = extractOpenTags(formBody, new Set(['button']));
    for (const btn of buttons) {
      if (/\btype\s*=\s*(?:["'](?:button|submit|reset)["']|\{)/i.test(btn.attrs)) continue;
      if (/\{\s*\.\.\./.test(btn.attrs)) continue;
      return '<button> inside <form> missing explicit type="button"|"submit"|"reset"';
    }
  }
  return null;
}

function extractReducedMotionMediaBlocks(code) {
  const blocks = [];
  const mediaRe = /@media\b[^{]*\(\s*prefers-reduced-motion(?:\s*:\s*reduce)?\s*\)[^{]*\{/gi;
  let m;
  while ((m = mediaRe.exec(code)) !== null) {
    const braceIdx = m.index + m[0].length - 1;
    const block = extractBalanced(code, braceIdx, '{', '}');
    if (!block) break;
    blocks.push(block.content);
    mediaRe.lastIndex = block.end + 1;
  }
  return blocks;
}

function collectRulesInsideMediaBlock(css, out = []) {
  let i = 0;
  const len = css.length;
  while (i < len) {
    while (i < len && /[\s;}]/.test(css[i])) i++;
    if (i >= len) break;

    let braceIdx = -1;
    let semiIdx = -1;
    let quote = null;
    for (let j = i; j < len; j++) {
      const ch = css[j];
      if (quote) {
        if (ch === '\\') {
          j++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        continue;
      }
      if (ch === '{') {
        braceIdx = j;
        break;
      }
      if (ch === ';') {
        semiIdx = j;
        break;
      }
    }

    if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
      i = semiIdx + 1;
      continue;
    }
    if (braceIdx === -1) break;

    const prelude = css.slice(i, braceIdx).trim();
    const block = extractBalanced(css, braceIdx, '{', '}');
    if (!block) break;

    if (prelude.startsWith('@')) {
      if (!/^@(?:-webkit-)?keyframes\b/i.test(prelude)) {
        collectRulesInsideMediaBlock(block.content, out);
      }
    } else if (prelude) {
      out.push({ selector: prelude, decls: block.content });
    }

    i = block.end + 1;
  }
  return out;
}

function splitTopLevelSelectors(selectorText) {
  const selectors = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < selectorText.length; i++) {
    const ch = selectorText[i];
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
    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;
    else if (ch === '[') bracketDepth++;
    else if (ch === ']' && bracketDepth > 0) bracketDepth--;
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorText.slice(start, i).trim();
      if (part) selectors.push(part);
      start = i + 1;
    }
  }
  const tail = selectorText.slice(start).trim();
  if (tail) selectors.push(tail);
  return selectors;
}

function checkNuclearReducedMotion(code) {
  const mediaBlocks = extractReducedMotionMediaBlocks(code);
  for (const inner of mediaBlocks) {
    const rules = collectRulesInsideMediaBlock(inner);
    for (const rule of rules) {
      const selectors = splitTopLevelSelectors(rule.selector);
      for (const sel of selectors) {
        const isUniversalSel = /^(?:(?:html|body|:root)\s*(?:[>\s]+))?\*(?![a-zA-Z0-9_-])/i.test(sel);
        if (!isUniversalSel) continue;
        if (/:\s*not\s*\(/i.test(sel)) {
          return 'disguised universal *:not(...) reduced-motion wipe (scope to motion classes like .m-enter/[data-reveal])';
        }
        return 'nuclear universal * reduced-motion reset without surgical scoping';
      }
    }
  }
  return null;
}

function extractCssSources(code, isMarkup) {
  if (!isMarkup) return [code];
  const out = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(code)) !== null) {
    out.push(m[1]);
  }
  return out;
}

function collectCssStyleRules(css, out = []) {
  let i = 0;
  const len = css.length;
  while (i < len) {
    while (i < len && /[\s;}]/.test(css[i])) i++;
    if (i >= len) break;

    let braceIdx = -1;
    let semiIdx = -1;
    let quote = null;
    for (let j = i; j < len; j++) {
      const ch = css[j];
      if (quote) {
        if (ch === '\\') {
          j++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        continue;
      }
      if (ch === '{') {
        braceIdx = j;
        break;
      }
      if (ch === ';') {
        semiIdx = j;
        break;
      }
    }

    if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
      i = semiIdx + 1;
      continue;
    }
    if (braceIdx === -1) break;

    const prelude = css.slice(i, braceIdx).trim();
    const block = extractBalanced(css, braceIdx, '{', '}');
    if (!block) break;

    if (prelude.startsWith('@')) {
      if (
        /^@(?:-webkit-)?keyframes\b/i.test(prelude) ||
        /^@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce[^)]*\)/i.test(prelude)
      ) {
        // Skip keyframes and reduced-motion: reduce blocks
      } else {
        collectCssStyleRules(block.content, out);
      }
    } else if (prelude) {
      out.push({ selector: prelude, decls: block.content });
    }

    i = block.end + 1;
  }
  return out;
}

const REVEAL_SELECTOR_RE =
  /(?:\.(?:reveal|m-enter|is-pending|fade-in|scroll-reveal)(?![a-zA-Z0-9_-])|\[\s*data-reveal\b)/i;
const JS_READY_SCOPE_RE =
  /(?:\.js(?:\s|[-_.]|[>+~])|\[\s*data-js\b|\.has-js(?![a-zA-Z0-9_-]))/i;

function checkScrollRevealOpacityTrap(code, isMarkup) {
  const cssSources = extractCssSources(code, isMarkup);
  for (const css of cssSources) {
    // Check if @media (prefers-reduced-motion: reduce) restores opacity: 1 in this stylesheet
    const reducedMediaRe = /@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce[^)]*\)\s*\{/gi;
    let reducedRestoresOpacity = false;
    let rm;
    while ((rm = reducedMediaRe.exec(css)) !== null) {
      const block = extractBalanced(css, rm.index + rm[0].length - 1, '{', '}');
      if (!block) break;
      if (/\bopacity\s*:\s*1(?:\.0+)?(?![0-9.])/i.test(block.content)) {
        reducedRestoresOpacity = true;
      }
      reducedMediaRe.lastIndex = block.end + 1;
    }

    const rules = collectCssStyleRules(css);
    for (const rule of rules) {
      if (!REVEAL_SELECTOR_RE.test(rule.selector)) continue;

      if (/\bopacity\s*:\s*0?\.0[1-9]\d*\b/i.test(rule.decls)) {
        return 'scroll-reveal opacity check-gaming (opacity: 0.01-0.09) on reveal selector';
      }

      if (/\bopacity\s*:\s*0(?:\.0+)?(?![0-9.])/i.test(rule.decls)) {
        const selectors = rule.selector.split(',').map(s => s.trim()).filter(Boolean);
        for (const sel of selectors) {
          if (!REVEAL_SELECTOR_RE.test(sel)) continue;
          if (!JS_READY_SCOPE_RE.test(sel)) {
            return `unconditional opacity: 0 on reveal selector (${sel}) without JS-ready root scope`;
          }
          if (!reducedRestoresOpacity) {
            return `JS-scoped reveal opacity: 0 (${sel}) without @media (prefers-reduced-motion: reduce) opacity: 1 restore`;
          }
        }
      }
    }
  }

  if (isMarkup) {
    const revealTags = extractOpenTags(
      code,
      new Set(['div', 'section', 'article', 'header', 'main', 'aside', 'figure', 'li', 'ul', 'p', 'h1', 'h2', 'h3'])
    );
    for (const tag of revealTags) {
      const hasRevealAttr =
        /\bdata-reveal\b/i.test(tag.attrs) ||
        /\b(?:class|className)\s*=\s*["'`][^"'`]*\b(?:reveal|m-enter|is-pending|fade-in|scroll-reveal)\b/i.test(
          tag.attrs
        );
      if (!hasRevealAttr) continue;
      if (/\bopacity-\[0?\.0[1-9]\d*\]|\bopacity\s*:\s*['"]?0?\.0[1-9]\d*\b/i.test(tag.attrs)) {
        return 'scroll-reveal opacity check-gaming (opacity: 0.01-0.09) in markup';
      }
      if (
        /(?<![a-zA-Z0-9_:-])opacity-0(?![a-zA-Z0-9_-])|\bopacity\s*:\s*['"]?0(?:\.0+)?(?![0-9.])/i.test(tag.attrs)
      ) {
        return 'unconditional inline opacity: 0 on reveal element without JS-ready root scope';
      }
    }
  }

  return null;
}

function stripNoPreferenceMotionBlocks(code) {
  const re = /@media\s*\([^)]*prefers-reduced-motion\s*:\s*no-preference[^)]*\)\s*\{/gi;
  let result = '';
  let lastIdx = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    const block = extractBalanced(code, m.index + m[0].length - 1, '{', '}');
    if (!block) break;
    result += code.slice(lastIdx, m.index);
    lastIdx = block.end + 1;
    re.lastIndex = lastIdx;
  }
  result += code.slice(lastIdx);
  return result;
}

function checkUnguardedSmoothScroll(code) {
  // 1. CSS scroll-behavior: smooth outside prefers-reduced-motion: no-preference
  const outsideNoPref = stripNoPreferenceMotionBlocks(code);
  if (/\bscroll-behavior\s*:\s*smooth\b/i.test(outsideNoPref)) {
    const mediaRe = /@media\s*\([^)]*prefers-reduced-motion[^)]*\)\s*\{/gi;
    let hasAutoReset = false;
    let m;
    while ((m = mediaRe.exec(code)) !== null) {
      const block = extractBalanced(code, m.index + m[0].length - 1, '{', '}');
      if (!block) break;
      if (/\bscroll-behavior\s*:\s*auto\b/i.test(block.content)) {
        hasAutoReset = true;
        break;
      }
      mediaRe.lastIndex = block.end + 1;
    }
    if (!hasAutoReset) {
      return 'scroll-behavior: smooth without prefers-reduced-motion scroll-behavior: auto override';
    }
  }

  // 2. JS/TSX/HTML scrollIntoView({ behavior: 'smooth' }) without prefers-reduced-motion guard
  const sivRe = /\bscrollIntoView\s*\(/g;
  let m;
  while ((m = sivRe.exec(code)) !== null) {
    const call = extractBalanced(code, m.index + m[0].length - 1, '(', ')');
    if (call && /\bbehavior\s*:\s*['"`]smooth['"`]/i.test(call.content)) {
      if (!/prefers-reduced-motion|\buseReducedMotion\b/.test(code)) {
        return "scrollIntoView({ behavior: 'smooth' }) without prefers-reduced-motion guard";
      }
    }
  }

  return null;
}

function checkExampleEmailOrSvgStretch(code, isMarkup) {
  if (!isMarkup) return null;

  const noImports = code.replace(/^\s*import\s+[^\n]*$/gm, '');
  const emailMatch = /@[a-z0-9.-]+\.example\b/i.exec(noImports);
  if (emailMatch) {
    return `placeholder .example email (${emailMatch[0]}) in UI copy/markup`;
  }

  const svgTags = extractOpenTags(code, new Set(['svg']));
  for (const tag of svgTags) {
    if (tag.selfClosing) continue;
    if (!/\bpreserveAspectRatio\s*=\s*["']none["']/i.test(tag.attrs)) continue;
    const closeIdx = code.toLowerCase().indexOf('</svg>', tag.end);
    const innerEnd = closeIdx === -1 ? Math.min(code.length, tag.end + 1500) : Math.min(closeIdx, tag.end + 1500);
    const inner = code.slice(tag.end, innerEnd);
    if (/<circle\b/i.test(inner)) {
      return '<svg preserveAspectRatio="none"> contains <circle> (distorts circles into ovals)';
    }
  }

  return null;
}

const READOUT_MARKER_RE = /(?:#calc-[a-zA-Z0-9_-]*|<output\b|\bdata-metric\b|\bkpi-value\b|\bprice-readout\b)/i;

function checkMissingTabularNumsReadout(code, context = {}) {
  if (!READOUT_MARKER_RE.test(code)) return null;
  if (!/\{/.test(code)) return null;
  if (context.hasCrossFileTabularNums) return null;
  if (/\btabular-nums\b/i.test(code)) return null;
  return 'calculator/pricing/metric readout missing font-variant-numeric: tabular-nums (or tabular-nums class)';
}

function checkHeadlineItalicBrSplit(code, isMarkup) {
  if (!isMarkup) return null;

  const headings = extractOpenTags(code, new Set(['h1', 'h2', 'h3']));
  for (const tag of headings) {
    if (tag.selfClosing) continue;
    const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
    const rest = code.slice(tag.end);
    const closeMatch = closeRe.exec(rest);
    if (!closeMatch) continue;
    const inner = rest.slice(0, closeMatch.index);

    if (/<br\s*\/?>\s*<(?:em|i)\b/i.test(inner)) {
      return `<${tag.name}> uses <br> + <em>/<i> italic split flourish`;
    }

    const spans = extractOpenTags(inner, new Set(['span']));
    for (const span of spans) {
      if (span.selfClosing) continue;
      if (!/\bbg-gradient-to-/.test(span.attrs)) continue;
      if (/\baria-hidden\s*=\s*["']true["']/i.test(span.attrs)) continue;
      const spanClose = /<\/span\s*>/i.exec(inner.slice(span.end));
      const spanInner = spanClose ? inner.slice(span.end, span.end + spanClose.index) : '';
      const spanText = spanInner.replace(/<[^>]+>/g, '').trim();
      if (spanText && /\w/.test(spanText)) {
        return `<${tag.name}> contains isolated gradient text <span> (bg-gradient-to-*)`;
      }
    }
  }
  return null;
}

function isInsideOrderedList(code, index) {
  const before = code.slice(0, index);
  let lastOpen = -1;
  let lastClose = -1;
  const openRe = /<ol(?=[\s>])/gi;
  const closeRe = /<\/ol\s*>/gi;
  let m;
  while ((m = openRe.exec(before)) !== null) lastOpen = m.index;
  while ((m = closeRe.exec(before)) !== null) lastClose = m.index;
  return lastOpen !== -1 && lastOpen > lastClose;
}

function checkDecorativeHeadingPrefix(code, isMarkup) {
  if (!isMarkup) return null;

  const headings = extractOpenTags(code, new Set(['h1', 'h2', 'h3']));
  const prefixRe = /^(?:\[\s*\d{1,2}(?:\s*\/\s*\d{1,2})?\s*\]|0\d\s*(?:—|–|·|•|\||\/\/|\/(?=\s|$)))/;
  for (const tag of headings) {
    if (tag.selfClosing) continue;
    if (isInsideOrderedList(code, tag.start)) continue;
    const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
    const rest = code.slice(tag.end);
    const closeMatch = closeRe.exec(rest);
    if (!closeMatch) continue;
    const inner = rest.slice(0, closeMatch.index);
    const visible = inner
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ')
      .trim();
    const hit = prefixRe.exec(visible);
    if (hit) {
      return `<${tag.name}> opens with decorative index prefix ("${hit[0].trim()}")`;
    }
  }

  const liveRe = />\s*LIVE\s*</g;
  let m;
  while ((m = liveRe.exec(code)) !== null) {
    const winStart = Math.max(0, m.index - 140);
    const winEnd = Math.min(code.length, m.index + m[0].length + 140);
    const win = code.slice(winStart, winEnd);
    const hasPingOrPulse = /\banimate-(?:ping|pulse)\b/.test(win);
    const hasTwDot =
      /\brounded-full\b/.test(win) &&
      /\b(?:w-[1-3]|h-[1-3]|size-[1-3]|w-\[[4-9]px\]|h-\[[4-9]px\]|w-\[1[0-2]px\]|h-\[1[0-2]px\])\b/.test(win);
    const hasCssDot =
      /\b(?:status-dot|live-dot|pulse-dot|indicator-dot)\b/i.test(win) ||
      (/border-radius\s*:\s*(?:50%|9999px)/i.test(win) && /(?:width|height)\s*:\s*(?:[4-9]|1[0-2])px/i.test(win));
    if (hasPingOrPulse || hasTwDot || hasCssDot) {
      return 'fake non-interactive LIVE status-dot badge (>LIVE< near pulsing/status dot)';
    }
  }

  return null;
}

function stripPrintAndPageBlocks(css) {
  const re = /(?:@media[^{]*\bprint\b[^{]*|@page[^{]*)\{/gi;
  let result = '';
  let lastIdx = 0;
  let m;
  while ((m = re.exec(css)) !== null) {
    const block = extractBalanced(css, m.index + m[0].length - 1, '{', '}');
    if (!block) break;
    result += css.slice(lastIdx, m.index);
    lastIdx = block.end + 1;
    re.lastIndex = lastIdx;
  }
  result += css.slice(lastIdx);
  return result;
}

function stripElementsByTag(code, tagNameSet) {
  const tags = extractOpenTags(code, tagNameSet);
  if (tags.length === 0) return code;
  let out = '';
  let cursor = 0;
  for (const tag of tags) {
    if (tag.start < cursor) continue;
    out += code.slice(cursor, tag.start);
    let endIdx = tag.end;
    if (!tag.selfClosing) {
      const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
      const closeMatch = closeRe.exec(code.slice(tag.end));
      if (closeMatch) {
        endIdx = tag.end + closeMatch.index + closeMatch[0].length;
      }
    }
    out += ' '.repeat(endIdx - tag.start);
    cursor = endIdx;
  }
  out += code.slice(cursor);
  return out;
}

const MICRO_TEXT_TW_RE = /(?<!print:)\btext-\[(?:(?:[6-9]|1[01])px|0\.[4-7]\d*rem)\]/;
const MICRO_TEXT_CSS_RE = /\bfont-size\s*:\s*(?:(?:[6-9]|1[01])px|0\.[4-7]\d*rem)\b/i;
const MICRO_TEXT_EXEMPT_SEL_RE =
  /(?:^|[\s,>+~])(?:svg(?:\s+(?:text|tspan))?|text|tspan|code|kbd)(?=$|[\s,>+~.#:\[])/i;

function checkMicroTextUnder13px(code, isMarkup) {
  const cssSources = extractCssSources(code, isMarkup);
  for (const css of cssSources) {
    const noPrint = stripPrintAndPageBlocks(css);
    const rules = collectCssStyleRules(noPrint);
    for (const rule of rules) {
      const selectors = rule.selector.split(',').map(s => s.trim()).filter(Boolean);
      const allExempt = selectors.length > 0 && selectors.every(sel => MICRO_TEXT_EXEMPT_SEL_RE.test(sel));
      if (allExempt) continue;
      if (MICRO_TEXT_CSS_RE.test(rule.decls)) {
        return `sub-13px micro-text CSS font-size in "${rule.selector}" (minimum 13px / 0.8125rem for readable UI)`;
      }
      if (MICRO_TEXT_TW_RE.test(rule.decls)) {
        return `sub-13px micro-text Tailwind class in "${rule.selector}"`;
      }
    }
  }

  if (isMarkup) {
    const noStyle = code.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
    const scrubbed = stripElementsByTag(noStyle, new Set(['svg', 'code', 'kbd']));
    const twHit = MICRO_TEXT_TW_RE.exec(scrubbed);
    if (twHit) {
      return `sub-13px micro-text class (${twHit[0]}) in UI markup`;
    }
    const cssHit = MICRO_TEXT_CSS_RE.exec(scrubbed);
    if (cssHit) {
      return `sub-13px micro-text inline CSS (${cssHit[0]}) in UI markup`;
    }
  }

  return null;
}

function checkPureBwThemeToken(code) {
  const m =
    /--(?:bg|background|canvas|surface|ink|fg|text)[\w-]*\s*:\s*#(?:000(?:000)?|fff(?:fff)?)(?![0-9a-fA-F])/i.exec(
      code
    );
  if (m) {
    return `untinted pure black/white theme token (${m[0].trim()}) — tint toward brand hue`;
  }
  return null;
}

const SCROLL_SETTER_RE = /\b(?:setScroll\w*|setProgress|setScrollY|setOffset)\s*\(/;

function findNamedFunctionBody(code, fnName) {
  const escaped = fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const declRe = new RegExp(`\\bfunction\\s+${escaped}\\s*\\(`, 'g');
  let m;
  while ((m = declRe.exec(code)) !== null) {
    const params = extractBalanced(code, m.index + m[0].length - 1, '(', ')');
    if (!params) continue;
    let braceIdx = params.end + 1;
    while (braceIdx < code.length && /[\s:<>a-zA-Z0-9_[\]|,&?]/.test(code[braceIdx])) braceIdx++;
    if (code[braceIdx] === '{') {
      const body = extractBalanced(code, braceIdx, '{', '}');
      if (body) return body.content;
    }
  }
  const arrowRe = new RegExp(
    `\\b(?:const|let|var)\\s+${escaped}\\s*=\\s*(?:useCallback\\s*\\(\\s*)?(?:async\\s*)?(?:\\([^)]*\\)|[A-Za-z_$][\\w$]*)\\s*=>\\s*`,
    'g'
  );
  while ((m = arrowRe.exec(code)) !== null) {
    const startIdx = m.index + m[0].length;
    if (code[startIdx] === '{') {
      const body = extractBalanced(code, startIdx, '{', '}');
      if (body) return body.content;
    } else {
      const endSemi = code.indexOf(';', startIdx);
      const endNl = code.indexOf('\n', startIdx);
      const endIdx = endSemi !== -1 && (endNl === -1 || endSemi < endNl) ? endSemi : endNl === -1 ? code.length : endNl;
      return code.slice(startIdx, endIdx);
    }
  }
  const exprRe = new RegExp(`\\b(?:const|let|var)\\s+${escaped}\\s*=\\s*(?:async\\s*)?function\\b[^(]*\\(`, 'g');
  while ((m = exprRe.exec(code)) !== null) {
    const params = extractBalanced(code, m.index + m[0].length - 1, '(', ')');
    if (!params) continue;
    let braceIdx = params.end + 1;
    while (braceIdx < code.length && /\s/.test(code[braceIdx])) braceIdx++;
    if (code[braceIdx] === '{') {
      const body = extractBalanced(code, braceIdx, '{', '}');
      if (body) return body.content;
    }
  }
  return null;
}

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

function checkScrollSetStateThrash(code) {
  const inspectHandler = expr => {
    if (!expr) return false;
    if (SCROLL_SETTER_RE.test(expr)) return true;
    const trimmed = expr.trim();
    if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
      const body = findNamedFunctionBody(code, trimmed);
      if (body && SCROLL_SETTER_RE.test(body)) return true;
    }
    return false;
  };

  const addListenerRe = /\baddEventListener\s*\(\s*['"]scroll['"]/g;
  let m;
  while ((m = addListenerRe.exec(code)) !== null) {
    const openIdx = code.indexOf('(', m.index);
    if (openIdx === -1) continue;
    const call = extractBalanced(code, openIdx, '(', ')');
    if (!call) continue;
    const args = splitTopLevelArgs(call.content);
    if (inspectHandler(args[1])) {
      return 'addEventListener("scroll") invokes React state setter (use ref + requestAnimationFrame or CSS custom properties)';
    }
  }

  const onScrollRe = /\bonScroll\s*=\s*\{/g;
  while ((m = onScrollRe.exec(code)) !== null) {
    const braceIdx = m.index + m[0].length - 1;
    const block = extractBalanced(code, braceIdx, '{', '}');
    if (!block) continue;
    if (inspectHandler(block.content)) {
      return 'onScroll={...} callback invokes React state setter (use ref + requestAnimationFrame or CSS custom properties)';
    }
  }

  return null;
}

function checkExcessiveFontFamilies(code) {
  const urlRe = /fonts\.googleapis\.com\/css2?\?([^"'`\s)>]+)/gi;
  const families = new Set();
  let m;
  while ((m = urlRe.exec(code)) !== null) {
    const query = m[1].replace(/&amp;/gi, '&');
    for (const part of query.split('&')) {
      if (!/^family=/i.test(part)) continue;
      const rawVal = part.slice('family='.length);
      for (const seg of rawVal.split('|')) {
        const rawName = seg.split(':')[0].replace(/\+/g, ' ');
        let decoded = rawName;
        try {
          decoded = decodeURIComponent(rawName);
        } catch {
          // keep rawName if malformed percent-encoding
        }
        const name = decoded.trim();
        if (name) families.add(name.toLowerCase());
      }
    }
  }

  if (families.size < 3) return null;

  const list = [...families];
  if (families.size === 3) {
    const monoCount = list.filter(f => /(?:mono|code|jetbrains|fira)/i.test(f)).length;
    const hasCodeDocsContext =
      /<(?:code|pre|kbd|samp)\b|\b(?:font-mono|monospace|--font-mono|--code-font|docs|documentation|api\s+reference|developer|sdk|cli|terminal|snippet)\b/i.test(
        code
      );
    if (monoCount === 1 && hasCodeDocsContext) {
      return null;
    }
  }

  return `${families.size} Google Font families loaded (${list.slice(0, 4).join(', ')}) — enforce <= 2 font families`;
}

const CSS_ONLY_EXTENSIONS = new Set(['.css', '.scss']);
const HTML_EXTENSIONS = new Set(['.html', '.htm']);

const CURATED_WEB_FONTS = [
  'Newsreader',
  'IBM Plex Sans',
  'Source Sans 3',
  'Plus Jakarta Sans',
  'Cormorant Garamond',
  'Syne',
  'Fraunces',
  'Instrument Serif',
  'Space Grotesk',
  'DM Sans',
  'Sora',
  'Outfit',
  'Bricolage Grotesque',
  'Public Sans',
  'Manrope',
  'Playfair Display',
  'Cabinet Grotesk',
  'Satoshi',
  'Geist',
  'Shippori Mincho',
  'Lora',
  'Merriweather',
  'JetBrains Mono',
  'Clash Display',
  'General Sans',
];
const CURATED_WEB_FONT_MAP = new Map(CURATED_WEB_FONTS.map(f => [f.toLowerCase(), f]));

const SELF_FONT_LOADER_RE =
  /@import\s+url\s*\(|@font-face\b|<link\b[^>]*?(?:fonts\.googleapis\.com|fonts\.bunny\.net|api\.fontshare\.com)/i;

const CROSS_FILE_FONT_LOADER_RE =
  /@import\s+url\s*\(|@font-face\b|fonts\.googleapis\.com|fonts\.bunny\.net|api\.fontshare\.com|next\/font|@fontsource|google-fonts/i;

const PROJECT_FONT_LOADER_PATHS = [
  'index.html',
  'app/layout.tsx',
  'src/app/layout.tsx',
  'pages/_document.tsx',
  'src/main.tsx',
  'src/main.ts',
];

const PROJECT_FONT_LOADER_RE =
  /fonts\.googleapis\.com|fonts\.bunny\.net|api\.fontshare\.com|@font-face\b|next\/font|@fontsource|google-fonts/i;

function hasProjectFontLoaderOnDisk(filePath, cache) {
  if (!filePath || typeof filePath !== 'string') return false;
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  const parent = path.dirname(dir);
  const dirs = parent && parent !== dir ? [dir, parent] : [dir];

  for (const baseDir of dirs) {
    for (const rel of PROJECT_FONT_LOADER_PATHS) {
      const candidate = path.join(baseDir, rel);
      if (candidate === resolved) continue;
      if (cache && cache.has(candidate)) {
        if (cache.get(candidate)) return true;
        continue;
      }
      let matched = false;
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size <= MAX_FILE_BYTES) {
          const raw = fs.readFileSync(candidate, 'utf8');
          const stripped = stripComments(raw, MARKUP_EXTENSIONS.has(path.extname(candidate).toLowerCase()));
          matched = PROJECT_FONT_LOADER_RE.test(stripped);
        }
      } catch {
        matched = false;
      }
      if (cache) cache.set(candidate, matched);
      if (matched) return true;
    }
  }
  return false;
}

function findBespokeWebFontInCss(css) {
  const fontFamilyRe = /\bfont-family\s*:\s*([^;}\n]+)/gi;
  let m;
  while ((m = fontFamilyRe.exec(css)) !== null) {
    const value = m[1].replace(/!important\b/gi, '');
    for (const part of value.split(',')) {
      const cleaned = part.trim().replace(/^['"]+|['"]+$/g, '').trim();
      if (!cleaned) continue;
      const hit = CURATED_WEB_FONT_MAP.get(cleaned.toLowerCase());
      if (hit) return hit;
    }
  }
  return null;
}

function checkUnloadedCustomWebFont(code, ext, context = {}) {
  const lowerExt = String(ext || '').toLowerCase();
  const isCss = CSS_ONLY_EXTENSIONS.has(lowerExt);
  const isHtml = HTML_EXTENSIONS.has(lowerExt);
  if (!isCss && !isHtml) return null;

  const cssSources = isCss ? [code] : extractCssSources(code, true);
  if (cssSources.length === 0) return null;

  let detectedFont = null;
  for (const css of cssSources) {
    detectedFont = findBespokeWebFontInCss(css);
    if (detectedFont) break;
  }
  if (!detectedFont) return null;

  // (a) File itself loads web fonts
  if (SELF_FONT_LOADER_RE.test(code)) return null;

  // (b) Sibling file in the same --files / scan batch loads web fonts
  if (context.hasCrossFileFontLoader) return null;

  // (c) Real project loader file on disk in scanned file's dir or parent dir loads web fonts
  if (context.filePath && hasProjectFontLoaderOnDisk(context.filePath, context.projectFontLoaderCache)) {
    return null;
  }

  return `bespoke web font "${detectedFont}" declared in CSS without @import/@font-face/<link>/next/font loader`;
}

const HEADING_SELECTOR_RE = /(?:^|[\s>+~(,])h[12](?=$|[\s>+~.#:\[),])/i;
const HEADING_PSEUDO_EL_RE = /::(?:before|after|first-line|first-letter|marker|selection|placeholder|backdrop)\b/i;
const CSS_HEADING_BALANCE_RE = /\btext-wrap\s*:\s*(?:balance|pretty)\b/i;
const CSS_HEADING_BALANCE_OR_NOWRAP_RE = /\b(?:text-wrap\s*:\s*(?:balance|pretty)|white-space\s*:\s*nowrap)\b/i;
const MARKUP_HEADING_BALANCE_RE =
  /(?<![a-zA-Z0-9_-])(?:text-balance|text-pretty|whitespace-nowrap)(?![a-zA-Z0-9_-])|\btextWrap\s*:\s*['"`](?:balance|pretty)['"`]|\btext-wrap\s*:\s*(?:balance|pretty)\b|\bwhite-space\s*:\s*nowrap\b|\bwhiteSpace\s*:\s*['"`]nowrap['"`]/i;

function selectorTargetsHeading(selectorText) {
  const selectors = splitTopLevelSelectors(selectorText);
  return selectors.some(sel => HEADING_SELECTOR_RE.test(sel) && !HEADING_PSEUDO_EL_RE.test(sel));
}

function hasHeadingBalanceInCss(css, allowNowrap = false) {
  const re = allowNowrap ? CSS_HEADING_BALANCE_OR_NOWRAP_RE : CSS_HEADING_BALANCE_RE;
  const rules = collectCssStyleRules(css);
  return rules.some(rule => selectorTargetsHeading(rule.selector) && re.test(rule.decls));
}

function fileHasHeadingBalanceRule(strippedCode, ext) {
  const lowerExt = String(ext || '').toLowerCase();
  if (!CSS_ONLY_EXTENSIONS.has(lowerExt) && !HTML_EXTENSIONS.has(lowerExt)) return false;
  const cssSources = CSS_ONLY_EXTENSIONS.has(lowerExt) ? [strippedCode] : extractCssSources(strippedCode, true);
  return cssSources.some(css => hasHeadingBalanceInCss(css, false));
}

function isLargeDisplaySizeValue(rawVal, pxThreshold, remThreshold, requireClampBound) {
  const val = String(rawVal || '')
    .replace(/!important\b/gi, '')
    .replace(/^(?:length|size)\s*:\s*/i, '')
    .trim();
  if (!val) return false;
  if (/\bclamp\s*\(/i.test(val)) {
    if (!requireClampBound) return true;
    const pxRe = /(\d+(?:\.\d+)?)\s*px\b/gi;
    let m;
    while ((m = pxRe.exec(val)) !== null) {
      if (parseFloat(m[1]) >= 40) return true;
    }
    const remRe = /(\d+(?:\.\d+)?)\s*rem\b/gi;
    while ((m = remRe.exec(val)) !== null) {
      if (parseFloat(m[1]) >= 2.5) return true;
    }
    return false;
  }
  const pxMatch = /^(\d+(?:\.\d+)?)\s*px\b/i.exec(val);
  if (pxMatch) return parseFloat(pxMatch[1]) >= pxThreshold;
  const remMatch = /^(\d+(?:\.\d+)?)\s*rem\b/i.exec(val);
  if (remMatch) return parseFloat(remMatch[1]) >= remThreshold;
  return false;
}

function hasMarkupDisplayHeadingSize(attrs) {
  if (/(?<![a-zA-Z0-9_-])text-[4-9]xl(?![a-zA-Z0-9_-])/.test(attrs)) {
    return true;
  }

  const arbRe = /(?<![a-zA-Z0-9_-])text-\[([^\]]+)\]/g;
  let m;
  while ((m = arbRe.exec(attrs)) !== null) {
    if (isLargeDisplaySizeValue(m[1], 40, 2.5, false)) {
      return true;
    }
  }

  const inlineCssRe = /\bfont-size\s*:\s*([^;}"'`]+)/gi;
  while ((m = inlineCssRe.exec(attrs)) !== null) {
    if (isLargeDisplaySizeValue(m[1], 40, 2.5, false)) {
      return true;
    }
  }

  const inlineJsRe = /\bfontSize\s*:\s*(?:['"`]([^'"`]+)['"`]|(\d+(?:\.\d+)?)(?=\s*[,}\s]))/g;
  while ((m = inlineJsRe.exec(attrs)) !== null) {
    if (m[1]) {
      if (isLargeDisplaySizeValue(m[1], 40, 2.5, false)) return true;
    } else if (m[2] && parseFloat(m[2]) >= 40) {
      return true;
    }
  }

  return false;
}

function countHeadingWords(inner) {
  const text = inner
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b(?:"[^"]*"|'[^']*'|`[^`]*`|\{[^}]*\}|[^>])*>/g, ' ');

  let normalized = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      const block = extractBalanced(text, i, '{', '}');
      if (block) {
        const expr = block.content.trim();
        const strLit = /^(['"`])([\s\S]*)\1$/.exec(expr);
        if (!expr) {
          normalized += ' ';
        } else if (strLit) {
          normalized += ` ${strLit[2]} `;
        } else {
          normalized += ' expr ';
        }
        i = block.end;
        continue;
      }
    }
    normalized += text[i];
  }

  const visible = normalized
    .replace(/&(?:apos|rsquo|#0*39|#x0*27);/gi, "'")
    .replace(/&(?:#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, ' ')
    .trim();

  if (!visible) return 0;
  return visible.split(/\s+/).filter(tok => /[\p{L}\p{N}]/u.test(tok)).length;
}

function checkUnbalancedDisplayHeading(code, ext, context = {}) {
  const lowerExt = String(ext || '').toLowerCase();

  if (MARKUP_EXTENSIONS.has(lowerExt)) {
    if (context.hasCrossFileHeadingBalance) return null;
    const inlineStyleSources = extractCssSources(code, true);
    if (inlineStyleSources.some(css => hasHeadingBalanceInCss(css, false))) {
      return null;
    }

    const headings = extractOpenTags(code, new Set(['h1', 'h2']));
    for (const tag of headings) {
      if (tag.selfClosing) continue;
      if (!hasMarkupDisplayHeadingSize(tag.attrs)) continue;
      if (MARKUP_HEADING_BALANCE_RE.test(tag.attrs)) continue;

      const closeRe = new RegExp(`</${tag.name}\\s*>`, 'i');
      const rest = code.slice(tag.end);
      const closeMatch = closeRe.exec(rest);
      if (!closeMatch) continue;
      const inner = rest.slice(0, closeMatch.index);

      if (countHeadingWords(inner) >= 4) {
        return `multi-word display <${tag.name}> missing text-wrap: balance (text-balance) to prevent orphan line wraps`;
      }
    }
    return null;
  }

  if (CSS_ONLY_EXTENSIONS.has(lowerExt)) {
    if (context.hasCrossFileHeadingBalance) return null;
    const rules = collectCssStyleRules(code);
    if (rules.some(rule => selectorTargetsHeading(rule.selector) && CSS_HEADING_BALANCE_OR_NOWRAP_RE.test(rule.decls))) {
      return null;
    }
    for (const rule of rules) {
      if (!selectorTargetsHeading(rule.selector)) continue;
      const fontSizeRe = /\bfont-size\s*:\s*([^;}\n]+)/gi;
      let m;
      while ((m = fontSizeRe.exec(rule.decls)) !== null) {
        if (isLargeDisplaySizeValue(m[1], 48, 3, true)) {
          return `large display heading rule "${rule.selector}" missing text-wrap: balance to prevent orphan line wraps`;
        }
      }
    }
    return null;
  }

  return null;
}

function scanFileContent(content, ext, context = {}) {
  const isMarkup = MARKUP_EXTENSIONS.has(ext);
  const code = typeof context.strippedCode === 'string' ? context.strippedCode : stripComments(content, isMarkup);
  const checks = [
    ['ai-neon-slop', checkAiNeonSlop(code)],
    ['banned-generic-font', checkBannedGenericFont(code)],
    ['stark-bw-or-cliche-copy', checkStarkBwOrClicheCopy(code, isMarkup)],
    ['layout-thrash-motion', checkLayoutThrashMotion(code)],
    ['missing-reduced-motion', checkMissingReducedMotion(code)],
    ['viewport-or-scroll-trap', checkViewportOrScrollTrap(code)],
    ['a11y-defect', checkA11yDefect(code, isMarkup)],
    ['fake-placeholder-media', checkFakePlaceholderMedia(code)],
    ['css-anti-pattern', checkCssAntiPattern(code)],
    ['gsap-memory-leak', checkGsapMemoryLeak(code)],
    ['legacy-motion-or-bloated-inline', checkLegacyMotionOrBloatedInline(code)],
    ['eyebrow-pill-or-ping', checkEyebrowPillOrPing(code, isMarkup)],
    ['side-tab-accent-stripe', checkSideTabAccentStripe(code, isMarkup)],
    ['unicode-emoji-ui', checkUnicodeEmojiUi(code, isMarkup)],
    ['second-order-slop-palette', checkSecondOrderSlopPalette(code)],
    ['mono-underscore-button', checkMonoUnderscoreButton(code, isMarkup)],
    ['synthetic-placeholder-data', checkSyntheticPlaceholderData(code, isMarkup)],
    ['ios-input-autozoom', checkIosInputAutozoom(code, isMarkup)],
    ['form-button-missing-type', checkFormButtonMissingType(code, isMarkup)],
    ['nuclear-reduced-motion', checkNuclearReducedMotion(code)],
    ['scroll-reveal-opacity-trap', checkScrollRevealOpacityTrap(code, isMarkup)],
    ['unguarded-smooth-scroll', checkUnguardedSmoothScroll(code)],
    ['example-email-or-svg-stretch', checkExampleEmailOrSvgStretch(code, isMarkup)],
    ['missing-tabular-nums-readout', checkMissingTabularNumsReadout(code, context)],
    ['headline-italic-br-split', checkHeadlineItalicBrSplit(code, isMarkup)],
    ['decorative-heading-prefix', checkDecorativeHeadingPrefix(code, isMarkup)],
    ['micro-text-under-13px', checkMicroTextUnder13px(code, isMarkup)],
    ['pure-bw-theme-token', checkPureBwThemeToken(code)],
    ['scroll-setstate-thrash', checkScrollSetStateThrash(code)],
    ['excessive-font-families', checkExcessiveFontFamilies(code)],
    ['unloaded-custom-web-font', checkUnloadedCustomWebFont(code, ext, context)],
    ['unbalanced-display-heading', checkUnbalancedDisplayHeading(code, ext, context)],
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
  if (!opts.hook) return 'designer-craft-gate: PASS (0 files scanned)\n';
  return '';
}

function getRuleHash() {
  const now = Date.now();
  if (_cachedRuleHash && now - _cachedRuleHashAt < 1000) return _cachedRuleHash;
  try {
    const st = fs.statSync(__filename);
    _cachedRuleHash = `${Math.floor(st.mtimeMs)}:${st.size}`;
  } catch {
    _cachedRuleHash = 'unknown';
  }
  _cachedRuleHashAt = now;
  return _cachedRuleHash;
}

function normalizeCachePathKey(absPath) {
  const norm = path.resolve(absPath);
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function getDiskFontLoaderSig(filePath, sigCache) {
  if (!filePath || typeof filePath !== 'string') return 'none';
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  const parent = path.dirname(dir);
  const dirs = parent && parent !== dir ? [dir, parent] : [dir];
  const parts = [];
  for (let dIdx = 0; dIdx < dirs.length; dIdx++) {
    const baseDir = dirs[dIdx];
    const cacheKey = normalizeCachePathKey(baseDir);
    let dirSig = sigCache.get(cacheKey);
    if (dirSig === undefined) {
      const localParts = [];
      for (const rel of PROJECT_FONT_LOADER_PATHS) {
        const candidate = path.join(baseDir, rel);
        try {
          const st = fs.statSync(candidate);
          if (st.isFile() && st.size <= MAX_FILE_BYTES) {
            localParts.push(`${rel}:${Math.floor(st.mtimeMs)}:${st.size}`);
          }
        } catch {
          // Absent candidate
        }
      }
      dirSig = localParts.join(',');
      sigCache.set(cacheKey, dirSig);
    }
    if (dirSig) parts.push(`${dIdx}:${dirSig}`);
  }
  return parts.length > 0 ? parts.join(';') : 'none';
}

function loadScanDiskCache() {
  if (_diskCacheLoaded) return _diskCache;
  _diskCacheLoaded = true;
  try {
    if (fs.existsSync(SCAN_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SCAN_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
        _diskCache = parsed.entries;
        return _diskCache;
      }
    }
  } catch {
    // Ignore corrupt cache; fail-closed by rescanning
  }
  _diskCache = Object.create(null);
  return _diskCache;
}

function saveScanDiskCache(entries) {
  try {
    const pairs = Object.entries(entries).filter(([, v]) => v && typeof v === 'object' && Array.isArray(v.rules));
    let bounded = entries;
    if (pairs.length > SCAN_CACHE_MAX_ENTRIES) {
      pairs.sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
      bounded = Object.create(null);
      for (let i = 0; i < SCAN_CACHE_MAX_ENTRIES; i++) {
        bounded[pairs[i][0]] = pairs[i][1];
      }
      _diskCache = bounded;
    }
    const tmpFile = `${SCAN_CACHE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify({ version: 1, entries: bounded }), 'utf8');
    fs.renameSync(tmpFile, SCAN_CACHE_FILE);
  } catch {
    // Non-fatal cache write error
  }
}

function getCachedScanEntry(key, mtimeMs, size, ruleHash, diskCache) {
  const mem = _scanMemCache.get(key);
  if (mem && mem.mtimeMs === mtimeMs && mem.size === size && mem.ruleHash === ruleHash) {
    return mem;
  }
  const disk = diskCache[key];
  if (
    disk &&
    disk.mtimeMs === mtimeMs &&
    disk.size === size &&
    disk.ruleHash === ruleHash &&
    disk.signals &&
    Array.isArray(disk.rules)
  ) {
    _scanMemCache.set(key, disk);
    return disk;
  }
  return null;
}

function runGate(rawOpts, stdinObj = null, workspaceRootOverride = null) {
  const opts = {
    hook: rawOpts?.hook ?? null,
    phase: rawOpts?.phase ?? 'stop',
    files: Array.isArray(rawOpts?.files) ? rawOpts.files : [],
    json: Boolean(rawOpts?.json),
    statusLines: Array.isArray(rawOpts?.statusLines) ? rawOpts.statusLines : null,
    repoRoot: typeof rawOpts?.repoRoot === 'string' && rawOpts.repoRoot.trim() ? rawOpts.repoRoot.trim() : null,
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

    const ruleHash = getRuleHash();
    const diskCache = targets.length > 0 ? loadScanDiskCache() : Object.create(null);
    const diskFontSigCache = new Map();
    const loadedTargets = [];

    for (const target of targets) {
      const ext = path.extname(target.abs).toLowerCase();
      const cacheKey = normalizeCachePathKey(target.abs);
      let mtimeMs = target.mtimeMs;
      let size = target.size;
      if (typeof mtimeMs !== 'number' || typeof size !== 'number') {
        try {
          const st = fs.statSync(target.abs);
          mtimeMs = st.mtimeMs;
          size = st.size;
        } catch {
          continue;
        }
      }
      const cached = getCachedScanEntry(cacheKey, mtimeMs, size, ruleHash, diskCache);
      if (cached) {
        loadedTargets.push({
          target,
          ext,
          cacheKey,
          mtimeMs,
          size,
          content: null,
          strippedCode: null,
          signals: cached.signals,
          cached,
        });
        continue;
      }
      let content;
      try {
        content = fs.readFileSync(target.abs, 'utf8');
      } catch {
        continue;
      }
      const strippedCode = stripComments(content, MARKUP_EXTENSIONS.has(ext));
      const signals = {
        tabular: /\btabular-nums\b/i.test(strippedCode),
        fontLoader: CROSS_FILE_FONT_LOADER_RE.test(strippedCode),
        headingBalance: fileHasHeadingBalanceRule(strippedCode, ext),
      };
      loadedTargets.push({
        target,
        ext,
        cacheKey,
        mtimeMs,
        size,
        content,
        strippedCode,
        signals,
        cached: null,
      });
    }

    const hasCrossFileTabularNums =
      loadedTargets.length > 1 &&
      loadedTargets.some(item => item.signals.tabular);

    const hasCrossFileFontLoader =
      loadedTargets.length > 1 &&
      loadedTargets.some(item => item.signals.fontLoader);

    const hasCrossFileHeadingBalance =
      loadedTargets.length > 1 &&
      loadedTargets.some(item => item.signals.headingBalance);

    const batchSig = `${hasCrossFileTabularNums ? 1 : 0}${hasCrossFileFontLoader ? 1 : 0}${hasCrossFileHeadingBalance ? 1 : 0}`;
    const projectFontLoaderCache = new Map();
    const fileFindings = [];
    let cacheDirty = false;
    const now = Date.now();

    for (const item of loadedTargets) {
      const needsDiskFontSig = CSS_ONLY_EXTENSIONS.has(item.ext) || HTML_EXTENSIONS.has(item.ext);
      const diskFontSig = needsDiskFontSig ? getDiskFontLoaderSig(item.target.abs, diskFontSigCache) : 'skip';
      const crossFileSig = `${batchSig}|${diskFontSig}`;
      let rules;
      if (item.cached && item.cached.crossFileSig === crossFileSig) {
        rules = item.cached.rules;
      } else {
        if (item.content === null) {
          try {
            item.content = fs.readFileSync(item.target.abs, 'utf8');
          } catch {
            continue;
          }
          item.strippedCode = stripComments(item.content, MARKUP_EXTENSIONS.has(item.ext));
        }
        rules = scanFileContent(item.content, item.ext, {
          strippedCode: item.strippedCode,
          hasCrossFileTabularNums,
          hasCrossFileFontLoader,
          hasCrossFileHeadingBalance,
          filePath: item.target.abs,
          projectFontLoaderCache,
        });
        const entry = {
          mtimeMs: item.mtimeMs,
          size: item.size,
          ruleHash,
          crossFileSig,
          signals: item.signals,
          rules,
          at: now,
        };
        _scanMemCache.set(item.cacheKey, entry);
        diskCache[item.cacheKey] = entry;
        cacheDirty = true;
      }
      if (rules.length > 0) {
        fileFindings.push({ file: item.target.display, rules });
      }
    }

    if (cacheDirty) {
      saveScanDiskCache(diskCache);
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
        stdout = `designer-craft-gate: PASS (${targets.length} file${targets.length === 1 ? '' : 's'} scanned)\n`;
      }
      return { exitCode: 0, stdout, result };
    }

    const summary = formatSummary(fileFindings);

    if (!opts.hook) {
      return {
        exitCode: 1,
        stdout: `designer-craft-gate: FAIL (${fileFindings.length} file${fileFindings.length === 1 ? '' : 's'}): ${summary}\n`,
        result,
      };
    }

    if (opts.phase === 'post-edit') {
      const payload = {
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `designer-craft-gate: ${summary}`,
        },
      };
      return { exitCode: 0, stdout: JSON.stringify(payload) + '\n', result: { ...result, ...payload } };
    }

    // Stop phase (blocking)
    const decision = opts.hook === 'antigravity' ? 'continue' : 'block';
    const payload = {
      decision,
      reason: `designer-craft-gate failed: ${summary}`,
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
  extractOpenTags,
  isNonApplyEditsMcpCall,
  extractPostEditCandidates,
  runGate,
  main,
};
