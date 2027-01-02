import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { installPhotoLibrary, normalizePhotos, photoFiles } from '../photo-library.mjs';
import { beginReadOnlyPass, endReadOnlyPass, hasWarmedReadOnlyPass, hasVerifiedBundlesForPreview, prewarmFilesInAsync, prewarmLstatAsync, waitForPassBundlesReady } from '../hash-cache.mjs';
import { parseArgs as parseUnifiedArgs, runInstaller } from '../../install.mjs';
import { installBundle as installClaudeBundle, parseArgs as parseClaudeArgs } from '../claude/install.mjs';
import { installBundle as installCodexBundle, parseArgs as parseCodexArgs } from '../codex/install.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const skillsRoot = path.join(repoRoot, '.agents', 'skills');
const modes = JSON.parse(fs.readFileSync(path.join(repoRoot, 'tools', 'modes.json'), 'utf8'));
const designerSkills = modes.skills.designerOnly;
const PHOTOS = 'skills/design-taste-frontend/assets/photos';
const catalog = path.join(repoRoot, '.agents', PHOTOS, 'photos.json');

function markdownIn(directory) {
  return fs.readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => path.join(entry.parentPath ?? entry.path, entry.name));
}

function photoFixture(t, { mode = 'designer', skip = [] } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-library-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const target = path.join(base, 'target');
  const sourceRoot = path.join(base, 'source');
  const photos = [
    { id: 'a', files: [{ file: 'img/a-1200.webp', w: 1200 }, { file: 'img/a-1800.webp', w: 1800 }] },
    { id: 'b', files: [{ file: 'img/b-1200.webp', w: 1200 }] },
    { id: 'c', url: 'https://example.com/c.jpg' },
  ];
  fs.mkdirSync(path.join(target, '.claude', PHOTOS), { recursive: true });
  fs.mkdirSync(path.join(sourceRoot, PHOTOS, 'img'), { recursive: true });
  fs.writeFileSync(path.join(target, '.claude', PHOTOS, 'photos.json'), JSON.stringify({ photos }));
  for (const name of ['a-1200.webp', 'a-1800.webp', 'b-1200.webp']) {
    if (!skip.includes(name)) fs.writeFileSync(path.join(sourceRoot, PHOTOS, 'img', name), name);
  }
  const manifest = { mode, files: { [`.claude/${PHOTOS}/photos.json`]: 'hash' } };
  const manifestPath = path.join(target, '.claude', 'claude-install.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const run = (current, options = {}) => installPhotoLibrary({ target, dataDir: '.claude', manifestPath, manifest: current, sourceRoot, ...options });
  const installed = () => {
    const directory = path.join(target, '.claude', PHOTOS, 'img');
    return fs.existsSync(directory) ? fs.readdirSync(directory).sort() : [];
  };
  return { target, manifest, manifestPath, run, installed };
}

// A finished install small enough to resume without copying a bundle or running setup.
function finishedInstall(t, { dataDir, manifestName, policy, source, formatVersion }, mode = 'designer') {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-cli-'));
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));
  const files = {
    [policy]: 'policy\n',
    [`${dataDir}/${PHOTOS}/photos.json`]: JSON.stringify({ photos: JSON.parse(fs.readFileSync(catalog, 'utf8')).photos.filter(photo => photo.files?.length > 1).slice(0, 2) }),
  };
  for (const [relative, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(target, relative)), { recursive: true });
    fs.writeFileSync(path.join(target, relative), text);
  }
  const hashes = Object.fromEntries(Object.entries(files).map(([relative, text]) => [relative, createHash('sha256').update(text).digest('hex')]));
  fs.writeFileSync(path.join(target, dataDir, manifestName), JSON.stringify({ source, formatVersion, hashing: 'sha256-lf-text', profile: 'all', mode, hooksIncluded: true, topLevelSkills: 1, files: hashes, setup: { status: 'complete' } }, null, 2) + '\n');
  const images = path.join(target, dataDir, PHOTOS, 'img');
  return { target, images: () => fs.existsSync(images) ? fs.readdirSync(images).length : 0 };
}
const EDITIONS = {
  agy: { dataDir: '.agents', manifestName: 'agy-install.json', policy: 'AGENTS.md', source: 'skills-v2 AGY edition', formatVersion: 1 },
  claude: { dataDir: '.claude', manifestName: 'claude-install.json', policy: 'CLAUDE.md', source: 'skills-v2 Claude Code edition', formatVersion: 1 },
  codex: { dataDir: '.codex', manifestName: 'codex-install.json', policy: 'AGENTS.md', source: 'skills-v2 Codex edition', formatVersion: 2 },
};
const execFileAsync = promisify(execFile);

