import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exportBundleAsync, applyClaudeSettingsHooks, normalizeMode, parseArgs as parseExportArgs, resolveTarget } from './export.mjs';
import { bundleRoot, assertNoSymlinkAncestors, within, payloadHash, json, isRecord } from './lib.mjs';
import { planGitignore, applyGitignore } from './gitignore.mjs';
import { setupAgentBrowser } from '../codex/install.mjs';
import { installPhotoLibrary, planPhotoLibrary } from '../photo-library.mjs';
import { setupFirecrawlLocal } from '../lib/firecrawl-install.mjs';
import { runConcurrent } from '../lib/fs-batch.mjs';

const installRule = '.claude/rules/install.md';
const playwrightRunner = '.claude/skills/playwright-skill/run.js';
const agentBrowserSkill = '.claude/skills/agent-browser/SKILL.md';
const harnessRunner = '.claude/skills/continuous-agent-loop/scripts/harness.mjs';
const verificationMarker = 'PLAYWRIGHT_VERIFIED_OK';
const verificationScript = `const browser = await helpers.launchBrowser('chromium', { headless: true }); try { const page = await browser.newPage(); await page.setContent('<title>Claude Code setup</title>'); if (await page.title() !== 'Claude Code setup') throw new Error('Browser verification failed'); console.log('${verificationMarker}'); } finally { await browser.close(); }`;

