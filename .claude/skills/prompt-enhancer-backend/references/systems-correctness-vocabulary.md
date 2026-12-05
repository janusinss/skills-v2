# Systems Correctness & Reliability Vocabulary

Use these exact invariants in backend specs and verification plans instead of vague words ("safe", "reliable").

## 1. Concurrency & Consistency

| Term | Concrete Backend / Verification Invariant |
| --- | --- |
| `liveness` | Every valid request, job, or lock eventually makes progress and terminates. |
| `deadlock freedom` | Enforce lock ordering, lock timeouts, or CAS to prevent circular wait. |
| `livelock` | Add jittered exponential backoff + retry caps so workers stop colliding. |
| `starvation` | Use fair queues, bounded batches, or aging so low-priority work runs. |
| `race conditions` | Guard shared writes via `SELECT ... FOR UPDATE`, atomic SQL, or version checks. |
| `linearizability` | Single-object reads observe the latest completed write in real-time order. |
| `serializability` | Run multi-row invariants under `SERIALIZABLE` or row locks to stop write skew. |
| `eventual consistency` | Bound staleness, expose version metadata, and preserve read-your-writes. |
| `atomicity` | Wrap multi-step writes in `BEGIN`/`COMMIT`/`ROLLBACK` or transactional outbox. |
| `idempotency` | Deduplicate retries/webhooks via unique `Idempotency-Key` constraints. |

## 2. Determinism, Invariants & Verification

| Term | Concrete Backend / Verification Invariant |
| --- | --- |
| `determinism` | Inject clocks, RNG seeds, and I/O so identical inputs replay identically. |
| `fixed timestep` | Step simulations, billing, or rate windows in fixed logical ticks. |
| `invariants` | Enforce domain truths (conservation, tenant scope) in DB constraints + tests. |
| `vacuously true` | Ban assertions that pass without testing real logic (empty loops, mocked SUTs). |
| `fuzzing` | Feed malformed/random payloads into parsers, validators, and auth routes. |
| `property-based testing` | Assert round-trips, idempotency, and conservation over generated inputs. |
| `golden / snapshot tests` | Pin canonical outputs (`golden tests` / `snapshot tests`) and diff intentionally. |
| `regression gates` | Block merge unless unit, contract, and negative security checks pass on diff. |
| `bisecting regressions` | Keep commits atomic and tests deterministic for automated `git bisect`. |

## 3. Production Reliability & Load Control

| Term | Concrete Backend / Verification Invariant |
| --- | --- |
| `backpressure` | Bound queues, pools, and semaphores; shed load via `429`/`503` + `Retry-After`. |
| `tail latency (p99)` | Budget p95/p99 latency; cut lock contention, N+1 queries, and retry storms. |
| `cold start` | Lazy-load optional clients and bound startup work for fast readiness probes. |
| `kill switches` / `feature flags` | Gate risky migrations, integrations, and heavy jobs behind runtime switches. |
