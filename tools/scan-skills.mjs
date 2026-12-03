import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, sourceRoot, filesIn, sha256, slash } from './codex/lib.mjs';
import { getScanCache, statCached, cacheKeyFor, markHashCacheDirty } from './hash-cache.mjs';

const SCANNER_VERSION = 1;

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
const allowlistPath = path.join(repoRoot, 'tools/scan-allowlist.json');

export function runScanSkills() {
  const allowlistRaw = fs.existsSync(allowlistPath) ? fs.readFileSync(allowlistPath, 'utf8') : '[]';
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
  const scanCache = getScanCache(SCANNER_VERSION, allowlistHash);

  const findings = [];
  for (const file of filesIn(sourceRoot)) {
    if (!scanned.test(file)) continue;
    const key = scanCache ? cacheKeyFor(file) : null;
    const st = scanCache ? statCached(file) : null;
    if (scanCache) {
      const cached = scanCache[key];
      if (cached && cached.m === st.mtimeMs && cached.s === st.size) continue;
    }

    const text = fs.readFileSync(file, 'utf8');
    let fileHadFinding = false;
    if (quickPrecheck.test(text)) {
      const relative = slash(path.relative(repoRoot, file));
      const allowedContains = allowlistByFile.get(relative);
      const lines = text.split(/\r?\n/);
      for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        for (const { name, regex } of patterns) {
          if (!regex.test(line)) continue;
          if (allowedContains && allowedContains.some(contains => line.includes(contains))) continue;
          findings.push(`${relative}:${index + 1}: ${name}: ${line.trim().slice(0, 140)}`);
          fileHadFinding = true;
        }
      }
    }

    if (scanCache) {
      if (!fileHadFinding) {
        scanCache[key] = { m: st.mtimeMs, s: st.size };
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
  const { findings } = runScanSkills();
  console.log(JSON.stringify({ findings: findings.length }, null, 2));
  if (findings.length) {
    for (const finding of findings) console.error(finding);
    console.error('Fix the line, or add a reviewed { file, contains } entry to tools/scan-allowlist.json.');
    process.exit(1);
  }
}
