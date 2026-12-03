const { spawnSync } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function getExtraHeadersFromEnv() {
  const name = process.env.PW_HEADER_NAME;
  const value = process.env.PW_HEADER_VALUE;
  if (name && value) return { [name]: value };

  if (!process.env.PW_EXTRA_HEADERS) return null;
  try {
    const headers = JSON.parse(process.env.PW_EXTRA_HEADERS);
    if (headers && typeof headers === 'object' && !Array.isArray(headers)) return headers;
    console.warn('PW_EXTRA_HEADERS must be a JSON object; ignoring it.');
  } catch (error) {
    console.warn(`Failed to parse PW_EXTRA_HEADERS: ${error.message}`);
  }
  return null;
}

async function launchBrowser(browserType = process.env.PW_BROWSER || 'chromium', options = {}) {
  const playwright = require('playwright');
  const browser = playwright[browserType];
  if (!browser) throw new Error(`Invalid browser type: ${browserType}`);

  const origLaunch = browser._origLaunch || browser.launch.bind(browser);
  const headlessValue = process.env.PW_HEADLESS || process.env.HEADLESS || 'false';
  // Chromium refuses to start as root without --no-sandbox; only add it there
  const needsNoSandbox = browserType === 'chromium' && process.getuid?.() === 0;
  const launchOptions = {
    headless: headlessValue !== 'false',
    slowMo: Number(process.env.SLOW_MO) || 0,
    ...(process.env.PW_CHANNEL && { channel: process.env.PW_CHANNEL }),
    ...(process.env.PW_EXECUTABLE_PATH && { executablePath: process.env.PW_EXECUTABLE_PATH }),
    ...options,
    ...(needsNoSandbox && { args: ['--no-sandbox', ...(options.args ?? [])] }),
  };
  try {
    return await origLaunch(launchOptions);
  } catch (error) {
    if (
      browserType === 'chromium' &&
      !launchOptions.channel &&
      !launchOptions.executablePath &&
      (error.message.includes("Executable doesn't exist") ||
        error.message.includes('npx playwright install') ||
        error.code === 'ENOENT')
    ) {
      const channelErrors = [];
      for (const channel of ['chrome', 'msedge']) {
        try {
          return await origLaunch({ ...launchOptions, channel });
        } catch (chErr) {
          channelErrors.push(`${channel}: ${chErr.message}`);
        }
      }
      if (channelErrors.length) error.message += ` (Fallback attempts: ${channelErrors.join('; ')})`;
    }
    throw error;
  }
}

async function connectWarmBrowser(options = {}) {
  const playwright = require('playwright');
  let cdpUrl = options.cdpUrl || options.cdp || process.env.PW_CDP_URL || null;
  if (!cdpUrl) {
    try {
      const daemon = require(path.resolve(__dirname, 'daemon.js'));
      const skillDir = options.skillDir || process.env.PW_SKILL_DIR || path.resolve(__dirname, '..');
      const state = daemon.readDaemonState(skillDir);
      if (state && state.cdpUrl && daemon.isProcessAlive(state.pid)) {
        cdpUrl = state.cdpUrl;
      } else if (options.autoStart) {
        const started = await daemon.ensureDaemon({ skillDir });
        cdpUrl = started.cdpUrl;
      }
    } catch {
      // Fall through if daemon state unavailable
    }
  }
  if (!cdpUrl) {
    throw new Error('No warm browser CDP URL available. Start the daemon with `node run.js --daemon start` or pass { autoStart: true }.');
  }
  return playwright.chromium.connectOverCDP(cdpUrl);
}

async function createContext(browser, options = {}) {
  const headers = { ...getExtraHeadersFromEnv(), ...options.extraHTTPHeaders };
  const contextOptions = {
    viewport: { width: 1280, height: 720 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
    ...options,
    ...(Object.keys(headers).length > 0 && { extraHTTPHeaders: headers }),
  };
  delete contextOptions.mobile;
  return browser.newContext(contextOptions);
}

async function captureScreenshotFast(page, cdpSession, filePath, options = {}) {
  const format = String(options.format || 'png-fast').toLowerCase();
  const fullPage = options.fullPage !== false;
  const dir = path.dirname(filePath);
  if (dir) fs.mkdirSync(dir, { recursive: true });

  if (format === 'png') {
    await page.screenshot({ path: filePath, fullPage });
    return filePath;
  }

  let session = cdpSession || null;
  let createdSession = false;
  try {
    if (!session && typeof page.context === 'function') {
      const ctx = page.context();
      if (ctx && typeof ctx.newCDPSession === 'function') {
        session = await ctx.newCDPSession(page);
        createdSession = true;
      }
    }
    if (session) {
      const params = format === 'jpeg' || format === 'jpg'
        ? {
            format: 'jpeg',
            quality: Number.isFinite(options.quality) ? options.quality : 82,
            optimizeForSpeed: true,
            captureBeyondViewport: fullPage,
            fromSurface: true,
          }
        : {
            format: 'png',
            optimizeForSpeed: true,
            captureBeyondViewport: fullPage,
            fromSurface: true,
          };
      const res = await session.send('Page.captureScreenshot', params);
      if (res && res.data) {
        await fs.promises.writeFile(filePath, Buffer.from(res.data, 'base64'));
        return filePath;
      }
    }
  } catch {
    // Fallback to standard Playwright screenshot on non-Chromium or unsupported target
  } finally {
    if (createdSession && session) {
      await session.detach().catch(() => {});
    }
  }

  await page.screenshot({
    path: filePath,
    fullPage,
    type: format === 'jpeg' || format === 'jpg' ? 'jpeg' : 'png',
    ...(format === 'jpeg' || format === 'jpg' ? { quality: Number.isFinite(options.quality) ? options.quality : 82 } : {}),
  });
  return filePath;
}

async function takeScreenshot(page, name, options = {}) {
  const { directory, path: customPath, format, cdpSession, ...screenshotOptions } = options;
  let filename = customPath;
  const ext = format === 'jpeg' || format === 'jpg' ? 'jpg' : 'png';
  if (!filename) {
    const outputDirectory = directory || process.env.PW_ARTIFACT_DIR || os.tmpdir();
    fs.mkdirSync(outputDirectory, { recursive: true });
    filename = path.join(outputDirectory, `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`);
  }
  if (format === 'png-fast' || format === 'jpeg' || format === 'jpg') {
    await captureScreenshotFast(page, cdpSession, filename, {
      format,
      fullPage: screenshotOptions.fullPage !== false,
      quality: screenshotOptions.quality,
    });
  } else {
    await page.screenshot({ path: filename, fullPage: screenshotOptions.fullPage !== false, ...screenshotOptions });
  }
  console.log(`Screenshot saved: ${filename}`);
  return filename;
}

async function handleCookieBanner(page, timeout = 3000) {
  const selectors = [
    'button:has-text("Accept")',
    'button:has-text("Accept all")',
    'button:has-text("OK")',
    'button:has-text("Got it")',
    'button:has-text("I agree")',
    '.cookie-accept',
    '#cookie-accept',
    '[data-testid="cookie-accept"]',
  ];
  for (const selector of selectors) {
    try {
      await page.locator(selector).filter({ visible: true }).first().click({ timeout: timeout / selectors.length });
      console.log('Cookie banner dismissed');
      return true;
    } catch {
      // Try the next common selector.
    }
  }
  return false;
}

const DEFAULT_DEV_PORTS = [3000, 3001, 3002, 4321, 5173, 5174, 8080, 8000, 8787, 4200, 5000, 9000, 1234, 80];
const DEFAULT_AUDIT_VIEWPORTS = [
  { w: 375, h: 667 },
  { w: 768, h: 1024 },
  { w: 1280, h: 800 },
];
const FIVE_AUDIT_VIEWPORTS = [
  { w: 320, h: 568 },
  { w: 375, h: 667 },
  { w: 768, h: 1024 },
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
];
const DEFAULT_HEIGHT_BY_WIDTH = {
  320: 568,
  375: 667,
  390: 844,
  414: 896,
  768: 1024,
  1024: 768,
  1280: 800,
  1440: 900,
  1920: 1080,
};

function probeTcpPort(host, port, timeoutMs = 150) {
  return new Promise(resolve => {
    let settled = false;
    const done = ok => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(ok);
    };
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => done(false), timeoutMs);
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
  });
}

function probeHttpHead(hostname, port, timeoutMs = 200) {
  return new Promise(resolve => {
    let settled = false;
    const done = ok => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const request = http.request({ hostname, port, path: '/', method: 'HEAD', timeout: timeoutMs }, response => {
      const ok = typeof response.statusCode === 'number' && response.statusCode < 500;
      response.resume();
      done(ok);
    });
    const timer = setTimeout(() => {
      request.destroy();
      done(false);
    }, timeoutMs);
    request.on('error', () => done(false));
    request.on('timeout', () => {
      request.destroy();
      done(false);
    });
    request.end();
  });
}

