import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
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
