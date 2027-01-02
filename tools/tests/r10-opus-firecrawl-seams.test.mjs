import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

let formatAgyPolicy;
let reexportedPlanFirecrawlInstall;
let planFirecrawlInstall;
let probeFirecrawlEnv;
let resolveCargoFirecrawlBinary;
let setupFirecrawlLocal;
let checkClaudeAgent;
let parseFrontmatter;
let runOrphanSkillCheck;
let depsPromise = null;
const ensureDeps = async () => {
  if (formatAgyPolicy) return;
  depsPromise ??= Promise.all([
    import('../../install.mjs'),
    import('../lib/firecrawl-install.mjs'),
    import('../claude/lib.mjs'),
    import('../check-orphans.mjs'),
  ]);
  const [installMod, fcMod, claudeLibMod, orphanMod] = await depsPromise;
  formatAgyPolicy = installMod.formatAgyPolicy;
  reexportedPlanFirecrawlInstall = installMod.planFirecrawlInstall;
  planFirecrawlInstall = fcMod.planFirecrawlInstall;
  probeFirecrawlEnv = fcMod.probeFirecrawlEnv;
  resolveCargoFirecrawlBinary = fcMod.resolveCargoFirecrawlBinary;
  setupFirecrawlLocal = fcMod.setupFirecrawlLocal;
  checkClaudeAgent = claudeLibMod.checkClaudeAgent;
  parseFrontmatter = claudeLibMod.parseFrontmatter;
  runOrphanSkillCheck = orphanMod.runOrphanSkillCheck;
};

const isWin = process.platform === 'win32';
const normAbs = abs => (isWin ? abs.toLowerCase() : abs);

const fileTextCache = new Map();
const fileBufCache = new Map();
const LINK_NEEDLE = Buffer.from('](');
const AGENTS_NEEDLE = Buffer.from('.agents/');
const GEMINI_NEEDLE_1 = Buffer.from('gemini-');
const GEMINI_NEEDLE_2 = Buffer.from('GEMINI-');
const GEMINI_NEEDLE_3 = Buffer.from('Gemini-');
const readCached = abs => {
  let text = fileTextCache.get(abs);
  if (text === undefined) {
    const buf = fileBufCache.get(abs);
    text = buf !== undefined ? buf.toString('utf8') : fs.readFileSync(abs, 'utf8');
    fileTextCache.set(abs, text);
  }
  return text;
};
const readBufCached = abs => {
  let buf = fileBufCache.get(abs);
  if (buf === undefined) {
    const text = fileTextCache.get(abs);
    buf = text !== undefined ? Buffer.from(text, 'utf8') : fs.readFileSync(abs);
    fileBufCache.set(abs, buf);
  }
  return buf;
};
const readRel = relPath => readCached(path.join(repoRoot, relPath));
const existsCache = new Map();
const discoveredPaths = new Set();
const discoveredRoots = [];
const existsCached = abs => {
  const resolved = path.resolve(abs);
  const key = normAbs(resolved);
  let ok = existsCache.get(key);
  if (ok === undefined) {
    if (discoveredPaths.has(key)) {
      ok = true;
    } else {
      ok = fs.existsSync(resolved);
    }
    existsCache.set(key, ok);
  }
  return ok;
};
const existsRel = relPath => existsCached(path.join(repoRoot, relPath));

const IGNORE_DIRS = new Set(['node_modules', '.git', 'scratch', 'dist', 'build', '.harness', '.agent_worktrees', '.impeccable', 'evals']);
const SKIP_SCAN_SUBDIRS = new Set(['img', 'bin']);
const MD_SCAN_ROOTS = [
  '.agents/rules', '.agents/agents', '.agents/skills',
  '.claude/rules', '.claude/agents', '.claude/commands', '.claude/skills',
  '.codex/rules', '.codex/agents', '.codex/skills',
];
const RESOURCE_SKIP_DIRS = new Set(['dist', 'src', 'esm', 'cjs', 'umd', 'minified', 'types', 'test', 'tests', 'playground', 'assets', 'img', 'bin', '.github']);
const walkCache = new Map();
const treeFilesByRoot = new Map();
let prewarmPromise = null;

async function readFilesBounded(paths, concurrency = 64) {
  let idx = 0;
  const worker = async () => {
    while (idx < paths.length) {
      const abs = paths[idx++];
      if (fileBufCache.has(abs) || fileTextCache.has(abs)) continue;
      try {
        const buf = await fsp.readFile(abs);
        fileBufCache.set(abs, buf);
      } catch {
        /* optional file */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, paths.length) }, worker));
}

const R10_CACHE_PATH = path.join(repoRoot, '.cache', 'r10-scan-cache.json');
const R10_HARNESS_TOKENS = [
  'harness.mjs', 'harness-code-gate.cjs', 'security-auditor', 'skeptic',
  'tdd-guide', 'penetration-tester',
  'backend.md', 'security.md', 'learned-invariants.md',
];
const R10_DESIGNER_TOKENS = [
  'designer-craft-gate.cjs', 'impeccable', 'design-taste-frontend',
  'creative-libraries', 'frontend.md', 'UI_Always.md', 'MOTION.md',
];
const R10_MODES_JSON_PATH = path.join(repoRoot, 'tools', 'modes.json');
const R10_MODES_SHA256 = crypto.createHash('sha256')
  .update(readBufCached(R10_MODES_JSON_PATH))
  .digest('hex');
const R10_CACHE_VERSION = crypto.createHash('sha256')
  .update(JSON.stringify({ v: 3, h: R10_HARNESS_TOKENS, d: R10_DESIGNER_TOKENS, modes: R10_MODES_SHA256 }))
  .digest('hex').slice(0, 16);
const r10NoCache = () => process.env.SKILLS_NO_CACHE === '1' || process.env.SKILLS_NO_CACHE === 'true';
const r10ReadOnly = () => process.env.SKILLS_CACHE_READONLY === '1' || process.env.SKILLS_CACHE_READONLY === 'true';

let r10CacheLoaded = false;
let r10CacheDirty = false;
let r10Cache = null;
const r10StatMap = new Map();

function loadR10Cache() {
  if (r10NoCache()) return null;
  if (r10CacheLoaded) return r10Cache;
  r10CacheLoaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(R10_CACHE_PATH, 'utf8'));
    if (raw && raw.version === R10_CACHE_VERSION && raw.files && typeof raw.files === 'object') {
      r10Cache = raw;
      return r10Cache;
    }
  } catch {
    /* miss or corrupt */
  }
  r10Cache = { version: R10_CACHE_VERSION, files: Object.create(null) };
  return r10Cache;
}

