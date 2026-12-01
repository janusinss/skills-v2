# Stack-Specific Code Review & Cleanup Checklists

On-demand reference checklists distilled for stack-specific reviews and structural cleanup. Report findings with `[SEVERITY]`, `File:Line`, `Issue`, and `Fix`. Approval gate: block on any `CRITICAL` or `HIGH` finding; warn on `MEDIUM`.

---

## 1. TypeScript & JavaScript

Run first: `npm run typecheck --if-present` (or `tsc --noEmit -p <relevant-config>`), `eslint . --ext .ts,.tsx,.js,.jsx`, `npm audit`.

### CRITICAL (Security)
- Dynamic execution (`eval`, `new Function`) or `child_process` (`exec`/`spawn`) with unvalidated user input.
- Unsanitized input in `innerHTML` / `document.write`; raw string interpolation in SQL/NoSQL queries.
- Path traversal: `fs.*` / `path.join` without `path.resolve` plus root prefix verification.
- Prototype pollution when merging untrusted objects without schema validation or `Object.create(null)`.
- Hardcoded API keys, tokens, or credentials.

### HIGH (Types, Async, Node)
- Unjustified `any`, unsafe `as` type assertions, non-null assertions (`value!`) without preceding guards, or weakened `tsconfig.json` strictness.
- Floating/unhandled promises, `array.forEach(async fn)` (does not await; use `for...of` or `Promise.all`), sequential `await` inside loops for independent operations.
- Empty `catch` blocks, `JSON.parse` without `try/catch`, throwing non-`Error` values (`throw "msg"`).
- Synchronous `fs.*Sync` inside HTTP request handlers, unvalidated external input (missing Zod/schema check) or unvalidated `process.env` reads, `==` instead of `===`, `var`, mutable module-level state.

---

## 2. React & Next.js (`.tsx` / `.jsx`)

Run first: `npx eslint . --ext .tsx,.jsx` (verify `eslint-plugin-react-hooks` is active) and project typecheck. Pair with the TypeScript checklist above.

### CRITICAL (Security & Hook Rules)
- `dangerouslySetInnerHTML` without allowlist sanitization (DOMPurify) at the call site; unvalidated `href`/`src` allowing `javascript:` or `data:` schemes.
- `"use server"` Server Actions missing schema input validation or authorization checks.
- Secrets exposed via `NEXT_PUBLIC_*`, `VITE_*`, or `REACT_APP_*`; session tokens stored in `localStorage`/`sessionStorage` instead of `httpOnly` cookies.
- Conditional hook calls (`if`/loops/early returns), hooks called outside components/custom hooks, or direct state mutation (`state.push()`, mutating object then calling `setState(obj)`).

### HIGH (Hooks, RSC Boundaries, A11y, State)
- Missing `useEffect`/`useMemo`/`useCallback` dependencies (flag unjustified `eslint-disable`), effects used to compute derived state (compute during render), effects missing cleanup (`AbortController`, `removeEventListener`, `clearInterval`), stale closures in async handlers/timers.
- `"use client"` importing server-only modules/DB clients, unnecessary `"use client"` propagation, or Server Components passing sensitive user fields as props to Client Components.
- `<div onClick>` instead of `<button>`, unlabeled inputs, missing `alt`, `target="_blank"` without `rel="noopener noreferrer"`, skipped heading levels, color-only error states.
- `key={index}` in dynamic lists, duplicated state, chained `useEffect` cascades, initializing state from a prop without a parent `key` reset.

---

## 3. Vue & Nuxt (`.vue`)

Run first: `npx eslint . --ext .vue,.ts,.js` (`eslint-plugin-vue`) and `vue-tsc --noEmit`.

### CRITICAL (Security & Reactivity)
- `v-html` with unsanitized user HTML; `:href`/`:src` without URL scheme validation; Nuxt `useRuntimeConfig().public` leaking secrets; Nuxt Nitro `server/api/` routes missing schema validation.
- Vue `< 3.5`: destructuring `defineProps` loses reactivity (use `toRefs` or `props.x`). Vue `3.5+`: `watch(destructuredProp, ...)` fails—wrap in getter `watch(() => count, ...)`.
- Missing `.value` on `ref` inside `<script>`, wrapping primitives in `reactive()`, reassigning an entire `reactive()` object (`state = next`), or `watch(() => myRef)` without `.value`.

