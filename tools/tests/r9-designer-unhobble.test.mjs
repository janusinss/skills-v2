import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { installPhotoLibrary, normalizePhotos, photoFiles } from '../photo-library.mjs';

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

test('photo tiers resolve to files that exist in the source checkout', () => {
  assert.throws(() => normalizePhotos('huge'), /Choose full, lite, or none/);
  const full = photoFiles('full', catalog);
  const lite = photoFiles('lite', catalog);
  assert.equal(full.length, 537);
  assert.equal(lite.length, 246);
  assert.ok(full.every(name => fs.existsSync(path.join(repoRoot, '.agents', PHOTOS, 'img', name))));
});

test('photo install copies a tier, records it apart from hashed files, and upgrades on resume', t => {
  const { manifest, manifestPath, run, installed } = photoFixture(t);
  const lite = run(manifest, { photos: 'lite' });
  assert.deepEqual(installed(), ['a-1200.webp', 'b-1200.webp']);
  assert.equal(lite.manifest.photoLibrary.status, 'complete');
  assert.deepEqual(lite.manifest.files, manifest.files);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, 'utf8')), lite.manifest);

  const repeat = run(lite.manifest);
  assert.equal(repeat.photos.tier, 'lite');
  assert.equal(repeat.photos.copied, 0);

  const full = run(repeat.manifest, { photos: 'full' });
  assert.equal(full.photos.copied, 1);
  assert.deepEqual(installed(), ['a-1200.webp', 'a-1800.webp', 'b-1200.webp']);
});

test('photo install defaults to full, and skips harness mode, dry runs, and none', t => {
  const designer = photoFixture(t);
  assert.equal(designer.run(designer.manifest, { dryRun: true }).photos.status, 'planned');
  assert.deepEqual(designer.installed(), []);
  assert.equal(designer.run(designer.manifest, { photos: 'none' }).photos.status, 'skipped');
  assert.deepEqual(designer.installed(), []);

  const fresh = photoFixture(t);
  assert.equal(fresh.run(fresh.manifest).photos.tier, 'full');

  const harness = photoFixture(t, { mode: 'harness' });
  assert.equal(harness.run(harness.manifest, { photos: 'full' }).photos.status, 'not included');
  assert.deepEqual(harness.installed(), []);
});

test('photo install is opt-in on --resume and finishes an interrupted copy', t => {
  const older = photoFixture(t);
  const before = fs.readFileSync(older.manifestPath, 'utf8');
  assert.equal(older.run(older.manifest, { resume: true }).photos.status, 'not requested');
  assert.deepEqual(older.installed(), []);
  assert.equal(fs.readFileSync(older.manifestPath, 'utf8'), before);
  assert.equal(older.run(older.manifest, { resume: true, photos: 'lite' }).photos.copied, 2);

  const interrupted = photoFixture(t);
  const blocked = path.join(interrupted.target, '.claude', PHOTOS, 'img', 'b-1200.webp');
  fs.mkdirSync(blocked, { recursive: true });
  assert.throws(() => interrupted.run(interrupted.manifest), /Refusing a non-file photo destination/);
  assert.ok(fs.statSync(blocked).isDirectory());
  fs.rmdirSync(blocked);
  const recorded = JSON.parse(fs.readFileSync(interrupted.manifestPath, 'utf8'));
  assert.deepEqual(recorded.photoLibrary, { tier: 'full', status: 'pending' });
  const resumed = interrupted.run(recorded, { resume: true });
  assert.equal(resumed.photos.status, 'complete');
  assert.equal(interrupted.installed().length, 3);
});

test('photo install refuses catalog names that leave the photo folder', t => {
  for (const file of ['img/../x.webp', '../x.webp', 'img/sub/x.webp', 'C:\\x.webp', 'img/x.exe']) {
    const { target, manifest, run, installed } = photoFixture(t);
    fs.writeFileSync(path.join(target, '.claude', PHOTOS, 'photos.json'), JSON.stringify({ photos: [{ id: 'x', files: [{ file, w: 1200 }] }] }));
    assert.throws(() => run(manifest), /Unsafe photo file name/, file);
    assert.deepEqual(installed(), []);
  }
});

