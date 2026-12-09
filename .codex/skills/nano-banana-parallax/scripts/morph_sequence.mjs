#!/usr/bin/env node
// Copyright 2026 Google LLC
// SPDX-License-Identifier: Apache-2.0
/**
 * FFmpeg-backed locked-camera keyframe alignment checker and seam-deduplicated
 * dual-tier WebP frame-sequence extractor for scroll-scrubbed morph sections.
 *
 * Pure Node.js built-ins + local ffmpeg/ffprobe (zero external npm packages).
 *
 * Subcommands:
 *   check-alignment  Verify tripod-locked backdrop alignment across keyframes
 *   extract          Extract desktop + mobile WebP sequences + manifest.json
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const NORM_W = 320;
const NORM_H = 180;
const NORM_BYTES = NORM_W * NORM_H * 3;
const MAX_FRAME_BUFFER = 8 * 1024 * 1024;

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function round6(n) {
  return Math.round(n * 1_000_000) / 1_000_000;
}

function pad4(n) {
  return String(n).padStart(4, '0');
}

export function parseNum(raw, label, lo = -Infinity, hi = Infinity, gt = false) {
  const s = String(raw ?? '').trim();
  const n = s ? Number(s) : NaN;
  if (!Number.isFinite(n) || (gt ? n <= lo : n < lo) || n > hi) {
    throw new Error(`Invalid ${label}: "${raw}".`);
  }
  return n;
}

function parseIntOpt(raw, label, lo, hi) {
  const n = parseNum(raw, label, lo, hi);
  if (!Number.isInteger(n)) {
    throw new Error(`Invalid ${label}: "${raw}" (expected an integer between ${lo} and ${hi}).`);
  }
  return n;
}

function parseRationalFps(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '0/0') return null;
  if (trimmed.includes('/')) {
    const [numStr, denStr] = trimmed.split('/');
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return round3(num / den);
    }
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? round3(n) : null;
}

function splitListArg(raw) {
  return String(raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isFlagToken(token) {
  return typeof token === 'string' && token.startsWith('-') && token.length > 1;
}

export function ensureFfmpegTools(tools = ['ffmpeg']) {
  for (const bin of tools) {
    const res = spawnSync(bin, ['-version'], {
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
    });
    if (res.error || res.status !== 0) {
      const missing = res.error?.code === 'ENOENT';
      const detail = missing
        ? `"${bin}" was not found on PATH.`
        : `"${bin} -version" failed (exit ${res.status}): ${(res.stderr || res.error?.message || '').trim()}`;
      throw new Error(
        `${detail}\n` +
          'Install FFmpeg (with libwebp enabled) before running morph_sequence.mjs:\n' +
          '  - Windows (winget): winget install Gyan.FFmpeg\n' +
          '  - macOS (Homebrew): brew install ffmpeg\n' +
          '  - Ubuntu / Debian:  sudo apt-get update && sudo apt-get install -y ffmpeg'
      );
    }
  }
}

export function decodeNormalizedRgb24(mediaPath) {
  const resolved = path.resolve(mediaPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  const args = [
    '-v', 'error',
    '-i', resolved,
    '-frames:v', '1',
    '-vf', `scale=${NORM_W}:${NORM_H}:flags=lanczos`,
    '-f', 'rawvideo',
    '-pix_fmt', 'rgb24',
    'pipe:1',
  ];
  const res = spawnSync('ffmpeg', args, {
    shell: false,
    windowsHide: true,
    maxBuffer: MAX_FRAME_BUFFER,
  });
  if (res.error) {
    throw new Error(`Failed to run ffmpeg on "${mediaPath}": ${res.error.message}`);
  }
  if (res.status !== 0) {
    const errText = Buffer.isBuffer(res.stderr) ? res.stderr.toString('utf8') : String(res.stderr || '');
    throw new Error(`ffmpeg decode failed for "${mediaPath}" (exit ${res.status}): ${errText.trim()}`);
  }
  const buf = res.stdout;
  if (!Buffer.isBuffer(buf) || buf.length < NORM_BYTES) {
    throw new Error(
      `Decoded RGB24 buffer for "${mediaPath}" too small (${buf?.length ?? 0} bytes, expected ${NORM_BYTES}).`
    );
  }
  return buf.subarray(0, NORM_BYTES);
}

export function computeBorderMad(bufA, bufB, borderPct = 15, width = NORM_W, height = NORM_H) {
  const bx = Math.max(1, Math.round((width * borderPct) / 100));
  const by = Math.max(1, Math.round((height * borderPct) / 100));
  let sum = 0;
  let channels = 0;

  for (let y = 0; y < height; y++) {
    const isTopOrBottom = y < by || y >= height - by;
    const rowOffset = y * width * 3;
    if (isTopOrBottom) {
      const rowEnd = rowOffset + width * 3;
      for (let idx = rowOffset; idx < rowEnd; idx++) {
        sum += Math.abs(bufA[idx] - bufB[idx]);
      }
      channels += width * 3;
    } else {
      const leftEnd = rowOffset + bx * 3;
      for (let idx = rowOffset; idx < leftEnd; idx++) {
        sum += Math.abs(bufA[idx] - bufB[idx]);
      }
      const rightStart = rowOffset + (width - bx) * 3;
      const rowEnd = rowOffset + width * 3;
      for (let idx = rightStart; idx < rowEnd; idx++) {
        sum += Math.abs(bufA[idx] - bufB[idx]);
      }
      channels += bx * 2 * 3;
    }
  }
  return channels > 0 ? sum / channels : 0;
}

export function computeFullFrameMad(bufA, bufB) {
  const len = Math.min(bufA.length, bufB.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += Math.abs(bufA[i] - bufB[i]);
  }
  return sum / len;
}

export function probeMedia(mediaPath) {
  const resolved = path.resolve(mediaPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Clip not found: ${resolved}`);
  }
  const args = [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,avg_frame_rate,r_frame_rate,nb_frames,duration',
    '-show_entries', 'format=duration',
    '-of', 'json',
    resolved,
  ];
  const res = spawnSync('ffprobe', args, {
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
  });
  if (res.error) {
    throw new Error(`Failed to run ffprobe on "${mediaPath}": ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(`ffprobe failed for "${mediaPath}" (exit ${res.status}): ${(res.stderr || '').trim()}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(res.stdout || '{}');
  } catch (err) {
    throw new Error(`Unable to parse ffprobe JSON for "${mediaPath}": ${err.message}`);
  }
  const stream = Array.isArray(parsed.streams) && parsed.streams[0] ? parsed.streams[0] : null;
  if (!stream) {
    throw new Error(`No video stream found in "${mediaPath}".`);
  }
  const width = Number(stream.width);
  const height = Number(stream.height);
  const durationRaw = stream.duration ?? parsed.format?.duration;
  const duration = Number.isFinite(Number(durationRaw)) ? round3(Number(durationRaw)) : null;
  const fps = parseRationalFps(stream.avg_frame_rate) ?? parseRationalFps(stream.r_frame_rate);
  const nbFrames = Number.isFinite(Number(stream.nb_frames)) ? Number(stream.nb_frames) : null;

  return {
    file: path.basename(resolved),
    path: resolved,
    width: Number.isFinite(width) ? width : null,
    height: Number.isFinite(height) ? height : null,
    duration,
    fps,
    nbFrames,
  };
}

function clearExistingFrames(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath)) {
    if (/^frame_\d+\.webp$/i.test(entry)) {
      fs.rmSync(path.join(dirPath, entry), { force: true });
    }
  }
}

function extractClipFramesToDir(clipPath, clipStageDir, { fps, width, quality }) {
  fs.mkdirSync(clipStageDir, { recursive: true });
  const outPattern = path.join(clipStageDir, 'raw_%04d.webp');
  const args = [
    '-v', 'error',
    '-y',
    '-i', clipPath,
    '-vf', `fps=${fps},scale=${width}:-2:flags=lanczos`,
    '-c:v', 'libwebp',
    '-q:v', String(quality),
    '-compression_level', '4',
    '-preset', 'picture',
    '-an',
    '-f', 'image2',
    '-start_number', '1',
    outPattern,
  ];
  const res = spawnSync('ffmpeg', args, {
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
  });
  if (res.error) {
    throw new Error(`Failed to run ffmpeg while extracting "${clipPath}": ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(
      `ffmpeg WebP extraction failed for "${clipPath}" (exit ${res.status}): ${(res.stderr || '').trim()}`
    );
  }
  const files = fs
    .readdirSync(clipStageDir)
    .filter((name) => /^raw_\d+\.webp$/i.test(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => path.join(clipStageDir, name));

  if (files.length === 0) {
    throw new Error(`ffmpeg produced 0 frames for "${clipPath}" at ${fps} fps.`);
  }
  return files;
}

function extractTier({
  clips,
  outDir,
  stagingDir,
  fps,
  width,
  quality,
  dedupeSeam,
  computeSeamMad,
  patternPrefix = '',
}) {
  const perClipRaw = [];
  for (let i = 0; i < clips.length; i++) {
    const clipStageDir = path.join(stagingDir, `clip_${String(i).padStart(3, '0')}`);
    const rawFiles = extractClipFramesToDir(clips[i].path, clipStageDir, { fps, width, quality });
    perClipRaw.push(rawFiles);
  }

  const keptFrames = [];
  const keyframeIndices = [0];
  const seamDeltas = [];

  for (let i = 0; i < perClipRaw.length; i++) {
    const rawFiles = perClipRaw[i];
    let startIdx = 0;

    if (i > 0) {
      const prevRaw = perClipRaw[i - 1];
      const prevLastFrame = prevRaw[prevRaw.length - 1];
      const currFirstFrame = rawFiles[0];
      const deduped = Boolean(dedupeSeam && rawFiles.length > 1);
      if (deduped) {
        startIdx = 1;
      }

      if (computeSeamMad) {
        const prevBuf = decodeNormalizedRgb24(prevLastFrame);
        const currBuf = decodeNormalizedRgb24(currFirstFrame);
        const mad = round3(computeFullFrameMad(prevBuf, currBuf));
        const borderMad = round3(computeBorderMad(prevBuf, currBuf, 15));
        seamDeltas.push({
          seamIndex: i,
          fromClip: clips[i - 1].file,
          toClip: clips[i].file,
          frameIndex: keptFrames.length - 1,
          deduped,
          mad,
          borderMad,
        });
      }
    }

    for (let j = startIdx; j < rawFiles.length; j++) {
      keptFrames.push(rawFiles[j]);
    }
    keyframeIndices.push(Math.max(0, keptFrames.length - 1));
  }

  fs.mkdirSync(outDir, { recursive: true });
  clearExistingFrames(outDir);

  let totalBytes = 0;
  let firstOutFile = null;
  for (let idx = 0; idx < keptFrames.length; idx++) {
    const dest = path.join(outDir, `frame_${pad4(idx + 1)}.webp`);
    fs.copyFileSync(keptFrames[idx], dest);
    const stat = fs.statSync(dest);
    totalBytes += stat.size;
    if (idx === 0) firstOutFile = dest;
  }

  const probedFirst = firstOutFile ? probeMedia(firstOutFile) : { width, height: null };
  const frameCount = keptFrames.length;
  const avgFrameBytes = frameCount > 0 ? Math.round(totalBytes / frameCount) : 0;
  const keyframeStops = keyframeIndices.map((idx) =>
    frameCount > 1 ? round6(idx / (frameCount - 1)) : 0
  );

  return {
    fps,
    width: probedFirst.width ?? width,
    height: probedFirst.height ?? null,
    frameCount,
    pattern: `${patternPrefix}frame_%04d.webp`,
    totalBytes,
    avgFrameBytes,
    avgFrameKb: round3(avgFrameBytes / 1024),
    keyframeIndices,
    keyframeStops,
    seamDeltas,
  };
}

export function runCheckAlignment(opts) {
  ensureFfmpegTools(['ffmpeg']);
  const masterPath = path.resolve(opts.master);
  const masterBuf = decodeNormalizedRgb24(masterPath);

  const results = opts.targets.map((target) => {
    const resolvedTarget = path.resolve(target);
    const targetBuf = decodeNormalizedRgb24(resolvedTarget);
    const rawMad = computeBorderMad(masterBuf, targetBuf, opts.borderPct);
    const mad = round3(rawMad);
    const pass = rawMad <= opts.maxMad;
    return {
      target: resolvedTarget,
      file: path.basename(resolvedTarget),
      mad,
      pass,
      status: pass ? 'PASS' : 'FAIL',
    };
  });

  const ok = results.every((r) => r.pass);
  return {
    ok,
    command: 'check-alignment',
    master: masterPath,
    borderPct: opts.borderPct,
    maxMad: opts.maxMad,
    dimensions: { width: NORM_W, height: NORM_H },
    results,
  };
}

export function runExtract(opts) {
  ensureFfmpegTools(['ffmpeg', 'ffprobe']);
  const probedClips = opts.clips.map((c) => probeMedia(c));
  const outDir = path.resolve(opts.out);
  const stagingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'morph-seq-'));

  try {
    const desktop = extractTier({
      clips: probedClips,
      outDir,
      stagingDir: path.join(stagingRoot, 'desktop'),
      fps: opts.fps,
      width: opts.width,
      quality: opts.quality,
      dedupeSeam: opts.dedupeSeam,
      computeSeamMad: true,
      patternPrefix: '',
    });

    let mobile = null;
    if (opts.mobile) {
      const mobileOutDir = path.join(outDir, 'mobile');
      const mobileTier = extractTier({
        clips: probedClips,
        outDir: mobileOutDir,
        stagingDir: path.join(stagingRoot, 'mobile'),
        fps: opts.mobileFps,
        width: opts.mobileWidth,
        quality: opts.mobileQuality,
        dedupeSeam: opts.dedupeSeam,
        computeSeamMad: false,
        patternPrefix: 'mobile/',
      });
      mobile = {
        dir: 'mobile',
        fps: mobileTier.fps,
        width: mobileTier.width,
        height: mobileTier.height,
        frameCount: mobileTier.frameCount,
        pattern: mobileTier.pattern,
        totalBytes: mobileTier.totalBytes,
        avgFrameBytes: mobileTier.avgFrameBytes,
        keyframeStops: mobileTier.keyframeStops,
        keyframeIndices: mobileTier.keyframeIndices,
      };
    }

    const desktopTotalMb = desktop.totalBytes / (1024 * 1024);
    const budgetOk = desktopTotalMb <= opts.maxBudgetMb;

    const manifest = {
      version: 1,
      fps: desktop.fps,
      width: desktop.width,
      height: desktop.height,
      frameCount: desktop.frameCount,
      pattern: desktop.pattern,
      totalBytes: desktop.totalBytes,
      avgFrameBytes: desktop.avgFrameBytes,
      budgetOk,
      keyframeStops: desktop.keyframeStops,
      keyframeIndices: desktop.keyframeIndices,
      seamDeltas: desktop.seamDeltas,
      mobile,
    };

    const manifestPath = path.join(outDir, 'manifest.json');
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    return {
      ok: true,
      command: 'extract',
      outDir,
      manifestPath,
      maxBudgetMb: opts.maxBudgetMb,
      desktopTotalMb: round3(desktopTotalMb),
      desktopAvgFrameKb: desktop.avgFrameKb,
      mobileTotalMb: mobile ? round3(mobile.totalBytes / (1024 * 1024)) : null,
      mobileAvgFrameKb: mobile ? round3(mobile.avgFrameBytes / 1024) : null,
      dedupeSeam: opts.dedupeSeam,
      clips: probedClips.map(({ file, width, height, duration, fps }) => ({
        file,
        width,
        height,
        duration,
        fps,
      })),
      manifest,
    };
  } finally {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
  }
}

function printUsage() {
  console.log(`Usage: node morph_sequence.mjs <subcommand> [options]

Subcommands:
  check-alignment   Verify outer-border camera lock between a master keyframe and branched keyframes
  extract           Extract seam-deduplicated desktop + mobile WebP sequences and emit manifest.json

check-alignment options:
  --master <path>               Master tripod-locked keyframe K1 (required)
  --targets <p1> [p2 ...]       One or more target keyframes K2..KN (space- or comma-separated, required)
  --border-pct <num>            Outer perimeter border width percentage to compare (default: 15)
  --max-mad <num>               Maximum allowed border MAD on 0..255 scale (default: 12.0)
  --json                        Emit machine-readable JSON output

extract options:
  --clips <c1> [c2 ...]         Ordered morph clips K1->K2, K2->K3, ... (space- or comma-separated, required)
  --out <dir>                   Output directory for frame_NNNN.webp and manifest.json (required)
  --fps <num>                   Desktop extraction FPS (default: 24)
  --width <int>                 Desktop output width in px; height auto-rounded even (default: 1280)
  --quality <num>               Desktop WebP quality 0..100 (default: 78)
  --mobile-width <int>          Mobile output width in px (default: 720)
  --mobile-fps <num>            Mobile extraction FPS (default: 16)
  --mobile-quality <num>        Mobile WebP quality 0..100 (default: 74)
  --no-mobile                   Skip generating <out>/mobile/ tier
  --no-dedupe-seam              Keep frame 0 of clips 2..K instead of dropping duplicate boundary frames
  --max-budget-mb <num>         Desktop payload budget ceiling in MiB for budgetOk (default: 16)
  --json                        Emit machine-readable JSON output

Examples:
  node morph_sequence.mjs check-alignment --master work/k1.png --targets work/k2.png work/k3.png
  node morph_sequence.mjs extract --clips work/m1.mp4 work/m2.mp4 work/m3.mp4 --out public/assets/morph`);
}

function parseCheckAlignmentArgs(argv) {
  const opts = {
    master: '',
    targets: [],
    borderPct: 15,
    maxMad: 12.0,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--master') {
      const val = argv[++i];
      if (!val || isFlagToken(val)) throw new Error('--master requires a file path.');
      opts.master = val;
    } else if (arg.startsWith('--master=')) {
      opts.master = arg.slice('--master='.length);
    } else if (arg === '--targets') {
      let consumed = 0;
      while (i + 1 < argv.length && !isFlagToken(argv[i + 1])) {
        opts.targets.push(...splitListArg(argv[++i]));
        consumed++;
      }
      if (consumed === 0) throw new Error('--targets requires at least one file path.');
    } else if (arg.startsWith('--targets=')) {
      opts.targets.push(...splitListArg(arg.slice('--targets='.length)));
    } else if (arg === '--border-pct') {
      opts.borderPct = parseNum(argv[++i], '--border-pct', 0, 50, true);
      if (opts.borderPct >= 50) throw new Error('Invalid --border-pct: must be strictly less than 50.');
    } else if (arg.startsWith('--border-pct=')) {
      opts.borderPct = parseNum(arg.slice('--border-pct='.length), '--border-pct', 0, 50, true);
      if (opts.borderPct >= 50) throw new Error('Invalid --border-pct: must be strictly less than 50.');
    } else if (arg === '--max-mad') {
      opts.maxMad = parseNum(argv[++i], '--max-mad', 0, 255);
    } else if (arg.startsWith('--max-mad=')) {
      opts.maxMad = parseNum(arg.slice('--max-mad='.length), '--max-mad', 0, 255);
    } else {
      throw new Error(`Unknown option for check-alignment: ${arg}`);
    }
  }

  if (!opts.help) {
    if (!opts.master) throw new Error('Missing required --master <path>.');
    if (opts.targets.length === 0) throw new Error('Missing required --targets <K2> [K3...].');
  }
  return opts;
}

function parseExtractArgs(argv) {
  const opts = {
    clips: [],
    out: '',
    fps: 24,
    width: 1280,
    quality: 78,
    mobileWidth: 720,
    mobileFps: 16,
    mobileQuality: 74,
    mobile: true,
    dedupeSeam: true,
    maxBudgetMb: 16,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--no-mobile') {
      opts.mobile = false;
    } else if (arg === '--no-dedupe-seam') {
      opts.dedupeSeam = false;
    } else if (arg === '--clips') {
      let consumed = 0;
      while (i + 1 < argv.length && !isFlagToken(argv[i + 1])) {
        opts.clips.push(...splitListArg(argv[++i]));
        consumed++;
      }
      if (consumed === 0) throw new Error('--clips requires at least one video file path.');
    } else if (arg.startsWith('--clips=')) {
      opts.clips.push(...splitListArg(arg.slice('--clips='.length)));
    } else if (arg === '--out') {
      const val = argv[++i];
      if (!val || isFlagToken(val)) throw new Error('--out requires a directory path.');
      opts.out = val;
    } else if (arg.startsWith('--out=')) {
      opts.out = arg.slice('--out='.length);
    } else if (arg === '--fps') {
      opts.fps = parseNum(argv[++i], '--fps', 0, 120, true);
    } else if (arg.startsWith('--fps=')) {
      opts.fps = parseNum(arg.slice('--fps='.length), '--fps', 0, 120, true);
    } else if (arg === '--width') {
      opts.width = parseIntOpt(argv[++i], '--width', 64, 7680);
    } else if (arg.startsWith('--width=')) {
      opts.width = parseIntOpt(arg.slice('--width='.length), '--width', 64, 7680);
    } else if (arg === '--quality') {
      opts.quality = parseNum(argv[++i], '--quality', 0, 100);
    } else if (arg.startsWith('--quality=')) {
      opts.quality = parseNum(arg.slice('--quality='.length), '--quality', 0, 100);
    } else if (arg === '--mobile-width') {
      opts.mobileWidth = parseIntOpt(argv[++i], '--mobile-width', 64, 3840);
    } else if (arg.startsWith('--mobile-width=')) {
      opts.mobileWidth = parseIntOpt(arg.slice('--mobile-width='.length), '--mobile-width', 64, 3840);
    } else if (arg === '--mobile-fps') {
      opts.mobileFps = parseNum(argv[++i], '--mobile-fps', 0, 120, true);
    } else if (arg.startsWith('--mobile-fps=')) {
      opts.mobileFps = parseNum(arg.slice('--mobile-fps='.length), '--mobile-fps', 0, 120, true);
    } else if (arg === '--mobile-quality') {
      opts.mobileQuality = parseNum(argv[++i], '--mobile-quality', 0, 100);
    } else if (arg.startsWith('--mobile-quality=')) {
      opts.mobileQuality = parseNum(arg.slice('--mobile-quality='.length), '--mobile-quality', 0, 100);
    } else if (arg === '--max-budget-mb') {
      opts.maxBudgetMb = parseNum(argv[++i], '--max-budget-mb', 0, Infinity, true);
    } else if (arg.startsWith('--max-budget-mb=')) {
      opts.maxBudgetMb = parseNum(arg.slice('--max-budget-mb='.length), '--max-budget-mb', 0, Infinity, true);
    } else {
      throw new Error(`Unknown option for extract: ${arg}`);
    }
  }

  if (!opts.help) {
    if (opts.clips.length === 0) throw new Error('Missing required --clips <c1.mp4> [c2.mp4 ...].');
    if (!opts.out) throw new Error('Missing required --out <dir>.');
  }
  return opts;
}

function main(argv) {
  const [subcommand, ...rest] = argv;
  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    printUsage();
    process.exit(0);
  }

  if (subcommand === 'check-alignment') {
    const opts = parseCheckAlignmentArgs(rest);
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    const report = runCheckAlignment(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(
        `Alignment check (master: ${path.basename(report.master)}, border: ${report.borderPct}%, max MAD: ${report.maxMad})`
      );
      for (const r of report.results) {
        console.log(`  [${r.status}] ${r.file} — border MAD = ${r.mad.toFixed(3)}`);
      }
      console.log(`Result: ${report.ok ? 'PASS' : 'FAIL'}`);
    }
    process.exit(report.ok ? 0 : 1);
  }

  if (subcommand === 'extract') {
    const opts = parseExtractArgs(rest);
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    const report = runExtract(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const m = report.manifest;
      console.log(
        `Extracted desktop: ${m.frameCount} frames (${m.width}x${m.height} @ ${m.fps}fps, ${report.desktopTotalMb} MiB, avg ${report.desktopAvgFrameKb} KiB/frame)`
      );
      if (m.mobile) {
        console.log(
          `Extracted mobile:  ${m.mobile.frameCount} frames (${m.mobile.width}x${m.mobile.height} @ ${m.mobile.fps}fps, ${report.mobileTotalMb} MiB, avg ${report.mobileAvgFrameKb} KiB/frame)`
        );
      }
      console.log(`Keyframe stops:    [${m.keyframeStops.join(', ')}] (indices: [${m.keyframeIndices.join(', ')}])`);
      if (m.seamDeltas.length > 0) {
        const seamSummary = m.seamDeltas
          .map((s) => `${s.fromClip}->${s.toClip}: MAD=${s.mad.toFixed(3)}`)
          .join('; ');
        console.log(`Seam continuity:   ${seamSummary}`);
      }
      console.log(
        `Budget (${report.maxBudgetMb} MiB):  ${m.budgetOk ? 'PASS' : 'WARN (over budget — reduce --fps, --width, or --quality)'}`
      );
      console.log(`Manifest written:  ${report.manifestPath}`);
    }
    process.exit(0);
  }

  throw new Error(`Unknown subcommand "${subcommand}". Expected "check-alignment" or "extract". Run with --help.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