async function readInstallation(target) {
  const manifestPath = path.join(target, '.claude/claude-install.json');
  assertNoSymlinkAncestors(manifestPath);
  const manifest = JSON.parse((await fsp.readFile(manifestPath, 'utf8')).replace(/^\uFEFF/, ''));
  if (
    manifest.source !== 'skills-v2 Claude Code edition' ||
    manifest.formatVersion !== 1 ||
    manifest.hashing !== 'sha256-lf-text' ||
    !isRecord(manifest.files) ||
    !manifest.files['CLAUDE.md']
  ) {
    throw new Error('Not a supported Claude Code installation');
  }
  if (manifest.setup?.status !== 'complete' && !manifest.files[installRule]) {
    throw new Error('Missing installation rule in the installation record');
  }
  const checkedParents = new Set();
  const entries = [];
  for (const [relative, hash] of Object.entries(manifest.files)) {
    const absolute = path.resolve(target, relative);
    if (path.isAbsolute(relative) || !within(target, absolute) || !/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error(`Invalid installation record: ${relative}`);
    }
    const parent = path.dirname(absolute);
    if (!checkedParents.has(parent)) {
      assertNoSymlinkAncestors(parent);
      checkedParents.add(parent);
    }
    entries.push({ relative, hash, absolute });
  }
  await runConcurrent(entries, 32, async ({ relative, hash, absolute }) => {
    let st = null;
    try {
      st = await fsp.lstat(absolute);
      if (st.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${absolute}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (!st || !st.isFile() || payloadHash(await fsp.readFile(absolute)) !== hash) {
      throw new Error(`Installed file changed or missing: ${relative}. Preserve it before retrying setup.`);
    }
  });
  return { manifestPath, manifest };
}

function runStep(execute, command, args, options, label) {
  const result = execute(command, args, { windowsHide: true, ...options });
  if (result.error || result.status !== 0) {
    throw new Error(`${label} failed: ${result.error?.message || result.stderr?.trim() || result.signal || `exit ${result.status}`}`);
  }
  return result;
}

function verifyRunner(execute, target, runnerPath) {
  return execute(process.execPath, [path.join(target, runnerPath), '-e', verificationScript], {
    cwd: target,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function installGitPreCommitHook(execute, target, manifest) {
  if (manifest.hooksIncluded === false) return 'disabled';
  const mode = normalizeMode(manifest.mode || 'harness');
  if (mode === 'designer') return 'skipped (designer mode)';
  const gitDir = path.join(target, '.git');
  if (!fs.existsSync(gitDir)) return 'skipped (no .git directory)';
  const harnessPath = path.join(target, harnessRunner);
  if (!fs.existsSync(harnessPath)) return 'skipped (continuous-agent-loop not in profile)';
  const preCommitPath = path.join(gitDir, 'hooks', 'pre-commit');
  assertNoSymlinkAncestors(preCommitPath);
  if (fs.existsSync(preCommitPath)) {
    const existing = fs.readFileSync(preCommitPath, 'utf8');
    if (existing.includes('pre-commit-check')) return 'active';
    if (!existing.includes('# Installed by Self-Improving Agent Harness')) {
      const normalized = existing.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
      const shebangMatch = normalized.match(/^#![^\n]*\n/);
      const shebang = shebangMatch ? shebangMatch[0] : '#!/bin/sh\n';
      const body = (shebangMatch ? normalized.slice(shebang.length) : normalized).trimEnd();
      const prefix = body ? `${shebang}(\n${body}\n) || exit $?\n\n` : `${shebang}\n`;
      const chained = `${prefix}# Installed by Self-Improving Agent Harness (harness.mjs install-git-hook)\nHARNESS_ROOT=\$(cd "\$(dirname "\$0")/../.." 2>/dev/null && pwd || pwd)\nnode "\$HARNESS_ROOT/${harnessRunner}" pre-commit-check\n`;
      fs.writeFileSync(preCommitPath, chained, { encoding: 'utf8', mode: 0o755 });
      return 'chained';
    }
  }
  runStep(
    execute,
    process.execPath,
    [harnessPath, 'install-git-hook', '--cwd', target],
    { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    'Harness git pre-commit hook setup'
  );
  return 'installed';
}

function finishSetup(target, manifestPath, manifest, playwright, gitHook, agentBrowser = 'not included in selected profile') {
  assertNoSymlinkAncestors(manifestPath);
  const onDisk = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
  if (json(onDisk) !== json(manifest)) throw new Error('Installation record changed during setup');
  const rulePath = path.join(target, installRule);
  if (!fs.existsSync(rulePath) || payloadHash(fs.readFileSync(rulePath)) !== manifest.files[installRule]) {
    throw new Error(`Installed file changed or missing: ${installRule}. Preserve it before retrying setup.`);
  }
  const ruleData = fs.readFileSync(rulePath);
  const mode = normalizeMode(manifest.mode || 'harness');
  const hooks = manifest.hooksIncluded === false ? 'disabled' : mode === 'designer' ? 'designer' : 'harness';
  const completed = {
    ...manifest,
    files: { ...manifest.files },
    setup: {
      status: 'complete',
      playwright,
      agentBrowser,
      mode,
      hooks,
      gitHook,
      removedFiles: [installRule]
    }
  };
  delete completed.files[installRule];
  const temporary = `${manifestPath}.setup.tmp`;
  assertNoSymlinkAncestors(temporary);
  fs.writeFileSync(temporary, json(completed), { flag: 'wx' });
  try {
    fs.unlinkSync(rulePath);
    try {
      fs.renameSync(temporary, manifestPath);
    } catch (error) {
      fs.writeFileSync(rulePath, ruleData, { flag: 'wx' });
      throw error;
    }
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
  return completed;
}

export async function installBundle(options, root = bundleRoot, execute = spawnSync) {
  const target = resolveTarget(options.target, root);
  let exported;
  if (!options.resume) {
    exported = await exportBundleAsync(options, root);
    if (options.dryRun) {
      return { ...exported, photos: planPhotoLibrary({ catalogPath: exported._photoCatalog, photos: options.photos }), setup: 'Playwright, Chromium, and agent-browser setup when the profile includes playwright-skill or agent-browser', removesAfterSuccess: [installRule], ...(options.withFirecrawl ? { firecrawl: setupFirecrawlLocal({ withFirecrawl: true, dryRun: true, execute }) } : {}) };
    }
  }

  const installation = (!options.resume && exported?._installState) ? exported._installState : await readInstallation(target);
  const manifestPath = installation.manifestPath;
  let manifest = installation.manifest;
  if (
    options.resume &&
    ((options.profile && options.profile !== manifest.profile) ||
      (options.includeHooks !== undefined && options.includeHooks !== Boolean(manifest.hooksIncluded)) ||
      (options.mode && normalizeMode(options.mode) !== normalizeMode(manifest.mode || 'harness')))
  ) {
    throw new Error('--resume uses the installed profile, mode, and hook selection');
  }
  const installedMode = normalizeMode(manifest.mode || 'harness');
  const installedHookSet = manifest.hookSet || (manifest.hooksIncluded === false ? 'none' : installedMode === 'designer' ? 'designer' : 'harness');

  let gitignore = exported?.gitignore;
  if (!gitignore) {
    const ignorePlan = planGitignore(target, root);
    gitignore = options.dryRun ? { ...ignorePlan.record, action: ignorePlan.action } : applyGitignore(ignorePlan);
  }

  const ignoreRecord = { path: gitignore.path, entries: gitignore.entries };
  if (!options.dryRun && json(manifest.gitignore) !== json(ignoreRecord)) {
    if (json(JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''))) !== json(manifest)) {
      throw new Error('Installation record changed during .gitignore setup');
    }
    const updated = { ...manifest, gitignore: ignoreRecord };
    const temporary = `${manifestPath}.gitignore.tmp`;
    assertNoSymlinkAncestors(temporary);
    fs.writeFileSync(temporary, json(updated), { flag: 'wx' });
    try {
      fs.renameSync(temporary, manifestPath);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
    manifest = updated;
  }

  const photoSetup = await installPhotoLibrary({ target: target, dataDir: '.claude', manifestPath, manifest, photos: options.photos, resume: Boolean(options.resume), dryRun: Boolean(options.dryRun) });
  manifest = photoSetup.manifest;
  const photos = photoSetup.photos;

  const settingsCount = manifest.hooksIncluded !== false ? 1 : 0;
  if (options.dryRun || manifest.setup?.status === 'complete') {
    return {
      target,
      profile: manifest.profile,
      mode: installedMode,
      hookSet: installedHookSet,
      topLevelSkills: manifest.topLevelSkills,
      files: Object.keys(manifest.files).length + 2 + settingsCount,
      gitignore,
      photos,
      dryRun: Boolean(options.dryRun),
      setup: manifest.setup?.status || 'pending',
      ...(options.withFirecrawl ? { firecrawl: setupFirecrawlLocal({ withFirecrawl: true, dryRun: Boolean(options.dryRun), execute }) } : {})
    };
  }

  let playwright = 'not included in selected profile';
  let agentBrowser = 'not included in selected profile';
  try {
    if (manifest.files[playwrightRunner]) {
      const skillDirectory = path.dirname(path.join(target, playwrightRunner));
      const hasLocalModules = fs.existsSync(path.join(skillDirectory, 'node_modules/playwright'));
      if (!hasLocalModules) {
        console.error('Installing local Playwright dependencies from the included lockfile...');
        if (process.platform === 'win32') {
          runStep(execute, process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm ci --no-audit --no-fund --prefer-offline'], { cwd: skillDirectory, stdio: ['ignore', process.stderr, process.stderr] }, 'Playwright dependency setup');
        } else {
          runStep(execute, 'npm', ['ci', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: skillDirectory, stdio: ['ignore', process.stderr, process.stderr] }, 'Playwright dependency setup');
        }
      } else {
        console.error('Local Playwright dependencies already present. Skipping npm ci.');
      }
      console.error('Checking for working browser installation on system...');
      const precheck = verifyRunner(execute, target, playwrightRunner);
      if (precheck.stdout?.split(/\r?\n/).includes(verificationMarker)) {
        console.error('Working browser detected on computer. Skipping Chromium download.');
        playwright = 'verified';
      } else {
        if (process.env.DEBUG && precheck.stderr) console.error(`Precheck diagnostic: ${precheck.stderr.trim()}`);
        console.error('No working browser detected. Attempting Chromium download...');
        let downloadError = null;
        try {
          runStep(execute, process.execPath, [path.join(skillDirectory, 'node_modules/playwright/cli.js'), 'install', 'chromium'], { cwd: skillDirectory, stdio: ['ignore', process.stderr, process.stderr] }, 'Chromium setup');
        } catch (err) {
          downloadError = err;
          console.error(`Chromium download warning: ${err.message}`);
        }
        console.error('Verifying the installed Playwright runner...');
        const result = verifyRunner(execute, target, playwrightRunner);
        if (!result.stdout?.split(/\r?\n/).includes(verificationMarker)) {
          if (downloadError) throw downloadError;
          throw new Error(`Playwright verification did not return its success marker: ${result.stderr?.trim() || result.stdout?.trim() || 'unknown failure'}`);
        }
        playwright = 'verified';
      }
    }
    if (manifest.files[playwrightRunner] || manifest.files[agentBrowserSkill]) {
      agentBrowser = setupAgentBrowser(execute, target);
    }
    if (options.resume && manifest.hooksIncluded !== false) {
      applyClaudeSettingsHooks(target, root, { mode: installedMode });
    }
    const gitHook = installGitPreCommitHook(execute, target, manifest);
    const completed = finishSetup(target, manifestPath, manifest, playwright, gitHook, agentBrowser);
    const firecrawl = options.withFirecrawl ? setupFirecrawlLocal({ withFirecrawl: true, dryRun: false, execute }) : undefined;
    return {
      target,
      profile: completed.profile,
      mode: completed.mode || installedMode,
      hookSet: completed.hookSet || installedHookSet,
      topLevelSkills: completed.topLevelSkills,
      files: Object.keys(completed.files).length + 2 + settingsCount,
      gitignore,
      photos,
      dryRun: false,
      setup: completed.setup,
      ...(firecrawl ? { firecrawl } : {})
    };
  } catch (error) {
    throw new Error(`${error.message}\nSetup is incomplete; the installed ${installRule} is retained. Retry from the source checkout with node tools/claude/install.mjs --target ${JSON.stringify(target)} --resume.`, { cause: error });
  }
}

export function parseArgs(args) {
  const withFirecrawl = args.includes('--with-firecrawl');
  const parsed = {
    ...parseExportArgs(args.filter(value => value !== '--resume' && value !== '--with-firecrawl')),
    resume: args.includes('--resume')
  };
  if (withFirecrawl) parsed.withFirecrawl = true;
  return parsed;
}

async function resolveInteractiveCliOptions(options) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return options;
  const needMode = !options.mode && !options.resume;
  const needTarget = !options.target;
  if (!needMode && !needTarget) return options;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const resolved = { ...options };
    if (needMode) {
      console.error('\nSelect hook mode:');
      console.error('  1) HARNESS MODE (default) - Pure engineering harness (Harness hooks, .git/hooks/pre-commit receipt gate, 10 lean agents, 13 commands, Harness CLAUDE.md)');
      console.error('  2) DESIGNER MODE          - Pure creative UI/UX design (Impeccable, design-taste-frontend, avoid-ai-writing + SubagentStop, 6 lean agents, 10 commands, Designer CLAUDE.md)');
      for (;;) {
        const answer = (await rl.question('Enter choice [1-2 or harness/designer, default: harness]: ')).trim().toLowerCase();
        if (!answer || answer === '1' || answer === 'harness') { resolved.mode = 'harness'; break; }
        if (answer === '2' || answer === 'designer' || answer === 'normal') { resolved.mode = 'designer'; break; }
        console.error('Invalid selection. Choose 1 (harness) or 2 (designer).');
      }
    }
    if (needTarget) {
      for (;;) {
        const answer = (await rl.question('Enter target project directory (absolute path): ')).trim();
        if (answer) { resolved.target = path.resolve(answer); break; }
        console.error('Target directory cannot be empty.');
      }
    }
    return resolved;
  } finally {
    rl.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const cliOptions = await resolveInteractiveCliOptions(parseArgs(process.argv.slice(2)));
    console.log(json(await installBundle(cliOptions)));
  } catch (error) {
    console.error(error.stack || error.message);
    if (error.cause) console.error('Caused by:', error.cause.stack || error.cause.message || error.cause);
    process.exitCode = 1;
  }
}
