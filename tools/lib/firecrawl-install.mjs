import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const WINDOWS_LINKERS = ['cl.exe', 'gcc', 'clang', 'cc'];
const POSIX_LINKERS = ['gcc', 'clang', 'cc'];

function normalizeOptionalString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function resolveHomeBase(platform, homeDir, userProfile) {
  if (platform === 'win32') {
    if (typeof userProfile === 'string') return userProfile.trim();
    if (typeof homeDir === 'string') return homeDir.trim();
    return process.env.USERPROFILE || os.homedir();
  }
  if (typeof homeDir === 'string') return homeDir.trim();
  if (typeof userProfile === 'string') return userProfile.trim();
  return process.env.HOME || os.homedir();
}

export function resolveCargoFirecrawlBinary(platform = process.platform, homeDir) {
  const base = typeof homeDir === 'string'
    ? homeDir.trim()
    : resolveHomeBase(platform, undefined, undefined);
  if (!base) return null;
  if (platform === 'win32') {
    return path.win32.join(base, '.cargo', 'bin', 'firecrawl-local.exe');
  }
  return path.posix.join(base, '.cargo', 'bin', 'firecrawl-local');
}

function buildManualCommands(platform, { missingCargo, missingLinker }) {
  const commands = [];
  if (platform === 'win32') {
    if (missingCargo) {
      commands.push('winget install Rustlang.Rustup');
    }
    if (missingLinker) {
      commands.push('Install Visual Studio Build Tools (Desktop development with C++) manually (never auto-downloaded)');
    }
    commands.push('cargo install firecrawl-local --locked');
    commands.push('$env:FIRECRAWL_CLOUD="off"; firecrawl-local --version');
    return commands;
  }
  if (missingCargo) {
    commands.push('curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh');
  }
  if (missingLinker) {
    commands.push(
      platform === 'darwin'
        ? 'xcode-select --install'
        : 'Install build-essential (gcc/cc) via your OS package manager'
    );
  }
  commands.push('cargo install firecrawl-local --locked');
  commands.push('FIRECRAWL_CLOUD=off firecrawl-local --version');
  return commands;
}

/**
 * Pure 4-state decision core for optional firecrawl-local CLI setup.
 * Performs zero I/O and zero subprocess calls.
 */
export function planFirecrawlInstall(env = {}) {
  const platform = env.platform || process.platform;
  const homeBase = resolveHomeBase(platform, env.homeDir, env.userProfile);
  const installedVersion = normalizeOptionalString(env.installedVersion);
  const cargoBinExists = Boolean(env.cargoBinExists);
  const withFirecrawl = Boolean(env.withFirecrawl);
  const hasCargo = Boolean(env.hasCargo);
  const linker = normalizeOptionalString(env.linker);

  // State 1: already available on PATH — skip reinstall
  if (installedVersion) {
    return {
      state: 'skip-installed',
      version: installedVersion,
      message: `firecrawl-local already installed on PATH (${installedVersion}); skipping install.`
    };
  }

  // State 2: compiled binary exists under cargo bin dir but is missing from PATH
  if (cargoBinExists) {
    const binaryPath = resolveCargoFirecrawlBinary(platform, homeBase);
    const pathFix = platform === 'win32'
      ? '$env:PATH = "$env:USERPROFILE\\.cargo\\bin;$env:PATH"'
      : 'export PATH="$HOME/.cargo/bin:$PATH"';
    return {
      state: 'warn-path',
      binaryPath,
      pathFix,
      message: `firecrawl-local found at ${binaryPath || '~/.cargo/bin'} but is not on PATH; skipping rebuild. Fix PATH: ${pathFix}`
    };
  }

  // State 3: explicit opt-in with both cargo and a C linker available
  if (withFirecrawl && hasCargo && linker) {
    return {
      state: 'install-cargo',
      command: ['cargo', 'install', 'firecrawl-local', '--locked'],
      linker,
      message: `Installing firecrawl-local via cargo (linker: ${linker}); keeping FIRECRAWL_CLOUD=off and never running init.`
    };
  }

  // State 4: not requested or missing prerequisites — never fail core install
  const missingPrereqs = [];
  if (!withFirecrawl) {
    missingPrereqs.push('--with-firecrawl');
  }
  const missingCargo = (withFirecrawl || env.hasCargo === false) && !hasCargo;
  const missingLinker = (withFirecrawl || env.linker === null) && !linker;
  if (missingCargo) {
    missingPrereqs.push('cargo');
  }
  if (missingLinker) {
    missingPrereqs.push('C linker (cl.exe, gcc, clang, or cc)');
  }
  const manualCommands = buildManualCommands(platform, {
    missingCargo: missingCargo || !withFirecrawl,
    missingLinker: missingLinker || !withFirecrawl
  });
  const reason = missingPrereqs.join(', ');
  const message = withFirecrawl
    ? `Skipping optional firecrawl-local install (missing: ${reason}). Core install continues. Manual setup: ${manualCommands.join(' ; ')}`
    : `Optional firecrawl-local install not requested (pass --with-firecrawl to enable). Manual setup: ${manualCommands.join(' ; ')}`;

  return {
    state: 'skip-missing-prereqs',
    optInRequested: withFirecrawl,
    missingPrereqs,
    manualCommands,
    message
  };
}

