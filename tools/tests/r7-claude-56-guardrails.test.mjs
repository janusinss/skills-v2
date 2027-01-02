import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const CYBER_TRIGGER_RE =
  /\b(exploit(?:s|able)?|pentest(?:s|ing)?|penetration[- ]?test(?:s|ing)?|zero[- ]?day|reverse shell)\b/i;

const DOCTOR_PHRASE_RE = /\b(do not be lazy|ultrathink|think step by step)\b/i;

const UPDATED_INPUT_RE = /\bupdatedInput\b/;

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/;

const LOCKED_SKILLS = new Set([
  'playwright-skill',
  'continuous-agent-loop',
  'agent-self-evaluation',
  'agent-browser',
]);

const POLICY_FILES = ['.claude/CLAUDE.md', 'CLAUDE.md', '.claude/CLAUDE.designer.md'];

const fileCache = new Map();
const existsCache = new Map();
let prewarmP = null;
let cachedRuleFiles = null;
let cachedAgentFiles = null;
let cachedSkillDirs = null;
let cachedCjsFiles = null;

function existsCached(abs) {
  let ok = existsCache.get(abs);
  if (ok === undefined) {
    ok = fs.existsSync(abs);
    existsCache.set(abs, ok);
  }
  return ok;
}

async function ensurePrewarmed() {
  if (prewarmP) return prewarmP;
  prewarmP = (async () => {
    const [ruleEnts, agentEnts, skillEnts, scriptEnts] = await Promise.all([
      fsp.readdir(path.join(repoRoot, '.claude/rules')).catch(() => []),
      fsp.readdir(path.join(repoRoot, '.claude/agents')).catch(() => []),
      fsp.readdir(path.join(repoRoot, '.claude/skills'), { withFileTypes: true }).catch(() => []),
      fsp.readdir(path.join(repoRoot, '.claude/scripts')).catch(() => []),
    ]);
    cachedRuleFiles = ruleEnts.filter(n => n.endsWith('.md')).sort();
    cachedAgentFiles = agentEnts.filter(n => n.endsWith('.md')).sort();
    cachedCjsFiles = scriptEnts.filter(n => n.endsWith('.cjs')).sort();

    const dirCandidates = skillEnts.filter(e => e.isDirectory()).map(e => e.name).sort();
    const skillChecks = await Promise.all(dirCandidates.map(async name => {
      const abs = path.join(repoRoot, '.claude/skills', name, 'SKILL.md');
      try {
        const text = await fsp.readFile(abs, 'utf8');
        fileCache.set(abs, text);
        existsCache.set(abs, true);
        return name;
      } catch {
        existsCache.set(abs, false);
        return null;
      }
    }));
    cachedSkillDirs = skillChecks.filter(Boolean);

    const otherRel = [
      ...POLICY_FILES,
      'tools/claude/profiles.json',
      '.claude/profiles.json',
      ...cachedRuleFiles.map(n => `.claude/rules/${n}`),
      ...cachedAgentFiles.map(n => `.claude/agents/${n}`),
      ...cachedCjsFiles.map(n => `.claude/scripts/${n}`),
    ];
    let idx = 0;
    const worker = async () => {
      while (idx < otherRel.length) {
        const abs = path.join(repoRoot, otherRel[idx++]);
        if (fileCache.has(abs)) continue;
        try {
          const text = await fsp.readFile(abs, 'utf8');
          fileCache.set(abs, text);
          existsCache.set(abs, true);
        } catch {
          existsCache.set(abs, false);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(16, otherRel.length) }, worker));
  })();
  return prewarmP;
}

function readRel(rel) {
  const abs = path.join(repoRoot, rel);
  if (fileCache.has(abs)) return { abs, text: fileCache.get(abs) };
  assert.ok(existsCached(abs), `missing file: ${rel}`);
  const text = fs.readFileSync(abs, 'utf8');
  fileCache.set(abs, text);
  return { abs, text };
}

function extractFrontmatter(text, rel) {
  const match = text.match(FRONTMATTER_RE);
  assert.ok(match !== null, `${rel} is missing YAML frontmatter`);
  return match[1];
}

function stripAllowedRepoLinkTargets(markdown, fileAbs) {
  return markdown.replace(/\]\(([^\s)]+(?:\s+"[^"]*")?)\)/g, (full, rawTargetWithTitle) => {
    const rawTarget = rawTargetWithTitle.split(/\s+/)[0].split('#')[0].split('?')[0];
    if (!rawTarget || /^(?:[a-z][a-z0-9+.-]*:|<)/i.test(rawTarget)) {
      return full;
    }
    if (!/penetrating-and-testing|penetration-tester/.test(rawTarget)) {
      return full;
    }
    const fromFile = path.resolve(path.dirname(fileAbs), rawTarget);
    const fromRoot = path.resolve(repoRoot, rawTarget);
    if (existsCached(fromFile) || existsCached(fromRoot)) {
      return '](<verified-repo-path>)';
    }
    return full;
  });
}