async function detectDevServers(customPorts = []) {
  const ports = [...new Set(
    [...DEFAULT_DEV_PORTS, ...customPorts]
      .map(port => Number(port))
      .filter(port => Number.isInteger(port) && port > 0 && port <= 65535)
  )];

  // Stage 1: parallel TCP reachability probe on 127.0.0.1 & ::1 (150ms cap)
  const tcpOpenPorts = [];
  await Promise.all(ports.map(async port => {
    const [v4, v6] = await Promise.all([
      probeTcpPort('127.0.0.1', port, 150),
      probeTcpPort('::1', port, 150),
    ]);
    if (v4 || v6) {
      tcpOpenPorts.push({ port, v4, v6 });
    }
  }));

  if (tcpOpenPorts.length === 0) return [];

  // Stage 2: HTTP HEAD (200ms cap) ONLY on TCP-open ports
  const servers = [];
  await Promise.all(tcpOpenPorts.map(async ({ port, v4 }) => {
    const [localhostOk, ipv4Ok] = await Promise.all([
      probeHttpHead('localhost', port, 200),
      v4 ? probeHttpHead('127.0.0.1', port, 200) : Promise.resolve(false),
    ]);
    if (localhostOk) {
      servers.push({ port, url: `http://localhost:${port}` });
    } else if (ipv4Ok) {
      servers.push({ port, url: `http://127.0.0.1:${port}` });
    }
  }));

  return servers.sort((a, b) => a.port - b.port).map(entry => entry.url);
}

async function resolveTargetUrl(options = {}) {
  if (process.env.URL) return process.env.URL;
  if (options.url) return options.url;

  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const activeServers = await detectDevServers(options.ports || []);

  if (activeServers.length) {
    const webRoots = ['htdocs', 'www', 'public_html', 'html'];
    const lowerCwd = cwd.toLowerCase();

    for (const root of webRoots) {
      const idx = lowerCwd.lastIndexOf(root);
      if (idx !== -1) {
        const sub = cwd.slice(idx + root.length).split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/');
        let entry = '';
        for (const file of ['index.php', 'index.html', 'default.html']) {
          if (fs.existsSync(path.join(cwd, file))) {
            entry = file;
            break;
          }
        }
        const apacheServer = activeServers.find(s => s.endsWith(':80')) || activeServers.find(s => s.endsWith(':8080'));
        if (apacheServer) {
          const base = apacheServer.replace(/:80$/, '');
          const pathPart = sub ? `/${sub}` : '';
          const filePart = entry ? `/${entry}` : '/';
          return `${base}${pathPart}${filePart}`.replace(/\/+/g, '/').replace(':/', '://');
        }
      }
    }

    return activeServers[0];
  }

  for (const file of ['index.html', 'index.htm']) {
    const localFile = path.join(cwd, file);
    if (fs.existsSync(localFile)) {
      return `file://${path.resolve(localFile).replace(/\\/g, '/')}`;
    }
  }

  return null;
}

function parseViewportsSpec(spec) {
  if (!spec) return DEFAULT_AUDIT_VIEWPORTS;
  if (Array.isArray(spec)) return normalizeAuditViewports(spec);

  const trimmed = String(spec).trim().toLowerCase();
  if (trimmed === '5') return FIVE_AUDIT_VIEWPORTS.map(v => ({ ...v }));
  if (trimmed === '3') return DEFAULT_AUDIT_VIEWPORTS.map(v => ({ ...v }));

  const parsed = [];
  for (const token of trimmed.split(/[,\s]+/).filter(Boolean)) {
    const match = token.match(/^(\d+)(?:x(\d+))?$/);
    if (!match) continue;
    const w = Number(match[1]);
    const h = match[2] ? Number(match[2]) : (DEFAULT_HEIGHT_BY_WIDTH[w] || Math.max(568, Math.round(w * 0.75)));
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      parsed.push({ w, h });
    }
  }
  return parsed.length > 0 ? parsed : DEFAULT_AUDIT_VIEWPORTS;
}

function normalizeAuditViewports(viewports) {
  if (typeof viewports === 'string' || typeof viewports === 'number') {
    return parseViewportsSpec(viewports);
  }
  const source = Array.isArray(viewports) && viewports.length > 0 ? viewports : DEFAULT_AUDIT_VIEWPORTS;
  return source
    .map(vp => ({ w: Number(vp.w ?? vp.width), h: Number(vp.h ?? vp.height) }))
    .filter(vp => Number.isFinite(vp.w) && vp.w > 0 && Number.isFinite(vp.h) && vp.h > 0);
}

const THIRD_PARTY_BLOCK_PATTERNS = [
  '*google-analytics.com*',
  '*googletagmanager.com*',
  '*doubleclick.net*',
  '*googlesyndication.com*',
  '*googleadservices.com*',
  '*connect.facebook.net*',
  '*facebook.com/tr*',
  '*hotjar.com*',
  '*segment.io*',
  '*cdn.segment.com*',
  '*mixpanel.com*',
  '*intercom.io*',
  '*widget.intercom.io*',
  '*sentry.io*',
  '*clarity.ms*',
  '*amplitude.com*',
  '*fullstory.com*',
  '*heap.io*',
  '*posthog.com*',
];

const MEDIA_BLOCK_PATTERNS = [
  '*.mp4',
  '*.webm',
  '*.ogg',
  '*.ogv',
  '*.mp3',
  '*.wav',
  '*.flac',
  '*.avi',
  '*.mov',
  '*.m4v',
  '*.m4a',
];

const NON_VISUAL_ASSET_BLOCK_PATTERNS = [
  '*.png',
  '*.jpg',
  '*.jpeg',
  '*.gif',
  '*.webp',
  '*.avif',
  '*.woff',
  '*.woff2',
  '*.ttf',
  '*.otf',
];

async function applyBlockingViaCdp(cdpSession, options = {}) {
  const urls = [];
  if (options.blockThirdParty) urls.push(...THIRD_PARTY_BLOCK_PATTERNS);
  if (options.blockMedia) {
    urls.push(...MEDIA_BLOCK_PATTERNS);
    if (options.skipVisualAssets) urls.push(...NON_VISUAL_ASSET_BLOCK_PATTERNS);
  }
  if (Array.isArray(options.blockUrls)) urls.push(...options.blockUrls.filter(Boolean));
  if (urls.length === 0 || !cdpSession) return false;

  await cdpSession.send('Network.enable').catch(() => {});
  await cdpSession.send('Network.setBlockedURLs', { urls: [...new Set(urls)] });
  return true;
}

async function clearBlockingViaCdp(cdpSession) {
  if (!cdpSession) return;
  await cdpSession.send('Network.setBlockedURLs', { urls: [] }).catch(() => {});
}

async function disableAnimations(page) {
  await page.evaluate(() => {
    if (document.querySelector('style[data-pw-no-anim="1"]')) return;
    const style = document.createElement('style');
    style.setAttribute('data-pw-no-anim', '1');
    style.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important;}';
    (document.head || document.documentElement).appendChild(style);
  }).catch(() => {});
}

async function collectViewportSnapshot(page, checkTouchTargets, awaitFonts) {
  return page.evaluate(async ({ checkTouch, waitFonts }) => {
    if (waitFonts) {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => {}),
          new Promise(r => setTimeout(r, 1500)),
        ]);
      }
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    } else {
      // Force synchronous layout reflow after setViewportSize without waiting 16ms per compositor frame
      void document.documentElement.offsetWidth;
    }

    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const overflow = scrollWidth > innerWidth;
    const smallTouchTargets = [];

    if (checkTouch) {
      const selector = 'a, button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"]';
      const proseContainerSelector = 'p, li, td, th, dd, dt, blockquote, span, figcaption, label, address, summary';
      for (const el of document.querySelectorAll(selector)) {
        if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        // WCAG 2.5.8 inline exception: exempt inline text links inside prose/flow blocks
        if (
          el.tagName.toLowerCase() === 'a' &&
          style.display === 'inline' &&
          !el.closest('nav, [role="navigation"]') &&
          (el.innerText || '').trim().length > 0 &&
          Boolean(el.closest(proseContainerSelector))
        ) {
          continue;
        }
        if (rect.width < 43.99 || rect.height < 43.99) {
          const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 40);
          smallTouchTargets.push({
            tag: el.tagName.toLowerCase(),
            label,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      }
    }

    return { scrollWidth, innerWidth, overflow, smallTouchTargets };
  }, { checkTouch: Boolean(checkTouchTargets), waitFonts: Boolean(awaitFonts) });
}

async function collectSmallTouchTargets(page) {
  const snap = await collectViewportSnapshot(page, true, false);
  return snap.smallTouchTargets;
}

function resolveLocalAxeCorePath(cwd) {
  const searchPaths = [
    cwd ? path.join(cwd, 'node_modules') : null,
    path.join(process.cwd(), 'node_modules'),
    path.resolve(__dirname, '..', 'node_modules'),
  ].filter(Boolean);
  for (const dir of searchPaths) {
    try {
      return require.resolve('axe-core/axe.min.js', { paths: [dir] });
    } catch {
      try {
        return require.resolve('axe-core', { paths: [dir] });
      } catch {
        // continue
      }
    }
  }
  return null;
}

