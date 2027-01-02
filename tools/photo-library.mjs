// Copies design-taste-frontend's photo files into an installed project.
// The bundles in git leave these files out; only this source checkout holds them,
// so an install takes them from .agents/ and records them apart from the hashed payload.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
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

const serializedManifests = new WeakMap();

function writeRecord(manifestPath, manifest, record) {
  assertNoSymlinkAncestors(manifestPath);
  const expected = serializedManifests.get(manifest) ?? json(manifest);
  const onDiskRaw = fs.readFileSync(manifestPath, 'utf8').replace(/^\u{FEFF}/u, '');
  if (onDiskRaw !== expected && json(JSON.parse(onDiskRaw)) !== expected) {
    throw new Error('Installation record changed during photo setup');
  }
  const updated = { ...manifest, photoLibrary: record };
  const updatedText = json(updated);
  const temporary = `${manifestPath}.photos.tmp`;
  assertNoSymlinkAncestors(temporary);
  fs.writeFileSync(temporary, updatedText, { flag: 'wx' });
  try { fs.renameSync(temporary, manifestPath); }
  finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  serializedManifests.set(updated, updatedText);
  return updated;
}

const PHOTO_COPY_CONCURRENCY = 16;

async function runConcurrent(items, limit, worker) {
  let index = 0;
  let firstError = null;
  const count = Math.min(limit, items.length);
  if (count === 0) return;
  await Promise.all(Array.from({ length: count }, async () => {
    while (index < items.length && firstError === null) {
      const i = index++;
      try {
        await worker(items[i], i);
      } catch (error) {
        if (firstError === null) firstError = error;
        break;
      }
    }
  }));
  if (firstError !== null) throw firstError;
}

// Returns { manifest, photos }. Without --photos, a new install gets the default tier and
// --resume only continues a tier this project already chose.
export async function installPhotoLibrary({ target, dataDir, manifestPath, manifest, photos, resume = false, dryRun = false, sourceRoot = path.join(repoRoot, '.agents') }) {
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
  let dirExisted = false;
  let destIsEmpty = false;
  if (names.length) {
    // Record the choice first, so --resume can finish an interrupted copy.
    if (recorded !== tier) manifest = writeRecord(manifestPath, manifest, { tier, status: 'pending' });
    assertNoSymlinkAncestors(destination);
    let destStat = null;
    try {
      destStat = await fsp.lstat(destination);
      if (destStat.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${destination}`);
      if (!destStat.isDirectory()) throw new Error(`Refusing a non-directory photo destination: ${destination}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (!destStat) {
      await fsp.mkdir(destination, { recursive: true });
      dirExisted = false;
      destIsEmpty = true;
    } else {
      dirExisted = true;
      destIsEmpty = (await fsp.readdir(destination)).length === 0;
    }
  }
  const atomicCopyTo = async (from, to) => {
    const temporary = `${to}.tmp`;
    try {
      await fsp.copyFile(from, temporary, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      await fsp.unlink(temporary);
      await fsp.copyFile(from, temporary, fs.constants.COPYFILE_EXCL);
    }
    try {
      await fsp.rename(temporary, to);
    } catch (error) {
      try {
        await fsp.unlink(temporary);
      } catch (cleanupError) {
        if (cleanupError?.code !== 'ENOENT') {
          console.error(`Failed to remove temporary photo file ${temporary}: ${cleanupError.message}`);
        }
      }
      throw error;
    }
  };
  await runConcurrent(names, PHOTO_COPY_CONCURRENCY, async name => {
    const from = path.join(source, name);
    const to = path.join(destination, name);
    const srcStat = fs.statSync(from, { throwIfNoEntry: false });
    if (!dirExisted && destIsEmpty && !resume) {
      if (!srcStat) { missing++; return; }
      try {
        await fsp.copyFile(from, to, fs.constants.COPYFILE_EXCL);
      } catch (error) {
        try {
          await fsp.unlink(to);
        } catch (cleanupError) {
          if (cleanupError?.code !== 'ENOENT') {
            console.error(`Failed to remove partial photo file ${to}: ${cleanupError.message}`);
          }
        }
        throw error;
      }
      copied++;
      bytes += srcStat.size;
      return;
    }
    if (!destIsEmpty) {
      let present = null;
      try {
        present = await fsp.lstat(to);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
      if (present) {
        if (!present.isFile()) throw new Error(`Refusing a non-file photo destination: ${to}`);
        // On --resume (or existing destination), replace a partial/truncated copy atomically.
        if (srcStat && present.size !== srcStat.size) {
          await atomicCopyTo(from, to);
          copied++;
          bytes += srcStat.size;
          return;
        }
        bytes += present.size;
        return;
      }
    }
    if (!srcStat) { missing++; return; }
    await atomicCopyTo(from, to);
    copied++;
    bytes += srcStat.size;
  });
  if (missing) {
    console.error(`Photo library: ${missing} of ${names.length} files are not in ${source}. Rerun from a full source checkout with --resume to add them.`);
  }
  const record = { tier, status: tier === 'none' ? 'skipped' : missing ? 'incomplete' : 'complete', files: names.length - missing, bytes };
  const updated = json(manifest.photoLibrary ?? null) === json(record) ? manifest : writeRecord(manifestPath, manifest, record);
  return { manifest: updated, photos: { ...record, copied } };
}
