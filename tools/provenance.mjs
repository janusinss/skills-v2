import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, sourceRoot, filesIn, payloadHashCached, parseSkill, sha256, slash } from './codex/lib.mjs';
import { getValidateCache, statCached, cacheKeyFor, markHashCacheDirty } from './hash-cache.mjs';

const PROVENANCE_CACHE_VERSION = 1;

const provenancePath = path.join(repoRoot, 'provenance.json');
const skillsRoot = path.join(sourceRoot, 'skills');

const KNOWN_UPSTREAMS = {
  'agent-browser': { source: 'vercel-labs/agent-browser', sourceType: 'github', license: 'Apache-2.0' },
  'avoid-ai-writing': { source: 'conorbronsdon/avoid-ai-writing', sourceType: 'github', license: 'MIT' },
  'be-ambitious': { source: 'DannyMac180/skills', sourceType: 'github', license: 'MIT' },
  'be-delusional': { source: 'DannyMac180/skills', sourceType: 'github', license: 'MIT' },
  'chrome-extensions': { source: 'GoogleChrome/modern-web-guidance', sourceType: 'github', license: 'Apache-2.0' },
  'deep-research': { source: 'google-gemini/demolab', sourceType: 'github', license: 'Apache-2.0' },
  'extract-taste': { source: 'ibelick/skills', sourceType: 'github', license: 'MIT' },
  'find-references': { source: 'ibelick/skills', sourceType: 'github', license: 'MIT' },
  'firecrawl-local': { source: 'original', sourceType: 'original', license: 'MIT' },
  'impeccable': { source: 'pbakaus/impeccable', sourceType: 'github', license: 'Apache-2.0' },
  'learn': { source: 'original', sourceType: 'original', license: 'MIT' },
  'mcp-builder': { source: 'anthropics/skills', sourceType: 'github', license: 'Apache-2.0' },
  'modern-web-guidance': { source: 'GoogleChrome/modern-web-guidance', sourceType: 'github', license: 'Apache-2.0' },
  'motionsites-web-builder': { source: 'Motionsites-AI/claude-skill', sourceType: 'github', license: 'MIT' },
  'move-37': { source: 'DannyMac180/skills', sourceType: 'github', license: 'MIT' },
  'nano-banana-assets': { source: 'original', sourceType: 'original', license: 'MIT' },
  'nano-banana-parallax': { source: 'google-gemini/demolab', sourceType: 'github', license: 'Apache-2.0' },
  'playwright-skill': { source: 'lackeyjb/playwright-skill', sourceType: 'github', license: 'MIT' },
  'postgres-best-practices': { source: 'supabase/agent-skills', sourceType: 'github', license: 'MIT' },
  'react-best-practices': { source: 'vercel-labs/agent-skills', sourceType: 'github', license: 'MIT' },
  'responsive-strategy': { source: 'batuhankarasakal/Skills', sourceType: 'github', license: 'MIT' },
  'security-audit': { source: 'cloudflare/security-audit-skill', sourceType: 'github', license: 'MIT' },
  'ui-styling': { source: 'nextlevelbuilder/ui-ux-pro-max-skill', sourceType: 'github', license: 'MIT' },
  'unslop': { source: 'heydamir/unslop', sourceType: 'github', license: 'CC-BY-4.0' },
  'untangle-codebase': { source: 'caldoai/skills', sourceType: 'github', license: 'MIT' },
  'prompt-enhancer': { source: 'original', sourceType: 'original', license: 'MIT' },
  'prompt-enhancer-backend': { source: 'original', sourceType: 'original', license: 'MIT' },
  'prompt-enhancer-frontend': { source: 'original', sourceType: 'original', license: 'MIT' },
  'anti-ai-slop': { source: 'original', sourceType: 'original', license: 'MIT' },
  'spec-driven-delivery': { source: 'original', sourceType: 'original', license: 'MIT' },
  'web-accessibility': { source: 'original', sourceType: 'original', license: 'MIT' },
  'performance-profiling': { source: 'original', sourceType: 'original', license: 'MIT' },
  'penetrating-and-testing': { source: 'original', sourceType: 'original', license: 'MIT' },
  'starting-brandnew': { source: 'original', sourceType: 'original', license: 'MIT' },
  'starting-existing': { source: 'original', sourceType: 'original', license: 'MIT' },
};