function flushR10Cache() {
  if (!r10CacheDirty || !r10Cache || r10NoCache() || r10ReadOnly()) return;
  r10CacheDirty = false;
  const tmp = `${R10_CACHE_PATH}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(R10_CACHE_PATH), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(r10Cache), 'utf8');
    fs.renameSync(tmp, R10_CACHE_PATH);
  } catch {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  }
}
process.once('exit', flushR10Cache);

function statKeyMatches(entry, st) {
  return entry && st && entry.m === st.mtimeMs && entry.s === st.size && entry.c === st.ctimeMs;
}

async function statFilesBounded(paths, concurrency = 64) {
  let idx = 0;
  const worker = async () => {
    while (idx < paths.length) {
      const abs = paths[idx++];
      if (r10StatMap.has(abs)) continue;
      try {
        r10StatMap.set(abs, await fsp.lstat(abs));
      } catch {
        /* optional file */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, paths.length) }, worker));
}

function ensurePrewarmed() {
  if (prewarmPromise) return prewarmPromise;
  prewarmPromise = (async () => {
    const toScanSet = new Set([
      path.join(repoRoot, 'AGENTS.md'),
      path.join(repoRoot, 'CLAUDE.md'),
      path.join(repoRoot, 'INSTALL.md'),
      path.join(repoRoot, 'README.MD'),
      path.join(repoRoot, '.claude/CLAUDE.md'),
      path.join(repoRoot, '.claude/CLAUDE.designer.md'),
      path.join(repoRoot, '.claude/swarm.designer.md'),
      path.join(repoRoot, '.codex/AGENTS.md'),
      path.join(repoRoot, '.codex/AGENTS.designer.md'),
      path.join(repoRoot, '.codex/swarm.designer.md'),
      path.join(repoRoot, '.codex/config.example.toml'),
    ]);

    const walkAllLive = async () => {
      const walkedDirs = [];
      const walkTargeted = async (dir, mdList, tomlList, skipSet = IGNORE_DIRS) => {
        let entries;
        try {
          entries = await fsp.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        walkedDirs.push(dir);
        const subDirs = [];
        for (const ent of entries) {
          const name = ent.name;
          if (skipSet.has(name)) continue;
          const full = path.join(dir, name);
          discoveredPaths.add(normAbs(full));
          if (ent.isDirectory()) {
            if (SKIP_SCAN_SUBDIRS.has(name) && (full.includes(`${path.sep}assets${path.sep}photos${path.sep}img`) || full.includes(`${path.sep}scripts${path.sep}bin`))) {
              continue;
            }
            subDirs.push(full);
          } else {
            const lower = name.toLowerCase();
            if (lower.endsWith('.md')) {
              mdList.push(full);
              toScanSet.add(full);
            } else if (lower.endsWith('.toml')) {
              tomlList.push(full);
              toScanSet.add(full);
            }
          }
        }
        if (subDirs.length > 0) {
          await Promise.all(subDirs.map(sd => walkTargeted(sd, mdList, tomlList, skipSet)));
        }
      };

      const rootEntsP = fsp.readdir(repoRoot).then(names => {
        for (const n of names) discoveredPaths.add(normAbs(path.join(repoRoot, n)));
      }).catch(() => {});
      const editionTopP = Promise.all(['.agents', '.claude', '.codex'].map(async ed => {
        const edDir = path.join(repoRoot, ed);
        discoveredPaths.add(normAbs(edDir));
        try {
          const names = await fsp.readdir(edDir);
          for (const n of names) discoveredPaths.add(normAbs(path.join(edDir, n)));
        } catch {
          /* optional */
        }
      }));

      const rootWalksP = MD_SCAN_ROOTS.map(async relRoot => {
        const dir = path.join(repoRoot, relRoot);
        const mdList = [];
        const tomlList = [];
        discoveredPaths.add(normAbs(dir));
        await walkTargeted(dir, mdList, tomlList, IGNORE_DIRS);
        walkCache.set(`${dir}|.md`, mdList);
        walkCache.set(`${dir}|.toml`, tomlList);
        walkCache.set(`${dir}|.md,.toml`, [...mdList, ...tomlList]);
      });

      const resSkip = new Set([...IGNORE_DIRS, ...RESOURCE_SKIP_DIRS]);
      const resourceWalksP = ['.claude/resources', '.codex/resources'].map(async relRoot => {
        const dir = path.join(repoRoot, relRoot);
        const mdList = [];
        const tomlList = [];
        await walkTargeted(dir, mdList, tomlList, resSkip);
        walkCache.set(`${dir}|.md,.toml`, [...mdList, ...tomlList]);
      });

      await Promise.all([rootEntsP, editionTopP, ...rootWalksP, ...resourceWalksP]);
      const uniqueDirs = [...new Set(walkedDirs)];
      await statFilesBounded(uniqueDirs, 64);
      return uniqueDirs
        .filter(d => r10StatMap.get(d)?.isDirectory())
        .map(d => [rel(d), r10StatMap.get(d).mtimeMs]);
    };

    const cache = loadR10Cache();

    if (!cache) {
      await walkAllLive();
      await readFilesBounded([...toScanSet], 64);
      return;
    }

    const repoPrefix = repoRoot.endsWith(path.sep) ? repoRoot : repoRoot + path.sep;
    const fastAbs = r => (isWin
      ? repoPrefix + (r.includes('/') ? r.replaceAll('/', '\\') : r)
      : repoPrefix + r);

    // Fast live validation: lstat every cached directory + tracked file + extra non-md link targets.
    // Any added, deleted, or renamed file/dir updates its parent dir mtimeMs and forces a full live walk.
    let dirsValid = Array.isArray(cache.dirs) && cache.dirs.length > 0 && cache.walkLists && typeof cache.walkLists === 'object';
    if (dirsValid) {
      const dirAbsList = new Array(cache.dirs.length);
      for (let i = 0; i < cache.dirs.length; i++) dirAbsList[i] = fastAbs(cache.dirs[i][0]);
      const fileAbsSet = new Set(toScanSet);
      for (const list of Object.values(cache.walkLists)) {
        for (let i = 0; i < list.length; i++) fileAbsSet.add(fastAbs(list[i]));
      }
      const extraTargetList = Array.isArray(cache.extraTargets) ? cache.extraTargets : [];
      const extraAbsList = new Array(extraTargetList.length);
      for (let i = 0; i < extraTargetList.length; i++) extraAbsList[i] = fastAbs(extraTargetList[i]);
      await statFilesBounded([...dirAbsList, ...fileAbsSet, ...extraAbsList], 128);
      for (let i = 0; i < cache.dirs.length; i++) {
        const [, m] = cache.dirs[i];
        const st = r10StatMap.get(dirAbsList[i]);
        if (!st || !st.isDirectory() || st.mtimeMs !== m) {
          dirsValid = false;
          break;
        }
        discoveredPaths.add(normAbs(dirAbsList[i]));
      }
      if (dirsValid) {
        for (let i = 0; i < extraAbsList.length; i++) {
          if (r10StatMap.get(extraAbsList[i])) discoveredPaths.add(normAbs(extraAbsList[i]));
        }
        for (const [key, list] of Object.entries(cache.walkLists)) {
          const pipe = key.indexOf('|');
          const relRoot = key.slice(0, pipe);
          const extKey = key.slice(pipe + 1);
          const absList = new Array(list.length);
          for (let i = 0; i < list.length; i++) {
            const abs = fastAbs(list[i]);
            absList[i] = abs;
            discoveredPaths.add(normAbs(abs));
            toScanSet.add(abs);
          }
          walkCache.set(`${fastAbs(relRoot)}|${extKey}`, absList);
        }
        // Rebuild combined '.md,.toml' lists in RAM instead of duplicating them on disk.
        for (const relRoot of MD_SCAN_ROOTS) {
          const base = fastAbs(relRoot);
          const mds = walkCache.get(`${base}|.md`) || [];
          const tomls = walkCache.get(`${base}|.toml`) || [];
          walkCache.set(`${base}|.md,.toml`, tomls.length ? [...mds, ...tomls] : mds);
        }
      }
    }

    if (!dirsValid) {
      const dirEntries = await walkAllLive();
      cache.dirs = dirEntries;
      cache.walkLists = Object.create(null);
      for (const [k, absList] of walkCache.entries()) {
        const pipe = k.indexOf('|');
        const relRoot = rel(k.slice(0, pipe));
        const extKey = k.slice(pipe + 1);
        if (extKey === '.md,.toml' && MD_SCAN_ROOTS.includes(relRoot)) continue;
        cache.walkLists[`${relRoot}|${extKey}`] = absList.map(rel);
      }
      r10CacheDirty = true;
      await statFilesBounded([...toScanSet], 128);
    }

    const stalePaths = [];
    for (const abs of toScanSet) {
      const st = r10StatMap.get(abs);
      if (!st) continue;
      const r = rel(abs);
      if (r.includes('/evals/') || r === '.codex/README.md' || r === '.codex/CONVERSION_REVIEW.md') continue;
      if (r.startsWith('.agents/') && r.endsWith('.toml')) continue;
      if (!statKeyMatches(cache.files[r], st)) {
        stalePaths.push(abs);
      }
    }
    if (stalePaths.length > 0) {
      await readFilesBounded(stalePaths, 64);
    }
  })();
  return prewarmPromise;
}

// Start libuv walk+lstat prewarm AND dynamic ESM imports concurrently so I/O overlaps module load.
ensurePrewarmed();
depsPromise = Promise.all([
  import('../../install.mjs'),
  import('../lib/firecrawl-install.mjs'),
  import('../claude/lib.mjs'),
  import('../check-orphans.mjs'),
]);

function walkFiles(dir, exts) {
  const key = `${dir}|${exts.join(',')}`;
  const cached = walkCache.get(key);
  if (cached) return cached;
  const resolvedDir = path.resolve(dir);
  const normDir = normAbs(resolvedDir);
  const normDirPrefix = normDir.endsWith(path.sep) ? normDir : normDir + path.sep;
  let sourceList = null;
  for (const rootNorm of discoveredRoots) {
    const rootPrefix = rootNorm.endsWith(path.sep) ? rootNorm : rootNorm + path.sep;
    if (normDir === rootNorm || normDir.startsWith(rootPrefix)) {
      sourceList = treeFilesByRoot.get(rootNorm);
      break;
    }
  }
  const out = [];
  if (sourceList) {
    for (const full of sourceList) {
      const fullNorm = normAbs(full);
      if (!fullNorm.startsWith(normDirPrefix)) continue;
      const lower = fullNorm;
      for (const e of exts) {
        if (lower.endsWith(e)) {
          out.push(full);
          break;
        }
      }
    }
  } else if (existsCached(resolvedDir)) {
    const stack = [resolvedDir];
    while (stack.length) {
      const cur = stack.pop();
      for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
        if (IGNORE_DIRS.has(ent.name)) continue;
        const full = path.join(cur, ent.name);
        if (ent.isDirectory()) {
          stack.push(full);
        } else {
          const lower = ent.name.toLowerCase();
          for (const e of exts) {
            if (lower.endsWith(e)) {
              out.push(full);
              break;
            }
          }
        }
      }
    }
  }
  walkCache.set(key, out);
  return out;
}

function rel(abs) {
  return path.relative(repoRoot, abs).replace(/\\/g, '/');
}

const LINK_RE = /(?<!!)\[([^\]]*)\]\(([^)]+)\)/g;
const TITLE_SPLIT_RE = /^(\S+)\s+["'].*["']$/;
const SKIP_PROTOCOL_RE = /^(https?:|mailto:|tel:|file:|data:|javascript:|#)/i;
const FENCE_RE = /^(\s*)(`{3,}|~{3,})/;
const INLINE_CODE_RE = /`[^`]*`/g;
const GEMINI_RE = /gemini-helium|gemini-4-neon/i;
const AGENTS_LEAK_RE = /\.agents\//;
const HOOK_PATH_RE = /(?:\$\{CLAUDE_PROJECT_DIR\}\/)?(\.(?:agents|claude|codex)\/[A-Za-z0-9_./-]+\.(?:cjs|mjs|js)\b)/g;

function stripCodeFencesAndInline(text) {
  const lines = text.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  return lines.map(line => {
    const m = line.match(FENCE_RE);
    if (m) {
      if (!inFence) {
        inFence = true;
        fenceChar = m[2][0];
        fenceLen = m[2].length;
        return '';
      }
      if (m[2][0] === fenceChar && m[2].length >= fenceLen && line.trim().replace(/[`~]/g, '') === '') {
        inFence = false;
        return '';
      }
    }
    if (inFence) return '';
    return line.includes('`') ? line.replace(INLINE_CODE_RE, match => ' '.repeat(match.length)) : line;
  });
}

