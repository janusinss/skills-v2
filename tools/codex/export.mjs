import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleRoot, sourceRoot, repoRoot, filesIn, assertNoSymlinkAncestors, within, sha256, slash, json, verifyBundleFiles, verifyBundleFilesAsync } from './lib.mjs';
import { planGitignore, applyGitignore } from './gitignore.mjs';
import { normalizePhotos, photoCatalog } from '../photo-library.mjs';
import { mkdirLeafDirsAsync, runConcurrent } from '../lib/fs-batch.mjs';
import { formatBatchEolIfNeeded } from '../lib/installer-deps.mjs';

export function resolveTarget(target, root = bundleRoot) {
  if (!target || !path.isAbsolute(target)) throw new Error('--target must be an absolute project directory');
  const destination = path.resolve(target);
  assertNoSymlinkAncestors(destination);
  if (destination === repoRoot || within(sourceRoot, destination) || within(root, destination) || within(path.join(repoRoot, 'tools'), destination) || within(destination, repoRoot)) throw new Error('Choose a target project separate from the original source and distribution directories');
  return destination;
}

export function normalizeMode(mode = 'harness') {
  if (typeof mode !== 'string') throw new Error('Invalid --mode. Choose harness or designer.');
  const normalized = mode.trim().toLowerCase();
  if (normalized === 'normal') return 'designer';
  if (normalized !== 'harness' && normalized !== 'designer') throw new Error(`Unknown mode ${mode}. Choose harness or designer.`);
  return normalized;
}

export function resolveHooksSourceFile(mode = 'harness', root = bundleRoot) {
  return normalizeMode(mode) === 'designer'
    ? path.join(root, 'hooks.impeccable.example.json')
    : path.join(root, 'hooks.example.json');
}

export function loadModes(root = bundleRoot) {
  const candidates = [
    path.join(root, 'modes.json'),
    path.join(bundleRoot, 'modes.json'),
    path.join(repoRoot, 'tools/modes.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, 'utf8'));
    }
  }
  throw new Error(`Missing modes.json in ${root} or tools/modes.json`);
}

export function allowedSetForMode(modes, category, mode, edition = 'codex') {
  const resolvedMode = normalizeMode(mode);
  const section = modes?.[category];
  if (!section) return new Set();
  const modeKey = resolvedMode === 'designer' ? 'designerOnly' : 'harnessOnly';
  const allowed = new Set([...(section.shared || []), ...(section[modeKey] || [])]);
  if (category === 'skills' && modes?.editionExtraSkills?.[edition]) {
    const extra = modes.editionExtraSkills[edition];
    for (const item of [...(extra.shared || []), ...(extra[modeKey] || [])]) {
      allowed.add(item);
    }
  }
  return allowed;
}

export function forbiddenSetForMode(modes, category, mode, edition = 'codex') {
  const resolvedMode = normalizeMode(mode);
  const section = modes?.[category];
  if (!section) return new Set();
  const oppositeKey = resolvedMode === 'designer' ? 'harnessOnly' : 'designerOnly';
  const forbidden = new Set(section[oppositeKey] || []);
  if (category === 'skills' && modes?.editionExtraSkills?.[edition]) {
    const extra = modes.editionExtraSkills[edition];
    for (const item of extra[oppositeKey] || []) {
      forbidden.add(item);
    }
  }
  return forbidden;
}

