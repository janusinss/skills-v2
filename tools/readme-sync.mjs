import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, sourceRoot, parseSkill } from './codex/lib.mjs';

// Regenerates the count line, profile table and subagent table in README.MD from
// .claude/manifest.json, .codex/profiles.json and .agents/agents/*.md.
//   node tools/readme-sync.mjs --write | --check
const readmePath = path.join(repoRoot, 'README.MD');
const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, '.claude/manifest.json'), 'utf8')).summary;
const profiles = JSON.parse(fs.readFileSync(path.join(repoRoot, '.codex/profiles.json'), 'utf8'));
const modes = JSON.parse(fs.readFileSync(path.join(repoRoot, 'tools/modes.json'), 'utf8'));
const agyExtra = modes?.editionExtraSkills?.agy || {};
const agyOnlySkills = new Set([
  ...(Array.isArray(agyExtra.shared) ? agyExtra.shared : []),
  ...(Array.isArray(agyExtra.harnessOnly) ? agyExtra.harnessOnly : []),
  ...(Array.isArray(agyExtra.designerOnly) ? agyExtra.designerOnly : []),
]);
const allSkills = fs.readdirSync(path.join(sourceRoot, 'skills'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(sourceRoot, 'skills', entry.name, 'SKILL.md'))).map(entry => entry.name);
const crossEditionSkills = allSkills.filter(name => !agyOnlySkills.has(name));
const agyOnlyCount = allSkills.length - crossEditionSkills.length;
const agyExtraRules = modes?.editionExtraRules?.agy || {};
const agyOnlyRules = new Set([
  ...(Array.isArray(agyExtraRules.shared) ? agyExtraRules.shared : []),
  ...(Array.isArray(agyExtraRules.harnessOnly) ? agyExtraRules.harnessOnly : []),
  ...(Array.isArray(agyExtraRules.designerOnly) ? agyExtraRules.designerOnly : []),
]);
const allRules = fs.readdirSync(path.join(sourceRoot, 'rules'), { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.md')).map(entry => entry.name);
const crossEditionRules = allRules.filter(name => !agyOnlyRules.has(name));
const agyOnlyRuleCount = allRules.length - crossEditionRules.length;

const preview = names => names.slice(0, 5).map(name => `\`${name}\``).join(', ') + (names.length > 5 ? `, +${names.length - 5} more` : '');
const profileRows = [
  ['all', crossEditionSkills, 'Every skill, rule and subagent.'],
  ['minimal', profiles.minimal],
  ['frontend', profiles.frontend],
  ['backend', profiles.backend],
  ['security', profiles.security],
  ['fullstack', [...new Set([...profiles.frontend, ...profiles.backend])]],
].map(([name, skills, note]) => `| **\`${name}\`** | ${skills.length} | ${note || preview(skills)} |`);

const agents = fs.readdirSync(path.join(sourceRoot, 'agents')).filter(file => file.endsWith('.md')).sort().map(file => {
  const { frontmatter } = parseSkill(fs.readFileSync(path.join(sourceRoot, 'agents', file), 'utf8'), file);
  const description = String(frontmatter.description || '').replace(/\s+/g, ' ').trim();
  const first = description.split(/(?<=\.)\s/)[0].replace(/\|/g, '\\|');
  return `| **\`${frontmatter.name || path.basename(file, '.md')}\`** | ${first} |`;
});

const skillCountSummary = agyOnlyCount > 0
  ? `**${allSkills.length} top-level AI agent skills** (${manifest.topLevelSkills} cross-edition + ${agyOnlyCount} AGY-only)`
  : `**${manifest.topLevelSkills} top-level AI agent skills**`;
const ruleCountSummary = agyOnlyRuleCount > 0
  ? `${allRules.length} architectural rules (${manifest.rules} cross-edition + ${agyOnlyRuleCount} AGY-only)`
  : `${manifest.rules} architectural rules`;
const blocks = {
  counts: `A curated collection of ${skillCountSummary}, ${manifest.discoverableAgents} specialized subagents, ${ruleCountSummary} and ${manifest.customCommands} Claude Code slash commands, with multi-profile installers across three editions: **AGY / Gemini**, **GPT / Codex** and **Anthropic / Claude Code**.`,
  profiles: ['| Profile | Skills | Contents |', '| :--- | :---: | :--- |', ...profileRows].join('\n'),
  agents: ['| Subagent | Role |', '| :--- | :--- |', ...agents].join('\n'),
};

let text = fs.readFileSync(readmePath, 'utf8');
const eol = text.includes('\r\n') ? '\r\n' : '\n';
let next = text;
for (const [name, body] of Object.entries(blocks)) {
  const pattern = new RegExp(`(<!-- generated:${name} -->)[\\s\\S]*?(<!-- /generated:${name} -->)`);
  if (!pattern.test(next)) { console.error(`README.MD is missing the generated:${name} markers`); process.exit(2); }
  next = next.replace(pattern, (_, open, close) => `${open}${eol}${body.replace(/\n/g, eol)}${eol}${close}`);
}

if (process.argv[2] === '--write') {
  if (next !== text) fs.writeFileSync(readmePath, next);
  console.log(`README.MD synced (${agents.length} agents, ${profileRows.length} profiles)`);
} else if (process.argv[2] === '--check') {
  if (next !== text) { console.error('README.MD is out of date. Run: node tools/readme-sync.mjs --write'); process.exit(1); }
  console.log('README.MD is up to date');
} else { console.error('Usage: node tools/readme-sync.mjs --write | --check'); process.exit(2); }
