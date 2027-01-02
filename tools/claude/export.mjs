import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bundleRoot,
  sourceRoot,
  repoRoot,
  filesIn,
  assertNoSymlinkAncestors,
  within,
  sha256,
  slash,
  json,
  isRecord,
  verifyBundleFiles,
  verifyBundleFilesAsync
} from './lib.mjs';
import { planGitignore, applyGitignore } from './gitignore.mjs';
import { normalizePhotos, photoCatalog } from '../photo-library.mjs';
import { mkdirLeafDirsAsync, runConcurrent } from '../lib/fs-batch.mjs';
import { formatBatchEolIfNeeded } from '../lib/installer-deps.mjs';

export function resolveTarget(target, root = bundleRoot) {
  if (!target || !path.isAbsolute(target)) throw new Error('--target must be an absolute project directory');
  const destination = path.resolve(target);
  assertNoSymlinkAncestors(destination);
  if (
    destination === repoRoot ||
    within(sourceRoot, destination) ||
    within(root, destination) ||
    within(path.join(repoRoot, 'tools'), destination) ||
    within(destination, repoRoot)
  ) {
    throw new Error('Choose a target project separate from the original source and distribution directories');
  }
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

const stripBom = text => text.replace(/^\uFEFF/, '');

/** Rewrite cwd-relative bundle hook commands from older installs so a re-merge upgrades them instead of duplicating them. */
function upgradeLegacyHookCommands(groups) {
  const legacy = /^node \.claude\/scripts\/((?:designer-hook|harness-hook|memory-brief|swarm-subagent-guard)\.cjs)( [a-z-]+)?$/;
  return groups.map(group => (isRecord(group) && Array.isArray(group.hooks)
    ? {
        ...group,
        hooks: group.hooks.map(hook => (isRecord(hook) && typeof hook.command === 'string'
          ? { ...hook, command: hook.command.replace(legacy, (_, script, action = '') => `node "\${CLAUDE_PROJECT_DIR}/.claude/scripts/${script}"${action}`) }
          : hook))
      }
    : group));
}

export function applyClaudeSettingsHooks(target, root = bundleRoot, modeOrOptions = 'harness') {
  const opts = typeof modeOrOptions === 'string' ? { mode: modeOrOptions } : (modeOrOptions || {});
  const mode = normalizeMode(opts.mode || 'harness');
  const hooksFile = opts.hooksFile
    ? (path.isAbsolute(opts.hooksFile) ? opts.hooksFile : path.join(root, opts.hooksFile))
    : resolveHooksSourceFile(mode, root);
  if (!fs.existsSync(hooksFile)) return { path: '.claude/settings.json', action: 'skipped' };
  const parsedHooksFile = JSON.parse(stripBom(fs.readFileSync(hooksFile, 'utf8')));
  const bundleHooks = parsedHooksFile.hooks || {};
  const settingsPath = path.join(target, '.claude/settings.json');
  assertNoSymlinkAncestors(settingsPath);
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  let existing = {};
  let action = 'created';
  if (fs.existsSync(settingsPath)) {
    const raw = JSON.parse(stripBom(fs.readFileSync(settingsPath, 'utf8')));
    if (!isRecord(raw)) throw new Error('Existing .claude/settings.json must be a JSON object');
    existing = raw;
    action = 'merged';
  }
  const existingHooks = isRecord(existing.hooks) ? { ...existing.hooks } : {};
  for (const [event, entries] of Object.entries(bundleHooks)) {
    if (!Array.isArray(entries)) continue;
    const currentList = Array.isArray(existingHooks[event]) ? upgradeLegacyHookCommands(existingHooks[event]) : [];
    const seen = new Set(currentList.map(item => JSON.stringify(item)));
    for (const item of entries) {
      const serialized = JSON.stringify(item);
      if (!seen.has(serialized)) {
        currentList.push(item);
        seen.add(serialized);
      }
    }
    existingHooks[event] = currentList;
  }
  const merged = {
    outputStyle: 'Concise',
    ...existing,
    hooks: existingHooks
  };
  fs.writeFileSync(settingsPath, json(merged), 'utf8');
  return { path: '.claude/settings.json', action };
}

export function loadModes(root = bundleRoot) {
  const candidates = [
    path.join(root, 'modes.json'),
    path.join(repoRoot, 'tools', 'modes.json')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(stripBom(fs.readFileSync(candidate, 'utf8')));
    }
  }
  throw new Error(`Missing modes.json in ${root} or tools/modes.json`);
}