// Execute multiple CLI module invocations inside a single Node process (0 edits to target scripts).
async function runCliBatch(cases) {
  const runner = `
    import { pathToFileURL } from 'node:url';
    import { format } from 'node:util';
    const cases = JSON.parse(process.argv[1]);
    const EXIT_TAG = Symbol('cli-exit');
    const results = [];
    const origArgv = process.argv.slice();
    const origCwd = process.cwd();
    const origLog = console.log;
    const origErr = console.error;
    const origWarn = console.warn;
    const origExit = process.exit;
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const out = [];
      const err = [];
      let code = 0;
      process.argv = [process.execPath, c.script, ...c.args];
      if (c.cwd) process.chdir(c.cwd);
      process.exitCode = 0;
      console.log = (...a) => { out.push(format(...a)); };
      console.error = (...a) => { err.push(format(...a)); };
      console.warn = (...a) => { err.push(format(...a)); };
      process.exit = (exitCode = process.exitCode || 0) => {
        code = exitCode;
        const sentinel = new Error('cli-exit');
        sentinel[EXIT_TAG] = true;
        throw sentinel;
      };
      try {
        await import(pathToFileURL(c.script).href + '?batch=' + i);
        code = process.exitCode || 0;
      } catch (error) {
        if (!error || !error[EXIT_TAG]) {
          err.push(error?.message || String(error));
          code = 1;
        }
      } finally {
        console.log = origLog;
        console.error = origErr;
        console.warn = origWarn;
        process.exit = origExit;
        if (c.cwd) process.chdir(origCwd);
        process.argv = origArgv.slice();
        process.exitCode = 0;
      }
      results.push({ stdout: out.join('\\n') + (out.length ? '\\n' : ''), stderr: err.join('\\n') + (err.length ? '\\n' : ''), code });
    }
    process.stdout.write(JSON.stringify(results));
  `;
  const { stdout } = await execFileAsync(process.execPath, ['--input-type=module', '-e', runner, JSON.stringify(cases)], {
    cwd: repoRoot,
    env: { ...process.env, TASTE_SKILL_RECENT: 'off' },
    maxBuffer: 10 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

// Runs before the parallel describe block so its stderr warning never collides with console.error capture.
test('photo install defaults to full, and skips harness mode, dry runs, and none', async t => {
  const designer = photoFixture(t);
  assert.equal((await designer.run(designer.manifest, { dryRun: true })).photos.status, 'planned');
  assert.deepEqual(designer.installed(), []);
  assert.equal((await designer.run(designer.manifest, { photos: 'none' })).photos.status, 'skipped');
  assert.deepEqual(designer.installed(), []);

  const fresh = photoFixture(t);
  assert.equal((await fresh.run(fresh.manifest)).photos.tier, 'full');

  const harness = photoFixture(t, { mode: 'harness' });
  assert.equal((await harness.run(harness.manifest, { photos: 'full' })).photos.status, 'not included');
  assert.deepEqual(harness.installed(), []);
});

test('photo install reports missing source files without failing the install', async t => {
  const { manifest, run } = photoFixture(t, { skip: ['b-1200.webp'] });
  const { photos } = await run(manifest, { photos: 'full' });
  assert.equal(photos.status, 'incomplete');
  assert.equal(photos.files, 2);
});

let sharedBatchPromise = null;

// Prewarm bundle/source stat caches in parallel with Tests 1-14 (read-only repo dirs only).
let r9PreviewPrewarm = null;
let r9OpenedReadOnlyPass = false;
const ensureR9PreviewPrewarm = () => {
  if (r9PreviewPrewarm) return r9PreviewPrewarm;
  r9PreviewPrewarm = waitForPassBundlesReady().then(async () => {
    if (hasWarmedReadOnlyPass() || hasVerifiedBundlesForPreview()) return;
    r9OpenedReadOnlyPass = true;
    beginReadOnlyPass();
    const isWin = process.platform === 'win32';
    const [claudeRaw, codexRaw] = await Promise.all([
      fsp.readFile(path.join(repoRoot, '.claude', 'manifest.json'), 'utf8'),
      fsp.readFile(path.join(repoRoot, '.codex', 'manifest.json'), 'utf8'),
      prewarmFilesInAsync([
        path.join(repoRoot, '.agents'),
        path.join(repoRoot, '.claude'),
        path.join(repoRoot, '.codex'),
      ]),
    ]);
    const bundleStatPaths = [];
    for (const [dir, raw] of [['.claude', claudeRaw], ['.codex', codexRaw]]) {
      const bundleRoot = path.join(repoRoot, dir);
      const prefix = bundleRoot.endsWith(path.sep) ? bundleRoot : bundleRoot + path.sep;
      const manifest = JSON.parse(raw.replace(/^\uFEFF/, ''));
      for (const rel of Object.keys(manifest.files || {})) {
        bundleStatPaths.push(isWin ? prefix + (rel.includes('/') ? rel.replaceAll('/', '\\') : rel) : prefix + rel);
      }
    }
    await prewarmLstatAsync(bundleStatPaths, 64);
  });
  return r9PreviewPrewarm;
};

// Tests that do not collide on global console.error run concurrently for inner-loop speed.
describe('r9-designer-unhobble-parallel', { concurrency: true }, () => {
  // Kick off repo read-only prewarm and 2 concurrent CLI batches at t=0 (photos vs control/installers).
  ensureR9PreviewPrewarm();
  const photosScriptOf = root => path.join(repoRoot, root, 'skills', 'design-taste-frontend', 'scripts', 'photos.mjs');
  const exportClaudeScript = path.join(repoRoot, 'tools', 'claude', 'export.mjs');
  const exportCodexScript = path.join(repoRoot, 'tools', 'codex', 'export.mjs');
  const sharedBatchCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-batch-'));
  const makeSmokeFixture = (edition) => {
    const info = EDITIONS[edition];
    const target = fs.mkdtempSync(path.join(sharedBatchCwd, `${edition}-smoke-`));
    const files = {
      [info.policy]: 'policy\n',
      [`${info.dataDir}/${PHOTOS}/photos.json`]: JSON.stringify({ photos: JSON.parse(fs.readFileSync(catalog, 'utf8')).photos.filter(photo => photo.files?.length > 1).slice(0, 2) }),
    };
    for (const [relative, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(target, relative)), { recursive: true });
      fs.writeFileSync(path.join(target, relative), text);
    }
    const hashes = Object.fromEntries(Object.entries(files).map(([relative, text]) => [relative, createHash('sha256').update(text).digest('hex')]));
    fs.writeFileSync(path.join(target, info.dataDir, info.manifestName), JSON.stringify({ source: info.source, formatVersion: info.formatVersion, hashing: 'sha256-lf-text', profile: 'all', mode: 'designer', hooksIncluded: true, topLevelSkills: 1, files: hashes, setup: { status: 'complete' } }, null, 2) + '\n');
    const images = path.join(target, info.dataDir, PHOTOS, 'img');
    return { target, images: () => fs.existsSync(images) ? fs.readdirSync(images).length : 0 };
  };
  const installerSmokeFixtures = [
    { label: 'install.mjs --edition agy', smoke: ['install.mjs', '--edition', 'agy'], ...makeSmokeFixture('agy') },
    { label: 'tools/claude/install.mjs', smoke: ['tools/claude/install.mjs'], ...makeSmokeFixture('claude') },
    { label: 'tools/codex/install.mjs', smoke: ['tools/codex/install.mjs'], ...makeSmokeFixture('codex') },
  ];
  sharedBatchPromise = Promise.allSettled([
    runCliBatch([
      { script: photosScriptOf('.agents'), args: ['list', '--places'] },
      { script: photosScriptOf('.claude'), args: ['list', '--places'] },
      { script: photosScriptOf('.claude'), args: ['list'] },
      { script: photosScriptOf('.agents'), args: ['list'] },
      { script: photosScriptOf('.agents'), args: ['list', '--trade', 'bar'] },
      { script: photosScriptOf('.claude'), args: ['list', '--trade', 'hotel', '--json'] },
      { script: photosScriptOf('.agents'), args: ['pick', '--trade', 'cafe', '--draft-lead', '--seed', 's1', '--no-recent'], cwd: sharedBatchCwd },
      ...['cafe', 'hotel', 'interior', 'outdoors'].map(trade => ({ script: photosScriptOf('.agents'), args: ['list', '--trade', trade], cwd: sharedBatchCwd })),
    ]),
    runCliBatch([
      { script: exportClaudeScript, args: ['--target', path.join(sharedBatchCwd, 'export-claude'), '--photos', 'lite', '--dry-run'] },
      { script: exportCodexScript, args: ['--target', path.join(sharedBatchCwd, 'export-codex'), '--photos', 'lite', '--dry-run'] },
      { script: photosScriptOf('.claude'), args: ['pick', '--trade', 'cafe', '--draft-lead', '--pictures', '8', '--seed', 's1', '--no-recent'], cwd: sharedBatchCwd },
      ...installerSmokeFixtures.map(({ smoke, target: smokeTarget }) => ({
        script: path.join(repoRoot, smoke[0]),
        args: [...smoke.slice(1), '--target', smokeTarget, '--resume'],
      })),
    ]),
  ]).then(([photosSettled, controlSettled]) => {
    if (photosSettled.status === 'rejected') throw photosSettled.reason;
    if (controlSettled.status === 'rejected') throw controlSettled.reason;
    const results = [...photosSettled.value, ...controlSettled.value];
    const smokeImageCounts = installerSmokeFixtures.map(f => f.images());
    return { results, smokeImageCounts };
  }).finally(() => fs.rmSync(sharedBatchCwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 25 }));
test('photo tiers resolve to files that exist in the source checkout', async () => {
  assert.throws(() => normalizePhotos('huge'), /Choose full, lite, or none/);
  const full = photoFiles('full', catalog);
  const lite = photoFiles('lite', catalog);
  assert.equal(full.length, 537);
  assert.equal(lite.length, 246);
  const imgDir = path.join(repoRoot, '.agents', PHOTOS, 'img');
  const existing = new Set(await fsp.readdir(imgDir));
  assert.ok(full.every(name => existing.has(name)));
});

test('photo install copies a tier, records it apart from hashed files, and upgrades on resume', async t => {
  const { manifest, manifestPath, run, installed } = photoFixture(t);
  const lite = await run(manifest, { photos: 'lite' });
  assert.deepEqual(installed(), ['a-1200.webp', 'b-1200.webp']);
  assert.equal(lite.manifest.photoLibrary.status, 'complete');
  assert.deepEqual(lite.manifest.files, manifest.files);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, 'utf8')), lite.manifest);

  const repeat = await run(lite.manifest);
  assert.equal(repeat.photos.tier, 'lite');
  assert.equal(repeat.photos.copied, 0);

  const full = await run(repeat.manifest, { photos: 'full' });
  assert.equal(full.photos.copied, 1);
  assert.deepEqual(installed(), ['a-1200.webp', 'a-1800.webp', 'b-1200.webp']);
});

