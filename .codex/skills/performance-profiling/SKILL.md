---
name: "performance-profiling"
description: "Profile and optimize Core Web Vitals, JavaScript bundles, React rendering, database queries, network waterfalls, CPU hotspots, and memory leaks. Use when investigating slowness, regressions, or enforcing performance budgets."
license: "MIT"
---

# Performance Profiling & Optimization

Measure before editing. Every optimization must begin with a reproducible profile or metric baseline, target the p90/p95 experience rather than averages, and finish with a before/after verification plus a green test suite.

## 1. Core Web Vitals & Performance Budgets

### Target Thresholds
| Metric | Budget | Primary Action if Exceeded |
| :--- | :--- | :--- |
| **FCP** (First Contentful Paint) | `< 1.8s` | Inline critical CSS, reduce render-blocking scripts/fonts |
| **LCP** (Largest Contentful Paint) | `< 2.5s` | Preload hero asset, optimize TTFB/SSR, lazy-load below-the-fold media |
| **INP** (Interaction to Next Paint) | `< 200ms` | Break up long tasks (`> 50ms`), defer non-urgent work, reduce main-thread JS |
| **TBT** (Total Blocking Time) | `< 200ms` | Code-split heavy modules, offload CPU work to Web Workers |
| **TTI** (Time to Interactive) | `< 3.8s` | Trim hydration payload, defer third-party scripts |
| **CLS** (Cumulative Layout Shift) | `< 0.1` | Set explicit image/media dimensions, reserve skeleton space, avoid late DOM inserts |
| **JS Bundle (gzipped)** | `< 200 KB` | Tree-shake imports, route-split, replace heavy dependencies |

### Measurement Commands & Instrumentation
```bash
# Lighthouse desktop audit and CI JSON report
npx lighthouse https://your-app.com --view --preset=desktop
npx lighthouse https://your-app.com --only-categories=performance --output=json --output-path=./lighthouse.json
```

```typescript
// Real-user Core Web Vitals monitoring (web-vitals v4)
import { onCLS, onINP, onLCP, onFCP, onTTFB } from 'web-vitals';

onCLS(reportMetric);
onINP(reportMetric);
onLCP(reportMetric);
onFCP(reportMetric);
onTTFB(reportMetric);
```

```json
// package.json bundle budget example
{
  "bundlesize": [
    { "path": "./build/static/js/*.js", "maxSize": "200 kB" }
  ]
}
```

---

## 2. CPU & Algorithmic Profiling

### Profiling Commands
```bash
# Node.js CPU profile (open .cpuprofile in Chrome DevTools Performance tab)
node --cpu-prof your-app.js

# V8 tick profiler
node --prof your-app.js
node --prof-process isolate-*.log

# Browser main-thread flame graph: Chrome DevTools > Performance tab (look for Long Tasks > 50ms)
```

### Complexity Hotspots
| Anti-Pattern | Cost | Fix |
| :--- | :--- | :--- |
| Nested loops scanning same collection | `O(n^2)` | Index into `Map`/`Set` once for `O(1)` lookups |
| Repeated `.find()` / `.filter()` in a loop | `O(n)` per step | Pre-group into a `Map` before iterating |
| Sorting inside a loop | `O(n^2 log n)` | Sort once outside the loop |
| String concatenation inside large loops | `O(n^2)` | Collect chunks and call `array.join('')` |
| Deep-cloning large state trees per event | `O(n)` per event | Shallow copy modified branches or use structural sharing |
| Unmemoized overlapping recursion | `O(2^n)` | Memoize subproblems or convert to iterative DP |

```typescript
// BAD: O(n^2) scan inside loop
for (const user of users) {
  const posts = allPosts.filter(p => p.userId === user.id);
}

// GOOD: O(n) pre-indexed lookup
const postsByUser = new Map<number, Post[]>();
for (const post of allPosts) {
  const list = postsByUser.get(post.userId) ?? [];
  list.push(post);
  postsByUser.set(post.userId, list);
}
```

---

## 3. Frontend Bundle & React Rendering Optimization

### Bundle Analysis & Tree-Shaking
```bash
npx webpack-bundle-analyzer build/static/js/*.js
npx source-map-explorer build/static/js/*.js
npx knip   # Find unused files, exports, and dependencies
```

| Bloat Source | Replacement / Fix |
| :--- | :--- |
| Full `lodash` default import (`import _ from 'lodash'`) | Subpath (`lodash/debounce`), `lodash-es`, or native JS |
| `moment` (~300 KB with locales) | `date-fns`, `dayjs`, or `Intl.DateTimeFormat` |
| Full icon pack imports | Import individual icons only |
| Duplicate package versions in lockfile | Run `npm ls <pkg>` and dedupe / align semver ranges |
| Heavy non-initial routes or editors | Route-level code splitting with `React.lazy` + `Suspense` |