async function runInPageA11yAudit(page, options = {}) {
  if (options.useAxe !== false) {
    const axePath = resolveLocalAxeCorePath(options.cwd);
    if (axePath && fs.existsSync(axePath)) {
      try {
        const axeSource = fs.readFileSync(axePath, 'utf8');
        const hasAxe = await page.evaluate(() => Boolean(window.axe && typeof window.axe.run === 'function'));
        if (!hasAxe) {
          await page.addScriptTag({ content: axeSource });
        }
        const axeResult = await page.evaluate(async () => {
          return window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
        });
        const violations = Array.isArray(axeResult && axeResult.violations) ? axeResult.violations : [];
        const seriousOrCritical = violations.filter(v => {
          const impact = String(v && v.impact ? v.impact : '').toLowerCase();
          return impact === 'serious' || impact === 'critical';
        });
        return {
          skipped: false,
          engine: 'axe-core',
          passed: seriousOrCritical.length === 0,
          totalViolations: violations.length,
          seriousOrCriticalCount: seriousOrCritical.length,
          violations: seriousOrCritical.map(v => ({
            id: v.id,
            impact: v.impact,
            help: v.help || v.description || '',
            nodes: Array.isArray(v.nodes) ? v.nodes.length : 0,
          })),
        };
      } catch {
        // Fallback to zero-dependency in-page checks
      }
    }
  }

  const raw = await page.evaluate(() => {
    const violations = [];
    const addViolation = (id, impact, help, nodes) => {
      if (!nodes || nodes.length === 0) return;
      violations.push({
        id,
        impact,
        help,
        nodes: nodes.length,
        samples: nodes.slice(0, 3),
      });
    };

    const isVisible = el => {
      if (!el || el.nodeType !== 1) return false;
      if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    };

    const describeEl = el => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
        : '';
      return `${tag}${id}${cls}`.slice(0, 60);
    };

    const getAccessibleName = el => {
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map(id => document.getElementById(id)?.textContent?.trim() || '')
          .filter(Boolean)
          .join(' ');
        if (text) return text;
      }
      const title = (el.getAttribute('title') || '').trim();
      if (title) return title;
      const text = (el.innerText || el.textContent || '').trim();
      if (text) return text;
      const img = el.querySelector('img[alt]');
      if (img && (img.getAttribute('alt') || '').trim()) return img.getAttribute('alt').trim();
      const svgTitle = el.querySelector('svg title');
      if (svgTitle && svgTitle.textContent.trim()) return svgTitle.textContent.trim();
      return '';
    };

    // 1. Document language
    const lang = (document.documentElement.getAttribute('lang') || '').trim();
    if (!lang) {
      addViolation('html-has-lang', 'serious', '<html> element must have a non-empty lang attribute', ['html']);
    }

    // 2. Document title
    const titleText = (document.title || '').trim();
    if (!titleText) {
      addViolation('document-title', 'serious', 'Document must have a non-empty <title> element', ['head']);
    }

    // 3. Main landmark
    const hasBodyContent = Boolean(document.body && (document.body.innerText || '').trim().length > 0);
    if (hasBodyContent && !document.querySelector('main, [role="main"]')) {
      addViolation('landmark-one-main', 'moderate', 'Document should contain a <main> landmark', ['body']);
    }

    // 4. Images missing alt
    const missingAlt = [];
    for (const img of document.querySelectorAll('img')) {
      if (!isVisible(img)) continue;
      const role = (img.getAttribute('role') || '').toLowerCase();
      if (role === 'presentation' || role === 'none') continue;
      if (!img.hasAttribute('alt')) {
        missingAlt.push(describeEl(img));
      }
    }
    for (const inputImg of document.querySelectorAll('input[type="image"]')) {
      if (!isVisible(inputImg)) continue;
      if (!(inputImg.getAttribute('alt') || '').trim() && !getAccessibleName(inputImg)) {
        missingAlt.push(describeEl(inputImg));
      }
    }
    addViolation('image-alt', 'critical', 'Images must have alternate text', missingAlt);

    // 5. Unlabeled buttons
    const unlabeledButtons = [];
    for (const btn of document.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]')) {
      if (!isVisible(btn)) continue;
      if (btn.tagName.toLowerCase() === 'input') {
        const val = (btn.getAttribute('value') || '').trim();
        if (val || getAccessibleName(btn)) continue;
      } else if (getAccessibleName(btn)) {
        continue;
      }
      unlabeledButtons.push(describeEl(btn));
    }
    addViolation('button-name', 'critical', 'Buttons must have discernible text', unlabeledButtons);

    // 6. Unlabeled links
    const unlabeledLinks = [];
    for (const link of document.querySelectorAll('a[href], [role="link"]')) {
      if (!isVisible(link)) continue;
      if (!getAccessibleName(link)) {
        unlabeledLinks.push(describeEl(link));
      }
    }
    addViolation('link-name', 'serious', 'Links must have discernible text', unlabeledLinks);

    // 7. Unlabeled form controls
    const unlabeledInputs = [];
    for (const ctrl of document.querySelectorAll('input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), select, textarea')) {
      if (!isVisible(ctrl)) continue;
      if (ctrl.disabled) continue;
      const id = ctrl.id;
      const hasForLabel = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
      const hasWrapLabel = Boolean(ctrl.closest('label'));
      const ariaLabel = (ctrl.getAttribute('aria-label') || '').trim();
      const ariaLabelledBy = (ctrl.getAttribute('aria-labelledby') || '').trim();
      const title = (ctrl.getAttribute('title') || '').trim();
      if (!hasForLabel && !hasWrapLabel && !ariaLabel && !ariaLabelledBy && !title) {
        unlabeledInputs.push(describeEl(ctrl));
      }
    }
    addViolation('label', 'critical', 'Form elements must have labels', unlabeledInputs);

    // 8. Clickable non-interactive div/span without role/tabindex
    const clickableNonInteractive = [];
    for (const el of document.querySelectorAll('div[onclick], span[onclick]')) {
      if (!isVisible(el)) continue;
      if (el.closest('a, button, label')) continue;
      const hasRole = Boolean((el.getAttribute('role') || '').trim());
      const hasTabindex = el.hasAttribute('tabindex');
      if (!hasRole || !hasTabindex) {
        clickableNonInteractive.push(describeEl(el));
      }
    }
    addViolation('clickable-non-interactive', 'serious', 'Clickable <div>/<span> elements must expose role and tabindex or use <button>', clickableNonInteractive);

    // 9. Headings: skipped levels & missing H1
    const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(isVisible);
    const skippedHeadings = [];
    let prevLevel = 0;
    let hasH1 = false;
    for (const h of headings) {
      const level = Number(h.tagName.slice(1));
      if (level === 1) hasH1 = true;
      if (prevLevel > 0 && level > prevLevel + 1) {
        skippedHeadings.push(`${describeEl(h)} (h${prevLevel}->h${level})`);
      }
      prevLevel = level;
    }
    addViolation('heading-order', 'moderate', 'Heading levels should only increase by one', skippedHeadings);
    if (headings.length > 0 && !hasH1) {
      addViolation('page-has-heading-one', 'moderate', 'Page should contain a level-one heading (<h1>)', ['document']);
    }

    // 10. Broken ARIA ID references
    const brokenAriaRefs = [];
    const refAttrs = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns'];
    for (const el of document.querySelectorAll('[aria-labelledby], [aria-describedby], [aria-controls], [aria-owns]')) {
      if (!isVisible(el)) continue;
      for (const attr of refAttrs) {
        const rawVal = (el.getAttribute(attr) || '').trim();
        if (!rawVal) continue;
        for (const refId of rawVal.split(/\s+/)) {
          if (refId && !document.getElementById(refId)) {
            brokenAriaRefs.push(`${describeEl(el)}[${attr}="${refId}"]`);
          }
        }
      }
    }
    addViolation('aria-broken-ref', 'serious', 'ARIA ID references must point to existing elements', brokenAriaRefs);

    // 11. Duplicate IDs
    const idCounts = new Map();
    for (const el of document.querySelectorAll('[id]')) {
      const id = el.id;
      if (!id) continue;
      idCounts.set(id, (idCounts.get(id) || 0) + 1);
    }
    const duplicateIds = [];
    for (const [id, count] of idCounts.entries()) {
      if (count > 1) duplicateIds.push(`#${id} (${count}x)`);
    }
    addViolation('duplicate-id', 'serious', 'ID attribute values must be unique', duplicateIds);

    // 12. Focus trap / outline suppression & positive tabindex
    const positiveTabindex = [];
    for (const el of document.querySelectorAll('[tabindex]')) {
      if (!isVisible(el)) continue;
      const val = Number.parseInt(el.getAttribute('tabindex'), 10);
      if (Number.isFinite(val) && val > 0) {
        positiveTabindex.push(`${describeEl(el)}[tabindex="${val}"]`);
      }
    }
    addViolation('tabindex', 'moderate', 'Avoid positive tabindex values which disrupt keyboard navigation order', positiveTabindex);

    const suppressedFocus = [];
    try {
      for (const sheet of document.styleSheets) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue; // Cross-origin stylesheet
        }
        if (!rules) continue;
        for (const rule of rules) {
          if (!rule.selectorText || !rule.style) continue;
          if (/:focus(?![-\w])/.test(rule.selectorText) && !/:focus-visible/.test(rule.selectorText)) {
            const outline = (rule.style.outline || '').trim();
            const outlineStyle = (rule.style.outlineStyle || '').trim();
            const outlineWidth = (rule.style.outlineWidth || '').trim();
            const hasAltIndicator = Boolean(
              (rule.style.boxShadow && rule.style.boxShadow !== 'none') ||
              rule.style.border ||
              rule.style.borderColor ||
              rule.style.backgroundColor
            );
            if ((outline === 'none' || outline === '0' || outlineStyle === 'none' || outlineWidth === '0px') && !hasAltIndicator) {
              suppressedFocus.push(rule.selectorText.slice(0, 60));
            }
          }
        }
      }
    } catch {
      // Ignore inaccessible stylesheets
    }
    addViolation('focus-outline-none', 'serious', 'Focus styles must not suppress outline without a visible replacement indicator', suppressedFocus);

    const seriousOrCritical = violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    return {
      skipped: false,
      engine: 'in-page',
      passed: seriousOrCritical.length === 0,
      totalViolations: violations.length,
      seriousOrCriticalCount: seriousOrCritical.length,
      violations: seriousOrCritical,
    };
  });

  return raw;
}

