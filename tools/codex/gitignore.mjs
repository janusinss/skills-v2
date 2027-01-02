import { assertNoSymlinkAncestors, bundleRoot } from './lib.mjs';
import { createGitignoreMerge } from '../lib/gitignore-merge.mjs';

export const localCodexIgnoreEntries = Object.freeze(['/.codex/*', '!/.codex/rules/', '!/.codex/agents/', '/AGENTS.md', '/scratch/', '/.impeccable/', '/.harness/', '/.agent_worktrees/', '/taste/*/source.*', '/references/']);

export const { planGitignore, applyGitignore } = createGitignoreMerge({
  defaultRoot: bundleRoot,
  assertNoSymlinkAncestors
});