test('photo install is opt-in on --resume and finishes an interrupted copy', async t => {
  const older = photoFixture(t);
  const before = fs.readFileSync(older.manifestPath, 'utf8');
  assert.equal((await older.run(older.manifest, { resume: true })).photos.status, 'not requested');
  assert.deepEqual(older.installed(), []);
  assert.equal(fs.readFileSync(older.manifestPath, 'utf8'), before);
  assert.equal((await older.run(older.manifest, { resume: true, photos: 'lite' })).photos.copied, 2);

  const interrupted = photoFixture(t);
  const blocked = path.join(interrupted.target, '.claude', PHOTOS, 'img', 'b-1200.webp');
  fs.mkdirSync(blocked, { recursive: true });
  await assert.rejects(() => interrupted.run(interrupted.manifest), /Refusing a non-file photo destination/);
  assert.ok(fs.statSync(blocked).isDirectory());
  fs.rmdirSync(blocked);
  const recorded = JSON.parse(fs.readFileSync(interrupted.manifestPath, 'utf8'));
  assert.deepEqual(recorded.photoLibrary, { tier: 'full', status: 'pending' });
  const resumed = await interrupted.run(recorded, { resume: true });
  assert.equal(resumed.photos.status, 'complete');
  assert.equal(interrupted.installed().length, 3);
});