test('photo install reports missing source files without failing the install', t => {
  const { manifest, run } = photoFixture(t, { skip: ['b-1200.webp'] });
  const { photos } = run(manifest, { photos: 'full' });
  assert.equal(photos.status, 'incomplete');
  assert.equal(photos.files, 2);
});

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
const cli = args => spawnSync(process.execPath, args, { cwd: repoRoot, encoding: 'utf8' });

test('every installer passes --photos and --resume through to the photo library', async t => {
  const commands = Object.keys(EDITIONS).flatMap(edition => [
    { edition, command: ['install.mjs', '--edition', edition] },
    ...(edition === 'agy' ? [] : [{ edition, command: [`tools/${edition}/install.mjs`] }]),
  ]);
  await Promise.all(commands.map(async ({ edition, command }) => {
    const label = command.join(' ');
    const { target, images } = finishedInstall(t, EDITIONS[edition]);
    const install = async (...extra) => {
      const { stdout } = await execFileAsync(process.execPath, [...command, '--target', target, '--resume', ...extra], { cwd: repoRoot });
      return JSON.parse(stdout).photos;
    };
    assert.equal((await install()).status, 'not requested', label);
    assert.equal(images(), 0, label);
    assert.equal((await install('--photos', 'lite')).tier, 'lite', label);
    const lite = images();
    assert.ok(lite > 0, label);
    assert.equal((await install('--photos', 'full')).status, 'complete', label);
    assert.ok(images() > lite, label);
    await assert.rejects(install('--photos', 'huge'), /Choose full, lite, or none/, label);
  }));
});

test('--photos is reported, not silently dropped, where no photographs are installed', t => {
  const { target, images } = finishedInstall(t, EDITIONS.claude, 'harness');
  const harness = cli(['tools/claude/install.mjs', '--target', target, '--resume', '--photos', 'full']);
  assert.equal(harness.status, 0, harness.stderr);
  assert.match(harness.stderr, /--photos full ignored/);
  assert.equal(images(), 0);
  for (const edition of ['claude', 'codex']) {
    const exported = cli([`tools/${edition}/export.mjs`, '--target', path.join(target, 'export'), '--photos', 'lite', '--dry-run']);
    assert.equal(exported.status, 1);
    assert.match(exported.stderr, /--photos applies to installs/);
  }
});

test('a new-install preview says what will happen to photographs', async t => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-preview-'));
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));
  await Promise.all(Object.keys(EDITIONS).map(async edition => {
    const preview = async (...extra) => {
      const { stdout, stderr } = await execFileAsync(process.execPath, ['install.mjs', '--edition', edition, '--target', path.join(target, edition), '--dry-run', ...extra], { cwd: repoRoot });
      return { photos: JSON.parse(stdout).photos, stderr };
    };
    if (edition === 'agy') assert.deepEqual((await preview('--mode', 'designer')).photos, { tier: 'full', status: 'planned', files: 537 }, edition);
    assert.deepEqual((await preview('--mode', 'designer', '--photos', 'lite')).photos, { tier: 'lite', status: 'planned', files: 246 }, edition);
    const harness = await preview('--mode', 'harness', '--photos', 'full');
    assert.equal(harness.photos.status, 'not included', edition);
    assert.match(harness.stderr, /--photos full ignored/, edition);
  }));
  assert.deepEqual(fs.readdirSync(target), []);
});

