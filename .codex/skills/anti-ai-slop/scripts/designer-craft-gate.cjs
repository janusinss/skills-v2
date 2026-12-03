#!/usr/bin/env node
/**
 * Cross-edition deterministic Designer Craft & Slop Gate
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
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STDIN_TIMEOUT_MS = 1200;
const MAX_STDIN_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 512 * 1024;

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
      const parts = String(argv[++i])
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      opts.files.push(...parts);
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
    if (/(?:^|\/)(?:\.agents|\.claude|\.codex|node_modules|dist|\.next|build|scratch)\//.test(posix)) {
      return null;
    }
  }
  try {
    const stat = fs.statSync(abs);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
  } catch {
    return null;
  }
  return {
    abs,
    display: (rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(abs))
      .split(path.sep)
      .join('/'),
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

function discoverFiles(opts, stdinObj, workspaceRoot) {
  const seen = new Set();
  const out = [];
  const push = (filePath, baseDir) => {
    const norm = normalizeCandidate(filePath, baseDir);
    if (!norm || seen.has(norm.abs)) return;
    seen.add(norm.abs);
    out.push(norm);
  };

  if (opts.files.length > 0) {
    for (const f of opts.files) push(f, workspaceRoot);
    return out;
  }

  if (opts.phase === 'post-edit') {
    const rawPath =
      stdinObj?.tool_input?.file_path ||
      stdinObj?.tool_input?.Path ||
      stdinObj?.tool_input?.path ||
      stdinObj?.file_path ||
      stdinObj?.path ||
      '';
    if (rawPath) push(rawPath, workspaceRoot);
    return out;
  }

  // Stop phase: collect git-modified & untracked UI files (pure-fs git root lookup avoids extra git spawn)
  const repoRoot = findGitRootFast(workspaceRoot);
  if (!repoRoot) {
    return out;
  }
  const st = spawnSync(
    'git',
    ['-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all'],
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true }
  );
  if (st.status !== 0) return out;

  for (const line of String(st.stdout || '').split(/\r?\n/)) {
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
    const tags = extractOpenTags(code, new Set(['div', 'span', 'img', 'button']));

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

    for (const tag of tags) {
      if (tag.name !== 'button') continue;

      // Undersized explicit button (< 44px touch target)
      const hasMin44 =
        /\bmin-[wh]-\[4[4-9]px\]|\bmin-[wh]-1[12]\b|minWidth\s*:\s*['"]?4[4-9]|minHeight\s*:\s*['"]?4[4-9]/i.test(
          tag.attrs
        );
      if (!hasMin44) {
        const tinyTw =
          (/\b(?:w-[456]|size-[456])\b/.test(tag.attrs) && /\b(?:h-[456]|size-[456])\b/.test(tag.attrs)) ||
          /\b(?:w|h)-\[(?:1\d|2[0-8])px\]/.test(tag.attrs);
        const tinyInline =
          /(?:width|height)\s*:\s*(?:['"]?(?:1\d|2[0-8])px|\b(?:1\d|2[0-8])\b(?!\s*%))/i.test(tag.attrs);
        if (tinyTw || tinyInline) {
          defects.push('undersized button (<44px touch target)');
          break;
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

function scanFileContent(content, ext) {
  const isMarkup = MARKUP_EXTENSIONS.has(ext);
  const code = stripComments(content, isMarkup);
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

function emitClean(opts) {
  if (opts.json) {
    process.stdout.write(
      JSON.stringify({ ok: true, phase: opts.phase, hook: opts.hook, filesScanned: 0, findings: [] }) + '\n'
    );
    return;
  }
  if (opts.hook === 'antigravity') {
    process.stdout.write('{}\n');
  } else if (!opts.hook) {
    process.stdout.write('designer-craft-gate: PASS (0 files scanned)\n');
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  try {
    const rawStdin = (!opts.hook || opts.files.length > 0) ? '' : await readStdin(STDIN_TIMEOUT_MS);
    const stdinObj = parseJsonSafe(rawStdin);

    if (opts.phase === 'stop' && opts.files.length === 0 && shouldBypassStop(stdinObj)) {
      emitClean(opts);
      process.exit(0);
    }

    const workspaceRoot = resolveWorkspaceRoot(stdinObj);
    const targets = discoverFiles(opts, stdinObj, workspaceRoot);

    const fileFindings = [];
    for (const target of targets) {
      let content;
      try {
        content = fs.readFileSync(target.abs, 'utf8');
      } catch {
        continue;
      }
      const ext = path.extname(target.abs).toLowerCase();
      const rules = scanFileContent(content, ext);
      if (rules.length > 0) {
        fileFindings.push({ file: target.display, rules });
      }
    }

    if (opts.json) {
      process.stdout.write(
        JSON.stringify(
          {
            ok: fileFindings.length === 0,
            phase: opts.phase,
            hook: opts.hook,
            filesScanned: targets.length,
            findings: fileFindings,
          },
          null,
          2
        ) + '\n'
      );
      process.exit(opts.hook ? 0 : fileFindings.length === 0 ? 0 : 1);
    }

    if (fileFindings.length === 0) {
      if (opts.hook === 'antigravity') {
        process.stdout.write('{}\n');
      } else if (!opts.hook) {
        process.stdout.write(`designer-craft-gate: PASS (${targets.length} file${targets.length === 1 ? '' : 's'} scanned)\n`);
      }
      process.exit(0);
    }

    const summary = formatSummary(fileFindings);

    if (!opts.hook) {
      process.stdout.write(`designer-craft-gate: FAIL (${fileFindings.length} file${fileFindings.length === 1 ? '' : 's'}): ${summary}\n`);
      process.exit(1);
    }

    if (opts.phase === 'post-edit') {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: `designer-craft-gate: ${summary}`,
          },
        }) + '\n'
      );
      process.exit(0);
    }

    // Stop phase (blocking)
    const decision = opts.hook === 'antigravity' ? 'continue' : 'block';
    process.stdout.write(
      JSON.stringify({
        decision,
        reason: `designer-craft-gate failed: ${summary}`,
      }) + '\n'
    );
    process.exit(0);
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

module.exports = { scanFileContent, stripComments, extractOpenTags, main };
