import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, sourceRoot, filesIn, sha256, slash } from './codex/lib.mjs';
import { getScanCache, statCached, cacheKeyFor, markHashCacheDirty } from './hash-cache.mjs';

const SCANNER_VERSION = 2;

// Flags remote-execution patterns in skill and agent content. Known benign lines
// are listed in tools/scan-allowlist.json as { file, contains }; any new match fails.
const patterns = [
  { name: 'download piped to shell', regex: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/ },
  { name: 'download piped to iex', regex: /\b(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*iex\b/i },
  { name: 'Invoke-Expression', regex: /\bInvoke-Expression\b/ },
  { name: 'unpinned npx -y', regex: /\bnpx\s+(?:-y|--yes)\s+(?![^\s]+@\d)/ },
];
const quickPrecheck = /\b(?:curl|wget|irm|iwr|Invoke-WebRequest|Invoke-RestMethod|Invoke-Expression|npx)\b/i;
const scanned = /\.(?:md|js|mjs|cjs|sh|ps1|cmd|bat|py|json)$/i;
const defaultAllowlistPath = path.join(repoRoot, 'tools/scan-allowlist.json');

function collapseContinuations(lines) {
  const logical = [];
  let i = 0;
  while (i < lines.length) {
    const startLine = i + 1;
    let combined = lines[i];
    while (combined.endsWith('\\') && i + 1 < lines.length) {
      let bs = 0;
      for (let k = combined.length - 1; k >= 0 && combined[k] === '\\'; k--) bs++;
      if (bs % 2 === 0) break;
      i++;
      combined = combined.slice(0, -1) + ' ' + lines[i].trimStart();
    }
    logical.push({ lineNo: startLine, text: combined });
    i++;
  }
  return logical;
}

export function createSkillScanner({ root } = {}) {
  const resolvedRoot = root ? path.resolve(root) : repoRoot;
  const resolvedAllowlistPath = root
    ? path.join(resolvedRoot, 'tools', 'scan-allowlist.json')
    : defaultAllowlistPath;
  const allowlistRaw = fs.existsSync(resolvedAllowlistPath) ? fs.readFileSync(resolvedAllowlistPath, 'utf8') : '[]';
  const allowlist = JSON.parse(allowlistRaw);
  const allowlistByFile = new Map();
  for (const entry of allowlist) {
    let list = allowlistByFile.get(entry.file);
    if (!list) {
      list = [];
      allowlistByFile.set(entry.file, list);
    }
    list.push(entry.contains);
  }
  const findings = [];
  return {
    findings,
    scanBuffer(relative, buf) {
      if (!scanned.test(relative)) return false;
      const text = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf);
      if (!quickPrecheck.test(text)) return false;
      let fileHadFinding = false;
      const allowedContains = allowlistByFile.get(relative);
      const logicalLines = collapseContinuations(text.split(/\r?\n/));
      for (const { lineNo, text: line } of logicalLines) {
        for (const { name, regex } of patterns) {
          if (!regex.test(line)) continue;
          if (allowedContains && allowedContains.some(contains => line.includes(contains))) continue;
          findings.push(`${relative}:${lineNo}: ${name}: ${line.trim().slice(0, 140)}`);
          fileHadFinding = true;
        }
      }
      return fileHadFinding;
    },
  };
}

export function runScanSkills({ root, sourceDir } = {}) {
  const resolvedRoot = root ? path.resolve(root) : repoRoot;
  const resolvedSourceRoot = sourceDir
    ? path.resolve(sourceDir)
    : (root ? path.join(resolvedRoot, '.agents') : sourceRoot);
  const resolvedAllowlistPath = root
    ? path.join(resolvedRoot, 'tools', 'scan-allowlist.json')
    : defaultAllowlistPath;
  const useCache = resolvedSourceRoot === sourceRoot;

  const allowlistRaw = fs.existsSync(resolvedAllowlistPath) ? fs.readFileSync(resolvedAllowlistPath, 'utf8') : '[]';
  const allowlist = JSON.parse(allowlistRaw);
  const allowlistByFile = new Map();
  for (const entry of allowlist) {
    let list = allowlistByFile.get(entry.file);
    if (!list) {
      list = [];
      allowlistByFile.set(entry.file, list);
    }
    list.push(entry.contains);
  }
  const allowlistHash = sha256(allowlistRaw);
  const scanCache = useCache ? getScanCache(SCANNER_VERSION, allowlistHash) : null;

  const findings = [];
  for (const file of filesIn(resolvedSourceRoot)) {
    if (!scanned.test(file)) continue;
    const key = scanCache ? cacheKeyFor(file) : null;
    const st = scanCache ? statCached(file) : null;
    if (scanCache) {
      const cached = scanCache[key];
      if (cached && cached.m === st.mtimeMs && cached.c === st.ctimeMs && cached.s === st.size) continue;
    }

    const text = fs.readFileSync(file, 'utf8');
    let fileHadFinding = false;
    if (quickPrecheck.test(text)) {
      const relative = slash(path.relative(resolvedRoot, file));
      const allowedContains = allowlistByFile.get(relative);
      const logicalLines = collapseContinuations(text.split(/\r?\n/));
      for (const { lineNo, text: line } of logicalLines) {
        for (const { name, regex } of patterns) {
          if (!regex.test(line)) continue;
          if (allowedContains && allowedContains.some(contains => line.includes(contains))) continue;
          findings.push(`${relative}:${lineNo}: ${name}: ${line.trim().slice(0, 140)}`);
          fileHadFinding = true;
        }
      }
    }

    if (scanCache) {
      if (!fileHadFinding) {
        scanCache[key] = { m: st.mtimeMs, c: st.ctimeMs, s: st.size };
        markHashCacheDirty();
      } else if (key in scanCache) {
        delete scanCache[key];
        markHashCacheDirty();
      }
    }
  }

  return { findings };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootArgIdx = process.argv.indexOf('--root');
  const root = rootArgIdx !== -1 && process.argv[rootArgIdx + 1] ? process.argv[rootArgIdx + 1] : undefined;
  const { findings } = runScanSkills({ root });
  console.log(JSON.stringify({ findings: findings.length }, null, 2));
  if (findings.length) {
    for (const finding of findings) console.error(finding);
    console.error('Fix the line, or add a reviewed { file, contains } entry to tools/scan-allowlist.json.');
    process.exit(1);
  }
}