function linkBaseDir(r, file) {
  if (
    r === '.claude/CLAUDE.md'
    || r === '.claude/CLAUDE.designer.md'
    || r === '.codex/AGENTS.md'
    || r === '.codex/AGENTS.designer.md'
    || r.startsWith('.claude/commands/')
  ) {
    return repoRoot;
  }
  if (r === '.claude/swarm.designer.md') return path.join(repoRoot, '.claude/rules');
  if (r === '.codex/swarm.designer.md') return path.join(repoRoot, '.codex/rules');
  return path.dirname(file);
}

function isVendorStrippedLink(r, target) {
  if (/^\.(agents|claude|codex)\/skills\/avoid-ai-writing\/(corpus|detector|docs)\//.test(r)) {
    return target.includes('evals/') || target.includes('fixtures/');
  }
  if (/^\.(claude|codex)\/skills\/archify\/modules\/code-analysis\/docs\/TS-UPSTREAM-LEDGER\.md$/.test(r)) {
    return target.includes('/test/');
  }
  return false;
}

// ============================================================================
// Suite 1: Claude Opus + Haiku /swarm invariants
// ============================================================================

const readCachedAsync = async abs => {
  let text = fileTextCache.get(abs);
  if (text !== undefined) return text;
  let buf = fileBufCache.get(abs);
  if (buf === undefined) {
    buf = await fsp.readFile(abs);
    fileBufCache.set(abs, buf);
  }
  text = buf.toString('utf8');
  fileTextCache.set(abs, text);
  return text;
};

