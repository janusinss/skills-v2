import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  repoRoot,
  beginReadOnlyPass,
  endReadOnlyPass,
  prewarmFilesInAsync,
  prewarmLstatAsync,
  readJsonCached,
  getValidateCache,
  statCached,
  cacheKeyFor,
  markHashCacheDirty,
  flushHashCache,
  isCacheDisabled,
} from './hash-cache.mjs';
import {
  bundleRoot as codexBundleRoot,
  sourceRoot,
  snapshotSource,
  parseSkill,
} from './codex/lib.mjs';
import { validateBundle as validateCodexBundle } from './codex/validate.mjs';
import { bundleRoot as claudeBundleRoot } from './claude/lib.mjs';
import { validateClaudeBundle } from './claude/validate.mjs';
import { checkProvenance } from './provenance.mjs';
import { runScanSkills } from './scan-skills.mjs';
import { runLintSkills } from './lint-skills.mjs';
import { runOrphanSkillCheck } from './check-orphans.mjs';

function checkReadmeSync() {
  const readmePath = path.join(repoRoot, 'README.MD');
  const manifest = readJsonCached(path.join(repoRoot, '.claude/manifest.json')).summary;
  const profiles = readJsonCached(path.join(repoRoot, '.codex/profiles.json'));
  const modes = readJsonCached(path.join(repoRoot, 'tools/modes.json'));
  const agyExtra = modes?.editionExtraSkills?.agy || {};
  const agyOnlySkills = new Set([
    ...(Array.isArray(agyExtra.shared) ? agyExtra.shared : []),
    ...(Array.isArray(agyExtra.harnessOnly) ? agyExtra.harnessOnly : []),
    ...(Array.isArray(agyExtra.designerOnly) ? agyExtra.designerOnly : []),
  ]);
  const allSkills = fs.readdirSync(path.join(sourceRoot, 'skills'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(path.join(sourceRoot, 'skills', entry.name, 'SKILL.md')))
    .map(entry => entry.name);
  const crossEditionSkills = allSkills.filter(name => !agyOnlySkills.has(name));
  const agyOnlyCount = allSkills.length - crossEditionSkills.length;
  const agyExtraRules = modes?.editionExtraRules?.agy || {};
  const agyOnlyRules = new Set([
    ...(Array.isArray(agyExtraRules.shared) ? agyExtraRules.shared : []),
    ...(Array.isArray(agyExtraRules.harnessOnly) ? agyExtraRules.harnessOnly : []),
    ...(Array.isArray(agyExtraRules.designerOnly) ? agyExtraRules.designerOnly : []),
  ]);
  const allRules = fs.readdirSync(path.join(sourceRoot, 'rules'), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name);
  const crossEditionRules = allRules.filter(name => !agyOnlyRules.has(name));
  const agyOnlyRuleCount = allRules.length - crossEditionRules.length;

  const preview = names => names.slice(0, 5).map(name => `\`${name}\``).join(', ') + (names.length > 5 ? `, +${names.length - 5} more` : '');
  const profileRows = [
    ['all', crossEditionSkills, 'Every skill, rule and subagent.'],
    ['minimal', profiles.minimal],
    ['frontend', profiles.frontend],
    ['backend', profiles.backend],
    ['security', profiles.security],
    ['fullstack', [...new Set([...profiles.frontend, ...profiles.backend])]],
  ].map(([name, skills, note]) => `| **\`${name}\`** | ${skills.length} | ${note || preview(skills)} |`);

  const valCache = getValidateCache(1);
  const agents = fs.readdirSync(path.join(sourceRoot, 'agents'))
    .filter(file => file.endsWith('.md'))
    .sort()
    .map(file => {
      const fullPath = path.join(sourceRoot, 'agents', file);
      const st = valCache ? statCached(fullPath) : null;
      const key = valCache ? cacheKeyFor(fullPath) : null;
      const cached = valCache ? valCache.readmeAgent[key] : null;
      if (cached && cached.m === st.mtimeMs && cached.s === st.size) {
        return cached.row;
      }
      const { frontmatter } = parseSkill(fs.readFileSync(fullPath, 'utf8'), file);
      const description = String(frontmatter.description || '').replace(/\s+/g, ' ').trim();
      const first = description.split(/(?<=\.)\s/)[0].replace(/\|/g, '\\|');
      const row = `| **\`${frontmatter.name || path.basename(file, '.md')}\`** | ${first} |`;
      if (valCache) {
        valCache.readmeAgent[key] = { m: st.mtimeMs, s: st.size, row };
        markHashCacheDirty();
      }
      return row;
    });

  const skillCountSummary = agyOnlyCount > 0
    ? `**${allSkills.length} top-level AI agent skills** (${manifest.topLevelSkills} cross-edition + ${agyOnlyCount} AGY-only)`
    : `**${manifest.topLevelSkills} top-level AI agent skills**`;
  const ruleCountSummary = agyOnlyRuleCount > 0
    ? `${allRules.length} architectural rules (${manifest.rules} cross-edition + ${agyOnlyRuleCount} AGY-only)`
    : `${manifest.rules} architectural rules`;
  const blocks = {
    counts: `A curated collection of ${skillCountSummary}, ${manifest.discoverableAgents} specialized subagents, ${ruleCountSummary} and ${manifest.customCommands} Claude Code slash commands, with multi-profile installers across three editions: **AGY / Gemini**, **GPT / Codex** and **Anthropic / Claude Code**.`,
    profiles: ['| Profile | Skills | Contents |', '| :--- | :---: | :--- |', ...profileRows].join('\n'),
    agents: ['| Subagent | Role |', '| :--- | :--- |', ...agents].join('\n'),
  };

  const text = fs.readFileSync(readmePath, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let next = text;
  const errors = [];
  for (const [name, body] of Object.entries(blocks)) {
    const pattern = new RegExp(`(<!-- generated:${name} -->)[\\s\\S]*?(<!-- /generated:${name} -->)`);
    if (!pattern.test(next)) {
      errors.push(`README.MD is missing the generated:${name} markers`);
      continue;
    }
    next = next.replace(pattern, (_, open, close) => `${open}${eol}${body.replace(/\n/g, eol)}${eol}${close}`);
  }
  if (!errors.length && next !== text) {
    errors.push('README.MD is out of date. Run: node tools/readme-sync.mjs --write');
  }
  return { ok: errors.length === 0, agents: agents.length, profiles: profileRows.length, errors };
}

export function runRegressionTests({ testsDir = path.join(repoRoot, 'tools', 'tests') } = {}) {
  const start = performance.now();
  const finish = ({ ok, files = 0, tests = 0, passed = 0, failed = 0, errors = [] }) => ({
    ok,
    ms: Math.round((performance.now() - start) * 10) / 10,
    files,
    tests,
    passed,
    failed,
    errors,
  });

  if (!fs.existsSync(testsDir)) {
    return finish({ ok: false, errors: [`regression tests directory not found: ${testsDir}`] });
  }

  let entries;
  try {
    entries = fs.readdirSync(testsDir, { withFileTypes: true });
  } catch (error) {
    return finish({ ok: false, errors: [`failed to read regression tests directory ${testsDir}: ${error.message}`] });
  }

  const testFiles = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map(entry => entry.name)
    .sort()
    .map(name => path.join(testsDir, name));

  if (testFiles.length === 0) {
    return finish({ ok: false, errors: [`no *.test.mjs files found in ${testsDir}`] });
  }

  const res = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...testFiles], {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 10 * 1024 * 1024,
  });

  const stdout = typeof res.stdout === 'string' ? res.stdout : '';
  const stderr = typeof res.stderr === 'string' ? res.stderr : '';
  const lines = stdout.split(/\r?\n/);

  const summary = { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0 };
  for (const line of lines) {
    const match = line.match(/^# (tests|pass|fail|cancelled|skipped) (\d+)$/);
    if (match) {
      summary[match[1]] = Number.parseInt(match[2], 10);
    }
  }

  const errors = [];
  if (res.error) {
    errors.push(`spawn error: ${res.error.message}`);
  }
  if (res.signal) {
    errors.push(`process terminated by signal: ${res.signal}`);
  }
  if (res.status !== 0) {
    errors.push(`node --test exited with status ${res.status}`);
  }

  for (const line of lines) {
    if (/^\s*not ok\b/.test(line)) {
      errors.push(line.trim());
    }
  }

  if (summary.tests === 0) {
    errors.push('TAP summary reported 0 tests');
  }
  if (summary.fail > 0) {
    errors.push(`TAP summary reported ${summary.fail} failed test(s)`);
  }
  if (summary.cancelled > 0) {
    errors.push(`TAP summary reported ${summary.cancelled} cancelled test(s)`);
  }
  if (summary.pass !== summary.tests) {
    errors.push(`TAP summary pass mismatch: passed=${summary.pass}, tests=${summary.tests}, skipped=${summary.skipped}`);
  }

  if (errors.length > 0 && stderr.trim()) {
    errors.push(`stderr: ${stderr.trim().slice(0, 1000)}`);
  }

  return finish({
    ok: errors.length === 0,
    files: testFiles.length,
    tests: summary.tests,
    passed: summary.pass,
    failed: summary.fail,
    errors,
  });
}

function timed(fn) {
  const start = performance.now();
  const value = fn();
  const ms = Math.round((performance.now() - start) * 10) / 10;
  return { value, ms };
}

function collectManifestPaths(bundleRoot) {
  const manifestPath = path.join(bundleRoot, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return [];
  try {
    const manifest = readJsonCached(manifestPath);
    if (!manifest || typeof manifest.files !== 'object' || !manifest.files) return [];
    const resolvedRoot = path.resolve(bundleRoot);
    const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
    const isWin = process.platform === 'win32';
    return Object.keys(manifest.files).map(rel =>
      (!rel.includes('..') && !rel.includes('\\') && !rel.startsWith('/'))
        ? (isWin ? rootPrefix + rel.replaceAll('/', '\\') : rootPrefix + rel)
        : path.resolve(resolvedRoot, rel)
    );
  } catch {
    return [];
  }
}

export async function runAllChecks({ checkSource = true } = {}) {
  const totalStart = performance.now();
  beginReadOnlyPass();
  try {
    // Overlap async directory walks with concurrent batch-lstat of bundle manifests
    // in libuv's threadpool so downstream sync checks hit RAM instead of serial syscalls.
    const prewarmStart = performance.now();
    const bundlePaths = [
      ...collectManifestPaths(codexBundleRoot),
      ...collectManifestPaths(claudeBundleRoot),
      ...['AGENTS.md', 'skills-lock.json', '.gitignore', 'tools/modes.json'].map(n => path.join(repoRoot, n)),
    ];
    const [[sourceFiles]] = await Promise.all([
      prewarmFilesInAsync([
        sourceRoot,
        path.join(codexBundleRoot, 'skills'),
        path.join(claudeBundleRoot, 'skills'),
      ]),
      prewarmLstatAsync(bundlePaths, 64),
    ]);
    await prewarmLstatAsync(sourceFiles, 64);
    const allStatTargetsCount = bundlePaths.length + sourceFiles.length;
    const prewarmMs = Math.round((performance.now() - prewarmStart) * 10) / 10;

    // Compute the source snapshot ONCE and share it across codex/validate,
    // claude/validate, and provenance checks in this single Node process.
    const snap = timed(() => snapshotSource());
    const sourceSnapshot = snap.value;

    const codex = timed(() => validateCodexBundle(codexBundleRoot, { checkSource }));
    const claude = timed(() => validateClaudeBundle(claudeBundleRoot, { checkSource }));
    const prov = timed(() => checkProvenance({ sourceFilesMap: sourceSnapshot.files }));
    const scan = timed(() => runScanSkills());
    const lint = timed(() => runLintSkills());
    const readme = timed(() => checkReadmeSync());
    const orphan = timed(() => runOrphanSkillCheck());
    const regression = runRegressionTests();

    const checks = {
      ioPrewarm: { ok: true, ms: prewarmMs, statFiles: allStatTargetsCount },
      sourceSnapshot: { ok: true, ms: snap.ms, files: Object.keys(sourceSnapshot.files).length },
      codexValidate: {
        ok: codex.value.errors.length === 0,
        ms: codex.ms,
        skills: codex.value.skills,
        errors: codex.value.errors.length,
        warnings: codex.value.warnings.length,
      },
      claudeValidate: {
        ok: claude.value.errors.length === 0,
        ms: claude.ms,
        skills: claude.value.skills,
        agents: claude.value.agents,
        errors: claude.value.errors.length,
        warnings: claude.value.warnings.length,
      },
      provenance: {
        ok: prov.value.errors.length === 0,
        ms: prov.ms,
        skills: prov.value.skills,
        errors: prov.value.errors.length,
      },
      scanSkills: {
        ok: scan.value.findings.length === 0,
        ms: scan.ms,
        findings: scan.value.findings.length,
      },
      lintSkills: {
        ok: lint.value.errors.length === 0,
        ms: lint.ms,
        skills: lint.value.skills,
        errors: lint.value.errors.length,
      },
      readmeSync: {
        ok: readme.value.ok,
        ms: readme.ms,
        errors: readme.value.errors.length,
      },
      orphanSkills: {
        ok: orphan.value.ok,
        ms: orphan.ms,
        skills: orphan.value.skills,
        linked: orphan.value.linked,
        orphans: orphan.value.orphans.length,
        errors: orphan.value.errors.length,
      },
      regressionTests: {
        ok: regression.ok,
        ms: regression.ms,
        files: regression.files,
        tests: regression.tests,
        passed: regression.passed,
        failed: regression.failed,
        errors: regression.errors.length,
      },
    };

    const allErrors = [
      ...codex.value.errors.map(e => `[codex-validate] ${e}`),
      ...claude.value.errors.map(e => `[claude-validate] ${e}`),
      ...prov.value.errors.map(e => `[provenance] ${e}`),
      ...scan.value.findings.map(e => `[scan-skills] ${e}`),
      ...lint.value.errors.map(e => `[lint-skills] ${e}`),
      ...readme.value.errors.map(e => `[readme-sync] ${e}`),
      ...orphan.value.errors.map(e => `[orphan-check] ${e}`),
      ...regression.errors.map(e => `[regression-tests] ${e}`),
    ];

    const totalMs = Math.round((performance.now() - totalStart) * 10) / 10;
    return {
      ok: allErrors.length === 0,
      cached: !isCacheDisabled(),
      totalMs,
      checks,
      errors: allErrors,
    };
  } finally {
    endReadOnlyPass();
    flushHashCache();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node tools/check-all.mjs [--no-cache] [--skip-source]');
    process.exit(0);
  }
  const checkSource = !args.includes('--skip-source');
  try {
    const result = await runAllChecks({ checkSource });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}
