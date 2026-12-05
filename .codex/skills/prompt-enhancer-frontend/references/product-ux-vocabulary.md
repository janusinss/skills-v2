# Product & UX Vocabulary

Use these exact terms in frontend specs instead of vague adjectives ("fast", "clean", "smooth").

## 1. Responsiveness & Perceived Speed

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `perceived latency` | Cut user-felt wait via instant feedback and skeletons. |
| `response time limits` | `<100ms` instant, `<1s` flow, `>10s` progress + cancel. |
| `Doherty threshold` | Keep interactive round-trips `<400ms` to hold flow. |
| `optimistic UI` | Mutate locally at `0ms`; roll back inline on error. |
| `skeleton screen` | Match final card/text geometry; ban generic page spinners. |
| `stale-while-revalidate` | Serve cache immediately; refresh and reconcile in background. |
| `prefetch on intent` | Preload routes/queries on hover, focus, or pointer approach. |
| `animate the result, not the wait` | Skip fake loaders; animate only the completed state change. |

## 2. Motion & Spatial Feel

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `frequency-gated motion` | Skip entrance motion on high-frequency tools/menus. |
| `ease-out vs ease-in` | `ease-out` for entrances/responses; `ease-in` only for exits. |
| `interruptible animation` | Blend mid-flight reversals cleanly; never lock input. |
| `spatial continuity` / `transform-origin` | Anchor popovers/menus to trigger `transform-origin`. |
| `rubber-banding` | Damp overscroll/drag past bounds and spring back cleanly. |
| `reduced motion` | Under `prefers-reduced-motion: reduce`, use `<=150ms` opacity fades. |
| `hitstop` / `juice` | Limit `60ms` press/commit punch to key commits; skip on typing. |

## 3. Information & Navigation

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `progressive disclosure` | Show primary task first; reveal advanced controls on demand. |
| `information scent` | Labels, previews, and URLs predict destination accurately. |
| `affordance` / `signifier` | Interactive controls look clickable (`cursor: pointer`, clear hit area). |
| `recognition over recall` | Show defaults, recents, and pickers instead of memorized syntax. |
| `Hick's law` | Cap top-level choices; group secondary actions in menus. |
| `Fitts's law` | `>=44x44px` primary targets in thumb zones; separate destructive CTAs. |
| `Jakob's law` | Match platform nav/shortcut conventions unless gains are measurable. |
| `mental model` | Mirror user domain concepts, never internal DB tables. |
| `empty state` | Explain what belongs here with 1 direct creation/import CTA. |
| `keyboard-first` / `command palette` | Full Tab/Arrow/Escape support plus `Cmd/Ctrl+K` palette. |

## 4. Error Tolerance & Trust

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `undo over confirm` | Act immediately with timed Undo; confirm only irreversible deletes. |
| `poka-yoke` | Constrain inputs (pickers, masks, steppers) so bad states cannot submit. |
| `error prevention` / `error recovery` | Validate early; state cause + next fix without clearing input. |
| `complete state coverage` | Cover `default`, `loading`, `empty`, `error`, `success`, and `403`. |
| `graceful degradation` | Keep core read/write working if WebGL or third-party scripts fail. |
| `idempotency` | Send idempotency keys + disable in-flight submits to block duplicates. |
| `autosave` / `no lost work` | Persist drafts incrementally; warn before discarding edits. |
| `local-first` | Read/write local state/IndexedDB fast; sync conflicts in background. |

## 5. Visual Consistency & Stability

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `layout shift (CLS)` | Reserve `width`/`height` or `aspect-ratio` (`CLS < 0.1`, target `0`). |
| `stable identity` | Key list items by entity ID (never array index) across reorders. |
| `visual hierarchy` | 1 clear focal entry per viewport via scale, weight, and spacing. |
| `design tokens` | Bind color, type, spacing, and radii to semantic `:root` vars. |
| `optical alignment` | Nudge asymmetric glyphs/icons `1px-2px` for visual centering. |
| `concentric radius` | Compute `R_inner = Math.max(0, R_outer - Padding)`. |
| `tabular numerals` | Set `font-variant-numeric: tabular-nums` on tables and counters. |
| `information density` | Match Visitor Mode: spacious for reading, compact for operators. |

## 6. Copy & Microcopy

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `microcopy` | Short, concrete labels/hints at the exact point of decision. |
| `verb-first labels` | Start CTAs with action verbs (`Save draft`), never `OK`/`Submit`. |
| `one verb per action` | Map 1 control to 1 mutation; split overloaded buttons. |
| `let the layout explain` | Replace instruction walls with clear grouping and defaults. |
| `front-loading` | Lead headings, columns, and alerts with the key noun/metric. |

## 7. Product Judgment

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `job to be done (JTBD)` | Scope views around the concrete user outcome, not feature lists. |
| `time to value` / `aha moment` | Minimize steps to first real outcome; defer signup until needed. |
| `pit of success` | Make the safe, fast path the easiest default path. |
| `sensible defaults` | Pre-fill the most common valid config for 1-click success. |
| `escape hatch` | Offer raw export, filters, or manual override when automation misses. |
| `low floor, high ceiling` | Simple entry for newcomers; shortcuts and batch tools for experts. |
| `paper cuts` | Fix recurring friction (lost scroll, clipped titles) before polish. |
| `friction log` | Audit cold as a new user; file every hesitation as a ticket. |
| `Kano model` | Ship must-be reliability first, performance next, delighters last. |
| `peak-end rule` | Make peak moments and final confirmations crisp and error-free. |
| `dogfooding` | Use the live build on real tasks daily to expose ergonomic bugs. |

## 8. Systems Leaking into UI

| Term | Concrete Engineering / UX Contract |
| --- | --- |
| `race condition` / `last-write-wins` | Cancel stale fetches (`AbortController`) and check version tokens. |
| `debounce` / `throttle` | Debounce search (`150ms-300ms`); throttle scroll/pointer per frame. |
| `tail latency (p99)` | Design timeouts, skeletons, and streaming for slow p99 calls. |
| `cold start` | Render interactive shell without blocking on cold serverless boots. |
| `backpressure` | Bound client queues; coalesce high-frequency WebSocket/SSE bursts. |
| `eventual consistency` | Show pending/read-your-writes state so saves never appear lost. |
