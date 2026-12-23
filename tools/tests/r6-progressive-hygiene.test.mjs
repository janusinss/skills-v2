import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatAgyPolicy } from '../../install.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const ALL_CAPS_RE = /\b(?:IMPORTANT|NEVER|MUST|CRITICAL|ALWAYS|FORBIDDEN)\b/;
const EM_DASH_HEADING_RE = /^#{1,6}\s.*—/m;

const SPLIT_SKILLS = [
  'avoid-ai-writing',
  'security-audit',
  'responsive-strategy',
  'nano-banana-parallax',
  'archify',
  'chrome-extensions',
  'imagegen-frontend-web',
];

const CROSS_EDITION_SPLIT_SKILLS = SPLIT_SKILLS.filter((name) => name !== 'nano-banana-parallax');

const AGY_ONLY_LEAK_TERMS = ['agy-fast-mcp', 'agy-dart', 'read_slices', 'engine-router-and-qa.md'];
const CLAUDE_ONLY_LEAK_TERMS = ['Test Cadence', 'Independent Judgment'];

function readRel(rel) {
  const abs = path.join(repoRoot, rel);
  assert.ok(fs.existsSync(abs), `missing file: ${rel}`);
  return fs.readFileSync(abs, 'utf8');
}

function stripFencedCode(markdown) {
  return markdown.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '');
}

