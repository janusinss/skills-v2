// Copies design-taste-frontend's photo files into an installed project.
// The bundles in git leave these files out; only this source checkout holds them,
// so an install takes them from .agents/ and records them apart from the hashed payload.
import fs from 'node:fs';
import path from 'node:path';
import { assertNoSymlinkAncestors, isRecord, json, repoRoot, slash } from './codex/lib.mjs';

export const PHOTO_TIERS = Object.freeze(['full', 'lite', 'none']);
const DEFAULT_TIER = 'full';
const LITE_WIDTH = 1200;
const PHOTO_DIR = 'skills/design-taste-frontend/assets/photos';
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.webp$/;

export function normalizePhotos(value) {
  const tier = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!PHOTO_TIERS.includes(tier)) throw new Error(`Unknown --photos ${value}. Choose full, lite, or none.`);
  return tier;
}

// The catalogue among an install plan's entries, or undefined when the install has no photo library.
export function photoCatalog(mode, dataDir, entries) {
  if (!['designer', 'normal'].includes(mode)) return undefined;
  return entries.find(entry => slash(entry.relative) === `${dataDir}/${PHOTO_DIR}/photos.json`)?.source;
}

function notIncluded(photos) {
  if (photos && photos !== 'none') console.error(`--photos ${photos} ignored: this install does not include design-taste-frontend (Designer mode).`);
  return { tier: 'none', status: 'not included' };
}

// What a new install would do with photographs, for --dry-run.
export function planPhotoLibrary({ catalogPath, photos }) {
  if (!catalogPath) return notIncluded(photos);
  const tier = normalizePhotos(photos ?? DEFAULT_TIER);
  return { tier, status: 'planned', files: tier === 'none' ? 0 : photoFiles(tier, catalogPath).length };
}

export function photoFiles(tier, catalogPath) {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const names = [];
  for (const photo of catalog.photos) {
    for (const entry of photo.files || []) {
      if (tier === 'lite' && entry.w !== LITE_WIDTH) continue;
      const name = String(entry.file).replace(/^img\//, '');
      if (!FILE_NAME.test(name)) throw new Error(`Unsafe photo file name in ${catalogPath}: ${entry.file}`);
      names.push(name);
    }
  }
  return [...new Set(names)];
}

function writeRecord(manifestPath, manifest, record) {
  assertNoSymlinkAncestors(manifestPath);
  if (json(JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\u{FEFF}/u, ''))) !== json(manifest)) {
    throw new Error('Installation record changed during photo setup');
  }
  const updated = { ...manifest, photoLibrary: record };
  const temporary = `${manifestPath}.photos.tmp`;
  assertNoSymlinkAncestors(temporary);
  fs.writeFileSync(temporary, json(updated), { flag: 'wx' });
  try { fs.renameSync(temporary, manifestPath); }
  finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  return updated;
}

// Returns { manifest, photos }. Without --photos, a new install gets the default tier and
// --resume only continues a tier this project already chose.
export function installPhotoLibrary({ target, dataDir, manifestPath, manifest, photos, resume = false, dryRun = false, sourceRoot = path.join(repoRoot, '.agents') }) {
  const catalogKey = `${dataDir}/${PHOTO_DIR}/photos.json`;
  if (!['designer', 'normal'].includes(manifest.mode) || !manifest.files[catalogKey]) {
    return { manifest, photos: notIncluded(photos) };
  }
  const recorded = isRecord(manifest.photoLibrary) ? manifest.photoLibrary.tier : undefined;
  if (resume && !photos && !recorded) {
    return { manifest, photos: { tier: 'none', status: 'not requested' } };
  }
  const tier = normalizePhotos(photos ?? recorded ?? DEFAULT_TIER);
  const names = tier === 'none' ? [] : photoFiles(tier, path.join(target, catalogKey));
  if (dryRun) return { manifest, photos: { tier, status: 'planned', files: names.length } };

  const source = path.join(sourceRoot, PHOTO_DIR, 'img');
  const destination = path.join(target, dataDir, PHOTO_DIR, 'img');
  let missing = 0;
  let copied = 0;
  let bytes = 0;
  if (names.length) {
    // Record the choice first, so --resume can finish an interrupted copy.
    if (recorded !== tier) manifest = writeRecord(manifestPath, manifest, { tier, status: 'pending' });
    assertNoSymlinkAncestors(destination);
    fs.mkdirSync(destination, { recursive: true });
  }
  for (const name of names) {
    const from = path.join(source, name);
    const to = path.join(destination, name);
    const present = fs.lstatSync(to, { throwIfNoEntry: false });
    if (present) {
      if (!present.isFile()) throw new Error(`Refusing a non-file photo destination: ${to}`);
      bytes += present.size;
      continue;
    }
    const size = fs.statSync(from, { throwIfNoEntry: false })?.size;
    if (size === undefined) { missing++; continue; }
    const temporary = `${to}.tmp`;
    fs.rmSync(temporary, { force: true });
    fs.copyFileSync(from, temporary, fs.constants.COPYFILE_EXCL);
    fs.renameSync(temporary, to);
    copied++;
    bytes += size;
  }
  if (missing) {
    console.error(`Photo library: ${missing} of ${names.length} files are not in ${source}. Rerun from a full source checkout with --resume to add them.`);
  }
  const record = { tier, status: tier === 'none' ? 'skipped' : missing ? 'incomplete' : 'complete', files: names.length - missing, bytes };
  const updated = json(manifest.photoLibrary ?? null) === json(record) ? manifest : writeRecord(manifestPath, manifest, record);
  return { manifest: updated, photos: { ...record, copied } };
}