test('photo install refuses catalog names that leave the photo folder', async t => {
  const unsafeFiles = ['img/../x.webp', '../x.webp', 'img/sub/x.webp', 'C:\\x.webp', 'img/x.exe'];
  assert.equal(unsafeFiles.length, 5);
  for (const file of unsafeFiles) {
    const { target, manifest, run, installed } = photoFixture(t);
    fs.writeFileSync(path.join(target, '.claude', PHOTOS, 'photos.json'), JSON.stringify({ photos: [{ id: 'x', files: [{ file, w: 1200 }] }] }));
    await assert.rejects(() => run(manifest), /Unsafe photo file name/, file);
    assert.deepEqual(installed(), []);
  }
});

test('every installer passes --photos and --resume through to the photo library', async t => {
  const entries = [
    { edition: 'agy', label: 'install.mjs --edition agy', run: args => runInstaller(parseUnifiedArgs(['--edition', 'agy', ...args])), smoke: ['install.mjs', '--edition', 'agy'] },
    { edition: 'claude', label: 'install.mjs --edition claude', run: args => runInstaller(parseUnifiedArgs(['--edition', 'claude', ...args])) },
    { edition: 'claude', label: 'tools/claude/install.mjs', run: args => installClaudeBundle(parseClaudeArgs(args)), smoke: ['tools/claude/install.mjs'] },
    { edition: 'codex', label: 'install.mjs --edition codex', run: args => runInstaller(parseUnifiedArgs(['--edition', 'codex', ...args])) },
    { edition: 'codex', label: 'tools/codex/install.mjs', run: args => installCodexBundle(parseCodexArgs(args)), smoke: ['tools/codex/install.mjs'] },
  ];
  assert.equal(entries.length, 5);
  // 1 shared CLI batch executing all 3 edition entry points keeps CLI parsing + stdout JSON formatting proven end-to-end.
  const smokePromise = sharedBatchPromise.then(({ results, smokeImageCounts }) => {
    for (let i = 0; i < installerSmokeFixtures.length; i++) {
      const { label } = installerSmokeFixtures[i];
      const res = results[14 + i];
      assert.equal(res.code, 0, `${label} (cli smoke): ${res.stderr}`);
      assert.equal(JSON.parse(res.stdout).photos.status, 'not requested', `${label} (cli smoke)`);
      assert.equal(smokeImageCounts[i], 0, `${label} (cli smoke)`);
    }
  });
  // Run all flag/state transitions in-process across every entry point in parallel (isolated temp dirs).
  const transitionsPromise = Promise.all(entries.map(async ({ edition, label, run }) => {
    const { target, images } = finishedInstall(t, EDITIONS[edition]);
    const install = async (...extra) => (await run(['--target', target, '--resume', ...extra])).photos;
    assert.equal((await install()).status, 'not requested', label);
    assert.equal(images(), 0, label);
    assert.equal((await install('--photos', 'lite')).tier, 'lite', label);
    const lite = images();
    assert.ok(lite > 0, label);
    assert.equal((await install('--photos', 'full')).status, 'complete', label);
    assert.ok(images() > lite, label);
    await assert.rejects(() => install('--photos', 'huge'), /Choose full, lite, or none/, label);
  }));
  await Promise.all([smokePromise, transitionsPromise]);
});