function runProbe(execute, command, args) {
  try {
    return execute(command, args, {
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false
    });
  } catch (error) {
    return { error, status: null, stdout: '', stderr: '' };
  }
}

function detectLinker(platform, execute) {
  const candidates = platform === 'win32' ? WINDOWS_LINKERS : POSIX_LINKERS;
  const locator = platform === 'win32' ? 'where.exe' : 'which';
  let locatorMissing = false;
  for (const candidate of candidates) {
    if (!locatorMissing) {
      const res = runProbe(execute, locator, [candidate]);
      if (res && !res.error && res.status === 0) {
        return candidate;
      }
      if (res?.error?.code === 'ENOENT') {
        locatorMissing = true;
      } else {
        continue;
      }
    }
    if (candidate !== 'cl.exe') {
      const fallback = runProbe(execute, candidate, ['--version']);
      if (fallback && !fallback.error && fallback.status === 0) {
        return candidate;
      }
    }
  }
  return null;
}

/**
 * Imperative probe shell. Returns immediately with zero subprocesses when
 * withFirecrawl is false.
 */
export function probeFirecrawlEnv({
  platform = process.platform,
  homeDir,
  userProfile,
  withFirecrawl = false,
  execute = spawnSync,
  existsSync = fs.existsSync
} = {}) {
  const resolvedHome = resolveHomeBase(platform, homeDir, userProfile);
  if (!withFirecrawl) {
    return {
      platform,
      homeDir: resolvedHome,
      userProfile: platform === 'win32' ? resolvedHome : userProfile,
      installedVersion: null,
      cargoBinExists: false,
      withFirecrawl: false,
      hasCargo: false,
      linker: null
    };
  }

  let installedVersion = null;
  const versionRes = runProbe(execute, 'firecrawl-local', ['--version']);
  if (versionRes && !versionRes.error && versionRes.status === 0) {
    const firstLine = typeof versionRes.stdout === 'string'
      ? versionRes.stdout.trim().split(/\r?\n/)[0]
      : '';
    installedVersion = normalizeOptionalString(firstLine) || 'installed';
  }
  if (installedVersion) {
    return {
      platform,
      homeDir: resolvedHome,
      userProfile: platform === 'win32' ? resolvedHome : userProfile,
      installedVersion,
      cargoBinExists: false,
      withFirecrawl: true,
      hasCargo: false,
      linker: null
    };
  }

  const binaryPath = resolveCargoFirecrawlBinary(platform, resolvedHome);
  const cargoBinExists = Boolean(binaryPath && existsSync(binaryPath));
  if (cargoBinExists) {
    return {
      platform,
      homeDir: resolvedHome,
      userProfile: platform === 'win32' ? resolvedHome : userProfile,
      installedVersion: null,
      cargoBinExists: true,
      withFirecrawl: true,
      hasCargo: false,
      linker: null
    };
  }

  const cargoRes = runProbe(execute, 'cargo', ['--version']);
  const hasCargo = Boolean(cargoRes && !cargoRes.error && cargoRes.status === 0);
  const linker = detectLinker(platform, execute);

  return {
    platform,
    homeDir: resolvedHome,
    userProfile: platform === 'win32' ? resolvedHome : userProfile,
    installedVersion: null,
    cargoBinExists: false,
    withFirecrawl: true,
    hasCargo,
    linker
  };
}

/**
 * Orchestrates optional idempotent firecrawl-local installation without ever
 * calling `firecrawl-local init`, auto-downloading VS Build Tools, or failing
 * core skills-v2 installation.
 */
export function setupFirecrawlLocal({
  withFirecrawl = false,
  dryRun = false,
  execute = spawnSync,
  platform = process.platform,
  homeDir,
  userProfile,
  existsSync = fs.existsSync,
  logger = message => console.error(message)
} = {}) {
  if (!withFirecrawl) {
    const plan = planFirecrawlInstall({ platform, homeDir, userProfile, withFirecrawl: false });
    return { ...plan, status: plan.state, ran: false };
  }

  const env = probeFirecrawlEnv({
    platform,
    homeDir,
    userProfile,
    withFirecrawl: true,
    execute,
    existsSync
  });
  const plan = planFirecrawlInstall(env);

  if (plan.state !== 'install-cargo') {
    logger(plan.message);
    return { ...plan, status: plan.state, ran: false };
  }

  if (dryRun) {
    logger(`[dry-run] ${plan.message}`);
    return { ...plan, status: 'planned', ran: false };
  }

  logger(plan.message);
  try {
    const [cmd, ...args] = plan.command;
    const res = execute(cmd, args, {
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      shell: false
    });
    if (!res || res.error || res.status !== 0) {
      const reason = res?.error?.message || res?.stderr?.trim() || res?.signal || `exit ${res?.status ?? 1}`;
      logger(`firecrawl-local install warning (core install succeeded): ${reason}`);
      return { ...plan, status: 'install-failed', ran: true, error: reason };
    }
    logger('firecrawl-local installed via cargo. Use FIRECRAWL_CLOUD=off on CLI calls (do not run firecrawl-local init automatically).');
    return { ...plan, status: 'installed', ran: true };
  } catch (error) {
    const reason = error?.message || String(error);
    logger(`firecrawl-local install warning (core install succeeded): ${reason}`);
    return { ...plan, status: 'install-failed', ran: true, error: reason };
  }
}
