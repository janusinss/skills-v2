import { assertNoSymlinkAncestors, bundleRoot } from './lib.mjs';
import { createGitignoreMerge } from '../lib/gitignore-merge.mjs';

export const localClaudeIgnoreEntries = Object.freeze([
  '/.claude/*',
  '!/.claude/rules/',
  '!/.claude/agents/',
  '!/.claude/commands/',
  '/CLAUDE.md',
  '/scratch/',
  '/.impeccable/',
  '/.harness/',
  '/.agent_worktrees/',
  '/taste/*/source.*',
  '/references/'
]);

export const { planGitignore, applyGitignore } = createGitignoreMerge({
  defaultRoot: bundleRoot,
  assertNoSymlinkAncestors
});
