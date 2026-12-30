import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyClaudeSettingsHooks } from '../claude/export.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const bundleRoot = path.join(repoRoot, '.claude');
const HOOK_FILES = { harness: 'hooks.example.json', designer: 'hooks.impeccable.example.json' };
const PROJECT_PREFIX = 'node "${CLAUDE_PROJECT_DIR}/.claude/scripts/';

const readHooks = file => JSON.parse(fs.readFileSync(file, 'utf8')).hooks;
const commandsOf = hooks => Object.values(hooks).flat().flatMap(group => group.hooks.map(hook => hook.command));

test('Claude hook commands are anchored to CLAUDE_PROJECT_DIR and run from a subfolder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hook-paths-'));
  try {
    const project = path.join(tmp, 'my project');
    const sub = path.join(project, 'packages', 'app');
    fs.mkdirSync(sub, { recursive: true });
    fs.cpSync(path.join(bundleRoot, 'scripts'), path.join(project, '.claude', 'scripts'), { recursive: true });
    for (const file of Object.values(HOOK_FILES)) {
      const commands = commandsOf(readHooks(path.join(bundleRoot, file)));
      assert.ok(commands.length > 0, `${file} has no commands`);
      for (const command of new Set(commands)) {
        assert.ok(command.startsWith(PROJECT_PREFIX), `${file}: cwd-relative hook command: ${command}`);
        const res = spawnSync(command.replace('${CLAUDE_PROJECT_DIR}', project.split(path.sep).join('/')), {
          cwd: sub, shell: true, input: JSON.stringify({ cwd: sub }), encoding: 'utf8',
        });
        assert.equal(res.status, 0, `${command} failed from a subfolder: ${res.stderr}`);
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Re-merging hooks upgrades legacy relative commands without duplicates and keeps user hooks', () => {
  for (const [mode, file] of Object.entries(HOOK_FILES)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hook-merge-'));
    try {
      const expected = readHooks(path.join(bundleRoot, file));
      const legacy = JSON.parse(JSON.stringify(expected), (key, value) => (key === 'command'
        ? value.replace(/^node "\$\{CLAUDE_PROJECT_DIR\}\/([^"]+)"/, 'node $1')
        : value));
      assert.ok(commandsOf(legacy).every(command => command.startsWith('node .claude/scripts/')));
      const userHook = { hooks: [{ type: 'command', command: 'node .claude/scripts/my-own.cjs' }] };
      legacy.Stop.push(userHook);
      const settingsPath = path.join(tmp, '.claude', 'settings.json');
      fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
      fs.writeFileSync(settingsPath, JSON.stringify({ hooks: legacy }));
      applyClaudeSettingsHooks(tmp, bundleRoot, mode);
      assert.deepEqual(readHooks(settingsPath), { ...expected, Stop: [...expected.Stop, userHook] });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test('Claude edition does not depend on the deprecated advisor', () => {
  const files = ['CLAUDE.md', '.claude/CLAUDE.md', '.claude/CLAUDE.designer.md', '.claude/swarm.designer.md', '.claude/rules/swarm.md', '.claude/commands/swarm.md', 'INSTALL.md', 'README.MD'];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.doesNotMatch(text, /advisorModel|Opus advisor|Advisor-First|advisor fails/i, rel);
  }
});