### React Rendering Checklist
Profile with React DevTools Profiler before adding memoization; avoid speculative `useMemo`/`useCallback` where renders are already cheap.
- [ ] Pass stable callbacks (`useCallback`) and object props (`useMemo` or hoisted constants) when rendering into `React.memo` children.
- [ ] Memoize expensive derived sorts/filters (`useMemo`) and copy before `.sort()` so state is never mutated in place.
- [ ] Use stable unique IDs for list `key` props (never array indices on dynamic lists).
- [ ] Virtualize lists exceeding ~50 complex rows (`@tanstack/react-virtual`, `react-window`).
- [ ] Split high-frequency context values from low-frequency state so unrelated consumers do not re-render.
- [ ] Lazy-load heavy charts, editors, and modals behind `React.lazy`.

---

## 4. Backend Database & Network Optimization

### Database Query Checklist
- [ ] Run `EXPLAIN ANALYZE` on slow queries and eliminate unexpected sequential scans on large tables.
- [ ] Eliminate N+1 queries with `JOIN`s, `IN (...)` batch queries, or ORM eager loading.
- [ ] Select explicit columns instead of `SELECT *` in production paths.
- [ ] Index frequently filtered `WHERE`, `JOIN`, foreign-key, and RLS columns; order composite indexes equality columns first, range columns second.
- [ ] Use cursor/keyset pagination (`WHERE id > $last`) instead of deep `OFFSET` scans.
- [ ] Configure connection pooling, statement timeouts, and slow-query logging (`pg_stat_statements`).
- [ ] Cache hot read-heavy query results with explicit TTL and invalidation rules.

```sql
-- Eliminate N+1 and avoid SELECT *
SELECT u.id, u.email, o.id AS order_id, o.total
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
WHERE u.active = true;

CREATE INDEX idx_users_active ON users(active);
CREATE INDEX idx_orders_user_id ON orders(user_id);
```

### Network & API Checklist
- [ ] Run independent requests concurrently with `Promise.all` instead of sequential `await` waterfalls.
- [ ] Batch multi-item fetches and paginate large collections.
- [ ] Debounce rapid interactive queries (for example, 300ms on typeahead search) and cancel stale requests with `AbortController`.
- [ ] Cache idempotent GET responses with bounded TTL / HTTP `Cache-Control` / ETag headers.
- [ ] Stream large responses and enable gzip or brotli compression on the server.

---

## 5. Memory Leak Detection & Cleanup

### Heap Snapshot Diff Workflow
1. Open Chrome DevTools **Memory** tab (or launch `node --inspect app.js` and open `chrome://inspect`).
2. Take **Snapshot 1** at steady state.
3. Repeat the suspected user flow or request cycle 5-10 times and force GC.
4. Take **Snapshot 2**, switch to **Comparison** view, and inspect retained delta for detached DOM nodes, growing listener arrays, timers, caches without eviction, and closures capturing large buffers.

### Common Leak Fixes
```typescript
// Clean up listeners and timers on unmount
useEffect(() => {
  window.addEventListener('resize', handleResize);
  const id = setInterval(pollData, 5000);
  return () => {
    window.removeEventListener('resize', handleResize);
    clearInterval(id);
  };
}, []);

// Break stale large-object closures with a ref
const dataRef = useRef(largeData);
useEffect(() => { dataRef.current = largeData; }, [largeData]);

useEffect(() => {
  const onUpdate = () => inspect(dataRef.current);
  emitter.on('update', onUpdate);
  return () => emitter.off('update', onUpdate);
}, []);
```

- Bound all in-memory caches (`Map`/LRU) with a maximum size or TTL so memory cannot grow unboundedly in long-lived servers.

---

## 6. Red Flags & Audit Report Template

### Act Immediately When Observed
| Red Flag | Immediate Investigation |
| :--- | :--- |
| Gzipped JS bundle `> 500 KB` | Run bundle analyzer; code-split routes and remove heavy deps |
| LCP `> 4.0s` | Check TTFB, preload LCP image/font, cut render-blocking JS/CSS |
| Heap climbing across repeated cycles | Diff two heap snapshots; audit listeners, timers, unbounded Maps |
| Main-thread or server CPU spikes | Capture flame graph (`--cpu-prof` / DevTools Performance) |
| Database query `> 1.0s` | Inspect `EXPLAIN ANALYZE`, add missing index, eliminate N+1 |

### Performance Audit Report Template
```markdown
# Performance Audit Report

## Baseline vs After
| Metric | Before | After | Budget | Status |
| :--- | :--- | :--- | :--- | :--- |
| Gzipped JS Bundle | 310 KB | 165 KB | < 200 KB | PASS |
| LCP | 3.4s | 1.9s | < 2.5s | PASS |
| INP | 240ms | 95ms | < 200ms | PASS |
| CLS | 0.04 | 0.04 | < 0.1 | PASS |

## Critical Findings
1. **[Finding Title]** (`path/to/file.ts:42`)
   - **Impact**: +180ms p95 / +95 KB gzip
   - **Root cause**: Concrete mechanism observed in profile
   - **Fix**: Exact change applied and verification command
```

## References
- Skills: [react-best-practices](../react-best-practices/SKILL.md), [postgres-best-practices](../postgres-best-practices/SKILL.md)
- Rules: [MOTION.md](../../rules/MOTION.md), [backend.md](../../rules/backend.md)