### HIGH (Composables, Templates, Router, Pinia, SSR)
- Composables with module-scope side effects, missing teardown in `onUnmounted`, snapshotting a `ref` parameter once, returning non-reactive data, or lacking `use*` prefix.
- `v-for` without `:key` or with index key, `v-if` + `v-for` on the same element, `v-model` on getter-only `computed`, `v-bind="$attrs"` without `inheritAttrs: false`, direct prop mutation.
- Router guards returning `false` without redirect/feedback; destructuring `useRoute().params` at setup top level.
- Pinia: multi-field business mutations scattered outside actions/`$patch()`, non-serializable state, async actions without error handling.
- Nuxt SSR: `window`/`document`/`localStorage` outside `onMounted`/`import.meta.client`, `useAsyncData`/`useFetch` without a unique `key`, `<ClientOnly>` hiding SEO content.

---

## 4. Go (`.go`)

Run first: `go vet ./...`, `staticcheck ./...`, `golangci-lint run`, `go test -race ./...`, `govulncheck ./...`.

### CRITICAL (Security & Errors)
- String concatenation in `database/sql`, unvalidated input in `os/exec`, path traversal without `filepath.Clean` + prefix check, data races on shared state, unjustified `unsafe`, `InsecureSkipVerify: true`, hardcoded secrets.
- Discarded errors (`_ = fn()`), raw `return err` without `fmt.Errorf("context: %w", err)`, `panic` for recoverable errors, `err == target` instead of `errors.Is` / `errors.As`.

### HIGH (Concurrency & Idioms)
- Goroutine leaks (missing `context.Context` cancellation), unbuffered channel deadlocks, uncoordinated goroutines missing `sync.WaitGroup`, mutexes without `defer mu.Unlock()`, `defer` inside loops.
- `ctx context.Context` not first parameter; mutable package-level globals; functions > 50 lines or > 4 nesting levels; `strings.Builder` / slice pre-allocation (`make([]T, 0, n)`) missing in hot loops.

---

## 5. Rust (`.rs`)

Run first: `cargo check`, `cargo clippy -- -D warnings`, `cargo fmt --check`, `cargo test`, plus `cargo audit` / `cargo deny check` if installed.

### CRITICAL (Safety & Errors)
- `.unwrap()` / `.expect()` or `panic!()` / `todo!()` / `unreachable!()` in production paths (propagate with `?`).
- `unsafe` blocks lacking a `// SAFETY:` invariant proof; raw pointer lifetime bugs.
- SQL interpolation, unvalidated `std::process::Command` input, path traversal without canonicalize + prefix check, unbounded untrusted deserialization, hardcoded secrets.
- Silenced `#[must_use]` results (`let _ = res;`), missing `.context()`/`.map_err()`, `Box<dyn Error>` in library crates instead of typed `thiserror` enums.

### HIGH (Ownership & Concurrency)
- Speculative `.clone()` to appease the borrow checker; taking `String`/`Vec<T>` when `&str`/`&[T]`/`Cow<'_, str>` suffices; missing `Vec::with_capacity(n)` in hot loops.
- Blocking ops (`std::thread::sleep`, `std::fs`) inside async runtimes (use async equivalents); unbounded channels without backpressure justification; ignoring `Mutex` poisoning; inconsistent lock ordering; wildcard `_ =>` hiding new business enum variants.

---

## 6. PHP & Laravel (`.php`)

Run first: `./vendor/bin/phpstan analyse --level max`, `./vendor/bin/psalm`, `./vendor/bin/pint --test`, `./vendor/bin/phpunit`, `composer audit`.

### CRITICAL (Security & Error Handling)
- Raw SQL interpolation or unparameterized `DB::raw()`/`whereRaw()`; mass assignment (`$guarded = []`, `Model::create($request->all())` instead of `$fillable` + `$request->validated()`).
- Unvalidated `shell_exec`/`exec`/`system`, path traversal in `Storage`/file APIs, `eval`/`unserialize` on untrusted input, `{!! $var !!}` in Blade without purification, weak password hashing (MD5/SHA1 instead of `password_hash`).
- Empty `catch (\Exception $e) {}`, controller actions missing `FormRequest` validation, unvalidated file uploads (MIME/size/extension).