export function planExport({ target, profile = 'all', includeHooks = true, mode = 'harness' }, root = bundleRoot) {
  const destination = resolveTarget(target, root);
  const resolvedMode = normalizeMode(mode);
  const modes = loadModes(root);
  const allowedSkills = allowedSetForMode(modes, 'skills', resolvedMode, 'codex');
  const allowedRules = allowedSetForMode(modes, 'rules', resolvedMode, 'codex');
  const allowedAgents = allowedSetForMode(modes, 'agents', resolvedMode, 'codex');
  const allowedResources = allowedSetForMode(modes, 'resources', resolvedMode, 'codex');
  const hookSet = !includeHooks ? 'none' : resolvedMode === 'designer' ? 'impeccable' : 'harness';
  const profiles = JSON.parse(fs.readFileSync(path.join(root, 'profiles.json'), 'utf8'));
  const all = fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true }).filter(entry => entry.isDirectory() && fs.existsSync(path.join(root, 'skills', entry.name, 'SKILL.md'))).map(entry => entry.name);
  let requested;
  if (profile === 'all') requested = [...all];
  else if (profile === 'fullstack') requested = [...new Set([...profiles.frontend, ...profiles.backend])];
  else if (profiles[profile]) requested = [...profiles[profile]];
  else throw new Error(`Unknown profile ${profile}. Choose all, minimal, frontend, backend, security, or fullstack.`);
  for (const skill of requested) {
    if (!all.includes(skill)) throw new Error(`Missing skill ${skill} in profile ${profile}`);
  }
  let selected = requested.filter(skill => allowedSkills.has(skill));
  const coreSkills = resolvedMode === 'designer'
    ? ['swarm', 'frontend', 'ui-always', 'motion', 'seo-audit', 'starting-brandnew', 'starting-existing']
    : ['swarm', 'learn', 'backend', 'security', 'penetrating-and-testing'];
  for (const core of coreSkills) {
    if (all.includes(core) && allowedSkills.has(core) && !selected.includes(core)) selected.push(core);
  }
  const entries = [];
  const missingDirs = new Set();
  const checkedDirs = new Set();
  const isWin = process.platform === 'win32';
  const checkOutputPath = output => {
    const lastSep = output.lastIndexOf(path.sep);
    const parent = lastSep > 0 ? output.slice(0, lastSep) : destination;
    if (missingDirs.has(parent)) return;
    if (!checkedDirs.has(parent)) {
      const missingChain = [];
      const existingChain = [];
      let current = parent;
      for (;;) {
        if (checkedDirs.has(current) || missingDirs.has(current)) break;
        try {
          if (fs.lstatSync(current).isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${current}`);
          existingChain.push(current);
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error;
          missingChain.push(current);
        }
        const next = path.dirname(current);
        if (next === current) break;
        current = next;
      }
      for (const dir of existingChain) checkedDirs.add(dir);
      for (const dir of missingChain) missingDirs.add(dir);
      if (missingDirs.has(parent)) return;
    }
    try {
      const st = fs.lstatSync(output);
      if (st.isSymbolicLink()) throw new Error(`Refusing a symlink destination: ${output}`);
      throw new Error(`Destination already exists: ${output}. Export to a new directory or review and merge manually.`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  };
  const destPrefix = destination.endsWith(path.sep) ? destination : destination + path.sep;
  const add = (source, relative) => {
    const isSimple = !relative.includes('..') && !relative.includes('\\') && !relative.startsWith('/') && !relative.includes('/./');
    const output = isSimple
      ? (isWin ? destPrefix + (relative.includes('/') ? relative.replaceAll('/', '\\') : relative) : destPrefix + relative)
      : path.resolve(destination, relative);
    if (!isSimple && !within(destination, output)) throw new Error(`Export path escapes its target: ${relative}`);
    checkOutputPath(output);
    entries.push({ source, destination: output, relative });
  };
  const agentsSource = resolvedMode === 'designer'
    ? path.join(root, 'AGENTS.designer.md')
    : path.join(root, 'AGENTS.md');
  if (!fs.existsSync(agentsSource)) {
    throw new Error(`Missing ${path.basename(agentsSource)} in Codex bundle at ${root}. Rebuild the bundle or use a complete release checkout.`);
  }
  add(agentsSource, 'AGENTS.md');
  const designerSwarmRule = path.join(root, 'swarm.designer.md');
  for (const area of ['rules', 'agents', 'resources', 'scripts']) {
    const dir = path.join(root, area);
    if (fs.existsSync(dir)) {
      for (const source of filesIn(dir)) {
        const relInArea = slash(path.relative(dir, source));
        let effectiveSource = source;
        if (area === 'rules') {
          if (!allowedRules.has(relInArea)) continue;
          if (resolvedMode === 'designer' && relInArea === 'swarm.md') {
            if (!fs.existsSync(designerSwarmRule)) {
              throw new Error(`Missing swarm.designer.md in Codex bundle at ${root}. Rebuild the bundle or use a complete release checkout.`);
            }
            effectiveSource = designerSwarmRule;
          }
        } else if (area === 'agents') {
          const agentName = path.basename(source).replace(/\.(?:md|toml)$/i, '');
          if (!allowedAgents.has(agentName)) continue;
        } else if (area === 'resources') {
          const topEntry = relInArea.split('/')[0];
          if (!allowedResources.has(topEntry)) continue;
        } else if (area === 'scripts') {
          const scriptName = path.basename(source);
          if (resolvedMode === 'harness' && scriptName === 'designer-hook.cjs') continue;
          if (resolvedMode === 'designer' && scriptName === 'harness-hook.cjs') continue;
        }
        add(effectiveSource, slash(path.join('.codex', area, relInArea)));
      }
    }
  }
  for (const skill of selected) {
    const directory = path.join(root, 'skills', skill);
    const dirPrefix = directory.endsWith(path.sep) ? directory : directory + path.sep;
    const dirPrefixLen = dirPrefix.length;
    const relSkillPrefix = `.codex/skills/${skill}/`;
    for (const source of filesIn(directory)) {
      const subRaw = source.startsWith(dirPrefix) ? source.slice(dirPrefixLen) : path.relative(directory, source);
      const sub = subRaw.includes('\\') ? subRaw.replaceAll('\\', '/') : subRaw;
      add(source, relSkillPrefix + sub);
    }
  }
  const configExample = path.join(root, 'config.example.toml');
  if (fs.existsSync(configExample)) add(configExample, '.codex/config.example.toml');
  const modeHookExample = resolveHooksSourceFile(resolvedMode, root);
  if (fs.existsSync(modeHookExample)) {
    add(modeHookExample, `.codex/${path.basename(modeHookExample)}`);
  }
  if (includeHooks) {
    if (!fs.existsSync(modeHookExample)) {
      throw new Error(`Missing ${path.basename(modeHookExample)} in Codex bundle at ${root}. Rebuild the bundle or use a complete release checkout.`);
    }
    add(modeHookExample, '.codex/hooks.json');
  }
  const installManifest = path.join(destination, '.codex/codex-install.json');
  assertNoSymlinkAncestors(installManifest);
  if (fs.existsSync(installManifest)) throw new Error(`Destination already exists: ${installManifest}`);
  return { target: destination, profile, mode: resolvedMode, topLevelSkills: selected.length, includeHooks, hookSet, entries, installManifest, gitignore: planGitignore(destination, root) };
}

const tomlHeaderRe = /^\s*\[{1,2}[^\]\r\n]+\]{1,2}\s*(?:#.*)?$/m;

function extractTomlSection(text, header) {
  const escaped = header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startMatch = new RegExp(`^\\s*\\[${escaped}\\]\\s*(?:#.*)?$`, 'm').exec(text);
  if (!startMatch) return null;
  const startIndex = startMatch.index;
  const afterHeader = startIndex + startMatch[0].length;
  const nextTable = tomlHeaderRe.exec(text.slice(afterHeader));
  const endIndex = nextTable ? afterHeader + nextTable.index : text.length;
  return text.slice(startIndex, endIndex).trimEnd();
}

export function mergeCodexConfigToml(existingText, exampleText) {
  let updated = existingText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  let changed = false;

  const featuresHeaderRe = /^\s*\[features\]\s*(?:#.*)?$/m;
  const featuresMatch = featuresHeaderRe.exec(updated);
  if (featuresMatch) {
    const afterHeader = featuresMatch.index + featuresMatch[0].length;
    const nextTable = tomlHeaderRe.exec(updated.slice(afterHeader));
    const sectionEnd = nextTable ? afterHeader + nextTable.index : updated.length;
    const sectionBody = updated.slice(afterHeader, sectionEnd);
    if (!/^\s*multi_agent\s*=/m.test(sectionBody)) {
      updated = `${updated.slice(0, afterHeader)}\nmulti_agent = true${updated.slice(afterHeader)}`;
      changed = true;
    }
  } else {
    const firstHeader = tomlHeaderRe.exec(updated);
    const topLevelEnd = firstHeader ? firstHeader.index : updated.length;
    const topLevel = updated.slice(0, topLevelEnd);
    if (/^\s*features\.(?!multi_agent_v2\b)/m.test(topLevel)) {
      if (!/^\s*features\.multi_agent\s*=/m.test(topLevel)) {
        const dottedRe = /^\s*features\.(?!multi_agent_v2\b)[^\n]*/gm;
        let lastMatch = null;
        for (let m; (m = dottedRe.exec(topLevel)) !== null;) lastMatch = m;
        const insertAt = lastMatch ? lastMatch.index + lastMatch[0].length : topLevelEnd;
        updated = `${updated.slice(0, insertAt)}\nfeatures.multi_agent = true${updated.slice(insertAt)}`;
        changed = true;
      }
    } else {
      const featuresBlock = extractTomlSection(exampleText, 'features') || '[features]\nmulti_agent = true';
      updated = updated.trim() ? `${updated.trimEnd()}\n\n${featuresBlock}\n` : `${featuresBlock}\n`;
      changed = true;
    }
  }

  if (!/^\s*\[features\.multi_agent_v2\]\s*(?:#.*)?$/m.test(updated)) {
    const v2Block = extractTomlSection(exampleText, 'features.multi_agent_v2') || [
      '[features.multi_agent_v2]',
      'enabled = true',
      'max_concurrent_threads_per_session = 16',
      'min_wait_timeout_ms = 10000',
      'default_wait_timeout_ms = 30000',
      'max_wait_timeout_ms = 3600000',
      'hide_spawn_agent_metadata = false',
    ].join('\n');
    updated = updated.trim() ? `${updated.trimEnd()}\n\n${v2Block}\n` : `${v2Block}\n`;
    changed = true;
  }

  return { changed, content: updated.endsWith('\n') ? updated : `${updated}\n` };
}

export function planCodexConfigToml(target, root = bundleRoot) {
  const examplePath = path.join(root, 'config.example.toml');
  if (!fs.existsSync(examplePath)) return { path: '.codex/config.toml', action: 'skipped' };
  const configPath = path.join(target, '.codex/config.toml');
  assertNoSymlinkAncestors(configPath);
  const exampleText = fs.readFileSync(examplePath, 'utf8').replace(/\r\n/g, '\n');
  if (!fs.existsSync(configPath)) {
    return { path: '.codex/config.toml', action: 'created', configPath, content: exampleText.endsWith('\n') ? exampleText : `${exampleText}\n` };
  }
  const existingText = fs.readFileSync(configPath, 'utf8');
  const merged = mergeCodexConfigToml(existingText, exampleText);
  return {
    path: '.codex/config.toml',
    action: merged.changed ? 'merged' : 'unchanged',
    configPath,
    content: merged.content,
  };
}

export function applyCodexConfigToml(target, root = bundleRoot) {
  const plan = planCodexConfigToml(target, root);
  if (plan.action === 'created') {
    fs.mkdirSync(path.dirname(plan.configPath), { recursive: true });
    fs.writeFileSync(plan.configPath, plan.content, { encoding: 'utf8', flag: 'wx' });
  } else if (plan.action === 'merged') {
    fs.writeFileSync(plan.configPath, plan.content, 'utf8');
  }
  return { path: plan.path, action: plan.action };
}

export function exportBundle(options, root = bundleRoot) {
  const plan = planExport(options, root);
  const resolvedRoot = path.resolve(root);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const rootPrefixLen = rootPrefix.length;
  const fastRel = src => {
    if (src.startsWith(rootPrefix)) {
      const r = src.slice(rootPrefixLen);
      return r.includes('\\') ? r.replaceAll('\\', '/') : r;
    }
    return slash(path.relative(root, src));
  };
  const entryRels = plan.entries.map(entry => fastRel(entry.source));
  const selectedRelatives = new Set(entryRels);
  const { manifest, files } = verifyBundleFiles(root, { onlyRelatives: selectedRelatives, loadBuffers: !options.dryRun });
  for (let i = 0; i < entryRels.length; i++) {
    if (!files.has(entryRels[i])) throw new Error(`Unverified bundle file: ${plan.entries[i].source}`);
  }
  if (options.dryRun) {
    const configPlan = planCodexConfigToml(plan.target, root);
    const preview = { target: plan.target, profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, includeHooks: plan.includeHooks, hookSet: plan.hookSet, files: plan.entries.length + 2, gitignore: { ...plan.gitignore.record, action: plan.gitignore.action }, configToml: { path: configPlan.path, action: configPlan.action }, dryRun: true };
    Object.defineProperty(preview, '_photoCatalog', { value: photoCatalog(plan.mode, '.codex', plan.entries), enumerable: false });
    return preview;
  }
  const hashes = {};
  const createdDirs = new Set();
  for (let i = 0; i < plan.entries.length; i++) {
    const entry = plan.entries[i];
    const bundleRelative = entryRels[i];
    const data = files.get(bundleRelative);
    const parent = path.dirname(entry.destination);
    if (!createdDirs.has(parent)) {
      fs.mkdirSync(parent, { recursive: true });
      createdDirs.add(parent);
    }
    // Exclusive creation also prevents overwriting a file created after preflight.
    fs.writeFileSync(entry.destination, formatBatchEolIfNeeded(entry.relative, data), { flag: 'wx' });
    hashes[entry.relative] = manifest.files?.[bundleRelative]?.outputHash ?? sha256(data);
  }
  const gitignore = applyGitignore(plan.gitignore);
  const configToml = applyCodexConfigToml(plan.target, root);
  // .gitignore and .codex/config.toml are shared project configuration. Record
  // them outside immutable payload hashes so later user edits remain valid.
  const installManifestData = { source: 'skills-v2 Codex edition', formatVersion: 2, hashing: 'sha256-lf-text', profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, hooksIncluded: plan.includeHooks, hookSet: plan.hookSet, gitignore: plan.gitignore.record, files: hashes };
  fs.writeFileSync(plan.installManifest, json(installManifestData), { flag: 'wx' });
  const result = { target: plan.target, profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, includeHooks: plan.includeHooks, hookSet: plan.hookSet, files: plan.entries.length + 2, gitignore, configToml, dryRun: false };
  Object.defineProperty(result, '_installState', {
    value: { manifestPath: plan.installManifest, manifest: installManifestData },
    enumerable: false,
  });
  return result;
}

export async function exportBundleAsync(options, root = bundleRoot) {
  const plan = planExport(options, root);
  const resolvedRoot = path.resolve(root);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const rootPrefixLen = rootPrefix.length;
  const fastRel = src => {
    if (src.startsWith(rootPrefix)) {
      const r = src.slice(rootPrefixLen);
      return r.includes('\\') ? r.replaceAll('\\', '/') : r;
    }
    return slash(path.relative(root, src));
  };
  const entryRels = plan.entries.map(entry => fastRel(entry.source));
  const selectedRelatives = new Set(entryRels);
  const preverified = options._preverifiedBundle;
  const { manifest, files } = (preverified && !options.dryRun)
    ? preverified
    : await verifyBundleFilesAsync(root, { onlyRelatives: selectedRelatives, loadBuffers: !options.dryRun });
  for (let i = 0; i < entryRels.length; i++) {
    if (!files.has(entryRels[i])) throw new Error(`Unverified bundle file: ${plan.entries[i].source}`);
  }
  if (options.dryRun) {
    const configPlan = planCodexConfigToml(plan.target, root);
    const preview = { target: plan.target, profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, includeHooks: plan.includeHooks, hookSet: plan.hookSet, files: plan.entries.length + 2, gitignore: { ...plan.gitignore.record, action: plan.gitignore.action }, configToml: { path: configPlan.path, action: configPlan.action }, dryRun: true };
    Object.defineProperty(preview, '_photoCatalog', { value: photoCatalog(plan.mode, '.codex', plan.entries), enumerable: false });
    return preview;
  }
  await mkdirLeafDirsAsync(plan.entries.map(entry => entry.destination), plan.target, 16);
  const hashValues = new Array(plan.entries.length);
  await runConcurrent(plan.entries, 24, async (entry, i) => {
    const bundleRelative = entryRels[i];
    const data = files.get(bundleRelative);
    // Exclusive creation also prevents overwriting a file created after preflight.
    if (data !== null) {
      await fsp.writeFile(entry.destination, formatBatchEolIfNeeded(entry.relative, data), { flag: 'wx' });
      hashValues[i] = manifest.files?.[bundleRelative]?.outputHash ?? sha256(data);
    } else {
      if (/\.(?:cmd|bat)$/i.test(entry.relative)) {
        const rawBuf = await fsp.readFile(entry.source);
        await fsp.writeFile(entry.destination, formatBatchEolIfNeeded(entry.relative, rawBuf), { flag: 'wx' });
      } else {
        await fsp.copyFile(entry.source, entry.destination, fs.constants.COPYFILE_EXCL);
      }
      hashValues[i] = manifest.files[bundleRelative].outputHash;
    }
  });
  const hashes = {};
  for (let i = 0; i < plan.entries.length; i++) {
    hashes[plan.entries[i].relative] = hashValues[i];
  }
  const gitignore = applyGitignore(plan.gitignore);
  const configToml = applyCodexConfigToml(plan.target, root);
  // .gitignore and .codex/config.toml are shared project configuration. Record
  // them outside immutable payload hashes so later user edits remain valid.
  const installManifestData = { source: 'skills-v2 Codex edition', formatVersion: 2, hashing: 'sha256-lf-text', profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, hooksIncluded: plan.includeHooks, hookSet: plan.hookSet, gitignore: plan.gitignore.record, files: hashes };
  await fsp.writeFile(plan.installManifest, json(installManifestData), { flag: 'wx' });
  const result = { target: plan.target, profile: plan.profile, mode: plan.mode, topLevelSkills: plan.topLevelSkills, includeHooks: plan.includeHooks, hookSet: plan.hookSet, files: plan.entries.length + 2, gitignore, configToml, dryRun: false };
  Object.defineProperty(result, '_installState', {
    value: { manifestPath: plan.installManifest, manifest: installManifestData },
    enumerable: false,
  });
  return result;
}

export function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === '--target' || value === '--profile' || value === '--mode' || value === '--photos') {
      if (!args[index + 1] || args[index + 1].startsWith('--')) throw new Error(`${value} requires a value`);
      const nextValue = args[++index];
      if (value === '--mode') options.mode = normalizeMode(nextValue);
      else if (value === '--photos') options.photos = normalizePhotos(nextValue);
      else options[value.slice(2)] = nextValue;
    } else if (value === '--dry-run') options.dryRun = true;
    else if (value === '--include-hooks') options.includeHooks = true;
    else if (value === '--no-hooks') options.includeHooks = false;
    else if (value === '--help' || value === '-h') options.help = true;
    else throw new Error(`Unknown option ${value}`);
  }
  return options;
}

function printUsage() {
  console.log(`Usage: node tools/codex/export.mjs [options]

Options:
  --target <absolute-dir>        Target project directory
  --profile <name>               Profile (all, minimal, frontend, backend, security, fullstack)
  --mode <harness|designer>      Hook & policy mode: harness (default) or designer (alias: normal)
  --photos <full|lite|none>      Install option only (rejected by export; use install.mjs)
  --with-firecrawl               Install option only (use tools/codex/install.mjs)
  --no-hooks                     Disable all active hooks
  --include-hooks                Enable active hooks (default)
  --dry-run                      Preview without writing files
  --resume                       Install option only (use tools/codex/install.mjs)
  -h, --help                     Show this help message
`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      printUsage();
    } else {
      if (options.photos) throw new Error('--photos applies to installs; the exporter never copies photographs. Use install.mjs instead.');
      console.log(json(await exportBundleAsync(options)));
    }
  }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
