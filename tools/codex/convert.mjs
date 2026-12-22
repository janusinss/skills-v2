import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { parseSkill, supportedFields, isRecord, parseYaml, slash, sourceRoot } from './lib.mjs';

const descriptions = {
  'impeccable': 'Design, review, and polish frontend interfaces using Impeccable playbooks. Use for UI, typography, layout, accessibility, or interaction work.',
  'penetration-testing-with-strix': 'Run an authorized penetration test with Strix and report evidence of exploitable vulnerabilities in web apps, APIs, or repositories.',
  'fix-security-vulnerabilities-with-strix': 'Fix verified security findings from Strix by addressing their root causes and checking that the original exploits fail.',
  'ci-security-scanning-with-strix': 'Configure Strix security scanning in CI when the user requests automated security checks or gates for code changes.',
  'playwright-skill': 'Automate and verify websites with Playwright. Use for browser interactions, screenshots, responsive checks, or testing user journeys.',
  'prompt-enhancer': 'Deconstruct concepts into domain-adaptive P0-P3 product architecture, data models, PRODUCT.md specs, and execution-ready Master Prompts.',
  'prompt-enhancer-frontend': 'Expand UI concepts into exhaustive P0-P3 page/component matrices, interaction states, responsive journeys, and frontend Master Prompts.',
  'prompt-enhancer-backend': 'Expand backend concepts into exhaustive P0-P3 API contracts, database schemas, state machines, auth/security rules, and backend Master Prompts.',
  'scrollytelling': 'Build declarative scroll-driven animations, pinned sections, parallax, waypoints, canvas sequences, and R3F 3D scroll scenes with @bsmnt/scrollytelling and GSAP.',
};

export function normalizeFrontmatter(original) {
  const result = { name: original.name, description: descriptions[original.name] || original.description };
  for (const key of ['license', 'compatibility', 'allowed-tools']) if (original[key] !== undefined) result[key] = original[key];
  if (typeof result['allowed-tools'] === 'string') {
    result['allowed-tools'] = result['allowed-tools'].replace(/,\s*AskUserQuestion\b|\bAskUserQuestion\s*,?\s*/g, '').trim();
  }
  const metadata = {};
  for (const [key, value] of Object.entries(isRecord(original.metadata) ? original.metadata : {})) metadata[key] = typeof value === 'string' ? value : JSON.stringify(value);
  for (const [key, value] of Object.entries(original)) if (!supportedFields.has(key) && key !== 'hooks') metadata[`upstream-${key}`] = typeof value === 'string' ? value : JSON.stringify(value);
  if (Object.keys(metadata).length) result.metadata = metadata;
  return result;
}

export const yamlText = data => YAML.stringify(data, { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });

export function openaiMetadata(original, skill) {
  const result = original ? structuredClone(original) : {};
  const display = result.interface?.display_name || skill.name.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const fullShort = result.interface?.short_description || skill.description;
  let short = fullShort.trim();
  if (short.length > 64) {
    const candidate = short.slice(0, 61);
    short = candidate.slice(0, candidate.lastIndexOf(' ') > 35 ? candidate.lastIndexOf(' ') : candidate.length) + '...';
  }
  if (short.length < 25) short = `${display}: ${short}`.slice(0, 64);
  if (short.length < 25) short = `Guidance for ${display} workflows`.slice(0, 64);
  let prompt = result.interface?.default_prompt || `Use $${skill.name} for the relevant part of this task.`;
  if (!prompt.includes(`$${skill.name}`)) prompt = `Use $${skill.name}. ${prompt}`;
  result.interface = { ...result.interface, display_name: display, short_description: short, default_prompt: prompt };
  // Preserve an existing policy. New metadata keeps normal automatic discovery.
  return result;
}