const SOURCE_COMMITS = {
  'DannyMac180/skills': '6ac2463d48e83bc68310cb305c3c3e7f59d80b0e',
  'GoogleChrome/modern-web-guidance': 'f86bda736bdb4cf7391e097b74adb0c2c8b700d0',
  'Leonxlnx/imagegen-skills': 'beb16b0d0f4dae9a6f5cb04ea41e97b93a54ab8e',
  'Leonxlnx/taste-skill': 'bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb',
  'Motionsites-AI/claude-skill': 'a57e6d245ec4982fd804db5ac38711569bdfd094',
  'affaan-m/everything-claude-code': '794513ac4b188d2bca645a9e44e258c89c8ba92e',
  'anthropics/skills': '2c5958ecac7cee2b583967a2c4981d0f4a75c579',
  'basementstudio/scrollytelling': '0c26959b106d9e81931c30af7dfeebfd83d0a379',
  'batuhankarasakal/Skills': '63f63a8ae0d8cafcf26c31509aab0cf95c485395',
  'caldoai/skills': 'f3cf47774975a7d9fca45730babf4ff7ad765ada',
  'cloudflare/security-audit-skill': 'ff8913ca900023b4b50b7d0db54fb9c321d7d29f',
  'conorbronsdon/avoid-ai-writing': 'e65f9c29fcaea67f3f60f3a868e3facf2f37dd97',
  'google-gemini/demolab': '482f4ef68d6faf4daca4443aca7a63d073f8f21d',
  'heydamir/unslop': '7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd',
  'ibelick/skills': '301548b627b2415413756e85203f1cd1d47b77b4',
  'lackeyjb/playwright-skill': 'dd47a6a023e249eb1b36e9e943eab89d0900865d',
  'nextlevelbuilder/ui-ux-pro-max-skill': '8509e35047841af7ea840330e6b583047bdbb724',
  'pbakaus/impeccable': 'ffe5389fa7e3e17b82239604f6837ea1b15e47d6',
  'sickn33/antigravity-awesome-skills': '03be34ae9e08822f6ba5b3df3daf4198945129b0',
  'supabase/agent-skills': 'c9be0e931b7930f7d02126d04774d904c381e7d7',
  'tt-a1i/archify': '7b8bf79125ce839b775cb5d538976f041ebaa3e2',
  'usestrix/strix': '4719329d1c3eb0db796714397551945c514a2301',
  'vercel-labs/agent-browser': '4afc37cda839e2b6c6811c8967cfea98e8193492',
  'vercel-labs/agent-skills': '18e8440f8e9eebe072fe1617bf19af957e942a97',
  'vibeforge1111/vibeship-spawner-skills': '70b2e1062fc6a38fce854226c27097a87732cb5f',
};

function detectLicense(directory, skillText) {
  const fromFrontmatter = /^license:\s*(.+)$/m.exec(skillText.split(/\r?\n---/)[0] || '');
  if (fromFrontmatter) return fromFrontmatter[1].trim().replace(/^["']|["']$/g, '');
  const licenseFile = fs.readdirSync(directory).find(name => /^LICENSE(?:[.-].*)?$/i.test(name));
  if (!licenseFile) return 'unverified';
  const head = fs.readFileSync(path.join(directory, licenseFile), 'utf8').slice(0, 600);
  if (/MIT License/i.test(head)) return 'MIT';
  if (/Apache License/i.test(head)) return 'Apache-2.0';
  if (/Attribution 4\.0 International/i.test(head)) return 'CC-BY-4.0';
  return `see ${licenseFile}`;
}

function inferUpstream(name, directory, skillText, locked) {
  if (locked) {
    const detected = detectLicense(directory, skillText);
    return {
      source: locked.source,
      sourceType: locked.sourceType || 'github',
      license: detected !== 'unverified' ? detected : (KNOWN_UPSTREAMS[name]?.license || 'unverified'),
    };
  }
  if (KNOWN_UPSTREAMS[name]) return KNOWN_UPSTREAMS[name];
  const { frontmatter } = parseSkill(skillText, path.join(directory, 'SKILL.md'));
  const fmSource = String(frontmatter.source || '');
  const fmAuthor = String(frontmatter.author || frontmatter.metadata?.author || '');
  const fmOrigin = String(frontmatter.origin || frontmatter.metadata?.origin || '');
  if (/vibeship-spawner-skills/i.test(fmSource)) {
    return { source: 'vibeforge1111/vibeship-spawner-skills', sourceType: 'github', license: 'Apache-2.0' };
  }
  if (fmOrigin === 'ECC') {
    return { source: 'affaan-m/everything-claude-code', sourceType: 'github', license: 'MIT' };
  }
  if (fmAuthor === 'claudekit') {
    return { source: 'mrgoonie/claudekit-skills', sourceType: 'github', license: 'MIT' };
  }
  if (fmAuthor === 'zebbern') {
    return { source: 'sickn33/antigravity-awesome-skills', sourceType: 'github', license: 'MIT' };
  }
  if (fmSource === 'community' || ('risk' in frontmatter && 'date_added' in frontmatter)) {
    return { source: 'sickn33/antigravity-awesome-skills', sourceType: 'github', license: 'MIT' };
  }
  return { source: 'unknown', sourceType: 'unknown', license: detectLicense(directory, skillText) };
}

function folderHash(directory, preGrouped = null) {
  if (preGrouped) {
    return sha256(preGrouped.sort().join('\n'));
  }
  const parts = filesIn(directory)
    .map(file => `${slash(path.relative(directory, file))}:${payloadHashCached(file)}`)
    .sort();
  return sha256(parts.join('\n'));
}

export function buildProvenance({ sourceFilesMap = null } = {}) {
  const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'skills-lock.json'), 'utf8')).skills || {};
  const previous = fs.existsSync(provenancePath) ? JSON.parse(fs.readFileSync(provenancePath, 'utf8')).skills : {};
  let groupedBySkill = null;
  if (sourceFilesMap) {
    groupedBySkill = new Map();
    const prefix = '.agents/skills/';
    for (const [rel, hash] of Object.entries(sourceFilesMap)) {
      if (!rel.startsWith(prefix)) continue;
      const rest = rel.slice(prefix.length);
      const slashIdx = rest.indexOf('/');
      if (slashIdx === -1) continue;
      const skillName = rest.slice(0, slashIdx);
      const subPath = rest.slice(slashIdx + 1);
      let list = groupedBySkill.get(skillName);
      if (!list) {
        list = [];
        groupedBySkill.set(skillName, list);
      }
      list.push(`${subPath}:${hash}`);
    }
  }
  const valCache = getValidateCache(PROVENANCE_CACHE_VERSION);
  const skills = {};
  const names = fs.readdirSync(skillsRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  for (const name of names) {
    const directory = path.join(skillsRoot, name);
    const skillFile = path.join(directory, 'SKILL.md');
    let skillStat = null;
    try { skillStat = statCached(skillFile); } catch { continue; }
    if (!skillStat.isFile()) continue;
    const locked = lock[name];
    const kept = previous[name] || {};
    const hash = folderHash(directory, groupedBySkill ? (groupedBySkill.get(name) || []) : null);
    const lockSig = locked ? `${locked.source || ''}|${locked.sourceType || ''}` : '';
    const cacheKey = valCache ? cacheKeyFor(skillFile) : null;
    const cached = valCache ? valCache.provenance[cacheKey] : null;
    let inferred;
    if (cached && cached.m === skillStat.mtimeMs && cached.s === skillStat.size && cached.h === hash && cached.lk === lockSig) {
      inferred = { source: cached.src, sourceType: cached.st, license: cached.lic };
    } else {
      const skillText = fs.readFileSync(skillFile, 'utf8');
      inferred = inferUpstream(name, directory, skillText, locked);
      if (valCache) {
        valCache.provenance[cacheKey] = {
          m: skillStat.mtimeMs,
          s: skillStat.size,
          h: hash,
          lk: lockSig,
          src: inferred.source,
          st: inferred.sourceType,
          lic: inferred.license,
        };
        markHashCacheDirty();
      }
    }
    const changedSincePrevious = kept.contentHash && kept.contentHash !== hash;
    const source = inferred.source !== 'unknown' ? inferred.source : (kept.source || 'unknown');
    skills[name] = {
      source,
      sourceType: inferred.sourceType !== 'unknown' ? inferred.sourceType : (kept.sourceType || 'unknown'),
      commit: locked?.commit ?? SOURCE_COMMITS[source] ?? kept.commit ?? null,
      license: inferred.license !== 'unverified' ? inferred.license : (kept.license || 'unverified'),
      modified: kept.modified ?? (changedSincePrevious ? 'description/references updated in skills-v2' : null),
      contentHash: hash,
    };
  }
  return skills;
}

