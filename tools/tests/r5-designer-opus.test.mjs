import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatAgyPolicy } from '../../install.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const ALL_CAPS_RE = /\b(?:IMPORTANT|NEVER|MUST|CRITICAL|ALWAYS|FORBIDDEN)\b/;
const SACRIFICE_GRAMMAR_RE = /sacrifice\s+grammar/i;

const POLICY_AND_RULE_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  '.claude/CLAUDE.md',
  '.claude/CLAUDE.designer.md',
  '.codex/AGENTS.md',
  '.codex/AGENTS.designer.md',
  '.agents/rules/frontend.md',
  '.agents/rules/UI_Always.md',
  '.agents/rules/MOTION.md',
];

const EDITIONS = ['.agents', '.claude', '.codex'];
const UNSLOP_NEW_REFS = ['workflow.md', 'passes-1-to-5.md', 'passes-6-to-9.md', 'story-video.md'];
const CLAUDE_GUARDRAIL_POLICIES = ['CLAUDE.md', '.claude/CLAUDE.md', '.claude/CLAUDE.designer.md'];
const NON_CLAUDE_POLICIES = ['AGENTS.md', '.codex/AGENTS.md', '.codex/AGENTS.designer.md'];

function readRel(rel) {
  const abs = path.join(repoRoot, rel);
  assert.ok(fs.existsSync(abs), `missing file: ${rel}`);
  return fs.readFileSync(abs, 'utf8');
}

function extractRelativeMarkdownLinks(markdown) {
  const withoutFences = markdown.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '');
  const targets = [];
  for (const match of withoutFences.matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
    const rawTarget = match[1].split('#')[0].split('?')[0];
    if (!rawTarget || /^(?:[a-z][a-z0-9+.-]*:|<|\/)/i.test(rawTarget) || /[{}]/.test(rawTarget)) {
      continue;
    }
    targets.push(rawTarget);
  }
  return [...new Set(targets)];
}

function assertLinksResolve(fileAbs, relLabel) {
  const text = fs.readFileSync(fileAbs, 'utf8');
  const targets = extractRelativeMarkdownLinks(text);
  for (const target of targets) {
    const resolved = path.resolve(path.dirname(fileAbs), target);
    assert.ok(fs.existsSync(resolved), `${relLabel}: broken link "${target}" -> ${resolved}`);
  }
  return targets.length;
}