const rung1Config = Object.freeze({
  model: 'gpt-6.2-sol',
  model_tier: 'reasoning',
  reasoning_effort: 'high',
  target_model: 'gpt-6.2-sol (high/xhigh)',
  sandbox_mode: 'read-only',
});
const rung2ReadOnlyConfig = Object.freeze({
  model: 'gpt-6.2-sol',
  model_tier: 'reasoning',
  reasoning_effort: 'high',
  target_model: 'gpt-6.2-sol (high)',
  sandbox_mode: 'read-only',
});
const rung2WritableConfig = Object.freeze({
  model: 'gpt-6.2-sol',
  model_tier: 'codex',
  reasoning_effort: 'high',
  target_model: 'gpt-6.2-sol (high)',
  sandbox_mode: 'workspace-write',
});
const rung3WritableConfig = Object.freeze({
  model: 'gpt-6.2-sol',
  model_tier: 'codex',
  reasoning_effort: 'medium',
  target_model: 'gpt-6.2-sol (medium)',
  sandbox_mode: 'workspace-write',
});
const rung4ReadOnlyConfig = Object.freeze({
  model: 'gpt-6.2-sol',
  model_tier: 'mini',
  reasoning_effort: 'medium',
  target_model: 'gpt-6.2-sol (medium)',
  sandbox_mode: 'read-only',
});

export const codexAgentConfigMap = Object.freeze({
  // Rung 1 (read-only architect)
  'architect': rung1Config,
  // Rung 2 read-only (reviewers, evaluator, security, skeptic)
  'code-reviewer': rung2ReadOnlyConfig,
  'agent-evaluator': rung2ReadOnlyConfig,
  'security-auditor': rung2ReadOnlyConfig,
  'skeptic': rung2ReadOnlyConfig,
  // Rung 2 writable (complex builders)
  'tdd-guide': rung2WritableConfig,
  'penetration-tester': rung2WritableConfig,
  // Rung 3 writable (routine builders)
  'build-resolver': rung3WritableConfig,
  'e2e-runner': rung3WritableConfig,
  // Rung 4 read-only (recon)
  'explorer': rung4ReadOnlyConfig,
});

export function resolveCodexAgentConfig(name, tier) {
  if (Object.prototype.hasOwnProperty.call(codexAgentConfigMap, name)) {
    return { ...codexAgentConfigMap[name] };
  }
  if (tier === 'reflex') return { ...rung4ReadOnlyConfig };
  if (tier === 'builder') return { ...rung3WritableConfig };
  return { ...rung2ReadOnlyConfig };
}

const codexSubtitle = 'Instructions, operating rules, and workspace routing for OpenAI Codex.';

const codexHarnessRoutingBlock = [
  '- **Skills-First & Multi-Agent V2 (`$swarm`, `$learn`)**: Default to Skills for domain checklists; spawn lean specialists from `.codex/agents/<role>.toml` (`[features.multi_agent_v2]` in `.codex/config.toml`) with `fork_turns: "none"` and native parent `wait` (`default_wait_timeout_ms = 30000`). Follow [.codex/rules/swarm.md](.codex/rules/swarm.md) and `$swarm` for parallel waves, and `$learn` for bidirectional invariants.',
  '- **Coordinator**: Preserve user-selected `gpt-6.2-astra` (`xhigh`/`max`) or `gpt-6.2-sol` (`xhigh`/`max`) in UI/config; never auto-escalate.',
  '',
  '| Rung / Tier | GPT / Codex Routing | Agents ([.codex/agents/](.codex/agents/)) |',
  '| :--- | :--- | :--- |',
  '| **Rung 1** (`brain` architect) | `gpt-6.2-sol` (`high`; `xhigh` for complex multi-module architecture), `read-only` (`model_tier: reasoning`) | `architect` |',
  '| **Rung 2** (`brain` reviewers/security + complex `builder`) | `gpt-6.2-sol` (`high`): `read-only` (`model_tier: reasoning`) / `workspace-write` (`model_tier: codex`) | Read-only: `code-reviewer`, `agent-evaluator`, `security-auditor`, `skeptic`; Writable: `tdd-guide`, `penetration-tester` |',
  '| **Rung 3** (routine `builder`) | `gpt-6.2-sol` (`medium`), `workspace-write` (`model_tier: codex`) | `build-resolver`, `e2e-runner` |',
  '| **Rung 4** (`reflex` recon) | `gpt-6.2-sol` (`medium`), `read-only` (`model_tier: mini`) | `explorer` (fast read-only recon; never plans or edits) |',
  '',
  '- **Mandatory Triggers**: `explorer` (`>= 3` files) -> `architect` (non-trivial design/plan) -> `tdd-guide` / `build-resolver` / `e2e-runner` (TDD, build repair, CI E2E) -> `code-reviewer` + `security-auditor` (+ `penetration-tester` on auth/API/input) -> `skeptic` / `agent-evaluator` (cold verification before delivery).',
].join('\n');