export function checkProvenance({ sourceFilesMap = null } = {}) {
  const current = buildProvenance({ sourceFilesMap });
  if (!fs.existsSync(provenancePath)) {
    return {
      skills: Object.keys(current).length,
      unknownSource: 0,
      unverifiedLicense: 0,
      errors: ['provenance.json missing. Run: node tools/provenance.mjs --write'],
    };
  }
  const recorded = JSON.parse(fs.readFileSync(provenancePath, 'utf8')).skills;
  const errors = [];
  let unknown = 0;
  for (const [name, entry] of Object.entries(current)) {
    if (!recorded[name]) errors.push(`${name}: no provenance entry`);
    else if (recorded[name].contentHash !== entry.contentHash) errors.push(`${name}: content changed since provenance.json was written`);
    if ((recorded[name]?.source || entry.source) === 'unknown') unknown++;
  }
  for (const name of Object.keys(recorded)) if (!current[name]) errors.push(`${name}: recorded but missing on disk`);
  return {
    skills: Object.keys(current).length,
    unknownSource: unknown,
    unverifiedLicense: Object.values(current).filter(entry => entry.license === 'unverified').length,
    errors,
  };
}

function main() {
  const mode = process.argv[2];
  if (mode === '--write') {
    const current = buildProvenance();
    fs.writeFileSync(provenancePath, JSON.stringify({ version: 1, skills: current }, null, 2) + '\n');
    console.log(`Wrote provenance.json (${Object.keys(current).length} skills)`);
    return;
  }
  if (mode !== '--check') {
    console.error('Usage: node tools/provenance.mjs --write | --check');
    process.exit(2);
  }
  if (!fs.existsSync(provenancePath)) { console.error('provenance.json missing. Run: node tools/provenance.mjs --write'); process.exit(1); }
  const summary = checkProvenance();
  console.log(JSON.stringify(summary, null, 2));
  if (summary.unknownSource) console.error(`WARNING: ${summary.unknownSource} skills have unknown source.`);
  if (summary.errors.length) { console.error('Fix: node tools/provenance.mjs --write'); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
