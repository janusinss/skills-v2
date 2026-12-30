import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const RETIRED_CLAUDE3_RE = /claude-3-(?:5|7)-sonnet/i;
const ADVISOR_RE = /advisorModel|\+\s*Opus advisor/i;
const RULES_LINK_RE = /\]\(((?:\.\/)?rules\/[^)\s#?]+\.md)\)/g;
const BROKEN_ROOT_LINK_RE = /\]\(\.\/(?:async-defer-await|async-cheap-condition-before-await|server-hoist-static-io)\.md\)/;

function readRel(rel) {
  const abs = path.join(repoRoot, rel);
  assert.ok(fs.existsSync(abs), `missing file: ${rel}`);
  return { abs, text: fs.readFileSync(abs, 'utf8') };
}

function countOccurrences(text, needle) {
  return text.split(needle).length - 1;
}

test('MCP evaluation script and reference use Claude 5.6 models and modern prompt settings', () => {
  const mcpFiles = [
    '.claude/skills/mcp-builder/scripts/evaluation.py',
    '.claude/skills/mcp-builder/reference/evaluation.md',
  ];
  assert.equal(mcpFiles.length, 2);
  for (const rel of mcpFiles) {
    const { text } = readRel(rel);
    assert.equal(RETIRED_CLAUDE3_RE.test(text), false, `${rel} contains retired Claude 3.x model ID`);
    assert.equal(text.includes('claude-sonnet-5-6'), true, `${rel} must reference claude-sonnet-5-6`);
    assert.equal(text.includes('claude-opus-5-6'), true, `${rel} must reference claude-opus-5-6`);
  }

  const pyText = readRel('.claude/skills/mcp-builder/scripts/evaluation.py').text;
  assert.equal(countOccurrences(pyText, 'max_tokens=16000'), 2, 'evaluation.py must use max_tokens=16000 twice');
  assert.equal(countOccurrences(pyText, 'max_tokens=4096'), 0, 'evaluation.py must not use max_tokens=4096');
  assert.equal(
    countOccurrences(pyText, 'tool_choice={"type": "auto", "disable_parallel_tool_use": True}'),
    2,
    'evaluation.py must set disable_parallel_tool_use on both messages.create calls',
  );
  assert.equal(pyText.includes('When given a task, you MUST:'), false, 'evaluation.py must drop legacy MUST header');
  assert.equal(
    pyText.includes('One or two sentences on which tool results support the response'),
    true,
    'evaluation.py must use concise tool-results summary instruction',
  );

  const mdText = readRel('.claude/skills/mcp-builder/reference/evaluation.md').text;
  const legacyCapsPhrases = [
    'ONLY NON-DESTRUCTIVE AND IDEMPOTENT',
    'BE CAREFUL: SOME TOOLS',
    'INCREMENTAL, SMALL, AND TARGETED',
  ];
  assert.equal(legacyCapsPhrases.length, 3);
  for (const phrase of legacyCapsPhrases) {
    assert.equal(mdText.includes(phrase), false, `evaluation.md must drop legacy caps phrase "${phrase}"`);
  }
});

test('Claude policies drop deprecated advisor references and keep proportional/selective routing within 4096 B', () => {
  const policyFiles = ['.claude/CLAUDE.md', 'CLAUDE.md', '.claude/CLAUDE.designer.md'];
  assert.equal(policyFiles.length, 3);
  for (const rel of policyFiles) {
    const { text } = readRel(rel);
    assert.equal(ADVISOR_RE.test(text), false, `${rel} must not contain advisorModel or + Opus advisor`);
  }

  const designerScopeFiles = ['.claude/CLAUDE.designer.md', '.claude/swarm.designer.md'];
  assert.equal(designerScopeFiles.length, 2);
  for (const rel of designerScopeFiles) {
    const { text } = readRel(rel);
    assert.equal(text.includes('Scope Lock'), true, `${rel} must preserve Scope Lock`);
    assert.equal(
      text.includes('only the Designer roles the task needs, from these 6'),
      true,
      `${rel} must use selective Designer role spawning`,
    );
    assert.equal(
      text.includes('Spawn all 6 Designer roles'),
      false,
      `${rel} must not instruct spawning all 6 Designer roles`,
    );
  }

  const claudeHarness = readRel('.claude/CLAUDE.md').text;
  assert.match(
    claudeHarness,
    /\*\*Triggers\*\*:.*Handle small searches\/edits directly/i,
    '.claude/CLAUDE.md Triggers must keep proportional delegation for small searches/edits',
  );

  const sizedPolicies = ['.claude/CLAUDE.md', '.claude/CLAUDE.designer.md'];
  assert.equal(sizedPolicies.length, 2);
  for (const rel of sizedPolicies) {
    const { text } = readRel(rel);
    const bytes = Buffer.byteLength(text, 'utf8');
    assert.ok(bytes <= 4096, `${rel} exceeds 4096 B cap (${bytes} B)`);
  }
});

test('Claude edition converts gemini-helium-high to sonnet without mutating AGY SSOT', () => {
  const claudeFiles = ['.claude/rules/learned-invariants.md', '.claude/skills/learn/SKILL.md'];
  assert.equal(claudeFiles.length, 2);
  for (const rel of claudeFiles) {
    const { text } = readRel(rel);
    assert.equal(text.includes('gemini-helium-high'), false, `${rel} must not leak gemini-helium-high`);
    assert.equal(text.includes('sonnet'), true, `${rel} must map builder model to sonnet`);
  }

  const agyFiles = ['.agents/rules/learned-invariants.md', '.agents/skills/learn/SKILL.md'];
  assert.equal(agyFiles.length, 2);
  for (const rel of agyFiles) {
    const { text } = readRel(rel);
    assert.equal(text.includes('gemini-helium-high'), true, `${rel} must preserve gemini-helium-high for AGY`);
  }
});

test('react-best-practices REFERENCE.md resolves all rules/ links and booster prose is cleaned', () => {
  const agyRefRel = '.agents/skills/react-best-practices/REFERENCE.md';
  const refRel = '.claude/skills/react-best-practices/REFERENCE.md';
  const { text: agyRefText } = readRel(agyRefRel);
  const { abs: refAbs, text: refText } = readRel(refRel);

  const fixedRules = [
    'async-defer-await.md',
    'async-cheap-condition-before-await.md',
    'server-hoist-static-io.md',
  ];
  assert.equal(fixedRules.length, 3);
  for (const name of fixedRules) {
    assert.equal(agyRefText.includes(`./rules/${name}`), true, `${agyRefRel} must include ./rules/${name}`);
    assert.match(
      refText,
      new RegExp(`\\]\\((?:\\./)?rules/${name.replace('.', '\\.')}\\)`),
      `${refRel} must link rules/${name}`,
    );
  }
  assert.equal(BROKEN_ROOT_LINK_RE.test(refText), false, `${refRel} must not contain broken root-relative rule links`);
  assert.equal(
    BROKEN_ROOT_LINK_RE.test(agyRefText),
    false,
    `${agyRefRel} must not contain broken root-relative rule links`,
  );

  const ruleLinks = [...refText.matchAll(RULES_LINK_RE)].map((m) => m[1]);
  assert.ok(ruleLinks.length >= 3, `${refRel} should contain at least 3 rules/*.md links`);
  for (const target of ruleLinks) {
    const resolved = path.resolve(path.dirname(refAbs), target);
    assert.equal(fs.existsSync(resolved), true, `${refRel} broken link: ${target}`);
  }

  const qualityPacks = readRel('.claude/skills/image-to-code/references/quality-packs-and-response.md').text;
  assert.equal(/do not be lazy/i.test(qualityPacks), false, 'quality-packs-and-response.md must drop "do not be lazy"');

  const artDirection = readRel('.claude/skills/imagegen-frontend-web/references/art-direction-and-examples.md').text;
  assert.equal(
    /Do not stop early|Do not return only one image/i.test(artDirection),
    false,
    'art-direction-and-examples.md must drop redundant booster lines',
  );
});

test('Read-only reviewer contracts and Claude command prompts stay aligned', () => {
  const reviewCommands = ['.claude/commands/review.md', '.claude/commands/audit.md'];
  assert.equal(reviewCommands.length, 2);
  for (const rel of reviewCommands) {
    const { text } = readRel(rel);
    assert.match(text, /full diff/i, `${rel} must instruct passing the full diff`);
    assert.match(text, /changed file paths/i, `${rel} must instruct passing changed file paths`);
    assert.match(
      text,
      /(?:no shell access|neither [\s\S]{0,60} has shell access)/i,
      `${rel} must note read-only reviewers have no shell access`,
    );
  }

  const planText = readRel('.claude/commands/plan.md').text;
  assert.equal(planText.includes('full implementation checklist'), true, 'plan.md must request full implementation checklist');
  assert.equal(planText.includes('Phase 1 implementation checklist'), false, 'plan.md must drop Phase 1 label');
  assert.equal(planText.includes('max 5 items per group'), false, 'plan.md must drop max 5 items per group');

  const tddText = readRel('.claude/commands/tdd.md').text;
  assert.equal(tddText.includes('failing tests'), true, 'tdd.md must reference failing tests');
  assert.equal(tddText.includes('Phase 2 test specifications'), false, 'tdd.md must drop Phase 2 label');

  const securityAuditor = readRel('.claude/agents/security-auditor.md').text;
  assert.equal(securityAuditor.includes('§§1-4'), true, 'security-auditor.md must reference §§1-4');
  assert.equal(securityAuditor.includes('Phases 0-7'), false, 'security-auditor.md must drop Phases 0-7');

  const codeReviewer = readRel('.claude/agents/code-reviewer.md').text;
  assert.equal(codeReviewer.includes('>80% confidence'), false, 'code-reviewer.md must drop >80% confidence filter');
  assert.match(codeReviewer, /supplied in the prompt/i, 'code-reviewer.md must reference prompt-supplied results');
  assert.equal(
    codeReviewer.includes('[CRITICAL|HIGH|MEDIUM|LOW]'),
    true,
    'code-reviewer.md must preserve [CRITICAL|HIGH|MEDIUM|LOW] severity format',
  );

  const skeptic = readRel('.claude/agents/skeptic.md').text;
  assert.match(
    skeptic,
    /surface check[\s\S]{0,120}(?:packet|supplied)/i,
    'skeptic.md must check packet-supplied surface check results',
  );
});
