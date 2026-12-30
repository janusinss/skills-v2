import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter, slash, sourceRoot } from './lib.mjs';

const descriptions = {
  'impeccable': 'Design, review, and polish frontend interfaces using Impeccable playbooks. Use for UI, typography, layout, accessibility, or interaction work.',
  'penetration-testing-with-strix': 'Run authorized Strix dynamic security verification on apps, APIs, or repos and report validated security findings.',
  'playwright-skill': 'Automate and verify websites with Playwright. Use for browser interactions, screenshots, responsive checks, or testing user journeys.',
  'prompt-enhancer': 'Deconstruct concepts into domain-adaptive P0-P3 product architecture, data models, PRODUCT.md specs, and execution-ready Master Prompts.',
  'prompt-enhancer-frontend': 'Expand UI concepts into exhaustive P0-P3 page/component matrices, interaction states, responsive journeys, and frontend Master Prompts.',
  'prompt-enhancer-backend': 'Expand backend concepts into exhaustive P0-P3 API contracts, database schemas, state machines, auth/security rules, and backend Master Prompts.',
  'scrollytelling': 'Build declarative scroll-driven animations, pinned sections, parallax, waypoints, canvas sequences, and R3F 3D scroll scenes with @bsmnt/scrollytelling and GSAP.',
};

const toolMap = {
  'view_file': 'Read',
  'read_file': 'Read',
  'grep_search': 'Grep',
  'find_by_name': 'Glob',
  'list_dir': 'Glob',
  'glob': 'Glob',
  'edit_file': 'Edit',
  'replace_file_content': 'Edit',
  'write_file': 'Write',
  'write_to_file': 'Write',
  'run_command': 'Bash',
  'bash': 'Bash'
};