### HIGH (Standards & Eloquent)
- Missing `declare(strict_types=1)`, untyped public parameters/returns, `mixed` where union types apply, missing `readonly`/`final` where appropriate.
- N+1 Eloquent queries missing `with()`/`load()`, missing `$fillable`/`$casts`, business logic dumped in controllers instead of Actions/Services, missing `Gate`/`Policy` or Livewire/Filament `authorize()`/`canAccess()` checks, committed `dd()`/`dump()`/`var_dump()`.

---

## 7. FastAPI (Python)

Run first: `pytest` (or `uv run pytest`), `ruff check .`, `mypy .`.

### CRITICAL
- Hardcoded secrets/tokens or SQL built with string interpolation.
- Sensitive fields (password hashes, internal tokens) leaked through Pydantic response models.
- Auth dependencies that can be bypassed or skip signature/expiry verification.

### HIGH & MEDIUM
- Blocking sync database or HTTP clients (`requests`, sync ORM) inside `async def` routes.
- Database sessions created inline in route handlers instead of FastAPI `Depends(...)` generators; test `dependency_overrides` targeting the wrong callable.
- `allow_origins=["*"]` combined with `allow_credentials=True` in CORS middleware.
- Write endpoints missing Pydantic validation; list endpoints missing pagination; external HTTP clients missing explicit timeouts; OpenAPI missing `response_model` or error responses.

---

## 8. Database & PostgreSQL

Diagnostics: `EXPLAIN ANALYZE`, `pg_stat_statements`, `pg_stat_user_tables`, `pg_stat_user_indexes`.

### CRITICAL (Performance & Security)
- Unindexed `WHERE`, `JOIN`, foreign-key, or RLS columns causing sequential scans on large tables; N+1 queries.
- Composite index column order wrong (must put equality columns before range columns).
- Multi-tenant tables missing Row Level Security (RLS), or RLS policies calling functions per row instead of `(SELECT auth.uid())`.
- `GRANT ALL` to application users, unrevoked `public` schema privileges, or unparameterized SQL.

### HIGH (Schema & Concurrency)
- Wrong types: `int` IDs instead of `bigint`, arbitrary `varchar(255)` instead of `text`, `timestamp` without timezone instead of `timestamptz`, floating point instead of `numeric` for money, random UUID PKs instead of `IDENTITY` or UUIDv7.
- Missing `PK`, `FK ... ON DELETE`, `NOT NULL`, or `CHECK` constraints; `SELECT *` in production code.
- `OFFSET` pagination on large tables (use cursor pagination `WHERE id > $last`); single-row inserts in loops (use multi-row `INSERT` or `COPY`); holding open transactions across external API calls; inconsistent lock ordering (use `ORDER BY id FOR UPDATE`, and `FOR UPDATE SKIP LOCKED` for queues).

---

## 9. Structural Cleanup & Dead-Code Hygiene

Apply during refactoring or post-feature cleanup—never bundle unrelated refactoring into active feature or emergency hotfix diffs.

### Detection Commands
```bash
npx knip                                         # Unused files, exports, dependencies
npx depcheck                                     # Unused npm packages
npx ts-prune                                     # Unused TypeScript exports
npx eslint . --report-unused-disable-directives  # Stale lint suppressions
```

### Simplification & Untangling Targets
- **Clarity over cleverness**: Preserve exact behavior; replace nested conditionals with early returns, simplify callback chains with `async/await`, avoid nested ternaries, remove stray `console.log` and commented-out code.
- **Eliminate hidden links**: Consolidate duplicated business logic, remove implicit mutable globals and undocumented call-order assumptions.
- **Eliminate needless links**: Remove pass-through wrappers, speculative single-use abstractions, caller-specific flags, single-case special-case `if` branches, and volatile imports inside stable modules.
- **Safe removal tiers**: Classify candidates as **SAFE** (unused internal exports/deps), **CAREFUL** (dynamic string imports/reflection), or **RISKY** (public API). Grep all references (including dynamic patterns) before deleting. Remove one category at a time (`deps -> exports -> files -> wrappers -> duplicates`) and verify build + tests after every batch.