test('Director routing, macro breathing floor, OKLCH surfaces, and cold visual loop are documented', () => {
  const frontend = readRel('.agents/rules/frontend.md');
  const uiAlways = readRel('.agents/rules/UI_Always.md');
  const combined = `${frontend}\n${uiAlways}`;

  // Strict 1-director routing
  assert.match(frontend, /\bimpeccable\b/i, 'frontend.md missing impeccable director routing');
  assert.match(frontend, /\bdesign-taste-frontend\b/i, 'frontend.md missing design-taste-frontend director routing');
  assert.match(frontend, /\bunslop\b[\s\S]{0,120}brownfield/i, 'frontend.md must scope unslop to brownfield redlines');
  assert.match(frontend, /(?:one|1)[- ](?:creative\s+)?director|co-direct/i, 'frontend.md must enforce strict 1-director rule');

  // Macro breathing floor & OKLCH surfaces
  assert.match(combined, /35\s*[–-]\s*45%/i, 'rules missing 35-45% open canvas breathing floor');
  assert.match(combined, /clamp\(\s*5rem\s*,\s*10vh\s*,\s*9rem\s*\)/i, 'rules missing clamp(5rem, 10vh, 9rem) vertical rhythm');
  assert.match(combined, /unboxed\s+typographic\s+bands/i, 'rules missing unboxed typographic bands guidance');
  assert.match(combined, /`?1`?\s+focal\s+subject/i, 'rules missing 1 focal subject per viewport');
  assert.match(combined, /\bOKLCH\b/i, 'rules missing OKLCH perceptual surface guidance');
  assert.match(combined, /`?1px`?\s+hairline\s+luminance\s+borders/i, 'rules missing 1px hairline luminance borders');

  // 2-round cold visual critique & motion-clip workflow
  assert.match(combined, /375px[\s\S]{0,80}1440px/i, 'rules missing 375px and 1440px critique renders');
  assert.match(combined, /motion\s+clip|keyframe\s+strip/i, 'rules missing motion clip / keyframe strip QA');
  assert.match(combined, /zero\s+builder\s+prose/i, 'rules missing zero builder prose isolation');
  assert.match(combined, /blind\s+A\/B/i, 'rules missing blind A/B check');
  assert.match(combined, /2\s+rounds?\s+max/i, 'rules missing 2 rounds max cap');
  assert.match(combined, /Fast\s+Path/i, 'rules missing Fast Path skip note');

  // Browser Verification Policy heading preserved verbatim across all 3 editions
  assert.equal(EDITIONS.length, 3);
  for (const edition of EDITIONS) {
    const uiPath = `${edition}/rules/UI_Always.md`;
    const uiText = readRel(uiPath);
    assert.match(uiText, /^## 7\. Browser Verification Policy$/m, `${uiPath} missing exact "## 7. Browser Verification Policy" heading`);
  }
});

test('MOTION.md encodes Emil Kowalski 4 laws, global restraint budget, and 60fps laptop target', () => {
  const motion = readRel('.agents/rules/MOTION.md');

  assert.match(motion, /0\s*ms/i, 'MOTION.md missing 0 ms instant response law');
  assert.match(motion, /Cmd\/Ctrl\+K/i, 'MOTION.md missing Cmd/Ctrl+K frequent-control example');
  assert.match(motion, /filter:\s*blur\(\)/i, 'MOTION.md missing filter: blur() cap');
  assert.match(motion, /<=\s*20px/i, 'MOTION.md missing <=20px blur cap');
  assert.match(motion, /will-change[\s\S]{0,80}last\s+resort/i, 'MOTION.md missing will-change last-resort rule');
  assert.match(motion, /interruptible/i, 'MOTION.md missing interruptible transitions rule');
  assert.match(motion, /1\s+Signature\s*\+\s*2\s*[–-]\s*4\s+Quiet\s+Supports/i, 'MOTION.md missing 1 Signature + 2-4 Quiet Supports budget');
  assert.match(motion, /`?<=\s*1`?\s+heavy/i, 'MOTION.md missing <=1 heavy budget');
  assert.match(motion, /60\s*fps\s+on\s+a\s+laptop|60\s*fps[\s\S]{0,40}laptop/i, 'MOTION.md missing 60fps laptop target');
});

test('Policies and frontend rules contain zero standalone ALL-CAPS directives or sacrifice-grammar rules', () => {
  assert.equal(POLICY_AND_RULE_FILES.length, 9);
  for (const rel of POLICY_AND_RULE_FILES) {
    const text = readRel(rel);
    const capsMatch = text.match(ALL_CAPS_RE);
    assert.equal(capsMatch, null, `${rel} contains standalone ALL-CAPS directive: ${capsMatch?.[0]}`);
    assert.doesNotMatch(text, SACRIFICE_GRAMMAR_RE, `${rel} contains forbidden "sacrifice grammar" directive`);
  }
});

test('unslop progressive-disclosure split stays <= 6,500 B with valid links across all 3 editions', async () => {
  assert.equal(EDITIONS.length, 3);
  assert.equal(UNSLOP_NEW_REFS.length, 4);
  const existsCache = new Map();
  const existsCached = abs => {
    let ok = existsCache.get(abs);
    if (ok === undefined) {
      ok = fs.existsSync(abs);
      existsCache.set(abs, ok);
    }
    return ok;
  };
  const checkLinksCached = async (fileAbs, relLabel) => {
    const text = await fsp.readFile(fileAbs, 'utf8');
    const targets = extractRelativeMarkdownLinks(text);
    for (const target of targets) {
      const resolved = path.resolve(path.dirname(fileAbs), target);
      assert.ok(existsCached(resolved), `${relLabel}: broken link "${target}" -> ${resolved}`);
    }
    return { text, count: targets.length };
  };
  const counts = await Promise.all(EDITIONS.map(async edition => {
    const unslopDir = path.join(repoRoot, edition, 'skills', 'unslop');
    const skillAbs = path.join(unslopDir, 'SKILL.md');
    const relSkill = `${edition}/skills/unslop/SKILL.md`;
    assert.ok(existsCached(skillAbs), `missing ${relSkill}`);
    const { text: skillText, count: skillLinks } = await checkLinksCached(skillAbs, relSkill);
    const bytes = Buffer.byteLength(skillText, 'utf8');
    assert.ok(bytes > 0 && bytes <= 6500, `${relSkill} is ${bytes} B (> 6,500 B cap)`);

    const refsDir = path.join(unslopDir, 'references');
    assert.ok(existsCached(refsDir), `missing ${edition}/skills/unslop/references/`);
    for (const reqRef of UNSLOP_NEW_REFS) {
      const refAbs = path.join(refsDir, reqRef);
      assert.ok(existsCached(refAbs), `missing ${edition}/skills/unslop/references/${reqRef}`);
    }

    const mdRefs = (await fsp.readdir(refsDir)).filter(name => name.endsWith('.md'));
    assert.ok(mdRefs.length >= UNSLOP_NEW_REFS.length, `${edition}/skills/unslop/references/ missing markdown refs`);
    const refCounts = await Promise.all(mdRefs.map(name => checkLinksCached(path.join(refsDir, name), `${edition}/skills/unslop/references/${name}`)));
    const verifiedLinks = skillLinks + refCounts.reduce((acc, r) => acc + r.count, 0);
    assert.ok(verifiedLinks > 0, `${edition}/skills/unslop must contain verified relative markdown links`);
    return verifiedLinks;
  }));
  assert.equal(counts.length, 3);
});

test('Claude-only Opus 5.6 guardrails stay scoped to Claude policies and respect all byte caps', () => {
  const testCadenceRe = /\*\*Test Cadence\*\*:\s*Run tests for changed files once and the full suite once at the end/i;
  const independentJudgmentRe = /\*\*Independent Judgment\*\*:\s*Do independent thinking in multi-agent reviews/i;

  assert.equal(CLAUDE_GUARDRAIL_POLICIES.length, 3);
  for (const rel of CLAUDE_GUARDRAIL_POLICIES) {
    const text = readRel(rel);
    assert.match(text, testCadenceRe, `${rel} missing scoped Test Cadence guardrail`);
    assert.match(text, independentJudgmentRe, `${rel} missing Independent Judgment guardrail`);
  }

  assert.equal(NON_CLAUDE_POLICIES.length, 3);
  for (const rel of NON_CLAUDE_POLICIES) {
    const text = readRel(rel);
    assert.doesNotMatch(text, testCadenceRe, `${rel} leaks Claude-only Test Cadence guardrail`);
    assert.doesNotMatch(text, independentJudgmentRe, `${rel} leaks Claude-only Independent Judgment guardrail`);
  }

  const rawAgents = readRel('AGENTS.md');
  const agyHarnessBytes = Buffer.byteLength(formatAgyPolicy(rawAgents, 'harness'), 'utf8');
  const agyDesignerBytes = Buffer.byteLength(formatAgyPolicy(rawAgents, 'designer'), 'utf8');
  assert.ok(agyHarnessBytes > 0 && agyHarnessBytes <= 3072, `AGY(harness) ${agyHarnessBytes} B > 3,072 B`);
  assert.ok(agyDesignerBytes > 0 && agyDesignerBytes <= 3584, `AGY(designer) ${agyDesignerBytes} B > 3,584 B`);

  const bundlePolicies = [
    '.claude/CLAUDE.md',
    '.claude/CLAUDE.designer.md',
    '.codex/AGENTS.md',
    '.codex/AGENTS.designer.md',
  ];
  assert.equal(bundlePolicies.length, 4);
  for (const rel of bundlePolicies) {
    const bytes = Buffer.byteLength(readRel(rel), 'utf8');
    assert.ok(bytes > 0 && bytes <= 4096, `${rel} ${bytes} B > 4,096 B`);
  }
});
