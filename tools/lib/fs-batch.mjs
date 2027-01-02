import fsp from 'node:fs/promises';
import path from 'node:path';

export async function runConcurrent(items, limit, worker) {
  const count = Math.min(limit, items.length);
  if (count <= 0) return;
  let index = 0;
  let firstError = null;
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

export function computeLeafDirs(filePaths, stopDir = null) {
  const uniqueDirs = new Set();
  for (let i = 0; i < filePaths.length; i++) {
    uniqueDirs.add(path.dirname(filePaths[i]));
  }
  if (uniqueDirs.size <= 1) return [...uniqueDirs];
  const minLen = stopDir ? path.resolve(stopDir).length : 0;
  const byLenDesc = [...uniqueDirs].sort((a, b) => b.length - a.length);
  const leafDirs = [];
  const covered = new Set();
  for (let i = 0; i < byLenDesc.length; i++) {
    const dir = byLenDesc[i];
    if (covered.has(dir)) continue;
    leafDirs.push(dir);
    let current = path.dirname(dir);
    while (current.length >= minLen && !covered.has(current)) {
      covered.add(current);
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return leafDirs;
}

export async function mkdirLeafDirsAsync(filePaths, stopDir = null, limit = 16) {
  const leafDirs = computeLeafDirs(filePaths, stopDir);
  if (leafDirs.length === 0) return;
  await runConcurrent(leafDirs, limit, dir => fsp.mkdir(dir, { recursive: true }));
}
