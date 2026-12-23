---
name: "archify"
description: "Render architecture, sequence, data-flow, and ERD HTML diagrams. Use for SVG/PNG system maps."
license: "Apache-2.0"
metadata:
  version: "3.4"
  author: "tt-a1i"
---

# Archify

**Composition & substance.** Show a complete behavior within the requested scope. Put the decisive guard or failure path and outcome on canvas. Distinguish roles with semantic types and clarify ambiguous nodes with short `sublabel`s. Keep citations and Focus `detail`. Consider 1–3 reader `cards` when a verified exception, constraint, timing caveat or interpretation helps.

Run commands from your working directory, replacing `bin/archify.mjs` with the installed CLI path. Give each new request a fresh `.archify/<type>-<slug>-<YYYYMMDD-HHMMSS>/` folder containing both the candidate and `<slug>.html`. For batches, serialize complete `finalize` and `deliver` calls per [physical HTML output directory](references/delivery-contract.md#batch-delivery).

```bash
node bin/archify.mjs finalize <type> <candidate.json> <output.html> --quality showcase --json
```

Add `--repo-root <repo-root>` for repository-backed drafts, or `--candidate-sha256 <digest>` for frozen candidates.

## Diagram type router

| Type | Use for | Schema | Example |
| --- | --- | --- | --- |
| `architecture` | Components, services, boundaries, infrastructure | `schemas/architecture.schema.json` | `examples/web-app-auto.architecture.json` (deploy: `deployment-auto.architecture.json`) |
| `workflow` | Processes, approval gates, tool calls, CI/CD | `schemas/workflow.schema.json` | `examples/agent-tool-call.workflow.json` |
| `sequence` | API call chains, request lifecycles, async traces | `schemas/sequence.schema.json` | `examples/cache-miss-request.sequence.json` |
| `dataflow` | Pipelines, ETL/ELT, lineage, governance | `schemas/dataflow.schema.json` | `examples/product-analytics.dataflow.json` |
| `lifecycle` | State/status transitions, retries, terminals | `schemas/lifecycle.schema.json` | `examples/deployment-release.lifecycle.json` |
| `erd` | Tables/entities, keys, cardinality | `schemas/erd.schema.json` | `examples/orders.erd.json` |
| `tree` | Single-parent containment, module/org trees | `schemas/tree.schema.json` | `examples/payment-platform.tree.json` |
| `class` | Classes, interfaces, selected members, relations | `schemas/class.schema.json` | `examples/payments.class.json` |
| `timeline` | Incident reviews, release histories, timestamps | `schemas/timeline.schema.json` | `examples/payment-incident.timeline.json` |
| `waterfall` | Span durations, overlap, nested request timing | `schemas/waterfall.schema.json` | `examples/checkout-request.waterfall.json` |

When ambiguous, run `node bin/archify.mjs guide "<scenario>" --json`.

## Reference router

### Core workflow guides

| File | Load when |
| --- | --- |
| [references/workflow-and-artifacts.md](references/workflow-and-artifacts.md) | Repository `draft`/`build`, artifact choice (diagram vs Code Analysis, Story, PR, Explainer), Explainer mode rules, or frozen candidate handoff |
| [references/authoring-and-types.md](references/authoring-and-types.md) | Full 5-step native authoring loop, update awareness, full Type router notes, everyday icons, and Mermaid input conversion |
| [references/delivery-and-output.md](references/delivery-and-output.md) | `finalize` receipts, README SVG export, Code Analysis CLI, cross-diagram drilldowns, setup/fallback, and reply formatting |

### Specialized references

| File | Purpose |
| --- | --- |
| [references/repository-authoring.md](references/repository-authoring.md) | Compact graphs, evidence excerpts, extracted inventories, reader check |
| [references/repository-manual.md](references/repository-manual.md) | Manual repository authoring notes |
| [references/authoring-defaults.md](references/authoring-defaults.md) | Shared and per-mode authoring defaults and ERD rules |
| [references/authoring-contract.md](references/authoring-contract.md) | Measured field/geometry rules, node icons, workflow viewport repair |
| [references/architecture-layout-repair.md](references/architecture-layout-repair.md) | Tangled routes and passing-architecture crossover repair |
| [references/delivery-contract.md](references/delivery-contract.md) | Batch delivery, failed finalize repair, captures, sequence width, opening |
| [references/explainer-authoring.md](references/explainer-authoring.md) | One-page Explainer authoring and `finalize explainer` |
| [references/story-authoring.md](references/story-authoring.md) | Guided walkthroughs, dual-theme SVGs, stage players, 1080p video |
| [references/pr-review.md](references/pr-review.md) | Pull request / branch `git diff` visualization and `pr` loop |
| [references/viewer-runtime.md](references/viewer-runtime.md) | Share/Route/Reach cards, deep links, presentation, search/focus |
| [references/brand-marks.md](references/brand-marks.md) | Brand mark icons and conventions |
| [references/update-awareness.md](references/update-awareness.md) | Handling `update.noticeRequired` receipts |
| [modules/code-analysis/docs/USAGE.md](modules/code-analysis/docs/USAGE.md) | Code Analysis adapter prerequisites and investigation guide |