test('photo lists count only what can be delivered and say what is missing', async () => {
  const { results: batch } = await sharedBatchPromise;
  const [agentsPlaces, claudePlaces, claudeAll, agentsAll, barText, hotelText] = batch.slice(0, 6).map(r => r.stdout);
  // Both Westfjords photographs that may be dealt are local files, so a bundle without them lists no such place.
  assert.match(agentsPlaces, /^\s*Westfjords\s+2$/m);
  assert.doesNotMatch(claudePlaces, /^\s*Westfjords\s+\d+$/m);
  assert.match(claudePlaces, /246 photographs are not installed here/);
  // Six catalogue entries have neither a URL nor files, so no heading counts them.
  assert.match(claudeAll, /^564 photographs, 246 of them not installed here/);
  assert.match(agentsAll, /^564 photographs\. /);
  const soft = barText.split('\n').filter(line => line.includes('soft: never dealt'));
  assert.ok(soft.length > 0);
  assert.ok(soft.every(line => !line.includes('lead (')));
  const hotel = JSON.parse(hotelText);
  assert.ok(hotel.some(photo => !photo.available));
  assert.ok(hotel.every(photo => photo.available === Boolean(photo.url)));
});

test('a photo hero is dealt only when a lead photograph can be delivered', async () => {
  const load = root => import(pathToFileURL(path.join(repoRoot, root, 'skills', 'design-taste-frontend', 'scripts', 'photos.mjs')).href);
  const [source, bundle] = [await load('.agents'), await load('.claude')];
  const { trades, photos } = JSON.parse(fs.readFileSync(catalog, 'utf8'));
  const tradeNames = Object.keys(trades);
  assert.ok(tradeNames.length > 0, 'no trades in catalog');
  let fewer = 0;
  for (const trade of tradeNames) {
    const withoutFiles = bundle.leadsFor(trade);
    assert.ok(withoutFiles <= photos.filter(photo => photo.url && photo.lead && photo.trades.includes(trade)).length, trade);
    if (withoutFiles < source.leadsFor(trade)) fewer++;
  }
  assert.ok(fewer > 0, 'no trade depends on installed files');
});