function parseCdpUrl(output) {
  const text = String(output || '').trim();
  if (!text) return null;
  const match = text.match(/\b(?:wss?|https?):\/\/[^\s"'<>]+/i);
  return match ? match[0] : null;
}

function resolveSessionCdpUrl(session, options = {}) {
  const res = agentBrowser(['get', 'cdp-url'], {
    ...options,
    session,
    timeout: options.timeout ?? 10000,
  });
  const cdpUrl = res.status === 0 ? parseCdpUrl(res.stdout) : null;
  if (!cdpUrl) {
    const detail = (res.stderr || res.stdout || 'session is not running').trim();
    throw new Error(`Failed to resolve CDP URL for agent-browser session "${session}": ${detail}`);
  }
  return cdpUrl;
}

function runA11yAuditCli(targetUrl, options = {}) {
  if (!hasAgentBrowser()) {
    return { skipped: true, reason: 'agent-browser binary not found' };
  }

  const reuseSession = typeof options.session === 'string' && options.session.trim()
    ? options.session.trim()
    : null;
  const sessionName = reuseSession || `ab-a11y-${Date.now()}`;
  let openedTemp = false;

  try {
    if (!reuseSession) {
      const openRes = agentBrowser(['open', targetUrl], { session: sessionName, timeout: 30000 });
      if (openRes.status !== 0) {
        return {
          skipped: true,
          reason: (openRes.stderr || openRes.stdout || 'failed to open temporary a11y session').trim(),
        };
      }
      openedTemp = true;
    }

    const res = agentBrowser(['a11y', '--tags', 'wcag2a,wcag2aa', '--json'], {
      session: sessionName,
      timeout: 30000,
    });
    if (res.status !== 0 || !res.stdout.trim()) {
      return {
        skipped: true,
        reason: (res.stderr || res.stdout || 'agent-browser a11y failed').trim(),
      };
    }

    let parsed;
    try {
      parsed = JSON.parse(res.stdout.trim());
    } catch {
      const start = res.stdout.indexOf('{');
      const end = res.stdout.lastIndexOf('}');
      if (start === -1 || end <= start) {
        return { skipped: true, reason: 'unable to parse agent-browser a11y JSON output' };
      }
      parsed = JSON.parse(res.stdout.slice(start, end + 1));
    }

    if (parsed && parsed.success === false) {
      return { skipped: true, reason: String(parsed.error || 'agent-browser a11y returned success=false') };
    }

    const data = parsed && parsed.data ? parsed.data : parsed;
    const violations = Array.isArray(data && data.violations) ? data.violations : [];
    const seriousOrCritical = violations.filter(v => {
      const impact = String(v && v.impact ? v.impact : '').toLowerCase();
      return impact === 'serious' || impact === 'critical';
    });

    return {
      skipped: false,
      engine: 'agent-browser-cli',
      passed: seriousOrCritical.length === 0,
      totalViolations: violations.length,
      seriousOrCriticalCount: seriousOrCritical.length,
      violations: seriousOrCritical.map(v => ({
        id: v.id,
        impact: v.impact,
        help: v.help || v.description || '',
        nodes: Array.isArray(v.nodes) ? v.nodes.length : 0,
      })),
    };
  } finally {
    if (openedTemp) {
      agentBrowser(['close'], { session: sessionName, timeout: 10000 });
    }
  }
}

function attachPageErrorListeners(page, buckets, { ignoreBlockedByClient = false } = {}) {
  const onPageError = error => {
    buckets.pageErrors.push(error && error.message ? error.message : String(error));
  };
  const onConsole = message => {
    const type = message.type();
    const text = message.text();
    if (buckets.consoleMessages) {
      buckets.consoleMessages.push({ type, text });
    }
    if (type === 'error') {
      if (ignoreBlockedByClient && text.includes('ERR_BLOCKED_BY_CLIENT')) return;
      buckets.consoleErrors.push(text);
    }
  };
  const onRequestFailed = request => {
    const errorText = request.failure()?.errorText || 'requestfailed';
    if (errorText === 'net::ERR_ABORTED') return;
    if (
      ignoreBlockedByClient &&
      (errorText === 'net::ERR_BLOCKED_BY_CLIENT' || errorText === 'inspector')
    ) {
      return;
    }
    buckets.networkErrors.push({
      type: 'requestfailed',
      method: request.method(),
      url: request.url(),
      errorText,
    });
  };
  const onResponse = response => {
    const status = response.status();
    if (status < 400) return;
    try {
      const parsedUrl = new URL(response.url());
      if (status === 404 && parsedUrl.pathname.endsWith('/favicon.ico')) return;
    } catch {
      // Ignore non-standard URLs
    }
    buckets.networkErrors.push({
      type: 'http',
      status,
      statusText: response.statusText(),
      url: response.url(),
    });
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  return () => {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
    page.off('requestfailed', onRequestFailed);
    page.off('response', onResponse);
  };
}

function normalizeUrlForCompare(raw) {
  try {
    const u = new URL(raw);
    const p = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.origin}${p}${u.search}`;
  } catch {
    return String(raw || '').trim();
  }
}

async function auditLayout(options = {}, runtime = {}) {
  const logger = runtime.logger || console;
  const wantA11y = Boolean(options.a11y || options.checkA11y);
  const cwd = options.cwd || runtime.cwd || process.cwd();

  // Fix --session URL order: query active session URL BEFORE running port scan
  let targetUrl = options.url || null;
  if (!targetUrl && options.session && hasAgentBrowser()) {
    const urlRes = agentBrowser(['get', 'url'], { session: options.session, cwd, timeout: 10000 });
    if (urlRes.status === 0 && /^https?:\/\//i.test(urlRes.stdout.trim())) {
      targetUrl = urlRes.stdout.trim();
    }
  }
  if (!targetUrl) {
    targetUrl = await resolveTargetUrl({ ...options, cwd });
  }

  if (!targetUrl) {
    const msg = 'No target URL or active dev server found. Pass --audit <url>, set URL env, or start a server.';
    logger.error(msg);
    if (!runtime.noExitCode) process.exitCode = 1;
    return {
      url: null,
      passed: false,
      viewports: [],
      consoleErrors: [],
      pageErrors: [msg],
      networkErrors: [],
      ...(wantA11y ? { a11y: { skipped: true, reason: 'no target URL' } } : {}),
    };
  }

  const viewportsToCheck = normalizeAuditViewports(options.viewports);
  const takeScreenshots = Boolean(options.screenshotDir) && !options.noScreenshots;
  const screenshotDir = takeScreenshots ? path.resolve(cwd, options.screenshotDir) : null;
  const format = String(options.format || 'png-fast').toLowerCase();
  const ext = format === 'jpeg' || format === 'jpg' ? 'jpg' : 'png';
  const waitUntil = options.waitUntil || (options.fullLoad ? 'load' : 'domcontentloaded');
  const blockingEnabled = Boolean(options.blockThirdParty || options.blockMedia || (Array.isArray(options.blockUrls) && options.blockUrls.length > 0));
  const animationsDisabled = Boolean(options.animationsDisabled);

  const consoleErrors = [];
  const pageErrors = [];
  const networkErrors = [];
  const viewports = [];
  let a11y = null;
  let passed = true;

  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const hasExplicitCdp = Boolean(options.cdp || options.session);
  const pool = !hasExplicitCdp ? runtime.pool || null : null;

  try {
    // Fast parallel fan-out path: warm daemon pool + screenshots across multiple viewports
    if (pool && takeScreenshots && viewportsToCheck.length > 1) {
      const slotOpts = {
        storageState: options.storageState ? path.resolve(cwd, options.storageState) : undefined,
        contextOptions: options.contextOptions,
      };
      const concurrency = Math.min(viewportsToCheck.length, pool.maxSize || 5);
      const results = new Array(viewportsToCheck.length);
      let nextIndex = 0;

      const worker = async () => {
        while (true) {
          const idx = nextIndex++;
          if (idx >= viewportsToCheck.length) return;
          const { w, h } = viewportsToCheck[idx];
          const slot = await pool.acquire(slotOpts);
          const slotBuckets = { consoleErrors: [], pageErrors: [], networkErrors: [] };
          const detachListeners = attachPageErrorListeners(slot.page, slotBuckets, { ignoreBlockedByClient: blockingEnabled });
          try {
            if (blockingEnabled) {
              await applyBlockingViaCdp(slot.cdp, options);
            }
            await slot.page.setViewportSize({ width: w, height: h });
            await slot.page.goto(targetUrl, {
              waitUntil,
              timeout: options.timeout || 30000,
            });
            if (animationsDisabled) {
              await disableAnimations(slot.page);
            }

            const snap = await collectViewportSnapshot(
              slot.page,
              Boolean(options.checkTouchTargets && w <= 480),
              true
            );

            const screenshotPath = path.join(screenshotDir, `audit-${w}x${h}.${ext}`);
            await captureScreenshotFast(slot.page, slot.cdp, screenshotPath, {
              format,
              fullPage: options.fullPage ?? true,
              quality: options.quality,
            });

            if (idx === 0 && wantA11y && !options.a11yCli) {
              a11y = await runInPageA11yAudit(slot.page, { cwd });
            }

            results[idx] = {
              viewport: {
                width: w,
                height: h,
                scrollWidth: snap.scrollWidth,
                innerWidth: snap.innerWidth,
                overflow: snap.overflow,
                smallTouchTargets: snap.smallTouchTargets,
                screenshotPath,
              },
              errors: idx === 0 ? slotBuckets : null,
            };
          } finally {
            detachListeners();
            if (blockingEnabled) {
              await clearBlockingViaCdp(slot.cdp);
            }
            pool.release(slot);
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      for (const item of results) {
        if (!item) continue;
        const vp = item.viewport;
        if (vp.overflow || (options.checkTouchTargets && vp.width <= 480 && vp.smallTouchTargets.length > 0)) {
          passed = false;
        }
        logger.log(`Viewport ${vp.width}x${vp.height}: ${vp.overflow ? 'OVERFLOW' : 'OK'}`);
        if (vp.smallTouchTargets.length > 0) {
          logger.log(`Small touch targets (<44x44px) at ${vp.width}x${vp.height}: ${vp.smallTouchTargets.length}`, vp.smallTouchTargets.slice(0, 5));
        }
        viewports.push(vp);
        if (item.errors) {
          consoleErrors.push(...item.errors.consoleErrors);
          pageErrors.push(...item.errors.pageErrors);
          networkErrors.push(...item.errors.networkErrors);
        }
      }
    } else {
      // Single-page path: warm pool slot (1 load + instant resize), --cdp/--session reuse, or isolated browser
      let browser = null;
      let attachedCdp = false;
      let reusedExistingPage = false;
      let origViewport = null;
      let slot = null;
      let page = null;
      let cdpSession = null;
      let createdCdpSession = false;
      let detachListeners = null;

      try {
        if (pool) {
          slot = await pool.acquire({
            storageState: options.storageState ? path.resolve(cwd, options.storageState) : undefined,
            contextOptions: options.contextOptions,
          });
          page = slot.page;
          cdpSession = slot.cdp;
        } else {
          let cdpUrl = options.cdp ? String(options.cdp).trim() : null;
          if (!cdpUrl && options.session) {
            cdpUrl = resolveSessionCdpUrl(options.session, { cwd });
          }

          if (cdpUrl) {
            const playwright = require('playwright');
            browser = await playwright.chromium.connectOverCDP(cdpUrl);
            attachedCdp = true;
            const existingContexts = browser.contexts();
            const context = existingContexts.length > 0
              ? existingContexts[0]
              : await createContext(browser, options.contextOptions || {});
            const existingPage = context.pages().find(p => !p.isClosed());
            if (existingPage) {
              page = existingPage;
              reusedExistingPage = true;
              origViewport = existingPage.viewportSize();
            } else {
              page = await context.newPage();
            }
            if (typeof context.newCDPSession === 'function') {
              cdpSession = await context.newCDPSession(page).catch(() => null);
              createdCdpSession = Boolean(cdpSession);
            }
          } else {
            browser = await launchBrowser('chromium', { headless: true, ...options.launchOptions });
            const contextOpts = {
              ...(options.storageState ? { storageState: path.resolve(cwd, options.storageState) } : {}),
              ...(options.contextOptions || {}),
            };
            const context = await createContext(browser, contextOpts);
            page = await context.newPage();
            if (typeof context.newCDPSession === 'function') {
              cdpSession = await context.newCDPSession(page).catch(() => null);
              createdCdpSession = Boolean(cdpSession);
            }
          }
        }

        detachListeners = attachPageErrorListeners(page, { consoleErrors, pageErrors, networkErrors }, { ignoreBlockedByClient: blockingEnabled });

        if (blockingEnabled && cdpSession) {
          await applyBlockingViaCdp(cdpSession, { ...options, skipVisualAssets: !screenshotDir });
        }

        await page.setViewportSize({ width: viewportsToCheck[0].w, height: viewportsToCheck[0].h });

        const shouldNavigate = !reusedExistingPage || (
          Boolean(options.url) && normalizeUrlForCompare(page.url()) !== normalizeUrlForCompare(targetUrl)
        );
        if (shouldNavigate) {
          await page.goto(targetUrl, {
            waitUntil,
            timeout: options.timeout || 30000,
          });
        }

        if (animationsDisabled) {
          await disableAnimations(page);
        }

        for (let i = 0; i < viewportsToCheck.length; i++) {
          const { w, h } = viewportsToCheck[i];
          if (i > 0) {
            await page.setViewportSize({ width: w, height: h });
          }

          const snap = await collectViewportSnapshot(
            page,
            Boolean(options.checkTouchTargets && w <= 480),
            takeScreenshots
          );

          let screenshotPath = null;
          if (takeScreenshots) {
            screenshotPath = path.join(screenshotDir, `audit-${w}x${h}.${ext}`);
            await captureScreenshotFast(page, cdpSession, screenshotPath, {
              format,
              fullPage: options.fullPage ?? true,
              quality: options.quality,
            });
          }

          if (snap.overflow || (options.checkTouchTargets && w <= 480 && snap.smallTouchTargets.length > 0)) {
            passed = false;
          }

          logger.log(`Viewport ${w}x${h}: ${snap.overflow ? 'OVERFLOW' : 'OK'}`);
          if (snap.smallTouchTargets.length > 0) {
            logger.log(`Small touch targets (<44x44px) at ${w}x${h}: ${snap.smallTouchTargets.length}`, snap.smallTouchTargets.slice(0, 5));
          }

          viewports.push({
            width: w,
            height: h,
            scrollWidth: snap.scrollWidth,
            innerWidth: snap.innerWidth,
            overflow: snap.overflow,
            smallTouchTargets: snap.smallTouchTargets,
            screenshotPath,
          });
        }

        if (wantA11y && !options.a11yCli) {
          a11y = await runInPageA11yAudit(page, { cwd });
        }
      } finally {
        if (detachListeners) detachListeners();
        if (blockingEnabled && cdpSession) {
          await clearBlockingViaCdp(cdpSession);
        }
        if (reusedExistingPage && origViewport && page && !page.isClosed()) {
          await page.setViewportSize(origViewport).catch(() => {});
        }
        if (createdCdpSession && cdpSession) {
          await cdpSession.detach().catch(() => {});
        }
        if (slot && pool) {
          pool.release(slot);
        } else if (attachedCdp) {
          if (!reusedExistingPage && page) {
            await page.close().catch(() => {});
          }
          if (browser) {
            await browser.close().catch(() => {});
          }
        } else if (browser) {
          await browser.close().catch(() => {});
        }
      }
    }

    if (
      consoleErrors.length > 0 ||
      pageErrors.length > 0 ||
      (!options.ignoreNetworkErrors && networkErrors.length > 0)
    ) {
      passed = false;
    }

    logger.log(`Console errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      logger.error('Console error details:', consoleErrors);
    }
    if (pageErrors.length > 0) {
      logger.error(`Page errors: ${pageErrors.length}`, pageErrors);
    }
    logger.log(`Network errors: ${networkErrors.length}${options.ignoreNetworkErrors ? ' (ignored)' : ''}`);
    if (networkErrors.length > 0) {
      logger.error('Network error details:', networkErrors.slice(0, 10));
    }
  } catch (error) {
    passed = false;
    const message = error && error.message ? error.message.split('\n')[0] : String(error);
    pageErrors.push(message);
    logger.error(`Audit failed: ${message}`);
  }

  if (wantA11y) {
    if (!a11y && options.a11yCli) {
      a11y = runA11yAuditCli(targetUrl, { session: options.session, cwd });
    }
    if (!a11y) {
      a11y = { skipped: true, reason: 'page audit failed before a11y pass' };
    }
    if (a11y.skipped) {
      logger.log(`A11y audit skipped: ${a11y.reason}`);
    } else {
      logger.log(`A11y violations (serious/critical): ${a11y.seriousOrCriticalCount} (total: ${a11y.totalViolations}, engine: ${a11y.engine || 'in-page'})`);
      if (a11y.seriousOrCriticalCount > 0) {
        logger.error('A11y violation details:', a11y.violations.slice(0, 5));
        passed = false;
      }
    }
  }

  if (!passed && !runtime.noExitCode) {
    process.exitCode = 1;
  }

  return {
    url: targetUrl,
    passed,
    viewports,
    consoleErrors,
    pageErrors,
    networkErrors,
    ...(wantA11y ? { a11y } : {}),
  };
}

// --- Direct CDP Accessibility Tree (--ax & --batch snapshot) ---

const INTERACTIVE_AX_ROLES = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'option',
  'checkbox',
  'radio',
  'switch',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'slider',
  'spinbutton',
]);

