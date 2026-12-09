#!/usr/bin/env node
/**
 * nano-banana-assets — Design-System & Visual-Slot Auditor (Zero-Refactor)
 *
 * Scans an existing frontend codebase (zero external dependencies) and optionally
 * inspects a live dev server via Playwright (--url) to produce:
 *   1. Extracted Design-System DNA (DESIGN.md, CSS :root/@theme tokens, palette, fonts)
 *   2. Ranked KEEP-vs-UPGRADE Visual Slot Manifest with exact file:line, NB3 mode
 *      (Mode A Cutout | Mode B Plate/Texture | Mode C Layered SVG/Spot | Mode D Relight),
 *      recommended aspect ratio, and estimated 0-credit Flow calls (2K / High / x2).
 *
 * Usage:
 *   node audit_slots.mjs [--root <dir>] [--url <http://...>] [--out <manifest.json>] [--json] [--max-slots <n>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.svelte-kit',
  '.astro', '.vercel', '.turbo', '.cache', 'coverage', 'scratch', 'out',
  '.agents', '.claude', '.codex', '.harness', '.impeccable', 'vendor', '__pycache__',
]);

const CODE_EXTS = new Set(['.tsx', '.jsx', '.ts', '.js', '.mjs', '.vue', '.svelte', '.astro', '.html', '.htm']);
const STYLE_EXTS = new Set(['.css', '.scss', '.sass', '.less']);
const ASSET_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.svg', '.gif']);

const FLOW_RATIOS = [
  { label: '21:9', value: 21 / 9 },
  { label: '16:9', value: 16 / 9 },
  { label: '3:2', value: 3 / 2 },
  { label: '4:3', value: 4 / 3 },
  { label: '1:1', value: 1 },
  { label: '3:4', value: 3 / 4 },
  { label: '2:3', value: 2 / 3 },
  { label: '9:16', value: 9 / 16 },
];

function snapAspectRatio(width, height) {
  if (!width || !height || width <= 0 || height <= 0) return '16:9';
  const ratio = width / height;
  let best = FLOW_RATIOS[1];
  let bestDist = Infinity;
  for (const cand of FLOW_RATIOS) {
    const d = Math.abs(Math.log(ratio / cand.value));
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best.label;
}

function parseArgs(argv) {
  const args = { root: '.', url: null, out: null, json: false, maxSlots: 12 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--help' || k === '-h') {
      console.log([
        'Usage: node audit_slots.mjs [options]',
        '  --root <dir>       Project directory to audit (default: .)',
        '  --url <url>        Optional live preview URL for Playwright DOM slot measurements',
        '  --out <path>       Write full structured JSON manifest to file',
        '  --json             Print JSON instead of Markdown summary to stdout',
        '  --max-slots <n>    Maximum ranked upgrade slots to list (default: 12)',
      ].join('\n'));
      process.exit(0);
    } else if (k === '--root' && argv[i + 1]) {
      args.root = argv[++i];
    } else if (k === '--url' && argv[i + 1]) {
      args.url = argv[++i];
    } else if (k === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    } else if (k === '--json') {
      args.json = true;
    } else if (k === '--max-slots' && argv[i + 1]) {
      args.maxSlots = Math.max(1, parseInt(argv[++i], 10) || 12);
    } else {
      throw new Error(`Unknown option: ${k}`);
    }
  }
  return args;
}

function walkFiles(dir, out = { code: [], styles: [], assets: [], designDocs: [] }) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      walkFiles(path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      const full = path.join(dir, entry.name);
      const ext = path.extname(entry.name).toLowerCase();
      const lower = entry.name.toLowerCase();
      if (lower === 'design.md' || lower === 'product.md' || lower.startsWith('tailwind.config.')) {
        out.designDocs.push(full);
      } else if (STYLE_EXTS.has(ext)) {
        out.styles.push(full);
      } else if (CODE_EXTS.has(ext)) {
        out.code.push(full);
      } else if (ASSET_EXTS.has(ext)) {
        out.assets.push(full);
      }
    }
  }
  return out;
}

function extractDesignDna(rootDir, files) {
  const cssVars = {};
  const hexCounts = new Map();
  const fonts = new Set();
  let hasDarkMode = false;
  let hasDesignMd = false;
  let frameworkHints = new Set();

  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      for (const fw of ['next', 'react', 'vite', 'tailwindcss', 'astro', 'vue', 'svelte', 'three', 'gsap']) {
        if (deps[fw]) frameworkHints.add(fw);
      }
    } catch { /* ignore invalid package.json */ }
  }

  for (const f of files.designDocs) {
    if (path.basename(f).toLowerCase() === 'design.md') hasDesignMd = true;
    const text = safeRead(f);
    collectHexAndFonts(text, hexCounts, fonts);
  }

  for (const f of files.styles) {
    const text = safeRead(f);
    if (/prefers-color-scheme:\s*dark|\.dark\b|data-theme=["']dark["']/i.test(text)) {
      hasDarkMode = true;
    }
    const varRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}{]+);/g;
    let m;
    while ((m = varRe.exec(text)) !== null) {
      const name = m[1].trim();
      const val = m[2].trim();
      if (Object.keys(cssVars).length < 40 && /color|bg|surface|ink|fg|accent|brand|primary|font|radius/i.test(name)) {
        cssVars[name] = val;
      }
    }
    collectHexAndFonts(text, hexCounts, fonts);
  }

  for (const f of files.code.slice(0, 80)) {
    const text = safeRead(f);
    if (/\bdark:/.test(text)) hasDarkMode = true;
    collectHexAndFonts(text, hexCounts, fonts);
  }

  const topHex = [...hexCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([hex, count]) => ({ hex, count }));

  return {
    hasDesignMd,
    hasDarkMode,
    frameworks: [...frameworkHints],
    topHex,
    fonts: [...fonts].slice(0, 8),
    keyCssVars: cssVars,
    existingAssetCount: files.assets.length,
  };
}