test('photos.mjs offers only photographs it can deliver', async () => {
  const result = (await sharedBatchPromise).results[13];
  assert.equal(result.code, 0, result.stderr);
  const photos = JSON.parse(fs.readFileSync(catalog, 'utf8')).photos;
  const words = new Set(result.stdout.match(/[A-Za-z0-9]+/g) ?? []);
  const offered = photos.filter(photo => words.has(photo.id));
  assert.ok(offered.length > 0, 'no photographs offered');
  assert.match(result.stdout + result.stderr, /not installed here/);
  assert.deepEqual(offered.filter(photo => photo.files && !photo.url).map(photo => photo.id), []);
});

test('photos.mjs reports nothing missing when every photograph is installed', async () => {
  const calls = [['pick', '--trade', 'cafe', '--draft-lead', '--seed', 's1', '--no-recent'], ...['cafe', 'hotel', 'interior', 'outdoors'].map(trade => ['list', '--trade', trade])];
  const results = (await sharedBatchPromise).results.slice(6, 11);
  assert.equal(calls.length, 5);
  assert.equal(results.length, calls.length);
  for (let i = 0; i < calls.length; i++) {
    assert.equal(results[i].code, 0, `${calls[i].join(' ')}: ${results[i].stderr}`);
    assert.doesNotMatch(results[i].stdout + results[i].stderr, /not installed/, calls[i].join(' '));
  }
});

