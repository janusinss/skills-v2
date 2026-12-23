# Third-Party Notices

This repository bundles third-party skills and libraries. They keep their own licenses and are **not** covered by the root [LICENSE](LICENSE) (MIT, material authored here only).

Per-skill provenance lives in [provenance.json](provenance.json) (`source`, `sourceType`, `license`, `modified`, `contentHash`). Regenerate with `node tools/provenance.mjs --write`; CI enforces `node tools/provenance.mjs --check` via `tools/check-all.mjs`.

> [!IMPORTANT]
> License values below come from each skill's `license:` frontmatter, bundled `LICENSE` file, or recorded upstream catalog metadata. Entries marked **unverified** have no explicit license file in this repo and require upstream verification before standalone redistribution.

## Upstream Skill Families (`provenance.json`)

| Upstream Source | Skill Count | License | Representative Skills |
| :--- | ---: | :--- | :--- |
| [`sickn33/antigravity-awesome-skills`](https://github.com/sickn33/antigravity-awesome-skills) | 36 | MIT | Representative active skills: `api-patterns`, `architecture-patterns`, `database-design`, `docker-expert`, `python-patterns`, `react-patterns`, `tailwind-patterns`, `top-web-vulnerabilities`, `seo-audit` |
| `original` ([`janusinss/skills-v2`](https://github.com/janusinss/skills-v2)) | 12 | MIT | `anti-ai-slop`, `learn`, `nano-banana-assets`, `penetrating-and-testing`, `performance-profiling`, `prompt-enhancer`, `prompt-enhancer-backend`, `prompt-enhancer-frontend`, `spec-driven-delivery`, `starting-brandnew`, `starting-existing`, `web-accessibility` |
| [`usestrix/strix`](https://github.com/usestrix/strix) | 3 | Apache-2.0 | `ci-security-scanning-with-strix`, `fix-security-vulnerabilities-with-strix`, `penetration-testing-with-strix` |
| [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 1 | MIT | `ui-styling` (derived from `mrgoonie/claudekit-skills`) |
| [`DannyMac180/skills`](https://github.com/DannyMac180/skills) | 3 | MIT | `be-ambitious`, `be-delusional`, `move-37` |
| [`Leonxlnx/imagegen-skills`](https://github.com/Leonxlnx/imagegen-skills) | 3 | MIT | `brandkit`, `image-to-code`, `imagegen-frontend-web` |
| [`vibeforge1111/vibeship-spawner-skills`](https://github.com/vibeforge1111/vibeship-spawner-skills) | 1 | Apache-2.0 | `3d-web-experience` |
| [`affaan-m/everything-claude-code`](https://github.com/affaan-m/everything-claude-code) | 2 | MIT | `agent-self-evaluation`, `continuous-agent-loop` |
| [`GoogleChrome/modern-web-guidance`](https://github.com/GoogleChrome/modern-web-guidance) | 2 | Apache-2.0 | `chrome-extensions`, `modern-web-guidance` |
| [`caldoai/skills`](https://github.com/caldoai/skills) | 1 | MIT | `untangle-codebase` |
| [`Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill) | 1 | MIT | `design-taste-frontend` |
| [`anthropics/skills`](https://github.com/anthropics/skills) | 1 | Apache-2.0 | `mcp-builder` |
| [`basementstudio/scrollytelling`](https://github.com/basementstudio/scrollytelling) | 1 | MIT | `scrollytelling` |
| [`batuhankarasakal/Skills`](https://github.com/batuhankarasakal/Skills) | 1 | MIT | `responsive-strategy` |
| [`conorbronsdon/avoid-ai-writing`](https://github.com/conorbronsdon/avoid-ai-writing) | 1 | MIT | `avoid-ai-writing` |
| [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill) | 1 | MIT | `security-audit` |
| [`google-gemini/demolab`](https://github.com/google-gemini/demolab) | 2 | Apache-2.0 | `deep-research` (shared), `nano-banana-parallax` (AGY-only, pinned `482f4ef68d6faf4daca4443aca7a63d073f8f21d`; Gemini-4 design patterns also acknowledged in AGY `frontend.md`) |
| [`heydamir/unslop`](https://github.com/heydamir/unslop) | 1 | CC-BY-4.0 | `unslop` (Damir Sokolovsky `@heydamir`) |
| [`ibelick/skills`](https://github.com/ibelick/skills) | 2 | MIT | `extract-taste`, `find-references` |
| [`lackeyjb/playwright-skill`](https://github.com/lackeyjb/playwright-skill) | 1 | MIT | `playwright-skill` |
| [`Motionsites-AI/claude-skill`](https://github.com/Motionsites-AI/claude-skill) | 1 | MIT | `motionsites-web-builder` (MIT Clause 1 skill and references only; proprietary `examples/` and `media/` omitted per upstream Clause 2) |
| [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) | 1 | Apache-2.0 | `impeccable` |
| [`supabase/agent-skills`](https://github.com/supabase/agent-skills) | 1 | MIT | `postgres-best-practices` |
| [`tt-a1i/archify`](https://github.com/tt-a1i/archify) | 1 | Apache-2.0 | `archify` |
| [`vercel-labs/agent-browser`](https://github.com/vercel-labs/agent-browser) | 1 | Apache-2.0 | `agent-browser` |
| [`vercel-labs/agent-skills`](https://github.com/vercel-labs/agent-skills) | 1 | MIT | `react-best-practices` |

## Architectural & Research Pattern Acknowledgements

- **Zero-dependency workflow patterns inspired by [`github/spec-kit`](https://github.com/github/spec-kit) (MIT)**: `spec-driven-delivery` (original MIT) implements zero-dependency `clarify` (max-5 ambiguity write-back), read-only `analyze`, and post-build `converge` stages, plus brownfield spec extraction.
- **Original MIT skills added in v2.2.0**: `spec-driven-delivery`, `web-accessibility`, and `performance-profiling` are original MIT skills authored for this repository (`provenance.json` `"source": "original"`).
- **Zero-dependency harness patterns inspired by [`google-research/harness2`](https://github.com/google-research/harness2) (Apache-2.0, arXiv:2610.14224)**: `continuous-agent-loop/scripts/harness.mjs` adds situational `--cue` flywheel triggers and cue-weighted `memory brief` scoring; `skeptic` and `agent-evaluator` enforce explicit `EVIDENCE_BOUNDARY` and unmodified-baseline A/B framing; and `tools/codex/validate.mjs` and `tools/claude/validate.mjs` enforce an `8 KB` (`8,192`-byte) always-on root policy cap.

## Vendored Directories with Dedicated License Files

| Path | License File |
| :--- | :--- |
| `.agents/skills/archify/` | `LICENSE` (Apache-2.0), `LICENSE-MIT` |
| `.agents/skills/archify/explainer/vendor/pele/` | `LICENSE` |
| `.agents/skills/avoid-ai-writing/` | `LICENSE` (MIT) |
| `.agents/skills/avoid-ai-writing/vale/AvoidAIWriting/` | `LICENSE` (MIT) |
| `.agents/skills/be-ambitious/` | `LICENSE` (MIT) |
| `.agents/skills/be-delusional/` | `LICENSE` (MIT) |
| `.agents/skills/find-references/` | `LICENSE` (MIT) |
| `.agents/skills/mcp-builder/` | `LICENSE.txt` (Apache-2.0) |
| `.agents/skills/motionsites-web-builder/` | `LICENSE` (MIT) |
| `.agents/skills/move-37/` | `LICENSE` (MIT) |
| `.agents/skills/responsive-strategy/` | `LICENSE` (MIT) |
| `.agents/skills/ui-styling/` | `LICENSE.txt` (MIT) |
| `.agents/skills/unslop/` | `LICENSE` (CC-BY-4.0) |
| `.agents/skills/untangle-codebase/` | `LICENSE` (MIT) |
| `.agents/resources/creative-libraries/lenis/` | `LICENSE` (MIT) |

The same files exist in converted bundles where exported (`.codex/` and `.claude/`).

## Vendored Libraries Without a Bundled License File

| Path | Note |
| :--- | :--- |
| `.agents/resources/creative-libraries/gsap/` | No `LICENSE` file beside the vendored `dist/`, `esm/`, `src/`, and `types/` directories; refer to GSAP's standard terms and `package.json` before standalone redistribution. |
