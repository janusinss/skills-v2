import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { formatAgyPolicy } from '../../install.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const agentsDir = path.join(repoRoot, '.agents');
const hookRunner = path.join(agentsDir, 'scripts', 'agy-hook-runner.cjs');
const {
  isNonMatchingEditTool,
  runSensorCheckFileFast,
  resolveUiEditTargets,
} = require(hookRunner);
const { scanFileContent } = require(path.join(agentsDir, 'skills', 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs'));

const NON_AGY_POLICIES = [
  'CLAUDE.md',
  '.claude/CLAUDE.md',
  '.claude/CLAUDE.designer.md',
  '.codex/AGENTS.md',
  '.codex/AGENTS.designer.md',
];

function runHooksBatch(items) {
  const runner = `
    const fs = require('node:fs');
    const path = require('node:path');
    const Module = require('node:module');
    const { Readable } = require('node:stream');
    const items = JSON.parse(process.argv[1]);
    const origArgv = process.argv.slice();
    const origCwd = process.cwd();
    const origWrite = process.stdout.write.bind(process.stdout);
    const origExit = process.exit;
    const origStdinDesc = Object.getOwnPropertyDescriptor(process, 'stdin');
    const origMain = process.mainModule;
    const runnerPath = ${JSON.stringify(hookRunner)};
    const runnerSrc = fs.readFileSync(runnerPath, 'utf8');
    const results = [];
    (async () => {
      for (let i = 0; i < items.length; i++) {
        const { mode, payload, cwd } = items[i];
        const out = [];
        let status = 0;
        let resolveExit;
        const exited = new Promise(resolve => { resolveExit = resolve; });
        const fakeStdin = Readable.from([JSON.stringify(payload)]);
        fakeStdin.isTTY = false;
        Object.defineProperty(process, 'stdin', { configurable: true, value: fakeStdin });
        process.stdout.write = (chunk) => { out.push(String(chunk)); resolveExit(); return true; };
        process.exit = (code = 0) => { status = code; resolveExit(); };
        process.argv = [process.execPath, runnerPath, mode];
        process.chdir(cwd);
        const mod = new Module(runnerPath);
        mod.filename = runnerPath;
        mod.paths = Module._nodeModulePaths(path.dirname(runnerPath));
        process.mainModule = mod;
        try {
          mod._compile(runnerSrc, runnerPath);
          await Promise.race([exited, new Promise(r => setTimeout(r, 2000))]);
          await new Promise(r => setImmediate(r));
        } catch (err) {
          status = 1;
          out.push(String(err?.message || err));
        } finally {
          process.mainModule = origMain;
          if (origStdinDesc) Object.defineProperty(process, 'stdin', origStdinDesc);
          process.stdout.write = origWrite;
          process.exit = origExit;
          process.argv = origArgv.slice();
          process.chdir(origCwd);
        }
        results.push({ status, stdout: out.join('') });
      }
      origWrite(JSON.stringify(results));
      origExit(0);
    })();
  `;
  return new Promise((resolve, reject) => {
    const stdoutChunks = [];
    const stderrChunks = [];
    const child = spawn(process.execPath, ['-e', runner, JSON.stringify(items)], {
      cwd: agentsDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('runHooksBatch timed out after 10000ms'));
    }, 10000);
    child.stdout.on('data', chunk => stdoutChunks.push(chunk));
    child.stderr.on('data', chunk => stderrChunks.push(chunk));
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', status => {
      clearTimeout(timer);
      try {
        const stderr = Buffer.concat(stderrChunks).toString('utf8');
        assert.equal(status, 0, `runHooksBatch exited with ${status}: ${stderr}`);
        const parsed = JSON.parse(Buffer.concat(stdoutChunks).toString('utf8').trim());
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    });
  });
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

describe('r4-policy-hooks', { concurrency: true }, () => {
  // Prepare 1 shared CLI hook batch executing all 3 real agy-hook-runner.cjs modes in 1 node.exe boot.
  const cliFixtures = (() => {
    const harnessTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-harness-cli-'));
    const contractsDir = path.join(harnessTmp, '.harness', 'contracts');
    fs.mkdirSync(contractsDir, { recursive: true });
    fs.mkdirSync(path.join(harnessTmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(harnessTmp, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(harnessTmp, '.harness', 'active-task.json'), JSON.stringify({ task_id: 'r4-lock' }), 'utf8');
    fs.writeFileSync(path.join(contractsDir, 'r4-lock.json'), JSON.stringify({ task_id: 'r4-lock', allowed_paths: ['src/**'] }), 'utf8');
    const blockedFile = path.join(harnessTmp, 'docs', 'blocked.md');
    const allowedFile = path.join(harnessTmp, 'src', 'ok.js');
    fs.writeFileSync(blockedFile, '# Blocked\n', 'utf8');
    fs.writeFileSync(allowedFile, 'export const ok = true;\n', 'utf8');

    const designerTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-designer-cli-'));
    fs.mkdirSync(path.join(designerTmp, 'src'), { recursive: true });
    const uiFile = path.join(designerTmp, 'src', 'Card.tsx');
    const uiSource = "export function Card() { return <div style={{ fontFamily: 'Inter' }}>Hello</div>; }\n";
    fs.writeFileSync(uiFile, uiSource, 'utf8');

    const batchPromise = runHooksBatch([
      { mode: 'harness-pre-edit-bundle', payload: makeEditPayloads(blockedFile, harnessTmp)[0].payload, cwd: agentsDir },
      { mode: 'craft-gate-edit', payload: makeEditPayloads(uiFile, designerTmp)[0].payload, cwd: agentsDir },
      {
        mode: 'harness-post-edit-bundle',
        payload: { tool_name: 'call_mcp_tool', tool_input: { ServerName: 'agy-dart', ToolName: 'mcp_agy_batch_search', Arguments: { query: 'test' } }, cwd: repoRoot },
        cwd: agentsDir,
      },
    ]).then((raw) => raw.map((item, idx) => {
      assert.equal(item.status, 0, `hook batch[${idx}] exited with ${item.status}: ${item.stdout}`);
      assert.ok(item.stdout.trim().length > 0, `hook batch[${idx}] emitted empty stdout`);
      return JSON.parse(item.stdout.trim());
    })).finally(() => {
      fs.rmSync(harnessTmp, { recursive: true, force: true });
      fs.rmSync(designerTmp, { recursive: true, force: true });
    });

    return { batchPromise };
  })();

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

test('Harness PreToolUse blocks out-of-scope edits across all edit tool shapes', async () => {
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
    const [cliOut] = await cliFixtures.batchPromise;
    assert.equal(cliOut.decision, 'deny', `${editCases[0].label} (cli) must deny out-of-scope edit`);
    assert.match(String(cliOut.reason || ''), /allowed_paths|HARNESS SENSOR BLOCK/i, `${editCases[0].label} (cli) missing block reason`);

    for (const { label, payload } of editCases) {
      const out = runSensorCheckFileFast(tmpDir, payload, { phase: 'pre-edit' });
      assert.equal(out.decision, 'deny', `${label} must deny out-of-scope edit`);
      assert.match(String(out.reason || ''), /allowed_paths|HARNESS SENSOR BLOCK/i, `${label} missing block reason`);
    }

    const allowedOut = runSensorCheckFileFast(tmpDir, {
      tool_name: 'edit_file',
      tool_input: { Path: allowedFile },
      cwd: tmpDir,
    }, { phase: 'pre-edit' });
    assert.equal(allowedOut.decision, 'allow', 'in-scope edit must be allowed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Designer craft-gate blocks slop UI edits across all edit tool shapes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-designer-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    const uiFile = path.join(tmpDir, 'src', 'Card.tsx');
    const uiSource = "export function Card() { return <div style={{ fontFamily: 'Inter' }}>Hello</div>; }\n";
    fs.writeFileSync(uiFile, uiSource, 'utf8');

    const editCases = makeEditPayloads(uiFile, tmpDir);
    assert.equal(editCases.length, 4);
    const [, cliOut] = await cliFixtures.batchPromise;
    const cliFinding = String(cliOut.reason || cliOut.hookSpecificOutput?.additionalContext || '');
    const cliHasFinding =
      cliOut.decision === 'continue' ||
      cliOut.decision === 'block' ||
      (cliOut.hookSpecificOutput?.hookEventName === 'PostToolUse' && cliFinding.length > 0);
    assert.ok(cliHasFinding, `${editCases[0].label} (cli) expected continue/block or PostToolUse finding, got ${JSON.stringify(cliOut)}`);
    assert.match(cliFinding, /banned-generic-font|Inter|font|designer-craft-gate/i, `${editCases[0].label} (cli) missing craft violation finding`);

    for (const { label, payload } of editCases) {
      const uiTargetInfo = resolveUiEditTargets(payload, tmpDir);
      assert.equal(uiTargetInfo.skip, false, `${label} must not skip UI target`);
      assert.ok(uiTargetInfo.uiFiles.length > 0, `${label} must resolve UI target file`);
      const findings = scanFileContent(uiSource, path.extname(uiTargetInfo.uiFiles[0]));
      assert.ok(findings.length > 0, `${label} expected craft violation findings`);
      assert.match(JSON.stringify(findings), /banned-generic-font|Inter|font|designer-craft-gate/i, `${label} missing craft violation finding`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Non-edit call_mcp_tool calls fast-exit cleanly across harness and designer hooks', async () => {
  const nonEditTools = ['mcp_agy_batch_search', 'ctx_execute', 'run_checks', 'read_slices'];
  assert.equal(nonEditTools.length, 4);
  const [, , postEditOut] = await cliFixtures.batchPromise;
  assert.deepEqual(postEditOut, { decision: 'allow' }, `post-edit ${nonEditTools[0]} (cli)`);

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
    assert.equal(isNonMatchingEditTool(payload), true, `expected non-edit classification for ${toolName}`);
    assert.deepEqual(runSensorCheckFileFast(repoRoot, payload, { phase: 'pre-edit' }), { decision: 'allow' }, `pre-edit ${toolName}`);
    assert.deepEqual(runSensorCheckFileFast(repoRoot, payload, { phase: 'post-edit' }), { decision: 'allow' }, `post-edit ${toolName}`);
    assert.equal(resolveUiEditTargets(payload, repoRoot).skip, true, `craft-gate-edit ${toolName}`);
  }
});
});