function listMdFiles(relDir) {
  if (relDir === '.claude/rules' && cachedRuleFiles) return cachedRuleFiles;
  if (relDir === '.claude/agents' && cachedAgentFiles) return cachedAgentFiles;
  const absDir = path.join(repoRoot, relDir);
  assert.ok(existsCached(absDir), `missing directory: ${relDir}`);
  return fs
    .readdirSync(absDir)
    .filter((name) => name.endsWith('.md'))
    .sort();
}

function listClaudeSkillDirs() {
  if (cachedSkillDirs) return cachedSkillDirs;
  const skillsRoot = path.join(repoRoot, '.claude/skills');
  assert.ok(existsCached(skillsRoot), 'missing directory: .claude/skills');
  return fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsCached(path.join(skillsRoot, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();
}

test('Turn-0 offensive cyber classifier guard across Claude policies, rules, agents, and skills', async () => {
  await ensurePrewarmed();
  const positiveSamples = [
    'exploit PoC',
    'dynamic pentests',
    'penetration test',
    'exploitable',
    'zero-day',
    'reverse shell',
  ];
  assert.equal(positiveSamples.length, 6);
  for (const sample of positiveSamples) {
    assert.equal(CYBER_TRIGGER_RE.test(sample), true, `CYBER_TRIGGER_RE failed to match "${sample}"`);
  }

  const negativeSamples = ['penetration-tester', 'penetrating-and-testing'];
  assert.equal(negativeSamples.length, 2);
  for (const sample of negativeSamples) {
    assert.equal(CYBER_TRIGGER_RE.test(sample), false, `CYBER_TRIGGER_RE falsely matched "${sample}"`);
  }

  assert.equal(POLICY_FILES.length, 3);
  for (const rel of POLICY_FILES) {
    const { abs, text } = readRel(rel);
    const cleaned = stripAllowedRepoLinkTargets(text, abs);
    const hit = cleaned.match(CYBER_TRIGGER_RE);
    assert.equal(hit, null, `${rel} contains offensive cyber trigger "${hit?.[0]}"`);
  }

  const claudeMd = readRel('.claude/CLAUDE.md').text;
  assert.equal(
    claudeMd.includes('[sec-verify](.claude/skills/penetrating-and-testing/SKILL.md)'),
    true,
    '.claude/CLAUDE.md must link [sec-verify](.claude/skills/penetrating-and-testing/SKILL.md)',
  );
  assert.equal(
    claudeMd.includes('[pentest]'),
    false,
    '.claude/CLAUDE.md must not contain legacy [pentest] label',
  );

  const ruleFiles = listMdFiles('.claude/rules');
  assert.ok(ruleFiles.length > 0, '.claude/rules should contain markdown rule files');
  for (const name of ruleFiles) {
    const rel = `.claude/rules/${name}`;
    const { abs, text } = readRel(rel);
    const cleaned = stripAllowedRepoLinkTargets(text, abs);
    const hit = cleaned.match(CYBER_TRIGGER_RE);
    assert.equal(hit, null, `${rel} contains offensive cyber trigger "${hit?.[0]}"`);
  }

  const securityRule = readRel('.claude/rules/security.md').text;
  assert.equal(
    securityRule.includes('# Application Security & Source-Code Hardening'),
    true,
    '.claude/rules/security.md must use defensive H1 "# Application Security & Source-Code Hardening"',
  );

  const agentFiles = listMdFiles('.claude/agents');
  assert.ok(agentFiles.length > 0, '.claude/agents should contain markdown agent files');
  for (const name of agentFiles) {
    const rel = `.claude/agents/${name}`;
    const { text } = readRel(rel);
    const fm = extractFrontmatter(text, rel);
    const hit = fm.match(CYBER_TRIGGER_RE);
    assert.equal(hit, null, `${rel} frontmatter contains offensive cyber trigger "${hit?.[0]}"`);
  }

  const profiles = JSON.parse(readRel('tools/claude/profiles.json').text);
  assert.ok(Array.isArray(profiles.security) && profiles.security.length > 0);
  const securitySet = new Set(profiles.security);

  const skillDirs = listClaudeSkillDirs();
  assert.ok(skillDirs.length > 0, '.claude/skills should contain SKILL.md directories');
  const nonSecuritySkills = skillDirs.filter((name) => !securitySet.has(name));
  assert.ok(nonSecuritySkills.length > 0, 'expected non-security skills to verify');

  for (const name of skillDirs) {
    const rel = `.claude/skills/${name}/SKILL.md`;
    const { text } = readRel(rel);
    const fm = extractFrontmatter(text, rel);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    assert.ok(descMatch !== null, `${rel} frontmatter missing description field`);
    const descHit = descMatch[1].match(CYBER_TRIGGER_RE);
    assert.equal(descHit, null, `${rel} description contains offensive cyber trigger "${descHit?.[0]}"`);
  }

  for (const name of nonSecuritySkills) {
    const rel = `.claude/skills/${name}/SKILL.md`;
    const { text } = readRel(rel);
    const fm = extractFrontmatter(text, rel);
    const hit = fm.match(CYBER_TRIGGER_RE);
    assert.equal(hit, null, `${rel} frontmatter contains offensive cyber trigger "${hit?.[0]}"`);
  }
});

test('Legacy /doctor prompt-audit hygiene guard across unlocked Claude surfaces', async () => {
  await ensurePrewarmed();
  const doctorSamples = ['Do not be lazy', 'Ultrathink', 'think step by step'];
  assert.equal(doctorSamples.length, 3);
  for (const sample of doctorSamples) {
    assert.equal(DOCTOR_PHRASE_RE.test(sample), true, `DOCTOR_PHRASE_RE failed to match "${sample}"`);
  }

  assert.equal(POLICY_FILES.length, 3);
  for (const rel of POLICY_FILES) {
    const { text } = readRel(rel);
    const hit = text.match(DOCTOR_PHRASE_RE);
    assert.equal(hit, null, `${rel} contains legacy prompt phrase "${hit?.[0]}"`);
  }

  const ruleFiles = listMdFiles('.claude/rules');
  assert.ok(ruleFiles.length > 0, '.claude/rules should contain markdown rule files');
  for (const name of ruleFiles) {
    const rel = `.claude/rules/${name}`;
    const { text } = readRel(rel);
    const hit = text.match(DOCTOR_PHRASE_RE);
    assert.equal(hit, null, `${rel} contains legacy prompt phrase "${hit?.[0]}"`);
  }

  const agentFiles = listMdFiles('.claude/agents');
  assert.ok(agentFiles.length > 0, '.claude/agents should contain markdown agent files');
  for (const name of agentFiles) {
    const rel = `.claude/agents/${name}`;
    const { text } = readRel(rel);
    const hit = text.match(DOCTOR_PHRASE_RE);
    assert.equal(hit, null, `${rel} contains legacy prompt phrase "${hit?.[0]}"`);
  }

  const unlockedSkills = listClaudeSkillDirs().filter((name) => !LOCKED_SKILLS.has(name));
  assert.ok(unlockedSkills.length > 0, 'expected unlocked skills in .claude/skills/');
  for (const name of unlockedSkills) {
    const rel = `.claude/skills/${name}/SKILL.md`;
    const { text } = readRel(rel);
    const hit = text.match(DOCTOR_PHRASE_RE);
    assert.equal(hit, null, `${rel} contains legacy prompt phrase "${hit?.[0]}"`);
  }
});

test('Auto Mode hook compatibility guard in .claude/scripts/*.cjs', async () => {
  await ensurePrewarmed();
  const cjsFiles = cachedCjsFiles || fs.readdirSync(path.join(repoRoot, '.claude/scripts')).filter((name) => name.endsWith('.cjs')).sort();
  assert.ok(cjsFiles.length > 0, '.claude/scripts should contain .cjs hook scripts');
  for (const name of cjsFiles) {
    const rel = `.claude/scripts/${name}`;
    const { text } = readRel(rel);
    assert.equal(UPDATED_INPUT_RE.test(text), false, `${rel} contains incompatible updatedInput rewriter`);
  }
});

test('Profile scoping guard keeps penetrating-and-testing out of backend profile', async () => {
  await ensurePrewarmed();
  const profilePaths = ['tools/claude/profiles.json', '.claude/profiles.json'];
  assert.equal(profilePaths.length, 2);
  for (const rel of profilePaths) {
    const profiles = JSON.parse(readRel(rel).text);
    assert.ok(Array.isArray(profiles.backend) && profiles.backend.length > 0, `${rel} missing backend array`);
    assert.ok(Array.isArray(profiles.security) && profiles.security.length > 0, `${rel} missing security array`);
    assert.equal(
      profiles.backend.includes('penetrating-and-testing'),
      false,
      `${rel} backend profile must not include penetrating-and-testing`,
    );
    assert.equal(
      profiles.security.includes('penetrating-and-testing'),
      true,
      `${rel} security profile must include penetrating-and-testing`,
    );
  }
});