const STRUCTURAL_AX_ROLES = new Set([
  'heading',
  'navigation',
  'main',
  'form',
  'dialog',
  'alertdialog',
  'alert',
  'status',
  'img',
]);

function getAxProp(node, propName) {
  if (!Array.isArray(node.properties)) return undefined;
  const found = node.properties.find(p => p.name === propName);
  return found && found.value ? found.value.value : undefined;
}

async function getCompactAXTree(page, cdpSession, options = {}) {
  let session = cdpSession || null;
  let created = false;
  try {
    if (!session) {
      session = await page.context().newCDPSession(page);
      created = true;
    }
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const includeAll = Boolean(options.all);
    const interactiveOnly = Boolean(options.interactiveOnly);
    const refs = {};
    const lines = [];
    let counter = 0;

    for (const node of nodes || []) {
      if (node.ignored) continue;
      const role = String(node.role?.value || '').toLowerCase();
      if (!role || role === 'none' || role === 'generic' || role === 'inlinetextbox') continue;

      const name = String(node.name?.value || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const value = node.value?.value !== undefined ? String(node.value.value).slice(0, 60) : '';
      const isInteractive = INTERACTIVE_AX_ROLES.has(role);
      const isStructural = STRUCTURAL_AX_ROLES.has(role);

      if (interactiveOnly && !isInteractive) continue;
      if (!includeAll && !isInteractive && !isStructural) continue;
      if (!isInteractive && !name && role !== 'main' && role !== 'navigation' && role !== 'form') continue;

      const attrs = [];
      if (role === 'heading') {
        const level = getAxProp(node, 'level');
        if (level) attrs.push(`level=${level}`);
      }
      if (getAxProp(node, 'disabled')) attrs.push('disabled');
      if (getAxProp(node, 'checked') === true || getAxProp(node, 'checked') === 'true') attrs.push('checked');
      if (getAxProp(node, 'selected') === true) attrs.push('selected');
      if (getAxProp(node, 'expanded') === true) attrs.push('expanded');
      if (getAxProp(node, 'required') === true) attrs.push('required');
      if (value) attrs.push(`value=${JSON.stringify(value)}`);

      if (isInteractive && node.backendDOMNodeId) {
        const ref = `@e${++counter}`;
        refs[ref] = {
          ref,
          role,
          name,
          value,
          backendDOMNodeId: node.backendDOMNodeId,
        };
        const attrPart = attrs.length ? ` [${attrs.join(', ')}]` : '';
        lines.push(`- ${ref} ${role}${name ? ` ${JSON.stringify(name)}` : ''}${attrPart}`);
      } else {
        const attrPart = attrs.length ? ` [${attrs.join(', ')}]` : '';
        lines.push(`- ${role}${attrPart}${name ? ` ${JSON.stringify(name)}` : ''}`);
      }
    }

    return {
      url: page.url(),
      title: await page.title().catch(() => ''),
      count: counter,
      refs,
      tree: lines.join('\n'),
    };
  } finally {
    if (created && session) {
      await session.detach().catch(() => {});
    }
  }
}

async function inspectAXTree(url, options = {}, runtime = {}) {
  const cwd = options.cwd || runtime.cwd || process.cwd();
  let targetUrl = url || options.url || null;
  if (!targetUrl && options.session && hasAgentBrowser()) {
    const urlRes = agentBrowser(['get', 'url'], { session: options.session, cwd, timeout: 10000 });
    if (urlRes.status === 0 && /^https?:\/\//i.test(urlRes.stdout.trim())) {
      targetUrl = urlRes.stdout.trim();
    }
  }
  if (!targetUrl) {
    targetUrl = await resolveTargetUrl({ ...options, cwd });
  }
  if (!targetUrl) {
    throw new Error('No target URL or active dev server found for --ax.');
  }

  const hasExplicitCdp = Boolean(options.cdp || options.session);
  const pool = !hasExplicitCdp ? runtime.pool || null : null;
  let slot = null;
  let browser = null;
  let attachedCdp = false;
  let reusedExistingPage = false;
  let page = null;
  let cdp = null;
  let createdCdp = false;

  try {
    if (pool) {
      slot = await pool.acquire({
        storageState: options.storageState ? path.resolve(cwd, options.storageState) : undefined,
      });
      page = slot.page;
      cdp = slot.cdp;
    } else if (hasExplicitCdp) {
      const playwright = require('playwright');
      const cdpUrl = options.cdp || resolveSessionCdpUrl(options.session, { cwd });
      browser = await playwright.chromium.connectOverCDP(cdpUrl);
      attachedCdp = true;
      const context = browser.contexts()[0] || await createContext(browser);
      const existing = context.pages().find(p => !p.isClosed());
      if (existing) {
        page = existing;
        reusedExistingPage = true;
      } else {
        page = await context.newPage();
      }
      cdp = await context.newCDPSession(page);
      createdCdp = true;
    } else {
      browser = await launchBrowser('chromium', { headless: true });
      const context = await createContext(browser, {
        ...(options.storageState ? { storageState: path.resolve(cwd, options.storageState) } : {}),
      });
      page = await context.newPage();
      cdp = await context.newCDPSession(page);
      createdCdp = true;
    }

    const shouldNavigate = !reusedExistingPage || (
      Boolean(url || options.url) && normalizeUrlForCompare(page.url()) !== normalizeUrlForCompare(targetUrl)
    );
    if (shouldNavigate) {
      await page.goto(targetUrl, {
        waitUntil: options.waitUntil || 'domcontentloaded',
        timeout: options.timeout || 30000,
      });
    }

    return await getCompactAXTree(page, cdp, options);
  } finally {
    if (createdCdp && cdp) await cdp.detach().catch(() => {});
    if (slot && pool) {
      pool.release(slot);
    } else if (attachedCdp) {
      if (!reusedExistingPage && page) await page.close().catch(() => {});
      if (browser) await browser.close().catch(() => {});
    } else if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

// --- Multi-Step --batch Execution Engine ---

async function actOnRefViaCdp(page, cdpSession, refEntry, actionType, value) {
  const token = `pw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { object } = await cdpSession.send('DOM.resolveNode', {
    backendNodeId: refEntry.backendDOMNodeId,
  });
  if (!object || !object.objectId) {
    throw new Error(`Could not resolve DOM node for ${refEntry.ref}`);
  }
  try {
    await cdpSession.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration: `function(t) { this.setAttribute('data-pw-ref', t); }`,
      arguments: [{ value: token }],
    });
    const locator = page.locator(`[data-pw-ref="${token}"]`).first();
    if (actionType === 'click') {
      await locator.click({ timeout: 10000 });
    } else if (actionType === 'fill') {
      await locator.fill(String(value ?? ''), { timeout: 10000 });
    } else if (actionType === 'press') {
      await locator.press(String(value), { timeout: 10000 });
    }
  } finally {
    await cdpSession.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration: `function() { this.removeAttribute('data-pw-ref'); }`,
    }).catch(() => {});
    await cdpSession.send('Runtime.releaseObject', { objectId: object.objectId }).catch(() => {});
  }
}

function normalizeBatchStep(rawStep) {
  if (!rawStep || typeof rawStep !== 'object') {
    throw new Error('Batch step must be an object');
  }
  if (rawStep.action) return rawStep;
  const known = ['goto', 'snapshot', 'fill', 'click', 'press', 'wait', 'eval', 'audit', 'errors', 'console', 'screenshot', 'state-save', 'state-load', 'block'];
  for (const key of known) {
    if (Object.prototype.hasOwnProperty.call(rawStep, key)) {
      const val = rawStep[key];
      if (key === 'goto') return { ...rawStep, action: 'goto', url: typeof val === 'string' ? val : rawStep.url };
      if (key === 'click') return { ...rawStep, action: 'click', target: typeof val === 'string' ? val : rawStep.target };
      if (key === 'fill') {
        if (typeof val === 'string') return { ...rawStep, action: 'fill', target: val };
        if (val && typeof val === 'object') return { ...rawStep, ...val, action: 'fill' };
      }
      if (key === 'press') return { ...rawStep, action: 'press', key: typeof val === 'string' ? val : rawStep.key };
      if (key === 'eval') return { ...rawStep, action: 'eval', expression: typeof val === 'string' ? val : rawStep.expression };
      if (key === 'wait') return typeof val === 'number' ? { ...rawStep, action: 'wait', ms: val } : { ...rawStep, action: 'wait', selector: typeof val === 'string' ? val : rawStep.selector };
      return { ...rawStep, action: key };
    }
  }
  throw new Error(`Unknown batch step format: ${JSON.stringify(rawStep)}`);
}

async function executeBatch(rawSteps, options = {}, runtime = {}) {
  const steps = Array.isArray(rawSteps) ? rawSteps : (rawSteps && Array.isArray(rawSteps.steps) ? rawSteps.steps : []);
  if (steps.length === 0) {
    throw new Error('Batch requires a non-empty array of steps.');
  }

  const cwd = options.cwd || runtime.cwd || process.cwd();
  const startedAt = Date.now();
  const hasExplicitCdp = Boolean(options.cdp || options.session);
  const pool = !hasExplicitCdp ? runtime.pool || null : null;

  const buckets = {
    consoleMessages: [],
    consoleErrors: [],
    pageErrors: [],
    networkErrors: [],
  };

  let slot = null;
  let browser = null;
  let attachedCdp = false;
  let reusedExistingPage = false;
  let context = null;
  let page = null;
  let cdp = null;
  let createdCdp = false;
  let detachListeners = null;
  let blockingEnabled = Boolean(options.blockThirdParty || options.blockMedia || (Array.isArray(options.blockUrls) && options.blockUrls.length > 0));
  let refMap = {};

  const stepResults = [];
  let passed = true;

  try {
    if (pool) {
      slot = await pool.acquire({
        storageState: options.storageState ? path.resolve(cwd, options.storageState) : undefined,
      });
      context = slot.context;
      page = slot.page;
      cdp = slot.cdp;
    } else if (hasExplicitCdp) {
      const playwright = require('playwright');
      const cdpUrl = options.cdp || resolveSessionCdpUrl(options.session, { cwd });
      browser = await playwright.chromium.connectOverCDP(cdpUrl);
      attachedCdp = true;
      context = browser.contexts()[0] || await createContext(browser);
      const existing = context.pages().find(p => !p.isClosed());
      if (existing) {
        page = existing;
        reusedExistingPage = true;
      } else {
        page = await context.newPage();
      }
      cdp = await context.newCDPSession(page);
      createdCdp = true;
    } else {
      browser = await launchBrowser('chromium', { headless: true });
      context = await createContext(browser, {
        ...(options.storageState ? { storageState: path.resolve(cwd, options.storageState) } : {}),
      });
      page = await context.newPage();
      cdp = await context.newCDPSession(page);
      createdCdp = true;
    }

    detachListeners = attachPageErrorListeners(page, buckets, { ignoreBlockedByClient: blockingEnabled });

    if (blockingEnabled) {
      await applyBlockingViaCdp(cdp, options);
    }

    if (options.url) {
      await page.goto(options.url, { waitUntil: options.waitUntil || 'domcontentloaded', timeout: options.timeout || 30000 });
    }

    if (options.animationsDisabled) {
      await disableAnimations(page);
    }

    for (let i = 0; i < steps.length; i++) {
      const step = normalizeBatchStep(steps[i]);
      const t0 = Date.now();
      const action = String(step.action).toLowerCase();
      try {
        let data = null;

        if (action === 'goto') {
          await page.goto(step.url, {
            waitUntil: step.waitUntil || 'domcontentloaded',
            timeout: step.timeout || 30000,
          });
          if (options.animationsDisabled || step.animationsDisabled) {
            await disableAnimations(page);
          }
          refMap = {};
          data = { url: page.url(), title: await page.title().catch(() => '') };
        } else if (action === 'snapshot') {
          const snap = await getCompactAXTree(page, cdp, {
            interactiveOnly: step.interactiveOnly,
            all: step.all,
          });
          refMap = snap.refs;
          data = { count: snap.count, url: snap.url, title: snap.title, tree: snap.tree };
        } else if (action === 'fill') {
          const target = step.target || step.ref || step.selector;
          if (!target) throw new Error('fill step requires target/ref/selector');
          if (String(target).startsWith('@e') && refMap[target]) {
            await actOnRefViaCdp(page, cdp, refMap[target], 'fill', step.value);
          } else {
            await page.locator(String(target)).first().fill(String(step.value ?? ''), { timeout: step.timeout || 10000 });
          }
          data = { target, filled: true };
        } else if (action === 'click') {
          const target = step.target || step.ref || step.selector;
          if (!target) throw new Error('click step requires target/ref/selector');
          if (String(target).startsWith('@e') && refMap[target]) {
            await actOnRefViaCdp(page, cdp, refMap[target], 'click');
          } else {
            await page.locator(String(target)).first().click({ timeout: step.timeout || 10000 });
          }
          data = { target, clicked: true, url: page.url() };
        } else if (action === 'press') {
          const key = step.key || step.value;
          if (!key) throw new Error('press step requires key');
          const target = step.target || step.ref || step.selector;
          if (target && String(target).startsWith('@e') && refMap[target]) {
            await actOnRefViaCdp(page, cdp, refMap[target], 'press', key);
          } else if (target) {
            await page.locator(String(target)).first().press(String(key), { timeout: step.timeout || 10000 });
          } else {
            await page.keyboard.press(String(key));
          }
          data = { key, pressed: true };
        } else if (action === 'wait') {
          if (step.selector) {
            await page.locator(String(step.selector)).first().waitFor({ state: step.state || 'visible', timeout: step.timeout || 10000 });
          } else if (step.text) {
            await page.getByText(String(step.text)).first().waitFor({ state: 'visible', timeout: step.timeout || 10000 });
          } else if (step.url) {
            await page.waitForURL(step.url, { timeout: step.timeout || 10000 });
          } else if (step.loadState) {
            await page.waitForLoadState(step.loadState, { timeout: step.timeout || 10000 });
          } else if (Number.isFinite(step.ms)) {
            await page.waitForTimeout(step.ms);
          }
          data = { waited: true, url: page.url() };
        } else if (action === 'eval') {
          const expr = step.expression || step.code || step.fn;
          if (!expr) throw new Error('eval step requires expression/code');
          data = await page.evaluate(String(expr));
        } else if (action === 'audit') {
          const vps = normalizeAuditViewports(step.viewports || options.viewports);
          const origVp = page.viewportSize();
          const vpReports = [];
          let auditPassed = true;
          try {
            for (const { w, h } of vps) {
              await page.setViewportSize({ width: w, height: h });
              const snap = await collectViewportSnapshot(page, Boolean(step.checkTouchTargets && w <= 480), false);
              if (snap.overflow || (step.checkTouchTargets && w <= 480 && snap.smallTouchTargets.length > 0)) {
                auditPassed = false;
              }
              vpReports.push({ width: w, height: h, ...snap });
            }
            const a11yReport = (step.a11y || step.checkA11y) ? await runInPageA11yAudit(page, { cwd }) : undefined;
            if (a11yReport && !a11yReport.passed) auditPassed = false;
            if (!auditPassed) passed = false;
            data = { passed: auditPassed, viewports: vpReports, ...(a11yReport ? { a11y: a11yReport } : {}) };
          } finally {
            if (origVp) await page.setViewportSize(origVp).catch(() => {});
          }
        } else if (action === 'errors') {
          data = {
            consoleErrors: [...buckets.consoleErrors],
            pageErrors: [...buckets.pageErrors],
            networkErrors: [...buckets.networkErrors],
          };
          if (step.failOnErrors && (buckets.consoleErrors.length || buckets.pageErrors.length || buckets.networkErrors.length)) {
            passed = false;
          }
        } else if (action === 'console') {
          data = [...buckets.consoleMessages];
          if (step.clear) buckets.consoleMessages.length = 0;
        } else if (action === 'screenshot') {
          const outPath = step.path ? path.resolve(cwd, step.path) : path.join(os.tmpdir(), `batch-${Date.now()}.png`);
          await captureScreenshotFast(page, cdp, outPath, {
            format: step.format || 'png-fast',
            fullPage: step.fullPage ?? true,
            quality: step.quality,
          });
          data = { path: outPath };
        } else if (action === 'state-save') {
          const outPath = path.resolve(cwd, step.path);
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          await context.storageState({ path: outPath });
          data = { saved: outPath };
        } else if (action === 'state-load') {
          const inPath = path.resolve(cwd, step.path);
          const rawState = JSON.parse(fs.readFileSync(inPath, 'utf8'));
          if (Array.isArray(rawState.cookies) && rawState.cookies.length > 0) {
            await context.addCookies(rawState.cookies);
          }
          if (Array.isArray(rawState.origins) && rawState.origins.length > 0) {
            const currentOrigin = (() => {
              try { return new URL(page.url()).origin; } catch { return ''; }
            })();
            for (const originEntry of rawState.origins) {
              if (originEntry.origin === currentOrigin && Array.isArray(originEntry.localStorage)) {
                await page.evaluate(entries => {
                  for (const { name, value } of entries) {
                    window.localStorage.setItem(name, value);
                  }
                }, originEntry.localStorage);
              }
            }
          }
          data = { loaded: inPath };
        } else if (action === 'block') {
          blockingEnabled = true;
          await applyBlockingViaCdp(cdp, {
            blockThirdParty: Boolean(step.thirdParty || step.blockThirdParty),
            blockMedia: Boolean(step.media || step.blockMedia),
            blockUrls: step.urls || step.blockUrls,
          });
          data = { blocked: true };
        } else {
          throw new Error(`Unsupported batch action: ${action}`);
        }

        stepResults.push({ index: i, action, ok: true, ms: Date.now() - t0, data });
      } catch (err) {
        passed = false;
        stepResults.push({
          index: i,
          action,
          ok: false,
          ms: Date.now() - t0,
          error: err && err.message ? err.message.split('\n')[0] : String(err),
        });
        if (!step.continueOnError) break;
      }
    }
  } finally {
    if (detachListeners) detachListeners();
    if (blockingEnabled && cdp) {
      await clearBlockingViaCdp(cdp);
    }
    if (createdCdp && cdp) await cdp.detach().catch(() => {});
    if (slot && pool) {
      pool.release(slot);
    } else if (attachedCdp) {
      if (!reusedExistingPage && page) await page.close().catch(() => {});
      if (browser) await browser.close().catch(() => {});
    } else if (browser) {
      await browser.close().catch(() => {});
    }
  }

  return {
    passed,
    totalMs: Date.now() - startedAt,
    steps: stepResults,
    errors: {
      consoleErrors: buckets.consoleErrors,
      pageErrors: buckets.pageErrors,
      networkErrors: buckets.networkErrors,
    },
  };
}

// --- agent-browser CLI Helpers ---

function resolveNativeWinBinary(startDir) {
  if (!startDir) return null;
  const nativeName = `agent-browser-win32-${process.arch}.exe`;
  const candidates = [
    path.join(startDir, 'node_modules', 'agent-browser', 'bin', nativeName),
    path.join(startDir, 'agent-browser', 'bin', nativeName),
    path.resolve(startDir, '..', 'agent-browser', 'bin', nativeName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function resolveAgentBrowserBinary(options = {}) {
  const explicit = options.bin || process.env.AGENT_BROWSER_BIN;
  if (explicit && fs.existsSync(explicit)) return explicit;

  const isWin = process.platform === 'win32';
  const winNativeName = `agent-browser-win32-${process.arch}.exe`;

  // Fast-path on Windows: prefer native .exe directly under npm global node_modules to bypass .cmd shim
  if (isWin && process.env.APPDATA) {
    const globalNative = path.join(process.env.APPDATA, 'npm', 'node_modules', 'agent-browser', 'bin', winNativeName);
    if (fs.existsSync(globalNative)) return globalNative;
  }

  const searchDirs = [];

  let currentDir = options.cwd ? path.resolve(options.cwd) : process.cwd();
  while (currentDir) {
    searchDirs.push(path.join(currentDir, 'node_modules', '.bin'));
    const parent = path.dirname(currentDir);
    if (parent === currentDir) break;
    currentDir = parent;
  }

  searchDirs.push(path.resolve(__dirname, '..', 'node_modules', '.bin'));

  if (isWin && process.env.APPDATA) {
    searchDirs.push(path.join(process.env.APPDATA, 'npm'));
  }

  if (process.env.PATH) {
    for (const entry of process.env.PATH.split(path.delimiter)) {
      if (entry) searchDirs.push(entry);
    }
  }

  const seen = new Set();
  for (const dir of searchDirs) {
    const resolvedDir = path.resolve(dir);
    if (seen.has(resolvedDir)) continue;
    seen.add(resolvedDir);

    if (isWin) {
      const nativeDirect = path.join(resolvedDir, winNativeName);
      if (fs.existsSync(nativeDirect)) return nativeDirect;

      const exePath = path.join(resolvedDir, 'agent-browser.exe');
      if (fs.existsSync(exePath)) return exePath;

      const cmdPath = path.join(resolvedDir, 'agent-browser.cmd');
      if (fs.existsSync(cmdPath)) {
        return resolveNativeWinBinary(resolvedDir) || cmdPath;
      }
    } else {
      const binPath = path.join(resolvedDir, 'agent-browser');
      if (fs.existsSync(binPath)) return binPath;
    }
  }

  return null;
}

function hasAgentBrowser(options = {}) {
  return Boolean(resolveAgentBrowserBinary(options));
}

function quoteWinCmdArg(arg) {
  const s = String(arg);
  if (!/[\s"&|<>^()]/.test(s) && s.length > 0) return s;
  return `"${s.replace(/"/g, '""')}"`;
}

function runAgentBrowserRaw(bin, args = [], options = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-cli-'));
  const outFile = path.join(tmpDir, 'stdout.txt');
  const errFile = path.join(tmpDir, 'stderr.txt');
  let outFd;
  let errFd;
  try {
    outFd = fs.openSync(outFile, 'w');
    errFd = fs.openSync(errFile, 'w');

    const baseEnv = options.env || process.env;
    const mergedEnv = {
      ...baseEnv,
      AGENT_BROWSER_NO_VERSION_CHECK: baseEnv.AGENT_BROWSER_NO_VERSION_CHECK ?? '1',
    };

    const spawnOpts = {
      cwd: options.cwd || process.cwd(),
      env: mergedEnv,
      timeout: options.timeout ?? 60000,
      stdio: ['ignore', outFd, errFd],
      windowsHide: true,
    };

    let result;
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
      const cmdLine = `${quoteWinCmdArg(bin)} ${args.map(quoteWinCmdArg).join(' ')}`.trim();
      result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmdLine], {
        ...spawnOpts,
        windowsVerbatimArguments: true,
      });
    } else {
      result = spawnSync(bin, args, spawnOpts);
    }

    fs.closeSync(outFd);
    outFd = undefined;
    fs.closeSync(errFd);
    errFd = undefined;

    const stdout = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').trimEnd() : '';
    let stderr = fs.existsSync(errFile) ? fs.readFileSync(errFile, 'utf8').trimEnd() : '';
    if (result.error) {
      stderr = stderr ? `${stderr}\n${result.error.message}` : result.error.message;
    }
    return {
      status: typeof result.status === 'number' ? result.status : 1,
      stdout,
      stderr,
    };
  } finally {
    if (outFd !== undefined) {
      try { fs.closeSync(outFd); } catch {}
    }
    if (errFd !== undefined) {
      try { fs.closeSync(errFd); } catch {}
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

function shouldAutoScopeSession(args, options) {
  if (options.session === false) return false;
  if (args.some(arg => arg === '--session' || String(arg).startsWith('--session='))) return false;
  const skipSubcommands = new Set(['session', 'doctor', 'install', '--version', '-V', '--help', '-h', 'help']);
  if (args.length === 0 || skipSubcommands.has(String(args[0]))) return false;
  return true;
}

const sessionIdCache = new Map();

function agentBrowser(args = [], options = {}) {
  const bin = resolveAgentBrowserBinary(options);
  if (!bin) {
    return {
      status: 127,
      stdout: '',
      stderr: 'agent-browser binary not found. Run: npm install -g agent-browser && agent-browser install',
    };
  }

  let finalArgs = Array.isArray(args) ? args.map(String) : [String(args)];
  if (shouldAutoScopeSession(finalArgs, options)) {
    let sessionId = typeof options.session === 'string' && options.session.trim()
      ? options.session.trim()
      : null;
    if (!sessionId) {
      const prefix = options.sessionPrefix || 'ui';
      const cwd = path.resolve(options.cwd || process.cwd());
      const cacheKey = `${bin}\0${cwd}\0${prefix}`;
      if (sessionIdCache.has(cacheKey)) {
        sessionId = sessionIdCache.get(cacheKey);
      } else {
        const idResult = runAgentBrowserRaw(bin, ['session', 'id', '--scope', 'worktree', '--prefix', prefix], options);
        if (idResult.status === 0 && idResult.stdout.trim()) {
          sessionId = idResult.stdout.trim();
          sessionIdCache.set(cacheKey, sessionId);
        }
      }
    }
    if (sessionId) {
      finalArgs = ['--session', sessionId, ...finalArgs];
    }
  }

  return runAgentBrowserRaw(bin, finalArgs, options);
}

module.exports = {
  DEFAULT_AUDIT_VIEWPORTS,
  FIVE_AUDIT_VIEWPORTS,
  agentBrowser,
  applyBlockingViaCdp,
  auditLayout,
  captureScreenshotFast,
  clearBlockingViaCdp,
  collectSmallTouchTargets,
  connectWarmBrowser,
  createContext,
  detectDevServers,
  disableAnimations,
  executeBatch,
  getCompactAXTree,
  getExtraHeadersFromEnv,
  handleCookieBanner,
  hasAgentBrowser,
  inspectAXTree,
  launchBrowser,
  normalizeAuditViewports,
  parseViewportsSpec,
  resolveAgentBrowserBinary,
  resolveTargetUrl,
  runA11yAuditCli,
  runInPageA11yAudit,
  takeScreenshot,
};