function rewritePathsToClaude(text, { preserveInvocationLine = false } = {}) {
  const rewrite = value =>
    value
      .replace(/(^|[\s"'`(=:\[!]|!\/|\.\/)\.(?:agents|codex)\/(skills|rules|resources|agents|scripts)(\/|[)\]#\s]|$)/gm, '$1.claude/$2$3')
      .replace(/(^|[\s"'`(=:\[!]|!\\|\.\\)\.(?:agents|codex)\\(skills|rules|resources|agents|scripts)(\\|[)\]#\s]|$)/gm, '$1.claude\\$2$3');
  if (!preserveInvocationLine) return rewrite(text);
  return text
    .split(/(\r?\n)/)
    .map((part, idx) => (idx % 2 === 0 && !/^\s*-\s+\*\*(?:Invocation by Edition|GPT \/ CODEX|AGY \/ GEMINI):?\*\*/.test(part) ? rewrite(part) : part))
    .join('');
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

export function adaptMarkdown(text, sourceFile) {
  let result = stripAgyOnlyBlocks(text);
  result = result.replaceAll('~/.agents/skills/', '.claude/skills/').replaceAll('.agents/skills/', '.claude/skills/');
  result = result.replaceAll('~/.codex/skills/', '.claude/skills/').replaceAll('.codex/skills/', '.claude/skills/');

  // Strip edition marker HTML comments if present
  result = result.replace(/<!--\s*edition-[^>]*-->\r?\n?/g, '');

  // Strip non-structural HTML comments from markdown files (after edition marker filtering)
  if (!sourceFile || /\.(?:md|markdown)$/i.test(sourceFile)) {
    result = stripHtmlComments(result);
  }

  // Rewrite AGY/Codex tool names to Claude Code native tools
  result = result
    .replaceAll('via `view_file`', 'using the Read tool')
    .replaceAll('via `read_file`', 'using the Read tool')
    .replaceAll('(`read_file`, `view_file`, `grep_search`, `find_by_name`, `list_dir`)', '(`Read`, `Grep`, `Glob`)')
    .replaceAll('`find_by_name`, `list_dir`, `grep_search`, and bounded `read_file`', '`Glob`, `Grep`, and bounded `Read`')
    .replaceAll('Use `read_file` and `grep_search`', 'Use the `Read` and `Grep` tools')
    .replaceAll('`ask_question`', '`AskUserQuestion`')
    .replaceAll('`read_file`', 'the Read tool')
    .replaceAll('`view_file`', 'the Read tool')
    .replaceAll('`grep_search`', 'the Grep tool')
    .replaceAll('`find_by_name`', 'the Glob tool')
    .replaceAll('`list_dir`', 'the Glob tool')
    .replaceAll('`run_command`', 'the Bash tool')
    .replaceAll('`browser_subagent`', 'subagents')
    .replaceAll('`AGENTS.md` §', '`CLAUDE.md` §')
    .replaceAll('AGENTS.md §', 'CLAUDE.md §');

  // Clean AGY/Codex cross-edition prose in shared harness/flywheel docs
  result = result
    .replaceAll('via `AGY /learn`, `Claude /flywheel`, or `harness.mjs flywheel digest --graduate <domain>`', 'via `/learn`, `/flywheel`, or `harness.mjs flywheel digest --graduate <domain>`')
    .replaceAll(' (using `.codex/` or `.claude/` in those editions)', '')
    .replaceAll("(under AGY's `24 KB` cap and `20,000`-token rules budget)", '(under the `24 KB` cap and `20,000`-token rules budget)')
    .replaceAll('Graduate recurring clusters via AGY `/learn` or `/flywheel` (or `/flywheel` in Claude / skill authoring in Codex)', 'Graduate recurring clusters via `/learn` or `/flywheel`')
    .replaceAll(' (or the `.codex/` / `.claude/` equivalent)', '');

  // Rebase internal relative links if needed
  result = result.replace(/(\[[^\]\n]*\]\()([^\s)]+)(\))/g, (whole, prefix, target, suffix) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) return whole;
    const [bare, anchor] = target.split('#', 2);
    const rootRelative = bare.replace(/^\.\//, '');
    let resolved = /^(?:\.agents|\.codex|\.claude)\//.test(rootRelative)
      ? path.resolve(sourceRoot, rootRelative.replace(/^(?:\.agents|\.codex|\.claude)\//, ''))
      : path.resolve(path.dirname(sourceFile), bare);
    if (!fs.existsSync(resolved)) return whole;
    const relative = slash(path.relative(path.dirname(sourceFile), resolved)) || '.';
    return `${prefix}${relative}${anchor ? '#' + anchor : ''}${suffix}`;
  });

  if (sourceFile && path.basename(sourceFile) === 'install.md') {
    const phase1Idx = result.indexOf('## Phase 1:');
    if (phase1Idx !== -1) {
      const head = result.slice(0, phase1Idx);
      const tail = result.slice(phase1Idx).replace(/\.agents\/(hooks(?:\.impeccable)?\.example\.json|hooks\.json)\b/g, '.claude/$1');
      result = head + tail;
    }
  }

  if (sourceFile) {
    const normalizedSource = slash(sourceFile);
    if (
      normalizedSource.endsWith('/rules/learned-invariants.md') ||
      normalizedSource === 'rules/learned-invariants.md' ||
      normalizedSource.endsWith('/skills/learn/SKILL.md') ||
      normalizedSource === 'skills/learn/SKILL.md'
    ) {
      result = result.replaceAll('gemini-helium-high', 'sonnet');
    }
  }

  // Rewrite root command examples from .agents/ or .codex/ to .claude/
  return rewritePathsToClaude(result, { preserveInvocationLine: true });
}

function formatYamlScalar(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string' && value.length > 0 && !/[:#\n[\]{}]|^\s|\s$/.test(value)) return value;
  return JSON.stringify(value);
}

export function convertSkill(text, sourceFile) {
  const { frontmatter, body } = parseFrontmatter(text, sourceFile);
  const name = frontmatter.name;
  const description = descriptions[name] || frontmatter.description;
  const yamlOut = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`
  ];
  if (frontmatter.license) yamlOut.push(`license: ${frontmatter.license}`);
  if (frontmatter.compatibility) yamlOut.push(`compatibility: ${JSON.stringify(frontmatter.compatibility)}`);
  if (frontmatter['disable-model-invocation'] !== undefined) {
    yamlOut.push(`disable-model-invocation: ${formatYamlScalar(frontmatter['disable-model-invocation'])}`);
  }
  if (frontmatter['argument-hint'] !== undefined) {
    yamlOut.push(`argument-hint: ${JSON.stringify(frontmatter['argument-hint'])}`);
  }
  if (frontmatter['allowed-tools'] !== undefined) {
    const allowedTools = frontmatter['allowed-tools'];
    const formatted = typeof allowedTools === 'string' && !/: |[#\n[\]{}]|^\s|\s$/.test(allowedTools)
      ? allowedTools
      : JSON.stringify(allowedTools);
    yamlOut.push(`allowed-tools: ${formatted}`);
  }
  yamlOut.push('---');

  return {
    frontmatter: {
      name,
      description,
      ...(frontmatter['disable-model-invocation'] !== undefined ? { 'disable-model-invocation': frontmatter['disable-model-invocation'] } : {}),
      ...(frontmatter['argument-hint'] !== undefined ? { 'argument-hint': frontmatter['argument-hint'] } : {}),
      ...(frontmatter['allowed-tools'] !== undefined ? { 'allowed-tools': frontmatter['allowed-tools'] } : {})
    },
    text: `${yamlOut.join('\n')}\n${adaptMarkdown(body, sourceFile)}`
  };
}

const claudeAgentConfigMap = {
  // Rung 1 — Architects (Sonnet-First: sonnet high)
  'architect': { model: 'sonnet', effort: 'high' },
  // Rung 2 — Reviewers, Evaluators, Security, Skeptic & Complex Builders (Sonnet-First: sonnet high)
  'code-reviewer': { model: 'sonnet', effort: 'high' },
  'agent-evaluator': { model: 'sonnet', effort: 'high' },
  'security-auditor': { model: 'sonnet', effort: 'high' },
  'skeptic': { model: 'sonnet', effort: 'high' },
  'tdd-guide': { model: 'sonnet', effort: 'high' },
  'penetration-tester': { model: 'sonnet', effort: 'high' },
  // Rung 3 — Routine Builders & Build Resolvers (Sonnet-First: sonnet medium)
  'build-resolver': { model: 'sonnet', effort: 'medium' },
  'e2e-runner': { model: 'sonnet', effort: 'medium' },
  // Rung 4 — Explorer / Recon
  'explorer': { model: 'haiku', effort: 'high' }
};

export function resolveClaudeAgentConfig(name, tier) {
  const normalizedName = typeof name === 'string' ? name.trim().toLowerCase() : '';
  if (claudeAgentConfigMap[normalizedName]) {
    return claudeAgentConfigMap[normalizedName];
  }
  const normalizedTier = typeof tier === 'string' ? tier.trim().toLowerCase() : '';
  if (normalizedTier === 'reflex') return { model: 'haiku', effort: 'high' };
  if (normalizedTier === 'brain') return { model: 'sonnet', effort: 'high' };
  return { model: 'sonnet', effort: 'medium' };
}

export function convertAgent(text, sourceFile) {
  const { frontmatter, body } = parseFrontmatter(text, sourceFile);
  const name = frontmatter.name || path.basename(sourceFile, '.md');
  const description = frontmatter.description;
  const rawTools = Array.isArray(frontmatter.tools) ? frontmatter.tools : (frontmatter.tools ? String(frontmatter.tools).split(',').map(t => t.trim()) : []);
  
  const mappedTools = new Set();
  for (const t of rawTools) {
    const mapped = toolMap[t.toLowerCase()] || t;
    mappedTools.add(mapped);
  }
  // Default to Read, Grep, Glob if none specified
  if (mappedTools.size === 0) {
    mappedTools.add('Read');
    mappedTools.add('Grep');
    mappedTools.add('Glob');
  }

  const tier = typeof frontmatter.tier === 'string' ? frontmatter.tier.trim().toLowerCase() : '';
  const { model, effort } = resolveClaudeAgentConfig(name, tier);
  const toolsStr = [...mappedTools].join(', ');
  const yamlOut = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    `tools: ${toolsStr}`
  ];
  if (tier) yamlOut.push(`tier: ${tier}`);
  yamlOut.push(
    `model: ${model}`,
    `effort: ${effort}`,
    '---'
  );

  return {
    frontmatter: {
      name,
      description,
      tools: toolsStr,
      ...(tier ? { tier } : {}),
      model,
      effort
    },
    text: `${yamlOut.join('\n')}\n${adaptMarkdown(body, sourceFile)}`
  };
}

const claudeHarnessRoutingBlock = `- **Routing**: Skills for checklists; [.claude/agents/](.claude/agents/) via \`@<agent>\` or \`/swarm\`, \`/learn\`, \`/plan\`, \`/tdd\`, \`/audit\`, \`/review\`, \`/eval\`, \`/contract\`, \`/verify\`, \`/flywheel\`; parallel \`Agent\` (\`isolation: "worktree"\` for writers) per [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator**: \`/swarm\` on \`sonnet\` (omit command \`model:\`); zero \`model: opus\` frontmatter; reserve \`Agent(model: "opus")\` for Strike-2 after 2 failed attempts.

| Rung | Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **1** | \`sonnet\`, \`high\` | \`architect\` |
| **2** | \`sonnet\`, \`high\` | \`code-reviewer\`, \`agent-evaluator\`, \`security-auditor\`, \`skeptic\`, \`tdd-guide\`, \`penetration-tester\` |
| **3** | \`sonnet\`, \`medium\` | \`build-resolver\`, \`e2e-runner\` |
| **4** | \`haiku\`, \`high\` (read-only) | \`explorer\` |

- **Guard**: \`SubagentStop\` (\`node .claude/scripts/swarm-subagent-guard.cjs\`) verifies reported files/findings.
- **Triggers**: Handle small searches/edits directly; delegate sizeable or independent work (\`@explorer\`/\`@architect\`/\`@tdd-guide\`/\`@build-resolver\`/\`@e2e-runner\`); Full path finishes with \`@code-reviewer\`+\`@security-auditor\` (+\`@penetration-tester\` auth/API/input) -> \`@skeptic\`/\`@agent-evaluator\`.
- **Test Cadence**: Run tests for changed files once and the full suite once at the end; skip extra benchmarks or re-running passing tests unless asked.
- **Independent Judgment**: Do independent thinking in multi-agent reviews; verify claims directly rather than blindly deferring to another agent's objection.`;

const claudeDesignerRoutingBlock = `- **Scope Lock (\`/swarm\`)**: Spawn only the Designer roles the task needs, from these 6 (\`explorer\`, \`build-resolver\`, \`e2e-runner\`, \`architect\`, \`code-reviewer\`, \`agent-evaluator\`) via native \`Agent\` (\`isolation: "worktree"\` for writers) with pointer-only refs (\`scratch/\` + \`Screenshot: <abs-path> | <10 words>\`); follow [.claude/rules/swarm.md](.claude/rules/swarm.md).
- **Coordinator**: Run \`/swarm\` on \`sonnet\` (omit command \`model:\`); reserve \`Agent(model: "opus")\` for Strike-2 after 2 failed attempts.

| Rung | Model & Effort | Agents ([.claude/agents/](.claude/agents/)) |
| :--- | :--- | :--- |
| **1** | \`sonnet\`, \`high\` | \`architect\` |
| **2** | \`sonnet\`, \`high\` | \`code-reviewer\`, \`agent-evaluator\` |
| **3** | \`sonnet\`, \`medium\` | \`build-resolver\`, \`e2e-runner\` |
| **4** | \`haiku\`, \`high\` (read-only) | \`explorer\` |

- **Guard**: \`SubagentStop\` runs \`node .claude/scripts/swarm-subagent-guard.cjs\`.
- **Test Cadence**: Run tests for changed files once and the full suite once at the end; skip extra benchmarks or re-running passing tests unless asked.
- **Independent Judgment**: Do independent thinking in multi-agent reviews; verify claims directly rather than blindly deferring to another agent's objection.`;

export function generateClaudeMd(agentsMdText, mode = 'harness') {
  const resolvedMode = typeof mode === 'string' && mode.trim().toLowerCase() === 'designer' ? 'designer' : 'harness';
  // Extract content before <!-- source-repository-only -->
  const content = agentsMdText.split('<!-- source-repository-only -->')[0].replace(/\r\n/g, '\n').trim();
  const claudeSubtitle = resolvedMode === 'designer'
    ? 'Instructions, operating rules, and creative UI/UX workspace routing for Anthropic Claude Code.'
    : 'Instructions, operating rules, and engineering workspace routing for Anthropic Claude Code.';
  const routingBlock = resolvedMode === 'designer' ? claudeDesignerRoutingBlock : claudeHarnessRoutingBlock;

  let result = content.replace(/^# AGENTS\.md\b/m, '# CLAUDE.md');

  if (/<!--\s*edition-subtitle-start\s*-->[\s\S]*?<!--\s*edition-subtitle-end\s*-->/.test(result)) {
    result = result.replace(/<!--\s*edition-subtitle-start\s*-->[\s\S]*?<!--\s*edition-subtitle-end\s*-->/, claudeSubtitle);
  } else {
    result = result.replace(
      /^Instructions, operating rules, and skill mappings for AI agents \(Codex, Antigravity, and compatible harnesses\)\.$/m,
      claudeSubtitle
    );
  }

  if (/<!--\s*edition-routing-start\s*-->[\s\S]*?<!--\s*edition-routing-end\s*-->/.test(result)) {
    result = result.replace(/<!--\s*edition-routing-start\s*-->[\s\S]*?<!--\s*edition-routing-end\s*-->/, routingBlock);
  }

  // Strip AGY-only edition blocks before mode and marker stripping
  result = stripAgyOnlyBlocks(result);

  // Strip opposite mode blocks cleanly
  const dropMode = resolvedMode === 'designer' ? 'harness' : 'designer';
  result = result.replace(new RegExp(`<!--\\s*mode-${dropMode}-start\\s*-->[\\s\\S]*?<!--\\s*mode-${dropMode}-end\\s*-->\\n?`, 'g'), '');

  // Strip remaining mode and edition marker comments
  result = result.replace(/<!--\s*(?:mode|edition)-[^>]*-->\n?/g, '');

  // Strip non-structural HTML comments (e.g. latent-reasoning annotations) after mode/edition filtering
  result = stripHtmlComments(result);

  // Rewrite .agents/ and .codex/ paths to .claude/
  result = rewritePathsToClaude(result);

  // Use defensive routing label for penetrating-and-testing in generated CLAUDE.md
  result = result.replaceAll(
    '[pentest](.claude/skills/penetrating-and-testing/SKILL.md)',
    '[sec-verify](.claude/skills/penetrating-and-testing/SKILL.md)'
  );

  // Collapse excess blank lines
  result = result.replace(/\n{3,}/g, '\n\n');

  return result.trimEnd() + '\n';
}

export function formatDesignerPolicy(agentsMdText) {
  return generateClaudeMd(agentsMdText, 'designer');
}

export function formatDesignerSwarmRule(text) {
  let result = text.replace(/\r\n/g, '\n');
  result = result.replace(
    /\*\*Rung 2 (?:— [^*]+|\([^)]+\))\*\*/g,
    '**Rung 2 (Reviewers & Evaluators)**'
  );
  for (const agent of ['security-auditor', 'skeptic', 'tdd-guide', 'penetration-tester']) {
    result = result
      .replace(new RegExp(`,\\s*\`${agent}\``, 'g'), '')
      .replace(new RegExp(`\`${agent}\`,\\s*`, 'g'), '')
      .replace(new RegExp(`\\s*\`${agent}\``, 'g'), '');
  }
  if (!result.includes('Screenshot:')) {
    result = result.trimEnd() + '\n\n## 5. Designer Scope Lock & Pointer Refs\n\n- **6 Designer Roles Only**: Inside `/swarm`, spawn only the Designer roles the task needs, from these 6 (`explorer`, `build-resolver`, `e2e-runner`, `architect`, `code-reviewer`, `agent-evaluator`) via native `Agent` (`isolation: "worktree"` for writers) with zero untracked spawns.\n- **Pointer-Only Reports**: Write long notes to `scratch/<topic>.md` and flag visuals as `Screenshot: <abs-path> | <10 words>`.\n';
  }
  return result.trimEnd() + '\n';
}

export function adaptPlaywrightRunner(text) {
  if (text.includes('centralSkills') || text.includes('execSync(')) {
    throw new Error('Playwright runner adaptation no longer matches its upstream source');
  }
  return text;
}
