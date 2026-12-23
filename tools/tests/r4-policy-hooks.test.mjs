import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formatAgyPolicy } from '../../install.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const agentsDir = path.join(repoRoot, '.agents');
const hookRunner = path.join(agentsDir, 'scripts', 'agy-hook-runner.cjs');

const NON_AGY_POLICIES = [
  'CLAUDE.md',
  '.claude/CLAUDE.md',
  '.claude/CLAUDE.designer.md',
  '.codex/AGENTS.md',
  '.codex/AGENTS.designer.md',
];

function runHook(mode, payload, cwd = agentsDir) {
  const res = spawnSync(process.execPath, [hookRunner, mode], {
    cwd,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(res.status, 0, `${mode} exited with ${res.status}: ${res.stderr}`);
  const trimmed = String(res.stdout || '').trim();
  assert.ok(trimmed.length > 0, `${mode} emitted empty stdout`);
  return JSON.parse(trimmed);
}

function extractAgyOnlyBlocks(text) {
  return [...text.matchAll(/<!--\s*edition-agy-only-start\s*-->([\s\S]*?)<!--\s*edition-agy-only-end\s*-->/g)]
    .map(match => match[1]);
}

function stripAgyOnlyBlocks(text) {
  return text.replace(
    /<!--\s*edition-agy-only-start\s*-->[\s\S]*?<!--\s*edition-agy-only-end\s*-->/g,
    ''
  );
}

function makeEditPayloads(absFile, cwd, { isApplyMcp = false } = {}) {
  const base = [
    {
      label: 'edit_file',
      payload: { tool_name: 'edit_file', tool_input: { Path: absFile }, cwd },
    },
    {
      label: 'write_file',
      payload: { tool_name: 'write_file', tool_input: { Path: absFile }, cwd },
    },
    {
      label: 'mcp_agy-dart_fast_apply_edits',
      payload: {
        tool_name: 'mcp_agy-dart_fast_apply_edits',
        tool_input: { cwd, edits: [{ path: absFile }] },
        cwd,
      },
    },
    {
      label: 'call_mcp_tool(apply_edits)',
      payload: {
        tool_name: 'call_mcp_tool',
        tool_input: {
          ServerName: 'agy-dart',
          ToolName: 'apply_edits',
          Arguments: { cwd, edits: [{ path: absFile }] },
        },
        cwd,
      },
    },
  ];
  return isApplyMcp ? base.slice(2) : base;
}

test('AGENTS.md uses edition-agy-only agy-dart MCP contract and §1 batching directive', () => {
  const raw = fs.readFileSync(path.join(repoRoot, 'AGENTS.md'), 'utf8');
  assert.doesNotMatch(raw, /agy-fast-mcp/i, 'AGENTS.md must not reference dead agy-fast-mcp');

  const agyBlocks = extractAgyOnlyBlocks(raw).join('\n');
  const requiredTokens = ['agy-dart', 'batch_search', 'outline', 'read_slices', 'run_checks', 'ctx_execute'];
  assert.equal(requiredTokens.length, 6);
  for (const token of requiredTokens) {
    assert.ok(agyBlocks.includes(token), `edition-agy-only block must include "${token}"`);
  }

  const stripped = stripAgyOnlyBlocks(raw);
  assert.doesNotMatch(stripped, /agy-dart/i, 'agy-dart must stay inside edition-agy-only blocks');
  assert.doesNotMatch(stripped, /\bread_slices\b/, 'read_slices must stay inside edition-agy-only blocks');
  assert.match(stripped, /- \*\*Batching\*\*:[^\n]*parallel[^\n]*outlines[^\n]*bounded line ranges/i);
});

test('Claude and Codex compiled policies contain zero AGY MCP leaks', () => {
  assert.equal(NON_AGY_POLICIES.length, 5);
  for (const rel of NON_AGY_POLICIES) {
    const abs = path.join(repoRoot, rel);
    assert.ok(fs.existsSync(abs), `missing policy file: ${rel}`);
    const text = fs.readFileSync(abs, 'utf8');
    assert.doesNotMatch(text, /agy-fast-mcp/i, `${rel} leaks agy-fast-mcp`);
    assert.doesNotMatch(text, /agy-dart/i, `${rel} leaks agy-dart`);
    assert.doesNotMatch(text, /\bread_slices\b/, `${rel} leaks read_slices`);
  }
});

test('Compiled policy byte caps remain enforced across AGY, Claude, and Codex', () => {
  const rawAgents = fs.readFileSync(path.join(repoRoot, 'AGENTS.md'), 'utf8');
  const agyHarnessBytes = Buffer.byteLength(formatAgyPolicy(rawAgents, 'harness'), 'utf8');
  const agyDesignerBytes = Buffer.byteLength(formatAgyPolicy(rawAgents, 'designer'), 'utf8');

  assert.ok(agyHarnessBytes > 0 && agyHarnessBytes <= 3072, `AGY(harness) ${agyHarnessBytes}B > 3072B`);
  assert.ok(agyDesignerBytes > 0 && agyDesignerBytes <= 3584, `AGY(designer) ${agyDesignerBytes}B > 3584B`);

  const bundlePolicies = ['.claude/CLAUDE.md', '.claude/CLAUDE.designer.md', '.codex/AGENTS.md', '.codex/AGENTS.designer.md'];
  assert.equal(bundlePolicies.length, 4);
  for (const rel of bundlePolicies) {
    const bytes = Buffer.byteLength(fs.readFileSync(path.join(repoRoot, rel), 'utf8'), 'utf8');
    assert.ok(bytes > 0 && bytes <= 4096, `${rel} ${bytes}B > 4096B`);
  }
});

test('Claude and Codex validators enforce AGY MCP leak guards', () => {
  const validators = ['tools/claude/validate.mjs', 'tools/codex/validate.mjs'];
  assert.equal(validators.length, 2);
  for (const rel of validators) {
    const text = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.match(text, /agy-fast-mcp/, `${rel} missing agy-fast-mcp leak guard`);
    assert.match(text, /agy-dart/, `${rel} missing agy-dart leak guard`);
    assert.match(text, /read_slices/, `${rel} missing read_slices leak guard`);
  }
});

test('Harness PreToolUse blocks out-of-scope edits across all edit tool shapes', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-harness-'));
  try {
    const contractsDir = path.join(tmpDir, '.harness', 'contracts');
    fs.mkdirSync(contractsDir, { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, '.harness', 'active-task.json'), JSON.stringify({ task_id: 'r4-lock' }), 'utf8');
    fs.writeFileSync(
      path.join(contractsDir, 'r4-lock.json'),
      JSON.stringify({ task_id: 'r4-lock', allowed_paths: ['src/**'] }),
      'utf8'
    );
    const blockedFile = path.join(tmpDir, 'docs', 'blocked.md');
    const allowedFile = path.join(tmpDir, 'src', 'ok.js');
    fs.writeFileSync(blockedFile, '# Blocked\n', 'utf8');
    fs.writeFileSync(allowedFile, 'export const ok = true;\n', 'utf8');

    const editCases = makeEditPayloads(blockedFile, tmpDir);
    assert.equal(editCases.length, 4);
    for (const { label, payload } of editCases) {
      const out = runHook('harness-pre-edit-bundle', payload);
      assert.equal(out.decision, 'deny', `${label} must deny out-of-scope edit`);
      assert.match(String(out.reason || ''), /allowed_paths|HARNESS SENSOR BLOCK/i, `${label} missing block reason`);
    }

    const allowedOut = runHook('harness-pre-edit-bundle', {
      tool_name: 'edit_file',
      tool_input: { Path: allowedFile },
      cwd: tmpDir,
    });
    assert.equal(allowedOut.decision, 'allow', 'in-scope edit must be allowed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Designer craft-gate blocks slop UI edits across all edit tool shapes', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-designer-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    const uiFile = path.join(tmpDir, 'src', 'Card.tsx');
    fs.writeFileSync(
      uiFile,
      "export function Card() { return <div style={{ fontFamily: 'Inter' }}>Hello</div>; }\n",
      'utf8'
    );

    const editCases = makeEditPayloads(uiFile, tmpDir);
    assert.equal(editCases.length, 4);
    for (const { label, payload } of editCases) {
      const out = runHook('craft-gate-edit', payload);
      const finding = String(out.reason || out.hookSpecificOutput?.additionalContext || '');
      const hasBlockOrFinding =
        out.decision === 'continue' ||
        out.decision === 'block' ||
        (out.hookSpecificOutput?.hookEventName === 'PostToolUse' && finding.length > 0);
      assert.ok(hasBlockOrFinding, `${label} expected continue/block or PostToolUse finding, got ${JSON.stringify(out)}`);
      assert.match(finding, /banned-generic-font|Inter|font|designer-craft-gate/i, `${label} missing craft violation finding`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Non-edit call_mcp_tool calls fast-exit cleanly across harness and designer hooks', () => {
  const nonEditTools = ['mcp_agy_batch_search', 'ctx_execute', 'run_checks', 'read_slices'];
  assert.equal(nonEditTools.length, 4);
  for (const toolName of nonEditTools) {
    const payload = {
      tool_name: 'call_mcp_tool',
      tool_input: {
        ServerName: 'agy-dart',
        ToolName: toolName,
        Arguments: { query: 'test' },
      },
      cwd: repoRoot,
    };
    assert.deepEqual(runHook('harness-pre-edit-bundle', payload), { decision: 'allow' }, `pre-edit ${toolName}`);
    assert.deepEqual(runHook('harness-post-edit-bundle', payload), { decision: 'allow' }, `post-edit ${toolName}`);
    assert.deepEqual(runHook('craft-gate-edit', payload), {}, `craft-gate-edit ${toolName}`);
  }
});