const codexDesignerRoutingBlock = [
  '- **Scope Lock (`$swarm`)**: Spawn all 6 Designer roles (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) from `.codex/agents/<role>.toml` (`fork_turns: "none"`, `wait` `30000ms`) with pointer-only refs (`scratch/` + `Screenshot: <abs-path> | <10 words>`); follow [.codex/rules/swarm.md](.codex/rules/swarm.md).',
  '- **Coordinator**: Preserve user-selected `gpt-6.2-astra` or `gpt-6.2-sol` (`xhigh`/`max`); never auto-escalate.',
  '',
  '| Rung | Model / Effort / Sandbox | Agents ([.codex/agents/](.codex/agents/)) |',
  '| :--- | :--- | :--- |',
  '| **1** | `gpt-6.2-sol` (`high`/`xhigh`), `read-only` | `architect` |',
  '| **2** | `gpt-6.2-sol` (`high`), `read-only` | `code-reviewer`, `agent-evaluator` |',
  '| **3** | `gpt-6.2-sol` (`medium`), `workspace-write` | `build-resolver`, `e2e-runner` |',
  '| **4** | `gpt-6.2-sol` (`medium`), `read-only` | `explorer` |',
].join('\n');

function adaptCodexAgentFrontmatter(text, agentName) {
  return text.replace(/^(---\r?\n[\s\S]*?\r?\n---)/, fm => {
    let cleaned = fm
      .replace(/\r?\nmainAgent:\s*.+/g, '')
      .replace(/\r?\nsubagent:\s*.+/g, '')
      .replace(/\r?\ncommandExecutionPolicy:\s*.+/g, '');
    if (/^[ \t]*-\s*read_file\b/m.test(cleaned)) {
      cleaned = cleaned.replace(/\r?\n[ \t]*-\s*view_file\b[^\r\n]*/g, '');
    } else {
      cleaned = cleaned.replace(/^([ \t]*-\s*)view_file\b/gm, '$1read_file');
    }
    const tierMatch = /^tier:\s*(reflex|builder|brain)\s*$/m.exec(cleaned);
    if (!tierMatch) return cleaned;
    const tier = tierMatch[1];
    const nameMatch = /^name:\s*["']?([^\s"']+)["']?\s*$/m.exec(cleaned);
    const resolvedName = agentName || nameMatch?.[1] || '';
    const mapped = resolveCodexAgentConfig(resolvedName, tier);
    cleaned = cleaned
      .replace(/\r?\nmodel:\s*\S+/g, '')
      .replace(/\r?\nmodel_tier:\s*\S+/g, '')
      .replace(/\r?\nreasoning_effort:\s*\S+/g, '')
      .replace(/\r?\ntarget_model:\s*.+/g, '');
    return cleaned.replace(
      /^tier:\s*(reflex|builder|brain)\s*$/m,
      `tier: ${tier}\nmodel_tier: ${mapped.model_tier}\nreasoning_effort: ${mapped.reasoning_effort}\ntarget_model: "${mapped.target_model}"`
    );
  });
}

function tomlBasicString(value) {
  return JSON.stringify(String(value));
}

function tomlMultilineString(value) {
  const normalized = String(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const escaped = normalized
    .replace(/\\/g, '\\\\')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
    .replace(/"{3,}/g, match => match.replace(/"/g, '\\"'))
    .replace(/"+$/, match => match.replace(/"/g, '\\"'));
  return `"""\n${escaped}\n"""`;
}

export function generateCodexAgentToml(adaptedMdText, agentName) {
  const { frontmatter, body } = parseSkill(adaptedMdText, agentName ? `${agentName}.md` : 'agent.md');
  const resolvedName = agentName || frontmatter.name;
  if (!resolvedName || typeof resolvedName !== 'string') {
    throw new Error('Cannot generate Codex agent TOML without a valid name');
  }
  const description = typeof frontmatter.description === 'string' && frontmatter.description.trim()
    ? frontmatter.description.trim()
    : `Codex specialist role: ${resolvedName}`;
  const config = resolveCodexAgentConfig(resolvedName, frontmatter.tier);
  return [
    `name = ${tomlBasicString(resolvedName)}`,
    `description = ${tomlBasicString(description)}`,
    `model = ${tomlBasicString(config.model)}`,
    `model_reasoning_effort = ${tomlBasicString(config.reasoning_effort)}`,
    `sandbox_mode = ${tomlBasicString(config.sandbox_mode)}`,
    `developer_instructions = ${tomlMultilineString(body)}`,
    '',
  ].join('\n');
}