describe('r10-opus-firecrawl-seams', () => {
test('Claude Opus + Haiku policy: zero sonnet mentions across Claude swarm/policy/agent surfaces', () => {
  const agentFiles = fs.readdirSync(path.join(repoRoot, '.claude/agents'))
    .filter(f => f.endsWith('.md'))
    .sort()
    .map(f => `.claude/agents/${f}`);

  assert.equal(agentFiles.length, 10, 'expected exactly 10 Claude agents');

  const targets = [
    ...agentFiles,
    '.claude/commands/swarm.md',
    '.claude/rules/swarm.md',
    '.claude/swarm.designer.md',
    '.claude/CLAUDE.md',
    '.claude/CLAUDE.designer.md',
    'CLAUDE.md',
    '.claude/rules/learned-invariants.md',
    '.claude/skills/learn/SKILL.md',
    'tools/claude/templates/rules/swarm.md',
  ];

  const hits = [];
  for (const t of targets) {
    const lines = readCached(path.join(repoRoot, t)).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (/\bsonnet\b/i.test(lines[i])) {
        hits.push(`${t}:${i + 1}: ${lines[i].trim()}`);
      }
    }
  }
  assert.deepEqual(hits, [], `unexpected sonnet mentions:\n${hits.join('\n')}`);
});

test('Claude /swarm command omits model/effort frontmatter and inherits coordinator Opus effort', async () => {
  await ensureDeps();
  const swarmCmd = readCached(path.join(repoRoot, '.claude/commands/swarm.md'));
  const { frontmatter, body } = parseFrontmatter(swarmCmd, '.claude/commands/swarm.md');
  assert.equal(frontmatter.model, undefined, '/swarm command must omit model: frontmatter');
  assert.equal(frontmatter.effort, undefined, '/swarm command must omit effort: frontmatter');
  assert.match(body, /inherit.*selected Opus reasoning effort/i);
  assert.match(body, /never override coordinator effort/i);
});

test('Claude agents pin only opus or haiku with low/medium effort; haiku strictly explorer.md', async () => {
  await ensureDeps();
  const agentDir = path.join(repoRoot, '.claude/agents');
  const files = fs.readdirSync(agentDir).filter(f => f.endsWith('.md')).sort();
  assert.equal(files.length, 10);

  for (const file of files) {
    const content = readCached(path.join(agentDir, file));
    const { frontmatter } = parseFrontmatter(content, file);
    assert.deepEqual(checkClaudeAgent(frontmatter, file), [], `${file} failed checkClaudeAgent`);
    assert.ok(
      frontmatter.model === 'opus' || frontmatter.model === 'haiku',
      `${file} must pin only opus or haiku, got ${JSON.stringify(frontmatter.model)}`,
    );
    assert.ok(
      frontmatter.effort === 'low' || frontmatter.effort === 'medium',
      `${file} must pin effort low or medium, got ${JSON.stringify(frontmatter.effort)}`,
    );
    if (frontmatter.model === 'haiku') {
      assert.equal(file, 'explorer.md', `haiku may only be pinned on explorer.md, found on ${file}`);
    } else {
      assert.notEqual(file, 'explorer.md', 'explorer.md must be pinned to haiku');
    }
  }
});

test('checkClaudeAgent validator rejects sonnet and high/max effort, accepts opus/haiku at low/medium', async () => {
  await ensureDeps();
  const base = { name: 'sample', description: 'Sample agent', tools: 'Read, Grep, Glob' };

  assert.ok(checkClaudeAgent({ ...base, model: 'sonnet', effort: 'low' }, 'sample.md').some(e => /sonnet/i.test(e)));
  assert.ok(checkClaudeAgent({ ...base, model: 'opus', effort: 'high' }, 'sample.md').some(e => /effort: high/i.test(e)));
  assert.ok(checkClaudeAgent({ ...base, model: 'opus', effort: 'max' }, 'sample.md').some(e => /effort: max/i.test(e)));

  assert.deepEqual(checkClaudeAgent({ ...base, model: 'opus', effort: 'low' }, 'sample.md'), []);
  assert.deepEqual(checkClaudeAgent({ ...base, model: 'opus', effort: 'medium' }, 'sample.md'), []);
  assert.deepEqual(checkClaudeAgent({ ...base, model: 'haiku', effort: 'low' }, 'sample.md'), []);
});

// ============================================================================
// Suite 2: planFirecrawlInstall() state-machine & idempotency
// ============================================================================

test('install.mjs re-exports planFirecrawlInstall and resolveCargoFirecrawlBinary handles win32/posix', async () => {
  await ensureDeps();
  assert.equal(reexportedPlanFirecrawlInstall, planFirecrawlInstall);
  assert.equal(
    resolveCargoFirecrawlBinary('win32', 'C:\\Users\\alice'),
    'C:\\Users\\alice\\.cargo\\bin\\firecrawl-local.exe',
  );
  assert.equal(
    resolveCargoFirecrawlBinary('linux', '/home/alice'),
    '/home/alice/.cargo/bin/firecrawl-local',
  );
  assert.equal(
    resolveCargoFirecrawlBinary('darwin', '/Users/alice'),
    '/Users/alice/.cargo/bin/firecrawl-local',
  );
});

test('planFirecrawlInstall covers all 4 explicit states across Windows and POSIX', async () => {
  await ensureDeps();
  const platforms = [
    {
      platform: 'win32',
      home: { userProfile: 'C:\\Users\\dev' },
      expectedBin: 'C:\\Users\\dev\\.cargo\\bin\\firecrawl-local.exe',
      expectedFix: '$env:PATH = "$env:USERPROFILE\\.cargo\\bin;$env:PATH"',
    },
    {
      platform: 'linux',
      home: { homeDir: '/home/dev' },
      expectedBin: '/home/dev/.cargo/bin/firecrawl-local',
      expectedFix: 'export PATH="$HOME/.cargo/bin:$PATH"',
    },
    {
      platform: 'darwin',
      home: { homeDir: '/Users/dev' },
      expectedBin: '/Users/dev/.cargo/bin/firecrawl-local',
      expectedFix: 'export PATH="$HOME/.cargo/bin:$PATH"',
    },
  ];
  assert.equal(platforms.length, 3);

  for (const p of platforms) {
    // 1. skip-installed
    const s1 = planFirecrawlInstall({
      platform: p.platform,
      ...p.home,
      installedVersion: 'firecrawl-local 0.5.0',
      cargoBinExists: true,
      withFirecrawl: true,
      hasCargo: true,
      linker: 'gcc',
    });
    assert.equal(s1.state, 'skip-installed');
    assert.equal(s1.version, 'firecrawl-local 0.5.0');

    // 2. warn-path
    const s2 = planFirecrawlInstall({
      platform: p.platform,
      ...p.home,
      installedVersion: null,
      cargoBinExists: true,
      withFirecrawl: true,
      hasCargo: true,
      linker: 'gcc',
    });
    assert.equal(s2.state, 'warn-path');
    assert.equal(s2.binaryPath, p.expectedBin);
    assert.equal(s2.pathFix, p.expectedFix);

    // 3. install-cargo
    const linker = p.platform === 'win32' ? 'cl.exe' : 'cc';
    const s3 = planFirecrawlInstall({
      platform: p.platform,
      ...p.home,
      installedVersion: null,
      cargoBinExists: false,
      withFirecrawl: true,
      hasCargo: true,
      linker,
    });
    assert.equal(s3.state, 'install-cargo');
    assert.deepEqual(s3.command, ['cargo', 'install', 'firecrawl-local', '--locked']);
    assert.equal(s3.linker, linker);

    // 4a. skip-missing-prereqs (not requested)
    const s4a = planFirecrawlInstall({
      platform: p.platform,
      ...p.home,
      withFirecrawl: false,
    });
    assert.equal(s4a.state, 'skip-missing-prereqs');
    assert.equal(s4a.optInRequested, false);
    assert.ok(s4a.manualCommands.length > 0);

    // 4b. skip-missing-prereqs (requested, missing cargo + linker)
    const s4b = planFirecrawlInstall({
      platform: p.platform,
      ...p.home,
      installedVersion: null,
      cargoBinExists: false,
      withFirecrawl: true,
      hasCargo: false,
      linker: null,
    });
    assert.equal(s4b.state, 'skip-missing-prereqs');
    assert.equal(s4b.optInRequested, true);
    assert.ok(s4b.missingPrereqs.includes('cargo'));
    assert.ok(s4b.missingPrereqs.some(m => /linker/i.test(m)));
    if (p.platform === 'darwin') {
      assert.ok(s4b.manualCommands.some(c => c.includes('xcode-select --install')));
    }
    if (p.platform === 'win32') {
      assert.ok(s4b.manualCommands.some(c => c.includes('winget install Rustlang.Rustup')));
      assert.ok(s4b.manualCommands.some(c => /never auto-downloaded/i.test(c)));
    }
  }
});

test('setupFirecrawlLocal is idempotent, zero-spawn when disabled, and never calls firecrawl-local init', async () => {
  await ensureDeps();
  // Zero spawn when withFirecrawl: false
  const disabledCalls = [];
  const disabledRes = setupFirecrawlLocal({
    withFirecrawl: false,
    platform: 'linux',
    homeDir: '/home/dev',
    execute: (cmd, args) => {
      disabledCalls.push([cmd, ...args]);
      throw new Error('must not spawn when withFirecrawl is false');
    },
    logger: () => {},
  });
  assert.equal(disabledRes.status, 'skip-missing-prereqs');
  assert.equal(disabledRes.ran, false);
  assert.deepEqual(disabledCalls, []);

  // probeFirecrawlEnv also zero-spawn when disabled
  probeFirecrawlEnv({
    withFirecrawl: false,
    execute: () => {
      throw new Error('probeFirecrawlEnv must not spawn when withFirecrawl is false');
    },
  });

  // Already installed on PATH -> runs ONLY --version
  const installedCalls = [];
  const installedRes = setupFirecrawlLocal({
    withFirecrawl: true,
    platform: 'win32',
    userProfile: 'C:\\Users\\dev',
    execute: (cmd, args) => {
      installedCalls.push([cmd, ...args]);
      if (cmd === 'firecrawl-local' && args[0] === '--version') {
        return { status: 0, stdout: 'firecrawl-local 0.5.0\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: 'unexpected call' };
    },
    existsSync: () => false,
    logger: () => {},
  });
  assert.equal(installedRes.status, 'skip-installed');
  assert.equal(installedRes.ran, false);
  assert.deepEqual(installedCalls, [['firecrawl-local', '--version']]);

  // Present under cargo bin dir -> warn-path, never rebuilds or runs init
  const warnCalls = [];
  const warnRes = setupFirecrawlLocal({
    withFirecrawl: true,
    platform: 'linux',
    homeDir: '/home/dev',
    execute: (cmd, args) => {
      warnCalls.push([cmd, ...args]);
      return { status: 1, stdout: '', stderr: '' };
    },
    existsSync: p => p === '/home/dev/.cargo/bin/firecrawl-local',
    logger: () => {},
  });
  assert.equal(warnRes.status, 'warn-path');
  assert.equal(warnRes.ran, false);
  assert.deepEqual(warnCalls, [['firecrawl-local', '--version']]);

  // Install cargo (dryRun and real) -> never calls init
  const dryRunModes = [true, false];
  assert.equal(dryRunModes.length, 2);
  for (const dryRun of dryRunModes) {
    const installCalls = [];
    const installRes = setupFirecrawlLocal({
      withFirecrawl: true,
      dryRun,
      platform: 'linux',
      homeDir: '/home/dev',
      execute: (cmd, args, opts) => {
        installCalls.push({ cmd, args, shell: opts?.shell });
        if (cmd === 'firecrawl-local') return { status: 1, stdout: '', stderr: '' };
        if (cmd === 'cargo' && args[0] === '--version') return { status: 0, stdout: 'cargo 1.85.0\n', stderr: '' };
        if (cmd === 'which' && args[0] === 'gcc') return { status: 0, stdout: '/usr/bin/gcc\n', stderr: '' };
        if (cmd === 'cargo' && args[0] === 'install') return { status: 0, stdout: 'installed\n', stderr: '' };
        return { status: 1, stdout: '', stderr: '' };
      },
      existsSync: () => false,
      logger: () => {},
    });
    assert.equal(installRes.status, dryRun ? 'planned' : 'installed');
    assert.equal(installRes.ran, !dryRun);
    assert.ok(installCalls.every(c => c.shell === false), 'all subprocess calls must use shell: false');
    assert.ok(installCalls.every(c => !c.args.includes('init')), 'must never call init');
    if (dryRun) {
      assert.ok(installCalls.every(c => !(c.cmd === 'cargo' && c.args[0] === 'install')));
    } else {
      assert.ok(installCalls.some(c => c.cmd === 'cargo' && c.args.join(' ') === 'install firecrawl-local --locked'));
    }
  }

  // Static check on source: never passes 'init' as a command argument
  const src = readRel('tools/lib/firecrawl-install.mjs');
  assert.doesNotMatch(src, /['"]init['"]/, 'firecrawl-install.mjs must never invoke init subcommand');
});

// ============================================================================
// Suite 3: firecrawl-local skill & config invariants
// ============================================================================

test('firecrawl-local skill copies exist, <= 6500 B, enforce FIRECRAWL_CLOUD=off, and have clean boundaries', () => {
  const skillPaths = [
    '.agents/skills/firecrawl-local/SKILL.md',
    '.claude/skills/firecrawl-local/SKILL.md',
    '.codex/skills/firecrawl-local/SKILL.md',
  ];
  assert.equal(skillPaths.length, 3);

  for (const sp of skillPaths) {
    assert.ok(existsRel(sp), `missing ${sp}`);
    const abs = path.join(repoRoot, sp);
    const bytes = fs.statSync(abs).size;
    assert.ok(bytes <= 6500, `${sp} exceeds 6500 B (${bytes} B)`);

    const text = fs.readFileSync(abs, 'utf8');
    assert.match(text, /\$env:FIRECRAWL_CLOUD="off"/, `${sp} missing PowerShell FIRECRAWL_CLOUD=off`);
    assert.match(text, /\bFIRECRAWL_CLOUD=off\b/, `${sp} missing POSIX FIRECRAWL_CLOUD=off`);
    assert.match(text, /--markdown/, `${sp} missing --markdown flag`);
    assert.match(text, /--format markdown,links/, `${sp} missing --format markdown,links`);
    assert.match(text, /FIRECRAWL_LOCAL_BROWSER=never/, `${sp} missing FIRECRAWL_LOCAL_BROWSER=never`);
    assert.match(text, /FIRECRAWL_CHROME_PATH/, `${sp} missing FIRECRAWL_CHROME_PATH`);
    assert.match(text, /PDF[\s\S]{0,30}Office/i, `${sp} missing PDF/Office parsing`);
    assert.match(text, /\bagent-browser\b/, `${sp} missing boundary vs agent-browser`);
    assert.match(text, /\bplaywright-skill\b/, `${sp} missing boundary vs playwright-skill`);
    assert.match(text, /\bextract-taste\b/, `${sp} missing boundary vs extract-taste`);
    assert.match(text, /\bcompetitor-alternatives\b/, `${sp} missing Designer intake ref competitor-alternatives`);
    assert.match(text, /\bseo-audit\b/, `${sp} missing Designer intake ref seo-audit`);
    assert.match(text, /\bsearch_web\b/, `${sp} missing web search boundary search_web`);
    assert.match(text, /\bfind-references\b/, `${sp} missing web search boundary find-references`);
    assert.match(text, /\bdeep-research\b/, `${sp} missing web search boundary deep-research`);
    for (const banned of ['search', 'json', 'summary', 'Interact', 'Agent', 'Alexandria']) {
      assert.match(text, new RegExp(`\\b${banned}\\b`), `${sp} missing cloud-only ban for ${banned}`);
    }
    assert.doesNotMatch(text, /FIRECRAWL_LOCAL_ALLOW_PRIVATE/, `${sp} must not mention FIRECRAWL_LOCAL_ALLOW_PRIVATE`);
  }
});

test('INSTALL.md, tools/modes.json, and AGY(designer) policy cap satisfy Firecrawl invariants', async () => {
  await ensureDeps();
  const installMd = readRel('INSTALL.md');
  assert.match(installMd, /^## Firecrawl Local/m, 'INSTALL.md missing Firecrawl Local section');
  assert.match(installMd, /"FIRECRAWL_CLOUD"\s*:\s*"off"/, 'INSTALL.md MCP snippet missing "FIRECRAWL_CLOUD": "off"');
  assert.doesNotMatch(installMd, /FIRECRAWL_LOCAL_ALLOW_PRIVATE/, 'INSTALL.md must not mention FIRECRAWL_LOCAL_ALLOW_PRIVATE');

  const modes = JSON.parse(readRel('tools/modes.json'));
  assert.ok(modes.skills.shared.includes('firecrawl-local'), 'firecrawl-local must be in skills.shared');
  assert.ok(!modes.skills.harnessOnly.includes('firecrawl-local'), 'firecrawl-local must not be in skills.harnessOnly');
  assert.ok(!modes.skills.designerOnly.includes('firecrawl-local'), 'firecrawl-local must not be in skills.designerOnly');
  assert.equal(modes.skills.shared.length, 21, `expected 21 shared skills, got ${modes.skills.shared.length}`);
  assert.equal(modes.skills.harnessOnly.length, 32, `expected 32 harnessOnly skills, got ${modes.skills.harnessOnly.length}`);
  assert.equal(modes.skills.designerOnly.length, 25, `expected 25 designerOnly skills, got ${modes.skills.designerOnly.length}`);

  for (const ruleRel of [
    '.agents/rules/backend.md', '.agents/rules/frontend.md',
    '.claude/rules/backend.md', '.claude/rules/frontend.md',
    '.codex/rules/backend.md', '.codex/rules/frontend.md',
  ]) {
    assert.match(readRel(ruleRel), /\.\.\/skills\/firecrawl-local\/SKILL\.md/, `${ruleRel} must link firecrawl-local`);
  }

  const claudeProfiles = JSON.parse(readRel('tools/claude/profiles.json'));
  const codexProfiles = JSON.parse(readRel('.codex/profiles.json'));
  for (const [label, prof] of [['claude', claudeProfiles], ['codex', codexProfiles]]) {
    assert.ok(prof.frontend.includes('firecrawl-local'), `${label} frontend profile must include firecrawl-local`);
    assert.ok(prof.backend.includes('firecrawl-local'), `${label} backend profile must include firecrawl-local`);
  }

  const agyDesignerBytes = Buffer.byteLength(formatAgyPolicy(readRel('AGENTS.md'), 'designer'), 'utf8');
  assert.equal(agyDesignerBytes, 3561, `AGY(designer) must remain exact 3561 B (0 B Firecrawl delta), got ${agyDesignerBytes} B`);
  assert.ok(agyDesignerBytes <= 3584);
});

// ============================================================================
// Suite 4: Harness / Designer seam-integrity invariants
// ============================================================================

test('tools/modes.json partition is disjoint with 100% disk bijection and 0 orphans', async () => {
  await ensureDeps();
  const modes = JSON.parse(readRel('tools/modes.json'));
  for (const section of ['rules', 'skills', 'agents', 'claudeCommands', 'resources']) {
    const s = modes[section];
    assert.ok(s, `missing section ${section}`);
    const sets = {
      shared: new Set(s.shared || []),
      harnessOnly: new Set(s.harnessOnly || []),
      designerOnly: new Set(s.designerOnly || []),
    };
    for (const [bucket, arr] of Object.entries(s)) {
      assert.equal(new Set(arr).size, arr.length, `duplicate in modes.${section}.${bucket}`);
    }
    for (const [a, b] of [['shared', 'harnessOnly'], ['shared', 'designerOnly'], ['harnessOnly', 'designerOnly']]) {
      for (const item of sets[a]) {
        assert.ok(!sets[b].has(item), `overlap in modes.${section}: ${item} in both ${a} and ${b}`);
      }
    }
  }

  const orphanRes = runOrphanSkillCheck({ root: repoRoot });
  assert.equal(orphanRes.ok, true, `orphan check failed: ${orphanRes.errors.join('; ')}`);
  assert.equal(orphanRes.orphans.length, 0, `unexpected orphan skills: ${orphanRes.orphans.join(', ')}`);
  assert.equal(orphanRes.unlistedOnDisk.length, 0);
  assert.equal(orphanRes.missingOnDisk.length, 0);
});

test('zero dead relative markdown links across AGY/Claude/Codex rules, policies, commands, agents, and skills', async () => {
  await ensurePrewarmed();
  const mdScanRoots = [
    '.agents/rules', '.agents/agents', '.agents/skills',
    '.claude/rules', '.claude/agents', '.claude/commands', '.claude/skills',
    '.codex/rules', '.codex/agents', '.codex/skills',
  ];
  const mdScanFiles = [
    'AGENTS.md', 'CLAUDE.md', 'INSTALL.md', 'README.MD',
    '.claude/CLAUDE.md', '.claude/CLAUDE.designer.md', '.claude/swarm.designer.md',
    '.codex/AGENTS.md', '.codex/AGENTS.designer.md', '.codex/swarm.designer.md',
    '.codex/README.md', '.codex/CONVERSION_REVIEW.md',
  ].map(f => path.join(repoRoot, f)).filter(f => existsCached(f));

  for (const d of mdScanRoots) mdScanFiles.push(...walkFiles(path.join(repoRoot, d), ['.md']));

  const deadLinks = [];

  const linkTargetsCache = new Map();
  const extractLinkTargetsCached = (text) => {
    let cached = linkTargetsCache.get(text);
    if (cached) return cached;
    const stripped = stripCodeFencesAndInline(text);
    cached = [];
    for (let i = 0; i < stripped.length; i++) {
      const line = stripped[i];
      if (!line || !line.includes('](')) continue;
      let m;
      LINK_RE.lastIndex = 0;
      while ((m = LINK_RE.exec(line)) !== null) {
        let target = m[2].trim();
        const titleSplit = target.match(TITLE_SPLIT_RE);
        if (titleSplit) target = titleSplit[1];
        if (!target) continue;
        if (SKIP_PROTOCOL_RE.test(target)) continue;
        if (target.includes('<') || target.includes('>') || target.includes('{') || target.includes('}')) continue;
        const cleanTarget = target.split('#')[0].split('?')[0];
        if (!cleanTarget) continue;
        let decoded;
        try { decoded = decodeURIComponent(cleanTarget); } catch { decoded = cleanTarget; }
        cached.push([i + 1, target, decoded]);
      }
    }
    linkTargetsCache.set(text, cached);
    return cached;
  };

  const cache = loadR10Cache();
  const extraTargetsSeen = new Set(Array.isArray(cache?.extraTargets) ? cache.extraTargets : []);
  let extraDirty = false;
  for (const file of new Set(mdScanFiles)) {
    const r = rel(file);
    if (r.includes('/evals/')) continue;
    const st = r10StatMap.get(file);
    let entry = cache ? cache.files[r] : null;
    let targets;
    if (entry && statKeyMatches(entry, st) && Array.isArray(entry.links)) {
      targets = entry.links;
    } else {
      const buf = readBufCached(file);
      if (!buf.includes(LINK_NEEDLE)) {
        targets = [];
      } else {
        targets = extractLinkTargetsCached(readCached(file));
      }
      if (cache && st) {
        if (!entry || !statKeyMatches(entry, st)) {
          entry = { m: st.mtimeMs, s: st.size, c: st.ctimeMs };
          cache.files[r] = entry;
        }
        entry.links = targets;
        r10CacheDirty = true;
      }
    }
    if (targets.length === 0) continue;
    const baseDir = linkBaseDir(r, file);
    for (let j = 0; j < targets.length; j++) {
      const [lineNo, target, decoded] = targets[j];
      const resolved = path.resolve(baseDir, decoded);
      const key = normAbs(resolved);
      if (!discoveredPaths.has(key) && cache && !existsCache.has(key)) {
        const relTarget = rel(resolved);
        if (!relTarget.startsWith('..') && !extraTargetsSeen.has(relTarget)) {
          extraTargetsSeen.add(relTarget);
          extraDirty = true;
        }
      }
      if (!existsCached(resolved) && !isVendorStrippedLink(r, target)) {
        deadLinks.push(`${r}:${lineNo} -> ${target}`);
      }
    }
  }
  if (cache && extraDirty) {
    cache.extraTargets = [...extraTargetsSeen];
    r10CacheDirty = true;
  }

  assert.deepEqual(deadLinks, [], `dead relative links:\n${deadLinks.join('\n')}`);
});

test('zero cross-mode leakage across Harness and Designer policies, hooks, commands, rules, agents, and skills', async () => {
  await ensurePrewarmed();
  const modes = JSON.parse(readRel('tools/modes.json'));
  const harnessOnlyTokens = [
    'harness.mjs', 'harness-code-gate.cjs', 'security-auditor', 'skeptic',
    'tdd-guide', 'penetration-tester',
    'backend.md', 'security.md', 'learned-invariants.md',
  ];
  const designerOnlyTokens = [
    'designer-craft-gate.cjs', 'impeccable', 'design-taste-frontend',
    'creative-libraries', 'frontend.md', 'UI_Always.md', 'MOTION.md',
  ];

  const classify = r => {
    if ([
      '.claude/CLAUDE.designer.md', '.claude/swarm.designer.md',
      '.claude/hooks.impeccable.example.json', '.claude/scripts/designer-hook.cjs',
      '.codex/AGENTS.designer.md', '.codex/swarm.designer.md',
      '.codex/hooks.impeccable.example.json', '.codex/scripts/designer-hook.cjs',
      '.agents/hooks.impeccable.example.json',
    ].includes(r)) return 'designer';
    if ([
      'CLAUDE.md', '.claude/CLAUDE.md',
      '.claude/hooks.example.json', '.claude/scripts/harness-hook.cjs',
      '.codex/AGENTS.md', '.codex/hooks.example.json', '.codex/scripts/harness-hook.cjs',
      '.agents/hooks.example.json',
    ].includes(r)) return 'harness';
    const ruleM = r.match(/^\.(agents|claude|codex)\/rules\/([^/]+)$/);
    if (ruleM) {
      if (modes.rules.designerOnly.includes(ruleM[2])) return 'designer';
      if (modes.rules.harnessOnly.includes(ruleM[2])) return 'harness';
    }
    const cmdM = r.match(/^\.claude\/commands\/([^/]+)$/);
    if (cmdM) {
      if (modes.claudeCommands.designerOnly.includes(cmdM[1])) return 'designer';
      if (modes.claudeCommands.harnessOnly.includes(cmdM[1])) return 'harness';
    }
    const agM = r.match(/^\.(agents|claude|codex)\/agents\/([^/.]+)\.(md|toml)$/);
    if (agM) {
      if (modes.agents.designerOnly.includes(agM[2])) return 'designer';
      if (modes.agents.harnessOnly.includes(agM[2])) return 'harness';
    }
    const skM = r.match(/^\.(agents|claude|codex)\/skills\/([^/]+)\/SKILL\.md$/);
    if (skM) {
      if (modes.skills.designerOnly.includes(skM[2]) || modes.editionExtraSkills?.agy?.designerOnly?.includes(skM[2]) || modes.editionExtraSkills?.codex?.designerOnly?.includes(skM[2])) return 'designer';
      if (modes.skills.harnessOnly.includes(skM[2]) || modes.editionExtraSkills?.codex?.harnessOnly?.includes(skM[2])) return 'harness';
    }
    return null;
  };

  const candidates = [
    ...walkFiles(path.join(repoRoot, '.agents/rules'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.agents/agents'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.agents/skills'), ['.md']).filter(f => f.endsWith('SKILL.md')),
    ...walkFiles(path.join(repoRoot, '.claude/rules'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.claude/agents'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.claude/commands'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.claude/skills'), ['.md']).filter(f => f.endsWith('SKILL.md')),
    ...walkFiles(path.join(repoRoot, '.codex/rules'), ['.md']),
    ...walkFiles(path.join(repoRoot, '.codex/agents'), ['.toml']),
    ...walkFiles(path.join(repoRoot, '.codex/skills'), ['.md']).filter(f => f.endsWith('SKILL.md')),
    ...[
      'CLAUDE.md', '.claude/CLAUDE.md', '.claude/CLAUDE.designer.md', '.claude/swarm.designer.md',
      '.codex/AGENTS.md', '.codex/AGENTS.designer.md', '.codex/swarm.designer.md',
      '.claude/hooks.example.json', '.claude/hooks.impeccable.example.json',
      '.codex/hooks.example.json', '.codex/hooks.impeccable.example.json',
      '.agents/hooks.example.json', '.agents/hooks.impeccable.example.json',
      '.claude/scripts/harness-hook.cjs', '.claude/scripts/designer-hook.cjs',
      '.codex/scripts/harness-hook.cjs', '.codex/scripts/designer-hook.cjs',
    ].map(f => path.join(repoRoot, f)).filter(f => existsCached(f)),
  ];

  const escapeTok = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const harnessTokenRe = new RegExp(`(?<![A-Za-z0-9_-])(?:${harnessOnlyTokens.map(escapeTok).join('|')})(?![A-Za-z0-9_-])`, 'i');
  const designerTokenRe = new RegExp(`(?<![A-Za-z0-9_-])(?:${designerOnlyTokens.map(escapeTok).join('|')})(?![A-Za-z0-9_-])`, 'i');
  const harnessTokenRes = harnessOnlyTokens.map(tok => [tok, new RegExp(`(?<![A-Za-z0-9_-])${escapeTok(tok)}(?![A-Za-z0-9_-])`, 'i')]);
  const designerTokenRes = designerOnlyTokens.map(tok => [tok, new RegExp(`(?<![A-Za-z0-9_-])${escapeTok(tok)}(?![A-Za-z0-9_-])`, 'i')]);
  const leaks = [];
  const cache = loadR10Cache();
  for (const file of new Set(candidates)) {
    const r = rel(file);
    const mode = classify(r);
    if (!mode) continue;
    const st = r10StatMap.get(file);
    let entry = cache ? cache.files[r] : null;
    if (entry && statKeyMatches(entry, st) && entry.mode === mode && Array.isArray(entry.modeLeaks)) {
      for (const hit of entry.modeLeaks) leaks.push(hit);
      continue;
    }
    const text = readCached(file);
    const fileLeaks = [];
    const combinedRe = mode === 'designer' ? harnessTokenRe : designerTokenRe;
    if (combinedRe.test(text)) {
      const tokenRes = mode === 'designer' ? harnessTokenRes : designerTokenRes;
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (!combinedRe.test(lines[i])) continue;
        for (const [tok, re] of tokenRes) {
          if (re.test(lines[i])) {
            fileLeaks.push(`${r}:${i + 1} (${mode}) leaked ${tok}`);
          }
        }
      }
    }
    for (const hit of fileLeaks) leaks.push(hit);
    if (cache && st) {
      if (!entry || !statKeyMatches(entry, st)) {
        entry = { m: st.mtimeMs, s: st.size, c: st.ctimeMs };
        cache.files[r] = entry;
      }
      entry.mode = mode;
      entry.modeLeaks = fileLeaks;
      r10CacheDirty = true;
    }
  }

  assert.deepEqual(leaks, [], `cross-mode leakage:\n${leaks.join('\n')}`);
});

test('zero .agents/ or gemini model leaks in .claude/.codex .md/.toml and all hook/gate scripts resolve', async () => {
  await ensurePrewarmed();
  const leaks = [];
  const claudeFiles = [
    ...walkFiles(path.join(repoRoot, '.claude/rules'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.claude/agents'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.claude/commands'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.claude/skills'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.claude/resources'), ['.md', '.toml']),
    path.join(repoRoot, '.claude/CLAUDE.md'),
    path.join(repoRoot, '.claude/CLAUDE.designer.md'),
    path.join(repoRoot, '.claude/swarm.designer.md'),
    path.join(repoRoot, 'CLAUDE.md'),
  ].filter(f => existsCached(f));
  const codexFiles = [
    ...walkFiles(path.join(repoRoot, '.codex/rules'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.codex/agents'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.codex/skills'), ['.md', '.toml']),
    ...walkFiles(path.join(repoRoot, '.codex/resources'), ['.md', '.toml']),
    path.join(repoRoot, '.codex/AGENTS.md'),
    path.join(repoRoot, '.codex/AGENTS.designer.md'),
    path.join(repoRoot, '.codex/swarm.designer.md'),
    path.join(repoRoot, '.codex/config.example.toml'),
  ].filter(f => existsCached(f));

  const cache = loadR10Cache();
  for (const file of [...claudeFiles, ...codexFiles]) {
    const r = rel(file);
    if (r === '.codex/README.md' || r === '.codex/CONVERSION_REVIEW.md' || r.includes('/avoid-ai-writing/')) continue;
    const st = r10StatMap.get(file);
    let entry = cache ? cache.files[r] : null;
    if (entry && statKeyMatches(entry, st) && Array.isArray(entry.edLeaks)) {
      for (const hit of entry.edLeaks) leaks.push(hit);
      continue;
    }
    const fileLeaks = [];
    const buf = readBufCached(file);
    const hasAgents = buf.includes(AGENTS_NEEDLE);
    const maybeGemini = buf.includes(GEMINI_NEEDLE_1) || buf.includes(GEMINI_NEEDLE_2) || buf.includes(GEMINI_NEEDLE_3);
    if (hasAgents || maybeGemini) {
      const text = readCached(file);
      const hasGemini = GEMINI_RE.test(text);
      if (hasAgents || hasGemini) {
        const lines = text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (hasAgents && AGENTS_LEAK_RE.test(line)) {
            fileLeaks.push(`${r}:${i + 1} .agents/ leak: ${line.trim().slice(0, 120)}`);
          }
          if (hasGemini && GEMINI_RE.test(line)) {
            fileLeaks.push(`${r}:${i + 1} gemini model leak: ${line.trim().slice(0, 120)}`);
          }
        }
      }
    }
    for (const hit of fileLeaks) leaks.push(hit);
    if (cache && st) {
      if (!entry || !statKeyMatches(entry, st)) {
        entry = { m: st.mtimeMs, s: st.size, c: st.ctimeMs };
        cache.files[r] = entry;
      }
      entry.edLeaks = fileLeaks;
      r10CacheDirty = true;
    }
  }
  flushR10Cache();
  assert.deepEqual(leaks, [], `edition/model leaks:\n${leaks.join('\n')}`);

  const hookFiles = [
    '.agents/hooks.example.json', '.agents/hooks.impeccable.example.json',
    '.claude/hooks.example.json', '.claude/hooks.impeccable.example.json',
    '.codex/hooks.example.json', '.codex/hooks.impeccable.example.json',
  ];
  const missingRefs = [];
  for (const hf of hookFiles) {
    if (!existsRel(hf)) continue;
    const text = readRel(hf);
    let m;
    HOOK_PATH_RE.lastIndex = 0;
    while ((m = HOOK_PATH_RE.exec(text)) !== null) {
      if (!existsRel(m[1])) missingRefs.push(`${hf} -> ${m[1]}`);
    }
  }
  assert.deepEqual(missingRefs, [], `missing hook script refs:\n${missingRefs.join('\n')}`);
});
});