function allowedSetFor(section, mode) {
  const shared = Array.isArray(section?.shared) ? section.shared : [];
  const modeKey = mode === 'designer' ? 'designerOnly' : 'harnessOnly';
  const specific = Array.isArray(section?.[modeKey]) ? section[modeKey] : [];
  return new Set([...shared, ...specific]);
}

export function planExport({ target, profile = 'all', includeHooks = true, mode = 'harness' }, root = bundleRoot) {
  const destination = resolveTarget(target, root);
  const resolvedMode = normalizeMode(mode);
  const hookSet = !includeHooks ? 'none' : resolvedMode === 'designer' ? 'designer' : 'harness';
  const modes = loadModes(root);
  const allowedSkills = allowedSetFor(modes.skills, resolvedMode);
  const allowedRules = allowedSetFor(modes.rules, resolvedMode);
  const allowedAgents = allowedSetFor(modes.agents, resolvedMode);
  const allowedCommands = allowedSetFor(modes.claudeCommands, resolvedMode);
  const allowedResources = allowedSetFor(modes.resources, resolvedMode);

  const profiles = JSON.parse(stripBom(fs.readFileSync(path.join(root, 'profiles.json'), 'utf8')));
  const all = fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(path.join(root, 'skills', entry.name, 'SKILL.md')))
    .map(entry => entry.name);

  let selected;
  if (profile === 'all') selected = [...all];
  else if (profile === 'fullstack') selected = [...new Set([...(profiles.frontend || []), ...(profiles.backend || [])])];
  else if (profiles[profile]) selected = [...profiles[profile]];
  else throw new Error(`Unknown profile ${profile}. Choose all, minimal, frontend, backend, security, or fullstack.`);

  for (const skill of selected) {
    if (!all.includes(skill)) throw new Error(`Missing skill ${skill} in profile ${profile}`);
  }
  selected = selected.filter(skill => allowedSkills.has(skill));
  if (resolvedMode === 'harness' && all.includes('learn') && allowedSkills.has('learn') && !selected.includes('learn')) {
    selected.push('learn');
  }
  if (!selected.length) {
    throw new Error(`Profile ${profile} contains no skills compatible with ${resolvedMode} mode.`);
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

  const claudeMdSource = resolvedMode === 'designer' && fs.existsSync(path.join(root, 'CLAUDE.designer.md'))
    ? path.join(root, 'CLAUDE.designer.md')
    : path.join(root, 'CLAUDE.md');
  add(claudeMdSource, 'CLAUDE.md');

  const harnessLoopCommands = new Set(['contract.md', 'verify.md', 'flywheel.md']);
  const includeHarnessLoopCommands = resolvedMode === 'harness' && selected.includes('continuous-agent-loop');
  const designerSwarmRule = path.join(root, 'swarm.designer.md');

  for (const area of ['rules', 'agents', 'commands', 'resources', 'scripts']) {
    const dir = path.join(root, area);
    if (fs.existsSync(dir)) {
      for (const source of filesIn(dir)) {
        const base = path.basename(source);
        const relInArea = slash(path.relative(dir, source));
        if (area === 'rules' && !allowedRules.has(base)) continue;
        if (area === 'agents' && !allowedAgents.has(path.basename(source, '.md'))) continue;
        if (area === 'commands') {
          if (!allowedCommands.has(base)) continue;
          if (resolvedMode === 'harness' && !includeHarnessLoopCommands && harnessLoopCommands.has(base)) continue;
          if (resolvedMode === 'harness' && base === 'learn.md' && !selected.includes('learn')) continue;
        }
        if (area === 'resources') {
          const topSegment = relInArea.split('/')[0];
          if (!allowedResources.has(topSegment)) continue;
        }
        if (resolvedMode === 'designer' && area === 'scripts' && (base === 'memory-brief.cjs' || base === 'harness-hook.cjs')) continue;
        if (resolvedMode === 'harness' && area === 'scripts' && base === 'designer-hook.cjs') continue;
        let effectiveSource = source;
        if (resolvedMode === 'designer' && area === 'rules' && base === 'swarm.md' && fs.existsSync(designerSwarmRule)) {
          effectiveSource = designerSwarmRule;
        }
        add(effectiveSource, slash(path.join('.claude', area, relInArea)));
      }
    }
  }

  for (const skill of selected) {
    const directory = path.join(root, 'skills', skill);
    const dirPrefix = directory.endsWith(path.sep) ? directory : directory + path.sep;
    const dirPrefixLen = dirPrefix.length;
    const relSkillPrefix = `.claude/skills/${skill}/`;
    for (const source of filesIn(directory)) {
      const subRaw = source.startsWith(dirPrefix) ? source.slice(dirPrefixLen) : path.relative(directory, source);
      const sub = subRaw.includes('\\') ? subRaw.replaceAll('\\', '/') : subRaw;
      add(source, relSkillPrefix + sub);
    }
  }

  if (resolvedMode === 'harness') {
    add(path.join(root, 'hooks.example.json'), '.claude/hooks.example.json');
  } else {
    const impeccableHooksExample = path.join(root, 'hooks.impeccable.example.json');
    if (fs.existsSync(impeccableHooksExample)) {
      add(impeccableHooksExample, '.claude/hooks.impeccable.example.json');
    }
  }
  if (includeHooks) {
    const activeHooksSource = resolveHooksSourceFile(resolvedMode, root);
    if (!fs.existsSync(activeHooksSource)) {
      throw new Error(`Missing ${path.basename(activeHooksSource)} in Claude bundle at ${root}. Rebuild the bundle or use a complete release checkout.`);
    }
    add(activeHooksSource, '.claude/hooks.json');
  }

  const installManifest = path.join(destination, '.claude/claude-install.json');
  assertNoSymlinkAncestors(installManifest);
  if (fs.existsSync(installManifest)) throw new Error(`Destination already exists: ${installManifest}`);

  if (includeHooks) {
    const settingsPath = path.join(destination, '.claude/settings.json');
    assertNoSymlinkAncestors(settingsPath);
    if (fs.existsSync(settingsPath)) {
      if (!fs.statSync(settingsPath).isFile()) {
        throw new Error('Existing .claude/settings.json must be a regular file');
      }
      let existingSettings;
      try {
        existingSettings = JSON.parse(stripBom(fs.readFileSync(settingsPath, 'utf8')));
      } catch (error) {
        throw new Error(`Existing .claude/settings.json is invalid JSON: ${error.message}`);
      }
      if (!isRecord(existingSettings)) {
        throw new Error('Existing .claude/settings.json must be a JSON object');
      }
    }
  }

  return {
    target: destination,
    profile,
    mode: resolvedMode,
    topLevelSkills: selected.length,
    includeHooks,
    hookSet,
    entries,
    installManifest,
    gitignore: planGitignore(destination, root)
  };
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
    if (!files.has(entryRels[i])) {
      throw new Error(`Unverified bundle file: ${plan.entries[i].source}`);
    }
  }
  const settingsCount = plan.includeHooks ? 1 : 0;
  if (options.dryRun) {
    const preview = {
      target: plan.target,
      profile: plan.profile,
      mode: plan.mode,
      topLevelSkills: plan.topLevelSkills,
      includeHooks: plan.includeHooks,
      hookSet: plan.hookSet,
      files: plan.entries.length + 2 + settingsCount,
      gitignore: { ...plan.gitignore.record, action: plan.gitignore.action },
      dryRun: true
    };
    Object.defineProperty(preview, '_photoCatalog', { value: photoCatalog(plan.mode, '.claude', plan.entries), enumerable: false });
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
    fs.writeFileSync(entry.destination, formatBatchEolIfNeeded(entry.relative, data), { flag: 'wx' });
    hashes[entry.relative] = manifest.files?.[bundleRelative]?.outputHash ?? sha256(data);
  }

  const gitignore = applyGitignore(plan.gitignore);
  if (plan.includeHooks) applyClaudeSettingsHooks(plan.target, root, { mode: plan.mode });
  const installManifestData = {
    source: 'skills-v2 Claude Code edition',
    formatVersion: 1,
    hashing: 'sha256-lf-text',
    profile: plan.profile,
    mode: plan.mode,
    topLevelSkills: plan.topLevelSkills,
    hooksIncluded: plan.includeHooks,
    hookSet: plan.hookSet,
    gitignore: plan.gitignore.record,
    files: hashes
  };
  fs.writeFileSync(
    plan.installManifest,
    json(installManifestData),
    { flag: 'wx' }
  );

  const result = {
    target: plan.target,
    profile: plan.profile,
    mode: plan.mode,
    topLevelSkills: plan.topLevelSkills,
    includeHooks: plan.includeHooks,
    hookSet: plan.hookSet,
    files: plan.entries.length + 2 + settingsCount,
    gitignore,
    dryRun: false
  };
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
    if (!files.has(entryRels[i])) {
      throw new Error(`Unverified bundle file: ${plan.entries[i].source}`);
    }
  }
  const settingsCount = plan.includeHooks ? 1 : 0;
  if (options.dryRun) {
    const preview = {
      target: plan.target,
      profile: plan.profile,
      mode: plan.mode,
      topLevelSkills: plan.topLevelSkills,
      includeHooks: plan.includeHooks,
      hookSet: plan.hookSet,
      files: plan.entries.length + 2 + settingsCount,
      gitignore: { ...plan.gitignore.record, action: plan.gitignore.action },
      dryRun: true
    };
    Object.defineProperty(preview, '_photoCatalog', { value: photoCatalog(plan.mode, '.claude', plan.entries), enumerable: false });
    return preview;
  }

  await mkdirLeafDirsAsync(plan.entries.map(entry => entry.destination), plan.target, 16);
  const hashValues = new Array(plan.entries.length);
  await runConcurrent(plan.entries, 24, async (entry, i) => {
    const bundleRelative = entryRels[i];
    const data = files.get(bundleRelative);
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
  if (plan.includeHooks) applyClaudeSettingsHooks(plan.target, root, { mode: plan.mode });
  const installManifestData = {
    source: 'skills-v2 Claude Code edition',
    formatVersion: 1,
    hashing: 'sha256-lf-text',
    profile: plan.profile,
    mode: plan.mode,
    topLevelSkills: plan.topLevelSkills,
    hooksIncluded: plan.includeHooks,
    hookSet: plan.hookSet,
    gitignore: plan.gitignore.record,
    files: hashes
  };
  await fsp.writeFile(
    plan.installManifest,
    json(installManifestData),
    { flag: 'wx' }
  );

  const result = {
    target: plan.target,
    profile: plan.profile,
    mode: plan.mode,
    topLevelSkills: plan.topLevelSkills,
    includeHooks: plan.includeHooks,
    hookSet: plan.hookSet,
    files: plan.entries.length + 2 + settingsCount,
    gitignore,
    dryRun: false
  };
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
    } else if (value === '--dry-run') {
      options.dryRun = true;
    } else if (value === '--include-hooks') {
      options.includeHooks = true;
    } else if (value === '--no-hooks') {
      options.includeHooks = false;
    } else if (value === '--help' || value === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown option ${value}`);
    }
  }
  return options;
}

function printUsage() {
  console.log(`Usage: node tools/claude/export.mjs [options]

Options:
  --target <absolute-dir>        Target project directory
  --profile <name>               Profile (all, minimal, frontend, backend, security, fullstack)
  --mode <harness|designer>      Hook & policy mode: harness (default) or designer (alias: normal)
  --photos <full|lite|none>      Install option only (rejected by export; use install.mjs)
  --with-firecrawl               Install option only (use tools/claude/install.mjs)
  --no-hooks                     Disable all active hooks
  --include-hooks                Enable active hooks (default)
  --dry-run                      Preview without writing files
  --resume                       Install option only (use tools/claude/install.mjs)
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
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