test('photo lists count only what can be delivered and say what is missing', () => {
  const list = (root, ...args) => {
    const result = cli([path.join(root, 'skills', 'design-taste-frontend', 'scripts', 'photos.mjs'), 'list', ...args]);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  // Both Westfjords photographs that may be dealt are local files, so a bundle without them lists no such place.
  assert.match(list('.agents', '--places'), /^\s*Westfjords\s+2$/m);
  assert.doesNotMatch(list('.claude', '--places'), /^\s*Westfjords\s+\d+$/m);
  assert.match(list('.claude', '--places'), /246 photographs are not installed here/);
  // Six catalogue entries have neither a URL nor files, so no heading counts them.
  assert.match(list('.claude'), /^564 photographs, 246 of them not installed here/);
  assert.match(list('.agents'), /^564 photographs\. /);
  const soft = list('.agents', '--trade', 'bar').split('\n').filter(line => line.includes('soft: never dealt'));
  assert.ok(soft.length > 0);
  assert.ok(soft.every(line => !line.includes('lead (')));
  const hotel = JSON.parse(list('.claude', '--trade', 'hotel', '--json'));
  assert.ok(hotel.some(photo => !photo.available));
  assert.ok(hotel.every(photo => photo.available === Boolean(photo.url)));
});

test('a photo hero is dealt only when a lead photograph can be delivered', async () => {
  const load = root => import(pathToFileURL(path.join(repoRoot, root, 'skills', 'design-taste-frontend', 'scripts', 'photos.mjs')).href);
  const [source, bundle] = [await load('.agents'), await load('.claude')];
  const { trades, photos } = JSON.parse(fs.readFileSync(catalog, 'utf8'));
  let fewer = 0;
  for (const trade of Object.keys(trades)) {
    const withoutFiles = bundle.leadsFor(trade);
    assert.ok(withoutFiles <= photos.filter(photo => photo.url && photo.lead && photo.trades.includes(trade)).length, trade);
    if (withoutFiles < source.leadsFor(trade)) fewer++;
  }
  assert.ok(fewer > 0, 'no trade depends on installed files');
});

test('photos.mjs offers only photographs it can deliver', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-pick-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const script = path.join(repoRoot, '.claude', 'skills', 'design-taste-frontend', 'scripts', 'photos.mjs');
  const result = spawnSync(process.execPath, [script, 'pick', '--trade', 'cafe', '--draft-lead', '--pictures', '8', '--seed', 's1', '--no-recent'], { cwd, encoding: 'utf8', env: { ...process.env, TASTE_SKILL_RECENT: 'off' } });
  assert.equal(result.status, 0, result.stderr);
  const photos = JSON.parse(fs.readFileSync(catalog, 'utf8')).photos;
  const words = new Set(result.stdout.match(/[A-Za-z0-9]+/g) ?? []);
  const offered = photos.filter(photo => words.has(photo.id));
  assert.ok(offered.length > 0, 'no photographs offered');
  assert.match(result.stdout + result.stderr, /not installed here/);
  assert.deepEqual(offered.filter(photo => photo.files && !photo.url).map(photo => photo.id), []);
});

test('photos.mjs reports nothing missing when every photograph is installed', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-full-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const script = path.join(skillsRoot, 'design-taste-frontend', 'scripts', 'photos.mjs');
  for (const args of [['pick', '--trade', 'cafe', '--draft-lead', '--seed', 's1', '--no-recent'], ...['cafe', 'hotel', 'interior', 'outdoors'].map(trade => ['list', '--trade', trade])]) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: { ...process.env, TASTE_SKILL_RECENT: 'off' } });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /not installed/, args.join(' '));
  }
});

test('Designer skill code samples pass the craft gate the hooks enforce', () => {
  const { scanFileContent } = createRequire(import.meta.url)(path.join(skillsRoot, 'anti-ai-slop', 'scripts', 'designer-craft-gate.cjs'));
  const failures = [];
  let samples = 0;
  // design-taste-frontend and impeccable are vendored and show rejected patterns on purpose.
  for (const skill of designerSkills.filter(name => !['design-taste-frontend', 'impeccable'].includes(name))) {
    for (const file of markdownIn(path.join(skillsRoot, skill))) {
      const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
      for (const match of text.matchAll(/^[ \t]*```(tsx|jsx|css|html)\n([\s\S]*?)^[ \t]*```/gm)) {
        samples++;
        const findings = scanFileContent(match[2], `.${match[1]}`);
        const line = text.slice(0, match.index).split('\n').length;
        for (const finding of findings) failures.push(`${path.relative(skillsRoot, file)}:${line} ${JSON.stringify(finding).slice(0, 160)}`);
      }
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
