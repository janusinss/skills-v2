---
name: "performance-profiling"
description: "Profile and optimize Core Web Vitals, JavaScript bundles, React rendering, database queries, network waterfalls, CPU hotspots, and memory leaks. Use when investigating slowness, regressions, or enforcing performance budgets."
license: "MIT"
---

# Performance Profiling & Optimization

Measure before editing. Start with a reproducible p90/p95 baseline, change one bottleneck at a time, and finish with before/after numbers plus a green test suite.

## 1. Core Web Vitals & Budgets
| Metric | Budget | Primary Action if Exceeded |
| :--- | :--- | :--- |
| **FCP / LCP** | `< 1.8s` / `< 2.5s` | Inline critical CSS, preload LCP hero asset, tune TTFB/SSR, lazy-load below fold |
| **INP / TBT** | `< 200ms` | Break up long tasks (`> 50ms`), route-split JS, offload CPU work to Web Workers |
| **CLS** | `< 0.1` | Set explicit media dimensions, reserve skeleton space, avoid late DOM inserts |
| **JS Bundle (gzip)** | `< 200 KB` | Tree-shake imports, route-split, drop heavy dependencies |

```bash
npx lighthouse https://your-app.com --only-categories=performance --output=json --output-path=./lighthouse.json
# Use playwright-skill (--daemon cdp) to capture Navigation/Paint timings and CLS/INP regressions on live routes
```
```typescript
// Real-user Core Web Vitals (web-vitals v4)
import { onCLS, onINP, onLCP, onFCP, onTTFB } from 'web-vitals';
[onCLS, onINP, onLCP, onFCP, onTTFB].forEach(fn => fn(reportMetric));
```

## 2. CPU & Algorithmic Profiling
```bash
node --cpu-prof your-app.js   # Open .cpuprofile in Chrome DevTools Performance
node --prof your-app.js && node --prof-process isolate-*.log
```
| Anti-Pattern | Cost | Fix |
| :--- | :--- | :--- |
| Nested scans / `.find()` in loops | `O(n^2)` | Pre-index once into `Map`/`Set` (`O(1)` lookup) |
| Sorting or string concat in loops | `O(n^2 log n)` / `O(n^2)` | Sort once outside loop; collect chunks + `.join('')` |
| Deep-cloning state trees per event | `O(n)`/event | Shallow-copy changed branches / structural sharing |
| Unmemoized overlapping recursion | `O(2^n)` | Memoize subproblems or use iterative DP |

## 3. Modern Frontend Bundles & React Rendering
```bash
# Next.js (@next/bundle-analyzer): ANALYZE=true npm run build
# Vite (rollup-plugin-visualizer): npx vite build   # emits stats.html treemap
npx knip                                            # unused files, exports, and dependencies
```
| Bloat Source | Replacement / Fix |
| :--- | :--- |
| Full `lodash` or `moment` (~300 KB) | `lodash/<fn>` / native JS; `date-fns`, `dayjs`, or `Intl.DateTimeFormat` |
| Barrel/full icon packs or duplicate pkgs | Per-icon imports; `npm ls <pkg>` + dedupe semver |
| Heavy non-initial routes/charts/editors | Route splitting + `React.lazy` / `next/dynamic` |

### React Rendering Checklist
Profile with React DevTools Profiler first (avoid speculative `useMemo`/`useCallback` on cheap renders):
- [ ] Stabilize callbacks (`useCallback`) and object props (`useMemo`/hoisted constants) into `React.memo` children.
- [ ] Memoize expensive derived sorts/filters (`useMemo`); copy before `.sort()` to avoid mutating state.
- [ ] Use stable unique IDs for list `key` props; virtualize lists > ~50 complex rows (`@tanstack/react-virtual`).
- [ ] Split high-frequency context from low-frequency state so unrelated consumers skip re-renders.

## 4. Database & Network Optimization
- **Database**: Run `EXPLAIN (ANALYZE, BUFFERS)` on slow queries to remove unexpected sequential scans. Eliminate N+1 queries (`JOIN`, `IN (...)`, eager loading); avoid `SELECT *`. Index filtered `WHERE`/`JOIN`/FK/RLS columns (composite: equality first, range second). Prefer keyset pagination (`WHERE id > $last`) over deep `OFFSET`; configure pooling, statement timeouts, `pg_stat_statements`, and bounded-TTL query caching.
- **Network & API**: Parallelize independent fetches with `Promise.all`; batch/paginate collections; debounce typeahead (`~300ms`) and cancel stale calls via `AbortController`; cache idempotent GETs (`Cache-Control`/ETag), stream large payloads, and enable brotli/gzip.

## 5. Memory Leak Detection & Cleanup
1. Capture **Snapshot 1** at steady state in DevTools **Memory** (or `node --inspect` -> `chrome://inspect`).
2. Repeat the flow 5–10 times, force GC, capture **Snapshot 2**, and inspect **Comparison** delta for detached DOM nodes, growing listeners, timers, unbounded caches, or closures capturing large buffers.
3. Clean up `addEventListener`, timers, subscriptions, and `AbortController` in `useEffect` return functions; hold mutable large payloads in `useRef` to break stale closures; cap server `Map`/LRU caches by size or TTL.

## 6. Red Flags & Report Template
| Red Flag | Immediate Check |
| :--- | :--- |
| Gzipped JS `> 500 KB` | `@next/bundle-analyzer` / `rollup-plugin-visualizer` + `npx knip` |
| LCP `> 4.0s` | Check TTFB, preload LCP asset/font, cut render-blocking JS/CSS |
| Rising heap / CPU spikes | Heap snapshot diff; `--cpu-prof` or DevTools Performance flame graph |
| DB query `> 1.0s` | `EXPLAIN (ANALYZE, BUFFERS)`, add missing index, eliminate N+1 |

```markdown
# Performance Audit Report
| Metric | Before | After | Budget | Status |
| :--- | :--- | :--- | :--- | :--- |
| Gzipped JS | 310 KB | 165 KB | < 200 KB | PASS |
| LCP / INP / CLS | 3.4s / 240ms / 0.04 | 1.9s / 95ms / 0.04 | <2.5s / <200ms / <0.1 | PASS |
- **[Finding]** (`path/file.ts:42`) — **Impact**: +180ms p95 | **Cause**: <observed> | **Fix**: <change + cmd>
```

## References
- Shared: [react-best-practices](../react-best-practices/SKILL.md), [playwright-skill](../playwright-skill/SKILL.md)
- Harness Mode: `backend.md`, `postgres-best-practices`
- Designer Mode: `MOTION.md`