test('Designer skill code samples pass the craft gate the hooks enforce', async () => {
  const gatePath = path.join(skillsRoot, 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs');
  const noCache = process.env.SKILLS_NO_CACHE === '1' || process.env.SKILLS_NO_CACHE === 'true';
  const readOnly = process.env.SKILLS_CACHE_READONLY === '1' || process.env.SKILLS_CACHE_READONLY === 'true';
  const cachePath = path.join(repoRoot, '.cache', 'r9-craft-cache.json');
  const gateHash = createHash('sha256').update(await fsp.readFile(gatePath)).digest('hex').slice(0, 16);
  let cache = null;
  if (!noCache) {
    try {
      const parsed = JSON.parse(await fsp.readFile(cachePath, 'utf8'));
      if (parsed && parsed.gateHash === gateHash && parsed.files && typeof parsed.files === 'object') {
        cache = parsed;
      }
    } catch { /* miss or corrupt */ }
    if (!cache) cache = { gateHash, files: Object.create(null) };
  }

  const failures = [];
  let samples = 0;
  // design-taste-frontend and impeccable are vendored and show rejected patterns on purpose.
  const targetSkills = designerSkills.filter(name => !['design-taste-frontend', 'impeccable'].includes(name));
  const fileLists = await Promise.all(targetSkills.map(async skill => {
    const dir = path.join(skillsRoot, skill);
    const ents = await fsp.readdir(dir, { recursive: true, withFileTypes: true });
    return ents
      .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
      .map(entry => path.join(entry.parentPath ?? entry.path, entry.name));
  }));
  const files = fileLists.flat();

  // Live lstat on 100% of files; only re-read and re-scan files whose (mtimeMs, size, ctimeMs) changed.
  const stats = new Array(files.length);
  let sIdx = 0;
  await Promise.all(Array.from({ length: Math.min(64, files.length) }, async () => {
    while (sIdx < files.length) {
      const i = sIdx++;
      stats[i] = await fsp.lstat(files[i]);
    }
  }));

  const staleIdx = [];
  let cacheDirty = false;
  for (let i = 0; i < files.length; i++) {
    const relFile = path.relative(skillsRoot, files[i]).replaceAll('\\', '/');
    const st = stats[i];
    const entry = cache ? cache.files[relFile] : null;
    if (entry && entry.m === st.mtimeMs && entry.s === st.size && entry.c === st.ctimeMs) {
      samples += entry.n;
      for (const f of entry.f) failures.push(f);
    } else {
      staleIdx.push(i);
    }
  }

  if (staleIdx.length > 0) {
    const { scanFileContent } = createRequire(import.meta.url)(gatePath);
    const texts = new Array(staleIdx.length);
    let idx = 0;
    await Promise.all(Array.from({ length: Math.min(32, staleIdx.length) }, async () => {
      while (idx < staleIdx.length) {
        const k = idx++;
        texts[k] = await fsp.readFile(files[staleIdx[k]], 'utf8');
      }
    }));
    const fenceRe = /^[ \t]*```(tsx|jsx|css|html)\n([\s\S]*?)^[ \t]*```/gm;
    for (let k = 0; k < staleIdx.length; k++) {
      const i = staleIdx[k];
      const raw = texts[k];
      const relFile = path.relative(skillsRoot, files[i]).replaceAll('\\', '/');
      let fileSamples = 0;
      const fileFailures = [];
      if (raw.includes('```')) {
        const text = raw.includes('\r\n') ? raw.replaceAll('\r\n', '\n') : raw;
        fenceRe.lastIndex = 0;
        for (const match of text.matchAll(fenceRe)) {
          fileSamples++;
          const findings = scanFileContent(match[2], `.${match[1]}`);
          if (findings.length === 0) continue;
          const line = text.slice(0, match.index).split('\n').length;
          for (const finding of findings) fileFailures.push(`${relFile}:${line} ${JSON.stringify(finding).slice(0, 160)}`);
        }
      }
      samples += fileSamples;
      for (const f of fileFailures) failures.push(f);
      if (cache) {
        const st = stats[i];
        cache.files[relFile] = { m: st.mtimeMs, s: st.size, c: st.ctimeMs, n: fileSamples, f: fileFailures };
        cacheDirty = true;
      }
    }
  }

  if (cache && cacheDirty && !readOnly) {
    const tmp = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8');
      fs.renameSync(tmp, cachePath);
    } catch {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    }
  }

  assert.ok(samples > 250, `only ${samples} samples found`);
  assert.deepEqual(failures, []);
});