function extractRelativeMarkdownLinks(markdown) {
  const withoutFences = stripFencedCode(markdown);
  const targets = [];
  for (const match of withoutFences.matchAll(/\[[^\]\n]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
    const rawTarget = match[1].split('#')[0].split('?')[0];
    if (!rawTarget || /^(?:[a-z][a-z0-9+.-]*:|<|\/)/i.test(rawTarget) || /[{}]/.test(rawTarget)) {
      continue;
    }
    targets.push(rawTarget);
  }
  return [...new Set(targets)];
}

function extractReferenceMdLinks(markdown) {
  return extractRelativeMarkdownLinks(markdown).filter(
    (target) => target.startsWith('references/') && target.endsWith('.md'),
  );
}

test('All 7 split SKILL.md files stay <= 6,500 B with clean prose and mirrored references', () => {
  assert.equal(SPLIT_SKILLS.length, 7);
  for (const name of SPLIT_SKILLS) {
    const relSkill = `.agents/skills/${name}/SKILL.md`;
    const skillAbs = path.join(repoRoot, relSkill);
    const text = readRel(relSkill);
    const bytes = Buffer.byteLength(text, 'utf8');

    assert.ok(bytes > 0 && bytes <= 6500, `${relSkill} is ${bytes} B (> 6,500 B cap)`);
    assert.equal(text.match(ALL_CAPS_RE), null, `${relSkill} contains standalone ALL-CAPS directive`);
    assert.equal(EM_DASH_HEADING_RE.test(text), false, `${relSkill} contains em-dash heading`);

    const refLinks = extractReferenceMdLinks(text);
    assert.ok(refLinks.length > 0, `${relSkill} should link to at least one references/*.md file`);
    for (const target of refLinks) {
      const resolved = path.resolve(path.dirname(skillAbs), target);
      assert.ok(fs.existsSync(resolved), `${relSkill}: missing reference "${target}" -> ${resolved}`);
    }
  }

  assert.equal(CROSS_EDITION_SPLIT_SKILLS.length, 6);
  for (const edition of ['.claude', '.codex']) {
    assert.ok(edition === '.claude' || edition === '.codex');
    for (const name of CROSS_EDITION_SPLIT_SKILLS) {
      const relSkill = `${edition}/skills/${name}/SKILL.md`;
      const skillAbs = path.join(repoRoot, relSkill);
      const text = readRel(relSkill);
      const bytes = Buffer.byteLength(text, 'utf8');

      assert.ok(bytes > 0 && bytes <= 6500, `${relSkill} is ${bytes} B (> 6,500 B cap)`);
      const refLinks = extractReferenceMdLinks(text);
      assert.ok(refLinks.length > 0, `${relSkill} should link to at least one references/*.md file`);
      for (const target of refLinks) {
        const resolved = path.resolve(path.dirname(skillAbs), target);
        assert.ok(fs.existsSync(resolved), `${relSkill}: missing mirrored reference "${target}" -> ${resolved}`);
      }
    }
  }

  const agyOnlyRef = path.join(repoRoot, '.agents/skills/nano-banana-parallax/references/engine-router-and-qa.md');
  assert.ok(fs.existsSync(agyOnlyRef), 'missing AGY-only nano-banana-parallax engine-router-and-qa.md');
  assert.equal(
    fs.existsSync(path.join(repoRoot, '.claude/skills/nano-banana-parallax')),
    false,
    'AGY-only nano-banana-parallax leaked into .claude/skills/',
  );
  assert.equal(
    fs.existsSync(path.join(repoRoot, '.codex/skills/nano-banana-parallax')),
    false,
    'AGY-only nano-banana-parallax leaked into .codex/skills/',
  );
});

test('Zero stale agy-fast-mcp, WebFetch, or /abs/path/ markdown link regressions', () => {
  const rulesDir = path.join(repoRoot, '.agents/rules');
  const ruleFiles = fs.readdirSync(rulesDir).filter((name) => name.endsWith('.md')).sort();
  assert.ok(ruleFiles.length > 0, '.agents/rules should contain markdown rule files');
  for (const name of ruleFiles) {
    const text = readRel(`.agents/rules/${name}`);
    assert.doesNotMatch(text, /agy-fast-mcp/, `.agents/rules/${name} still mentions stale agy-fast-mcp`);
  }

  const mcpBuilder = readRel('.agents/skills/mcp-builder/SKILL.md');
  assert.doesNotMatch(mcpBuilder, /\bWebFetch\b/, 'mcp-builder/SKILL.md still mentions Claude-specific WebFetch');

  const archifyFiles = [
    '.agents/skills/archify/SKILL.md',
    '.agents/skills/archify/references/delivery-and-output.md',
  ];
  assert.equal(archifyFiles.length, 2);
  for (const rel of archifyFiles) {
    const text = readRel(rel);
    assert.doesNotMatch(text, /\]\(\/abs\/path\//, `${rel} contains broken /abs/path/ markdown link`);
  }
});

test('Zero broken relative markdown links across all 79 .agents/skills/*/SKILL.md files', () => {
  const skillsRoot = path.join(repoRoot, '.agents/skills');
  const skillDirs = fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(skillsRoot, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();

  assert.equal(skillDirs.length, 79, `expected 79 skills in .agents/skills/, found ${skillDirs.length}`);

  let checkedLinks = 0;
  for (const name of skillDirs) {
    const relSkill = `.agents/skills/${name}/SKILL.md`;
    const skillAbs = path.join(repoRoot, relSkill);
    const text = readRel(relSkill);
    const targets = extractRelativeMarkdownLinks(text);
    for (const target of targets) {
      checkedLinks += 1;
      const resolved = path.resolve(path.dirname(skillAbs), target);
      assert.ok(fs.existsSync(resolved), `${relSkill}: broken relative link "${target}" -> ${resolved}`);
    }
  }
  assert.ok(checkedLinks > 0, 'expected to verify at least one relative markdown link across skills');
});

test('All 6 compiled policies stay within byte caps with zero cross-edition leaks', () => {
  const rawAgents = readRel('AGENTS.md');
  const agyHarness = formatAgyPolicy(rawAgents, 'harness');
  const agyDesigner = formatAgyPolicy(rawAgents, 'designer');

  const agyHarnessBytes = Buffer.byteLength(agyHarness, 'utf8');
  const agyDesignerBytes = Buffer.byteLength(agyDesigner, 'utf8');
  assert.ok(agyHarnessBytes > 0 && agyHarnessBytes <= 3072, `AGY(harness) ${agyHarnessBytes} B > 3,072 B`);
  assert.ok(agyDesignerBytes > 0 && agyDesignerBytes <= 3584, `AGY(designer) ${agyDesignerBytes} B > 3,584 B`);

  const compiledPolicies = [
    '.claude/CLAUDE.md',
    '.claude/CLAUDE.designer.md',
    '.codex/AGENTS.md',
    '.codex/AGENTS.designer.md',
  ];
  assert.equal(compiledPolicies.length, 4);
  for (const rel of compiledPolicies) {
    const text = readRel(rel);
    const bytes = Buffer.byteLength(text, 'utf8');
    assert.ok(bytes > 0 && bytes <= 4096, `${rel} is ${bytes} B (> 4,096 B cap)`);

    assert.equal(AGY_ONLY_LEAK_TERMS.length, 4);
    for (const term of AGY_ONLY_LEAK_TERMS) {
      assert.equal(text.includes(term), false, `${rel} leaks AGY-only term "${term}"`);
    }
  }

  const nonClaudePolicies = ['AGENTS.md', '.codex/AGENTS.md', '.codex/AGENTS.designer.md'];
  assert.equal(nonClaudePolicies.length, 3);
  for (const rel of nonClaudePolicies) {
    const text = readRel(rel);
    assert.equal(CLAUDE_ONLY_LEAK_TERMS.length, 2);
    for (const term of CLAUDE_ONLY_LEAK_TERMS) {
      assert.equal(text.includes(term), false, `${rel} leaks Claude-only term "${term}"`);
    }
  }
});
