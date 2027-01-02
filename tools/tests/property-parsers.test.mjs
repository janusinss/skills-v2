import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESERVED_HTML_COMMENT_RE, stripHtmlComments } from '../lib/markdown-comments.mjs';
import { exclusionMatchesNegation, mergeGitignoreBuffer } from '../lib/gitignore-merge.mjs';
import { planGitignore as planCodexGitignore, applyGitignore as applyCodexGitignore } from '../codex/gitignore.mjs';
import { planGitignore as planClaudeGitignore, applyGitignore as applyClaudeGitignore } from '../claude/gitignore.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const CASES_PER_PROPERTY = 600;

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, maxInclusive) {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(rng, list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Deterministic delta-debugging shrinker for strings. */
function shrinkString(input, fails) {
  let current = input;
  let steps = 0;
  let improved = true;
  while (improved && current.length > 0) {
    improved = false;
    // Try removing halves/chunks first for logarithmic shrinking.
    for (let chunk = Math.max(1, Math.floor(current.length / 2)); chunk >= 1; chunk = Math.floor(chunk / 2)) {
      for (let start = 0; start + chunk <= current.length; start += chunk) {
        const candidate = current.slice(0, start) + current.slice(start + chunk);
        if (fails(candidate)) {
          current = candidate;
          steps++;
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }
  return { value: current, steps };
}

/** Deterministic delta-debugging shrinker for arrays. */
function shrinkArray(input, fails) {
  let current = [...input];
  let steps = 0;
  let improved = true;
  while (improved && current.length > 0) {
    improved = false;
    for (let i = 0; i < current.length; i++) {
      const candidate = [...current.slice(0, i), ...current.slice(i + 1)];
      if (fails(candidate)) {
        current = candidate;
        steps++;
        improved = true;
        break;
      }
    }
  }
  return { value: current, steps };
}

function assertProperty(name, seed, cases, generate, check, shrink = shrinkString) {
  const rng = mulberry32(seed);
  for (let i = 0; i < cases; i++) {
    const sample = generate(rng, i);
    if (!check(sample, i)) {
      const shrunk = shrink(sample, candidate => !check(candidate, i));
      assert.fail(
        `Property "${name}" failed (seed=${seed}, case=${i}, shrinkSteps=${shrunk.steps})\n` +
        `  original: ${JSON.stringify(sample)}\n` +
        `  shrunk:   ${JSON.stringify(shrunk.value)}`
      );
    }
  }
}

const PRESERVED_MARKERS = [
  '<!-- flywheel-promoted-rules-start -->',
  '<!-- flywheel-promoted-rules-end -->',
  '<!-- flywheel-exemplars-start -->',
  '<!-- flywheel-exemplars-end -->',
  '<!-- flywheel-staged-rules-start -->',
  '<!-- flywheel-staged-rules-end -->',
  '<!-- reference-loading:start -->',
  '<!-- reference-loading:end -->',
  '<!-- patterns:catalog -->',
  '<!-- patterns:profiles -->',
  '<!-- contents:start -->',
  '<!-- contents:end -->',
  '<!-- avoid-ai-writing:ignore-start -->',
  '<!-- avoid-ai-writing:ignore-end -->',
];

const MD_TOKENS = [
  'alpha',
  'beta',
  'gamma, ',
  'delta.',
  ' ',
  '\t',
  '',
  '<!-- note -->',
  '<!-- multi\nline -->',
  '<!-- unclosed',
  '`inline <!-- c -->`',
  '``double <!-- c -->``',
  '`multi\n<!-- kept -->\nspan`',
  '```md\n<!-- fence -->\n```',
  '~~~html\n<!-- tilde -->\n~~~',
  '```\n-->\n```',
  '`',
  '``',
  '<!-- contents:start -->',
  '<!-- patterns:catalog -->',
  '<!-- avoid-ai-writing:ignore-end -->',
  '-->',
];

test('shrinker deterministically reduces failing counterexamples', () => {
  const input = 'prefix-noise-__BOOM__-middle-noise-end';
  const fails = value => value.includes('BOOM');
  const first = shrinkString(input, fails);
  const second = shrinkString(input, fails);
  assert.deepEqual(first, second);
  assert.equal(first.value, 'BOOM');
  assert.ok(first.steps > 0);

  const arr = ['a', 'x', 'b', 'y', 'c', 'z'];
  const arrFails = items => items.includes('x') && items.includes('y');
  const shrunkArr = shrinkArray(arr, arrFails);
  assert.deepEqual(shrunkArr.value, ['x', 'y']);
  assert.equal(shrunkArr.steps, 4);
});

test('stripHtmlComments is idempotent across 600 seeded markdown documents', () => {
  assertProperty(
    'stripHtmlComments idempotence',
    0x51a1d001,
    CASES_PER_PROPERTY,
    (rng) => {
      const eol = rng() < 0.25 ? '\r\n' : '\n';
      const lineCount = randInt(rng, 1, 10);
      const lines = [];
      for (let l = 0; l < lineCount; l++) {
        const pieceCount = randInt(rng, 1, 4);
        const parts = [];
        for (let p = 0; p < pieceCount; p++) {
          parts.push(pick(rng, MD_TOKENS));
        }
        lines.push(parts.join(' '));
      }
      return lines.join(eol);
    },
    (doc) => {
      const once = stripHtmlComments(doc);
      const twice = stripHtmlComments(once);
      return once === twice;
    }
  );
});

test('stripHtmlComments preserves comments in fenced, inline, and multi-line code spans (600 cases)', () => {
  assertProperty(
    'code span and fence preservation',
    0x51a1d002,
    CASES_PER_PROPERTY,
    (rng, i) => {
      const mode = i % 3;
      const keep = `<!-- KEEP_${i} -->`;
      const drop = `<!-- DROP_${i} -->`;
      const tickLen = randInt(rng, 1, 3);
      const ticks = '`'.repeat(tickLen);
      const fenceChar = rng() < 0.5 ? '`' : '~';
      const fence = fenceChar.repeat(randInt(rng, 3, 4));
      let protectedBlock;
      if (mode === 0) {
        protectedBlock = `${fence}md\nline ${keep}\n${fence}`;
      } else if (mode === 1) {
        protectedBlock = `${ticks}before ${keep} after${ticks}`;
      } else {
        protectedBlock = `Lead ${ticks}start\nmid ${keep}\nend${ticks} tail`;
      }
      const prefix = rng() < 0.6 ? `head ${drop}\n` : '';
      const suffix = rng() < 0.6 ? `\nfoot ${drop}` : '';
      return { doc: `${prefix}${protectedBlock}${suffix}`, keep, drop, hasDrop: Boolean(prefix || suffix) };
    },
    ({ doc, keep, drop, hasDrop }) => {
      const out = stripHtmlComments(doc);
      if (!out.includes(keep)) return false;
      if (hasDrop && out.includes(drop)) return false;
      return stripHtmlComments(out) === out;
    },
    (sample, fails) => ({ value: sample, steps: fails(sample) ? 0 : 0 })
  );
});

test('stripHtmlComments keeps preserved markers and never lets unclosed <!-- swallow trailing text (600 cases)', () => {
  assertProperty(
    'preserved markers and unclosed comment safety',
    0x51a1d003,
    CASES_PER_PROPERTY,
    (rng, i) => {
      if (i % 2 === 0) {
        const marker = pick(rng, PRESERVED_MARKERS);
        const drop = `<!-- STRIP_${i} -->`;
        const eol = rng() < 0.25 ? '\r\n' : '\n';
        const doc = `${drop}${eol}before${eol}${marker}${eol}after ${drop}`;
        return { kind: 'marker', doc, marker, drop };
      }
      const trail = `TRAIL_${i}`;
      const fence = rng() < 0.5 ? '```' : '~~~';
      const decoyClose = rng() < 0.5 ? `\n${fence}\n-->\n${fence}` : '';
      const doc = `Keep <!-- unclosed open${decoyClose}\n${trail} end`;
      return { kind: 'unclosed', doc, trail };
    },
    (sample) => {
      const out = stripHtmlComments(sample.doc);
      if (sample.kind === 'marker') {
        return PRESERVED_HTML_COMMENT_RE.test(sample.marker) && out.includes(sample.marker) && !out.includes(sample.drop);
      }
      return out.includes('<!--') && out.includes(sample.trail) && stripHtmlComments(out) === out;
    },
    sample => ({ value: sample, steps: 0 })
  );
});

function loadTemplateInfo(bundleRel) {
  const file = path.join(repoRoot, bundleRel, 'project.gitignore');
  const buffer = fs.readFileSync(file);
  const raw = buffer.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd();
  const entries = [...new Set(raw.split('\n').filter(line => line && !line.startsWith('#')))];
  return {
    buffer,
    entries,
    negations: entries.filter(entry => entry.startsWith('!')),
    exclusions: entries.filter(entry => !entry.startsWith('!')),
  };
}

function checkMergedGitignore(info, userLines, mergedText) {
  const mergedLines = mergedText.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trimEnd());
  const mergedLineSet = new Set(mergedLines);

  // 1. Every user line preserved verbatim.
  for (const uLine of userLines) {
    if (!mergedLineSet.has(uLine)) return false;
  }

  // 2. Last index of every template !negation > last index of every matching exclusion.
  const lastIndex = new Map();
  const exclusions = [];
  for (let idx = 0; idx < mergedLines.length; idx++) {
    const line = mergedLines[idx];
    lastIndex.set(line, idx);
  }
  for (const [pattern, patIdx] of lastIndex) {
    if (!pattern) continue;
    const c0 = pattern.charCodeAt(0);
    if (c0 !== 35 && c0 !== 33) exclusions.push([pattern, patIdx]);
  }
  for (const neg of info.negations) {
    const negIdx = lastIndex.get(neg) ?? -1;
    if (negIdx < 0) return false;
    for (let j = 0; j < exclusions.length; j++) {
      const [pattern, patIdx] = exclusions[j];
      if (patIdx >= negIdx && exclusionMatchesNegation(pattern, neg)) {
        return false;
      }
    }
  }
  return true;
}

test('planGitignore + applyGitignore is idempotent, orders cross-section !negations, and preserves user lines (600 cases)', () => {
  const codexInfo = loadTemplateInfo('.codex');
  const claudeInfo = loadTemplateInfo('.claude');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-prop-gitignore-'));
  const targetIgnore = path.join(tmpDir, '.gitignore');
  try {
    assertProperty(
      'gitignore merge idempotence and negation ordering',
      0x51a1d004,
      CASES_PER_PROPERTY,
      (rng, i) => {
        const edition = i % 2 === 0 ? 'codex' : 'claude';
        const info = edition === 'codex' ? codexInfo : claudeInfo;
        const userLines = [];
        const userCount = randInt(rng, 1, 5);
        for (let u = 0; u < userCount; u++) {
          userLines.push(rng() < 0.3 ? `# user comment ${i}_${u}` : `user_keep_${i}_${u}.local`);
        }
        const chosen = [];
        // Intentionally inject negations before exclusions across blank lines.
        if (rng() < 0.8) {
          chosen.push(...shuffle(rng, info.negations).slice(0, randInt(rng, 1, info.negations.length)));
          chosen.push('');
        }
        const exclSample = shuffle(rng, info.exclusions).slice(0, randInt(rng, 1, 10));
        chosen.push(...exclSample);
        // Randomly inject unanchored duplicate exclusion after negations.
        if (rng() < 0.6) {
          const anchorDir = edition === 'codex' ? '.codex/*' : '.claude/*';
          chosen.push('', rng() < 0.5 ? anchorDir : `/${anchorDir}`);
        }
        if (rng() < 0.4) chosen.push('.env.*');
        if (rng() < 0.4) chosen.push('.vscode/*');
        const allLines = shuffle(rng, [...userLines, ...chosen]);
        // Keep trailing anchor re-exclusion frequently to stress cross-section shadowing.
        if (rng() < 0.5) {
          allLines.push('', edition === 'codex' ? '.codex/*' : '.claude/*');
        }
        const eol = rng() < 0.3 ? '\r\n' : '\n';
        const bom = rng() < 0.15 ? '\uFEFF' : '';
        const trailing = rng() < 0.25 ? '' : eol;
        return { edition, info, userLines, initialText: bom + allLines.join(eol) + trailing, useDisk: i < 12 };
      },
      ({ edition, info, userLines, initialText, useDisk }) => {
        if (useDisk) {
          const planFn = edition === 'codex' ? planCodexGitignore : planClaudeGitignore;
          const applyFn = edition === 'codex' ? applyCodexGitignore : applyClaudeGitignore;
          fs.writeFileSync(targetIgnore, initialText, 'utf8');
          const plan1 = planFn(tmpDir);
          applyFn(plan1);
          const mergedText = fs.readFileSync(targetIgnore, 'utf8');
          if (!checkMergedGitignore(info, userLines, mergedText)) return false;
          return planFn(tmpDir).action === 'unchanged';
        }
        const initialBuf = Buffer.from(initialText, 'utf8');
        const pass1 = mergeGitignoreBuffer(info.buffer, initialBuf);
        const mergedBuf = Buffer.concat([initialBuf, pass1.addition]);
        if (!checkMergedGitignore(info, userLines, mergedBuf.toString('utf8'))) return false;
        const pass2 = mergeGitignoreBuffer(info.buffer, mergedBuf);
        return !pass2.hasChanges && pass2.addition.length === 0;
      },
      sample => ({ value: sample, steps: 0 })
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('targeted edge cases: multi-line code spans, fence-trapped -->, and cross-section .gitignore', () => {
  const multiLineSpan = 'See `foo\n<!-- inside -->\nbar` and <!-- outside --> done.';
  assert.equal(
    stripHtmlComments(multiLineSpan),
    'See `foo\n<!-- inside -->\nbar` and done.'
  );

  // Must NOT cross blank line (paragraph boundary).
  const crossParagraph = 'Start `foo\n\n<!-- stripped -->\nbar` end';
  assert.equal(
    stripHtmlComments(crossParagraph),
    'Start `foo\n\nbar` end'
  );

  // Unclosed <!-- must not swallow trailing text even if --> appears inside a fenced code block.
  const fenceDecoy = 'Before <!-- unclosed\n```md\n-->\n```\nAfter';
  assert.equal(stripHtmlComments(fenceDecoy), fenceDecoy);

  // Cross-section unanchored exclusion shadowing earlier negation.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-edge-gitignore-'));
  try {
    const gitignorePath = path.join(tmpDir, '.gitignore');
    fs.writeFileSync(
      gitignorePath,
      '!/.codex/rules/\n!/.codex/agents/\nmy-file.txt\n\n# later user block\n.codex/*\n',
      'utf8'
    );
    const p1 = planCodexGitignore(tmpDir);
    assert.equal(p1.action, 'updated');
    applyCodexGitignore(p1);
    const lines = fs.readFileSync(gitignorePath, 'utf8').split(/\r?\n/);
    assert.ok(lines.includes('my-file.txt'));
    assert.ok(lines.lastIndexOf('!/.codex/rules/') > lines.lastIndexOf('.codex/*'));
    assert.ok(lines.lastIndexOf('!/.codex/agents/') > lines.lastIndexOf('.codex/*'));
    assert.equal(planCodexGitignore(tmpDir).action, 'unchanged');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