function collectHexAndFonts(text, hexCounts, fonts) {
  if (!text) return;
  const hexRe = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  let m;
  while ((m = hexRe.exec(text)) !== null) {
    const h = m[0].toUpperCase();
    hexCounts.set(h, (hexCounts.get(h) || 0) + 1);
  }
  const fontRe = /font-family\s*:\s*([^;}\n]+)|fonts\.googleapis\.com\/css2\?family=([^&"'\s]+)/gi;
  while ((m = fontRe.exec(text)) !== null) {
    const raw = (m[1] || m[2] || '').split(',')[0].split(':')[0].replace(/['"+]/g, ' ').trim();
    if (raw && raw.length >= 3 && raw.length <= 40 && !/^(inherit|sans-serif|serif|monospace|system-ui|var\()/i.test(raw)) {
      fonts.add(raw);
    }
  }
}

function safeRead(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 512 * 1024) return '';
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function scanStaticSlots(rootDir, files) {
  const slots = [];
  const keepNotes = { smallUiIcons: 0, localImages: 0, chartsOrTables: 0 };
  const seen = new Set();

  const addSlot = (slot) => {
    const key = `${slot.file}:${slot.category}:${Math.floor(slot.line / 12)}`;
    if (seen.has(key)) return;
    seen.add(key);
    slots.push(slot);
  };

  for (const fullPath of files.code) {
    const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const text = safeRead(fullPath);
    if (!text) continue;

    // Count KEEP surfaces honestly
    const smallSvgMatches = text.match(/<svg[^>]{0,200}(?:w-[3-8]\b|h-[3-8]\b|size=\{?(?:14|16|18|20|24)\}?|width=["']?(?:14|16|18|20|24)["']?)/gi);
    if (smallSvgMatches) keepNotes.smallUiIcons += smallSvgMatches.length;
    if (/\blucide-react\b|\b@heroicons\b|\b@tabler\/icons\b/.test(text)) keepNotes.smallUiIcons += 1;
    if (/\brecharts\b|\bchart\.js\b|\b@tanstack\/react-table\b|<table\b/i.test(text)) keepNotes.chartsOrTables += 1;

    // 1. Placeholder / generic stock / broken images -> P0
    const stockRe = /(https?:\/\/(?:images\.unsplash\.com|images\.pexels\.com|via\.placeholder\.com|placehold\.co|picsum\.photos|dummyimage\.com|loremflickr\.com)[^\s"'`)]*|\/placeholder[a-z0-9._-]*\.(?:png|jpg|jpeg|svg|webp))/gi;
    let m;
    while ((m = stockRe.exec(text)) !== null) {
      const line = lineNumberAt(text, m.index);
      const ctx = text.slice(Math.max(0, m.index - 180), Math.min(text.length, m.index + 180));
      const isHero = /hero|banner|cover|jumbotron|splash/i.test(ctx) || /hero/i.test(rel);
      addSlot({
        id: `stock-${slots.length + 1}`,
        priority: 'P0',
        category: 'stock-or-placeholder-img',
        file: rel,
        line,
        evidence: m[0].slice(0, 96),
        recommendedMode: isHero ? 'Mode B (Sightline Plate) or Mode D (Isolated Relight)' : 'Mode B (Plate) or Mode A (RGBA Cutout)',
        aspectRatio: isHero ? '16:9' : '4:3',
        rationale: 'Replaces generic stock/placeholder URL with palette-locked Nano Banana 3 asset.',
        estimatedFlowCalls: isHero ? 1 : 1,
      });
    }

    // 2. Decorative CSS gradient / blur-orb placeholder boxes -> P0/P1
    const blobRe = /<(?:div|section|aside)[^>]{0,260}(?:bg-gradient-to-[a-z]+[^>]{0,160}blur-(?:2xl|3xl)|blur-(?:2xl|3xl)[^>]{0,160}bg-(?:purple|violet|indigo|fuchsia|pink|cyan)|aspect-(?:video|square|\[4\/3\]|\[16\/9\])[^>]{0,160}bg-gradient-to-)/gi;
    while ((m = blobRe.exec(text)) !== null) {
      const line = lineNumberAt(text, m.index);
      const isHero = /hero|landing|banner/i.test(rel) || line < 90;
      addSlot({
        id: `gradient-placeholder-${slots.length + 1}`,
        priority: isHero ? 'P0' : 'P1',
        category: 'css-gradient-or-orb-placeholder',
        file: rel,
        line,
        evidence: m[0].replace(/\s+/g, ' ').slice(0, 100),
        recommendedMode: isHero ? 'Mode B (Sightline Plate) or Mode A (RGBA Cutout)' : 'Mode B (Subtle Texture / Plate)',
        aspectRatio: /aspect-square/i.test(m[0]) ? '1:1' : '16:9',
        rationale: 'Replaces generic CSS gradient blob/orb container with cohesive art-directed imagery.',
        estimatedFlowCalls: 1,
      });
    }

    // 3. Oversized inline SVG artwork (>= 96px) -> Mode C (Layered SVG / Spot Art)
    const bigSvgRe = /<svg\b([^>]{0,300})>/gi;
    while ((m = bigSvgRe.exec(text)) !== null) {
      const attrs = m[1];
      const wMatch = attrs.match(/\bwidth=["']?(\d+)(?:px)?["']?/i);
      const hMatch = attrs.match(/\bheight=["']?(\d+)(?:px)?["']?/i);
      const twSize = attrs.match(/\b(?:w|h)-(?:24|28|32|36|40|44|48|52|56|60|64|72|80|96|\[(?:[1-9]\d{2,})px\])\b/);
      const vbMatch = attrs.match(/viewBox=["'][\d.\s-]+?\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)["']/i);
      const w = wMatch ? parseInt(wMatch[1], 10) : (vbMatch ? parseFloat(vbMatch[1]) : 0);
      const h = hMatch ? parseInt(hMatch[1], 10) : (vbMatch ? parseFloat(vbMatch[2]) : 0);
      const looksSmallIcon = /\b(?:w|h)-(?:3|3\.5|4|5|6|7|8)\b/.test(attrs) || (w > 0 && w <= 36 && h > 0 && h <= 36);
      if (!looksSmallIcon && (twSize || w >= 96 || h >= 96)) {
        const line = lineNumberAt(text, m.index);
        addSlot({
          id: `inline-svg-${slots.length + 1}`,
          priority: 'P1',
          category: 'oversized-inline-svg',
          file: rel,
          line,
          evidence: `<svg ${attrs.replace(/\s+/g, ' ').trim().slice(0, 88)}>`,
          recommendedMode: 'Mode C (Palette-Tokenized Layered SVG / Spot Art)',
          aspectRatio: w && h ? snapAspectRatio(w, h) : '1:1',
          rationale: 'Large inline SVG illustration can be elevated with palette-locked Nano Banana 3 layered SVG or spot cutout.',
          estimatedFlowCalls: 1,
        });
      }
    }

    // 4. Empty states / 404 / onboarding missing visual art -> Mode C
    const emptyRe = /(?:empty[\s_-]?state|no\s+(?:results|items|projects|data|records)\s+(?:yet|found)|nothing\s+here\s+yet|page\s+not\s+found)/gi;
    while ((m = emptyRe.exec(text)) !== null) {
      const ctx = text.slice(Math.max(0, m.index - 220), Math.min(text.length, m.index + 220));
      if (!/<img\b|\/assets\/nb3\//i.test(ctx)) {
        const line = lineNumberAt(text, m.index);
        addSlot({
          id: `empty-state-${slots.length + 1}`,
          priority: 'P1',
          category: 'unillustrated-empty-state',
          file: rel,
          line,
          evidence: m[0],
          recommendedMode: 'Mode C (Spot Illustration / Layered SVG)',
          aspectRatio: '4:3',
          rationale: 'Unillustrated empty/error state benefits from a crisp palette-matched spot illustration.',
          estimatedFlowCalls: 1,
        });
      }
    }

    // 5. Hero focal slot candidate (when hero uses no real image or generic static image)
    if (/hero/i.test(rel) || /<h1\b/i.test(text)) {
      const hasRealNb3 = /\/assets\/nb3\/|RelightCanvas/i.test(text);
      const hasAnyImg = /<img\b|backgroundImage|background-image/i.test(text);
      if (!hasRealNb3 && !hasAnyImg && text.length > 350) {
        const h1Idx = text.search(/<h1\b/i);
        addSlot({
          id: `hero-slot-${slots.length + 1}`,
          priority: 'P0',
          category: 'text-only-or-flat-hero-slot',
          file: rel,
          line: h1Idx >= 0 ? lineNumberAt(text, h1Idx) : 1,
          evidence: `Hero component (${rel}) has no raster/editorial focal asset`,
          recommendedMode: 'Mode A (RGBA Cutout) or Mode B (Sightline Plate) [+ optional Mode D Relight]',
          aspectRatio: '16:9',
          rationale: 'Existing hero container can accept a drop-in focal cutout or sightline-locked backdrop without refactoring layout.',
          estimatedFlowCalls: 1,
        });
      }
    }
  }

  keepNotes.localImages = files.assets.length;
  const rank = { P0: 0, P1: 1, P2: 2 };
  slots.sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
  return { slots, keepNotes };
}

async function enrichFromLiveUrl(url) {
  let chromium;
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const candidatePaths = [
    path.resolve(scriptDir, '../../playwright-skill/node_modules/playwright'),
    'playwright',
    path.resolve(process.cwd(), '.claude/skills/playwright-skill/node_modules/playwright'),
    path.resolve(process.cwd(), '.claude/skills/playwright-skill/node_modules/playwright'),
    path.resolve(process.cwd(), '.claude/skills/playwright-skill/node_modules/playwright'),
  ];
  for (const mod of candidatePaths) {
    try {
      const pw = require(mod);
      if (pw?.chromium) { chromium = pw.chromium; break; }
    } catch { /* try next */ }
  }
  if (!chromium) {
    return { available: false, reason: 'Playwright module not found locally; skipped live DOM pass.' };
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(400);

    const domData = await page.evaluate(() => {
      const bodyStyle = getComputedStyle(document.body);
      const parseRgb = (str) => {
        const m = String(str).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [+m[1], +m[2], +m[3]] : [255, 255, 255];
      };
      const luma = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const pageBg = parseRgb(bodyStyle.backgroundColor);
      const pageTone = luma(pageBg) < 0.45 ? 'dark' : 'light';

      const mediaSlots = [];
      const imgs = Array.from(document.querySelectorAll('img, picture, svg, [class*="hero"], [class*="banner"]'));
      for (const el of imgs.slice(0, 60)) {
        const r = el.getBoundingClientRect();
        if (r.width < 80 || r.height < 80) continue;
        const tag = el.tagName.toLowerCase();
        const src = tag === 'img' ? (el.getAttribute('src') || '') : '';
        const broken = tag === 'img' ? (!el.complete || el.naturalWidth === 0) : false;
        const st = getComputedStyle(el);
        mediaSlots.push({
          tag,
          id: el.id || null,
          className: String(el.className || '').slice(0, 80),
          src: src.slice(0, 100),
          broken,
          width: Math.round(r.width),
          height: Math.round(r.height),
          top: Math.round(r.top),
          left: Math.round(r.left),
          bgColor: st.backgroundColor,
          hasBgImage: st.backgroundImage !== 'none',
        });
      }

      const h1 = document.querySelector('h1');
      const h1Rect = h1 ? h1.getBoundingClientRect() : null;
      return {
        title: document.title,
        pageTone,
        bodyBg: bodyStyle.backgroundColor,
        bodyFont: bodyStyle.fontFamily,
        h1Font: h1 ? getComputedStyle(h1).fontFamily : null,
        h1Box: h1Rect ? {
          xPct: Math.round((h1Rect.left / window.innerWidth) * 100),
          yPct: Math.round((h1Rect.top / window.innerHeight) * 100),
          wPct: Math.round((h1Rect.width / window.innerWidth) * 100),
          hPct: Math.round((h1Rect.height / window.innerHeight) * 100),
        } : null,
        mediaSlots,
      };
    });

    const slotsWithRatios = domData.mediaSlots.map((s) => ({
      ...s,
      snappedRatio: snapAspectRatio(s.width, s.height),
      target2xPx: `${Math.min(2720, s.width * 2)}x${Math.min(1530, s.height * 2)}`,
    }));

    return { available: true, ...domData, mediaSlots: slotsWithRatios };
  } finally {
    await browser.close();
  }
}

function buildStyleAnchorDraft(dna, liveDom) {
  const palette = dna.topHex.slice(0, 4).map((h) => h.hex).join(', ') || 'existing :root surface/ink/accent tokens';
  const tone = liveDom?.pageTone || (dna.hasDarkMode ? 'dual light/dark' : 'single-theme');
  return `Cohesive editorial visuals matched to ${tone} surface DNA using exact palette (${palette}), consistent soft directional studio lighting, clean edges, zero stock gloss, zero neon AI gradients, zero baked-in UI text.`;
}

function renderMarkdown(report, maxSlots) {
  const topSlots = report.upgradeSlots.slice(0, maxSlots);
  const estCalls = topSlots.reduce((sum, s) => sum + (s.estimatedFlowCalls || 1), 0);
  const lines = [
    '# Nano Banana Assets — Zero-Refactor Visual Slot Audit',
    '',
    '## 1. Extracted Design-System DNA',
    `- **Root:** \`${report.root}\``,
    `- **Stack:** ${report.designDna.frameworks.length ? report.designDna.frameworks.join(', ') : 'static / custom'} | **DESIGN.md:** ${report.designDna.hasDesignMd ? 'present' : 'not found'} | **Dark mode:** ${report.designDna.hasDarkMode ? 'yes' : 'single-theme'}`,
    `- **Top HEX Palette:** ${report.designDna.topHex.slice(0, 6).map((h) => `\`${h.hex}\` (${h.count})`).join(', ') || 'none detected'}`,
    `- **Fonts:** ${report.designDna.fonts.join(', ') || 'inspect CSS'}`,
    `- **Draft Style Anchor:** ${report.styleAnchorDraft}`,
    `- **KEEP Surfaces (Untouched):** ${report.keepSummary.smallUiIcons} small UI icons/packs, ${report.keepSummary.localImages} existing local media files, ${report.keepSummary.chartsOrTables} chart/table surfaces`,
    '',
  ];

  if (report.liveDom?.available) {
    lines.push(
      '## 2. Live DOM Geometry (`1440x900`)',
      `- **Page Tone:** \`${report.liveDom.pageTone}\` (\`${report.liveDom.bodyBg}\`) | **Measured Media Containers (>=80px):** ${report.liveDom.mediaSlots.length}`,
      report.liveDom.h1Box
        ? `- **Existing H1 Sightline Box:** left ${report.liveDom.h1Box.xPct}%, top ${report.liveDom.h1Box.yPct}%, size ${report.liveDom.h1Box.wPct}% x ${report.liveDom.h1Box.hPct}% (reserve calm negative space here for Mode B hero backdrops)`
        : '- **Existing H1 Sightline Box:** none detected above fold',
      '',
    );
  }

  lines.push(
    `## ${report.liveDom?.available ? '3' : '2'}. Ranked Slot Upgrade Manifest (${topSlots.length} of ${report.upgradeSlots.length} candidates | Est. ${estCalls} Flow \`2K / High / x2\` calls @ \`0\` credits)`,
    '',
  );

  if (topSlots.length === 0) {
    lines.push('No obvious placeholder images, gradient orbs, oversized inline SVGs, or empty states detected statically. Inspect the live UI with `--url` or confirm whether any specific section needs a custom editorial upgrade.');
  } else {
    lines.push('| # | Pri | Slot Location | Smell | Recommended NB3 Mode | Aspect |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    topSlots.forEach((s, i) => {
      lines.push(`| ${i + 1} | ${s.priority} | \`${s.file}:${s.line}\` | ${s.category} | ${s.recommendedMode} | \`${s.aspectRatio}\` |`);
    });
  }

  lines.push(
    '',
    '> **Approval Gate:** Approve, trim, or reorder slots above before generating assets (cap Flow at `2K / High / x2`, pick best `1` of `2`, `0` credits).',
  );
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rootDir = path.resolve(args.root);
  if (!fs.existsSync(rootDir)) {
    throw new Error(`Root directory does not exist: ${rootDir}`);
  }

  const files = walkFiles(rootDir);
  const designDna = extractDesignDna(rootDir, files);
  const { slots, keepNotes } = scanStaticSlots(rootDir, files);
  const liveDom = args.url ? await enrichFromLiveUrl(args.url) : null;

  if (liveDom?.available) {
    for (const m of liveDom.mediaSlots) {
      if (m.broken) {
        slots.unshift({
          id: `live-broken-${slots.length + 1}`,
          priority: 'P0',
          category: 'broken-live-image',
          file: args.url,
          line: 1,
          evidence: `Broken <img> (${m.width}x${m.height}) src=${m.src || '<empty>'}`,
          recommendedMode: 'Mode B (Plate) or Mode A (RGBA Cutout)',
          aspectRatio: m.snappedRatio,
          target2xPx: m.target2xPx,
          rationale: 'Live rendered image failed to load (naturalWidth === 0).',
          estimatedFlowCalls: 1,
        });
      }
    }
  }

  const report = {
    root: rootDir,
    auditedAt: new Date().toISOString(),
    designDna,
    styleAnchorDraft: buildStyleAnchorDraft(designDna, liveDom),
    keepSummary: keepNotes,
    liveDom,
    upgradeSlots: slots,
  };

  if (args.out) {
    const outPath = path.resolve(args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderMarkdown(report, args.maxSlots));
  }
}

main().catch((err) => {
  console.error(`audit_slots error: ${err.message}`);
  process.exit(1);
});