const PRESERVED_HTML_COMMENT_RE = /^<!--\s*(?:flywheel-(?:promoted-rules|exemplars|staged-rules)-(?:start|end)|reference-loading:(?:start|end)|patterns:(?:catalog|profiles)|contents:(?:start|end)|avoid-ai-writing:ignore-(?:start|end))\s*-->$/i;

function stripHtmlComments(text) {
  if (!text.includes('<!--')) return text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let fence = null;
  let inComment = false;
  let commentLineRemoved = false;

  const stripLineOutsideCode = (line) => {
    let res = '';
    let i = 0;
    let changed = false;
    while (i < line.length) {
      if (inComment) {
        const endIdx = line.indexOf('-->', i);
        if (endIdx === -1) return { text: res, changed: true };
        inComment = false;
        changed = true;
        i = endIdx + 3;
        continue;
      }
      const ch = line[i];
      if (ch === '`') {
        let tickEnd = i;
        while (tickEnd < line.length && line[tickEnd] === '`') tickEnd++;
        const tickLen = tickEnd - i;
        const delim = '`'.repeat(tickLen);
        let closeIdx = tickEnd;
        while (closeIdx < line.length) {
          const found = line.indexOf(delim, closeIdx);
          if (found === -1) { closeIdx = -1; break; }
          if (line[found - 1] !== '`' && line[found + tickLen] !== '`') {
            closeIdx = found;
            break;
          }
          closeIdx = found + tickLen;
        }
        if (closeIdx !== -1) {
          res += line.slice(i, closeIdx + tickLen);
          i = closeIdx + tickLen;
          continue;
        }
        res += line.slice(i, tickEnd);
        i = tickEnd;
        continue;
      }
      if (ch === '<' && line.startsWith('<!--', i)) {
        const endIdx = line.indexOf('-->', i + 4);
        if (endIdx === -1) {
          inComment = true;
          return { text: res, changed: true };
        }
        const token = line.slice(i, endIdx + 3);
        if (PRESERVED_HTML_COMMENT_RE.test(token)) {
          res += token;
          i = endIdx + 3;
          continue;
        }
        changed = true;
        const beforeSpace = res.length > 0 && (res.endsWith(' ') || res.endsWith('\t'));
        const after = line.slice(endIdx + 3);
        const afterSpace = after.startsWith(' ') || after.startsWith('\t');
        const beforePunct = after.length > 0 && /^[,.;:!?)\]]/.test(after);
        if (beforeSpace && beforePunct) {
          res = res.replace(/[ \t]+$/, '');
        } else if (beforeSpace && afterSpace) {
          i = endIdx + 3 + (after.match(/^[ \t]+/)?.[0].length || 0);
          continue;
        }
        i = endIdx + 3;
        continue;
      }
      res += ch;
      i++;
    }
    return { text: res, changed };
  };

  for (const line of lines) {
    if (!inComment) {
      const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        const len = fenceMatch[1].length;
        if (!fence) {
          fence = { char: ch, len };
        } else if (fence.char === ch && len >= fence.len && /^ {0,3}(?:`{3,}|~{3,})[ \t]*$/.test(line)) {
          fence = null;
        }
        out.push(line);
        commentLineRemoved = false;
        continue;
      }
    }
    if (fence) {
      out.push(line);
      continue;
    }
    const wasInComment = inComment;
    const { text: stripped, changed } = stripLineOutsideCode(line);
    if (changed) {
      if (stripped.trim() === '') {
        commentLineRemoved = true;
        continue;
      }
      out.push(wasInComment ? stripped : stripped.replace(/[ \t]+$/, ''));
      commentLineRemoved = false;
      continue;
    }
    if (commentLineRemoved && line === '' && out.length > 0 && out[out.length - 1] === '') {
      continue;
    }
    out.push(line);
    commentLineRemoved = false;
  }

  return out.join(eol);
}

function stripAgyOnlyBlocks(text) {
  if (!text.includes('edition-agy-only')) return text;
  const result = text.replace(
    /([ \t]*)<!--\s*edition-agy-only-start\s*-->[\s\S]*?<!--\s*edition-agy-only-end\s*-->([ \t]*)(\r?\n)?/g,
    (match, leadSpace, trailSpace, trailEol, offset, str) => {
      const lineStart = offset === 0 || str[offset - 1] === '\n';
      const lineEnd = Boolean(trailEol) || offset + match.length === str.length;
      if (lineStart && lineEnd) return '';
      if (lineEnd) return trailEol || '';
      const nextChar = str[offset + match.length] || '';
      if (leadSpace && trailSpace) return leadSpace;
      if (leadSpace && /^[,.;:!?)\]]/.test(nextChar)) return '';
      return leadSpace || trailSpace;
    }
  );
  return result.replace(/(?:\r?\n){3,}/g, '\n\n');
}

function adaptCodexPolicy(text, mode = 'harness') {
  const isDesigner = mode === 'designer';
  const routingBlock = isDesigner ? codexDesignerRoutingBlock : codexHarnessRoutingBlock;
  const oppositeMode = isDesigner ? 'harness' : 'designer';
  let result = stripAgyOnlyBlocks(text.replace(/\r\n/g, '\n'));
  if (/<!--\s*edition-subtitle-start\s*-->/.test(result)) {
    result = result.replace(/<!--\s*edition-subtitle-start\s*-->[\s\S]*?<!--\s*edition-subtitle-end\s*-->/g, codexSubtitle);
  } else {
    result = result.replace(
      /^Instructions, operating rules, and (?:workspace routing|skill mappings)[^\n]*$/m,
      codexSubtitle
    );
  }
  if (/<!--\s*edition-routing-start\s*-->/.test(result)) {
    result = result.replace(/<!--\s*edition-routing-start\s*-->[\s\S]*?<!--\s*edition-routing-end\s*-->/g, routingBlock);
  }
  result = result.replace(
    new RegExp(`<!--\\s*mode-${oppositeMode}-start\\s*-->[\\s\\S]*?<!--\\s*mode-${oppositeMode}-end\\s*-->\\r?\\n?`, 'g'),
    ''
  );
  result = result.replace(/<!--\s*(?:mode|edition)-[a-z0-9_-]+\s*-->\r?\n?/gi, '');
  result = stripHtmlComments(result);
  result = result.replace(/`\/learn`/g, '`$learn`');
  return result.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function adaptMarkdown(text, sourceFile, duplicatePaths = new Map(), options = {}) {
  let result = stripAgyOnlyBlocks(text);
  const relativeSource = sourceFile ? slash(path.relative(sourceRoot, sourceFile)) : '';
  const isAgentsPolicy = !options.skipPolicyAdapt && Boolean(sourceFile && path.basename(sourceFile) === 'AGENTS.md');
  if (relativeSource.startsWith('agents/')) {
    result = adaptCodexAgentFrontmatter(result, path.basename(sourceFile, '.md'));
  }
  result = result
    .replaceAll('${CLAUDE_PLUGIN_ROOT}/.claude/skills/', '.codex/skills/')
    .replaceAll('${CLAUDE_PLUGIN_ROOT}/.agents/skills/', '.codex/skills/');
  if (relativeSource !== 'skills/design-taste-frontend/references/gate.md') {
    result = result
      .replaceAll('~/.claude/skills/', '.agents/skills/')
      .replace(/(?<!\$CLAUDE_PROJECT_DIR\/)\.claude\/skills\//g, '.agents/skills/');
  }
  result = result
    .replaceAll('via `view_file`', 'using the available file-reading tool or shell')
    .replaceAll('via `read_file`', 'using the file-reading tool')
    .replaceAll('`read_file`, `view_file`', '`read_file`')
    .replaceAll('`view_file`', 'file-reading tool')
    .replaceAll('via `AGY /learn`, `Claude /flywheel`, or `harness.mjs flywheel digest --graduate <domain>`', 'via `$learn` or `harness.mjs flywheel digest --graduate <domain>`')
    .replaceAll('Graduate recurring clusters via AGY `/learn` or `/flywheel` (or `/flywheel` in Claude / skill authoring in Codex)', 'Graduate recurring clusters via `$learn` or `harness.mjs flywheel digest --graduate <domain>`')
    .replaceAll('AGY `/learn`', '`$learn`')
    .replaceAll('`AGY /learn`', '`$learn`')
    .replaceAll('AGY /learn', '`$learn`')
    .replaceAll('Claude `/flywheel`', '`harness.mjs flywheel digest --graduate <domain>`')
    .replaceAll('`Claude /flywheel`', '`harness.mjs flywheel digest --graduate <domain>`')
    .replaceAll('Claude /flywheel', '`harness.mjs flywheel digest --graduate <domain>`');
  result = result
    .replaceAll('(`ask_question` when unspecified)', '(when unspecified)')
    .replaceAll('(`ask_question`)', '(when the existing user instructions leave a material choice unresolved)')
    .replace(/`ask_question`/g, 'user clarification');
  result = result.replaceAll('AskUserQuestion', 'the available user-input tool');
  result = result
    .replaceAll('`@e2e-runner`', '`e2e-runner`')
    .replaceAll('@e2e-runner', 'e2e-runner')
    .replaceAll('`@skeptic`', '`skeptic`')
    .replaceAll('@skeptic', 'skeptic');
  if (relativeSource === 'skills/continuous-agent-loop/SKILL.md') {
    result = result
      .replace(/\s*\(using `\.codex\/` or `\.claude\/` in those editions\)/g, '')
      .replace(/\s*\(or the `\.codex\/` \/ `\.claude\/` equivalent\)/g, '')
      .replace(
        /^- \*\*Tier 2 -> Tier 3 \(`flywheel digest` -> `\/learn` or `\/flywheel` -> prune\)\*\*:[^\n]*$/m,
        '- **Tier 2 -> Tier 3 (`flywheel digest` -> `$learn` -> prune)**: `flywheel digest [--json] [--graduate <domain>]` sets `curation_recommended: true` when promoted rules reach `>= 20`, file size approaches `12 KB`, or a domain hits `>= 3` ungraduated regressions. Graduate recurring clusters via `$learn` into `.codex/skills/project-<domain>/SKILL.md`, run `flywheel digest --graduate <domain>`, and prune superseded rules.'
      );
  }
  // Repair repository-root links into relative links that work in both the
  // staged bundle (skills/) and the installed edition (.codex/skills/).
  result = result.replace(/(\[[^\]\n]*\]\()([^\s)]+)(\))/g, (whole, prefix, target, suffix) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) return whole;
    const [bare, anchor] = target.split('#', 2);
    const rootRelative = bare.replace(/^\.\//, '');
    let resolved = /^(?:\.agents|\.codex)\//.test(rootRelative) ? path.resolve(sourceRoot, rootRelative.replace(/^(?:\.agents|\.codex)\//, '')) : path.resolve(path.dirname(sourceFile), bare);
    resolved = duplicatePaths.get(resolved) || resolved;
    if (!fs.existsSync(resolved) && ![...duplicatePaths.values()].includes(resolved)) return whole;
    const relative = slash(path.relative(path.dirname(sourceFile), resolved)) || '.';
    return `${prefix}${relative}${anchor ? '#' + anchor : ''}${suffix}`;
  });
  for (const [from, to] of duplicatePaths) {
    const relative = slash(path.relative(path.dirname(sourceFile), from));
    if (!relative.startsWith('../')) result = result.replaceAll(relative, slash(path.relative(path.dirname(sourceFile), to)));
    result = result.replaceAll(slash(path.relative(path.dirname(sourceRoot), from)), slash(path.relative(path.dirname(sourceRoot), to)));
  }
  // Rewrite project-root command examples after rebasing local links. Preserve
  // user-scoped ~/.agents paths.
  const rewriteAgentsPathsToCodex = value =>
    value
      .replace(/(^|[\s"'`(=:\[!]|!\/|\.\/)\.agents\/(skills|rules|resources|agents)(\/|[)\]#\s]|$)/gm, '$1.codex/$2$3')
      .replace(/(^|[\s"'`(=:\[!]|!\\|\.\\)\.agents\\(skills|rules|resources|agents)(\\|[)\]#\s]|$)/gm, '$1.codex\\$2$3');
  result = rewriteAgentsPathsToCodex(result);
  if (isAgentsPolicy) {
    result = adaptCodexPolicy(result, options.mode || 'harness');
  }
  result = result.replace(/via bidirectional `\/learn`/g, 'via bidirectional `$learn`');
  result = result.replace(/<!--\s*(?:mode|edition)-[a-z0-9_-]+\s*-->\r?\n?/gi, '');
  if (!sourceFile || /\.(?:md|markdown)$/i.test(sourceFile)) {
    result = stripHtmlComments(result);
  }
  return result;
}

export function compileCodexPolicy(rawPolicyText, { mode = 'harness', sourceFile = path.join(path.dirname(sourceRoot), 'AGENTS.md'), duplicatePaths = new Map() } = {}) {
  const resolvedMode = mode === 'designer' ? 'designer' : 'harness';
  const modeCompiled = adaptCodexPolicy(rawPolicyText, resolvedMode);
  const adapted = adaptMarkdown(modeCompiled, sourceFile, duplicatePaths, { skipPolicyAdapt: true });
  return adapted.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function convertSkill(text, sourceFile, duplicates) {
  const { frontmatter, body } = parseSkill(text, sourceFile);
  const normalized = normalizeFrontmatter(frontmatter);
  return { frontmatter: normalized, text: `---\n${yamlText(normalized)}---\n${adaptMarkdown(body, sourceFile, duplicates)}` };
}

export function convertAgent(text, sourceFile, duplicates = new Map()) {
  const adapted = adaptMarkdown(text, sourceFile, duplicates);
  const { frontmatter } = parseSkill(adapted, sourceFile);
  return { frontmatter, text: adapted };
}

export function adaptPlaywrightRunner(text) {
  const result = text
    .replace("  // User home directory (.agents, .claude)", '  // User-scoped Agent Skills directory')
    .replace(/,\r?\n\s*path\.join\(home, '\.claude', 'skills', 'playwright-skill', 'node_modules'\)/, '');
  if (result.includes('centralSkills') || result.includes('execSync(')) throw new Error('Playwright runner adaptation no longer matches its upstream source');
  return result;
}

export function formatDesignerSwarmRule(text) {
  let result = text.replace(/\r\n/g, '\n');
  result = result.replace(/^\| \*\*Rung 2 (?:— Complex Builders|\(Complex Builders\))\*\*[^\n]*\n?/gm, '');
  result = result.replace(/\*\*Rung 2 (?:— Reviewers, Verifiers & Security|\(Reviewers, Verifiers & Security\))\*\*/g, '**Rung 2 (Reviewers & Evaluators)**');
  result = result
    .replace(/\(`code-reviewer`,\s*`agent-evaluator`,\s*`security-auditor`,\s*or\s*`skeptic`\)/g, '(`code-reviewer` or `agent-evaluator`)')
    .replace(/,\s*`(?:security-auditor|skeptic|tdd-guide|penetration-tester)`/g, '')
    .replace(/`(?:security-auditor|skeptic|tdd-guide|penetration-tester)`\s*,\s*/g, '')
    .replace(/\s+or\s+`(?:security-auditor|skeptic|tdd-guide|penetration-tester)`/g, '')
    .replace(/\b(?:security-auditor|skeptic|tdd-guide|penetration-tester)\b/g, '');
  if (!result.includes('Screenshot:')) {
    result = result.trimEnd() + '\n\n## 4. Designer Scope Lock & Pointer Refs\n\n6. **6 Designer Roles Only**: Inside `$swarm`, spawn all roles (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via `spawn_agent` (`fork_turns: "none"`); zero untracked spawns.\n7. **Pointer-Only Reports**: Write long notes to `scratch/<topic>.md` and flag visuals as `Screenshot: <abs-path> | <10 words>`.\n';
  }
  return result.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function readOriginalMetadata(skillFile) {
  const file = path.join(path.dirname(skillFile), 'agents/openai.yaml');
  return fs.existsSync(file) ? parseYaml(fs.readFileSync(file, 'utf8'), file) : undefined;
}