test('Designer code samples link navigation labels to matching places', () => {
  const wrong = [];
  for (const skill of ['motionsites-web-builder', 'ui-styling', 'scrollytelling']) {
    for (const file of markdownIn(path.join(skillsRoot, skill))) {
      for (const [tag, label] of fs.readFileSync(file, 'utf8').matchAll(/<a\b[^>]*href="#contact"[^>]*>([^<]*)/g)) {
        if (/^\W*(home|work|studio|journal|projects|about|services|cart|brand)\b/i.test(label) || /aria-label="Home"/.test(tag)) wrong.push(`${path.relative(skillsRoot, file)}: ${tag}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('Designer SKILL.md files stay under 10 KiB', () => {
  const heavy = designerSkills.filter(name => fs.statSync(path.join(skillsRoot, name, 'SKILL.md')).size > 10_240);
  assert.deepEqual(heavy, []);
});
});

// Keep console.error-capturing tests outside the { concurrency: true } describe block to avoid global stderr races.
test('--photos is reported, not silently dropped, where no photographs are installed', async t => {
  const { target, images } = finishedInstall(t, EDITIONS.claude, 'harness');
  const origErr = console.error;
  const harnessErrLines = [];
  const harnessInProc = (async () => {
    console.error = (...args) => { harnessErrLines.push(args.join(' ')); };
    try {
      return await installClaudeBundle(parseClaudeArgs(['--target', target, '--resume', '--photos', 'full']));
    } finally {
      console.error = origErr;
    }
  })();
  const [, { results: batch }] = await Promise.all([harnessInProc, sharedBatchPromise]);
  const claudeExport = batch[11];
  const codexExport = batch[12];
  assert.match(harnessErrLines.join('\n'), /--photos full ignored/);
  assert.equal(images(), 0);
  assert.equal(claudeExport.code, 1);
  assert.match(claudeExport.stderr, /--photos applies to installs/);
  assert.equal(codexExport.code, 1);
  assert.match(codexExport.stderr, /--photos applies to installs/);
});

test('a new-install preview says what will happen to photographs', async t => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-preview-'));
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));
  const editionNames = Object.keys(EDITIONS);
  assert.equal(editionNames.length, 3);
  const captureStderr = async fn => {
    const orig = console.error;
    const lines = [];
    console.error = (...args) => { lines.push(args.join(' ')); };
    try {
      const result = await fn();
      return { result, stderr: lines.join('\n') };
    } finally {
      console.error = orig;
    }
  };
  await ensureR9PreviewPrewarm();
  try {
    const preview = (edition, ...extra) =>
      runInstaller(parseUnifiedArgs(['--edition', edition, '--target', path.join(target, edition), '--dry-run', ...extra]));
    // Run silent designer previews in parallel; run harness previews sequentially to isolate stderr capture.
    const designerResults = await Promise.all([
      preview('agy', '--mode', 'designer').then(result => ({ edition: 'agy', expected: { tier: 'full', status: 'planned', files: 537 }, result })),
      ...editionNames.map(edition =>
        preview(edition, '--mode', 'designer', '--photos', 'lite').then(result => ({ edition, expected: { tier: 'lite', status: 'planned', files: 246 }, result }))
      ),
    ]);
    for (const { edition, expected, result } of designerResults) {
      assert.deepEqual(result.photos, expected, edition);
    }
    for (const edition of editionNames) {
      const { result, stderr } = await captureStderr(() => preview(edition, '--mode', 'harness', '--photos', 'full'));
      assert.equal(result.photos.status, 'not included', edition);
      assert.match(stderr, /--photos full ignored/, edition);
    }
    assert.deepEqual(fs.readdirSync(target), []);
  } finally {
    if (r9OpenedReadOnlyPass) {
      r9OpenedReadOnlyPass = false;
      endReadOnlyPass();
    }
  }
});
