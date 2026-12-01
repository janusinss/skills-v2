# Silent Failure & Error Handling Audit

Zero tolerance for swallowed errors, misleading fallbacks, or unpropagated failures. Run this audit on diffs touching I/O, network calls, queues, parsers, auth, background jobs, or state mutations.

## Five Hunt Targets

### 1. Empty or Swallowing Catch Blocks
- `catch {}` or `catch (err) { /* ignore */ }` with no recovery or rethrow.
- Catch blocks converting unexpected exceptions into `null`, `false`, `""`, or `[]` without distinguishing expected "not found" cases from system failures.
- Broad exception traps (`except Exception: pass`, `catch (\Throwable $e) {}`) masking programming bugs (`TypeError`, `KeyError`, null dereference).

### 2. Inadequate Logging & Missing Telemetry
- Catch blocks that log a bare string (`logger.error("failed")`) without error message, stack/cause, operation name, or correlation/entity IDs.
- Wrong log severity (logging a hard failure as `debug`/`info` so alerts never fire).
- Log-and-forget: logging an error and continuing as if the write or side effect succeeded, leaving callers with a false `200 OK` or partial state.

### 3. Dangerous Fallbacks
- Silent default values that hide real upstream faults (for example, `.catch(() => [])`, `data ?? {}` masking a 500 or schema parse failure).
- Fallback paths that degrade security or data integrity (for example, defaulting an auth/permission lookup error to `allow`, or falling back to an empty config/secret).
- "Graceful" catch wrappers that let corrupt state propagate downstream where the eventual crash is far from the root cause.

### 4. Broken Error Propagation
- Stripping stack traces or root causes when wrapping errors (use `new Error("msg", { cause: err })` in JS/TS, `fmt.Errorf("...: %w", err)` in Go, `raise ... from err` in Python, `.context(...)` in Rust).
- Generic rethrows that lose typed error distinctions (turning a `400` validation error or `409` conflict into an opaque `500`, or vice versa).
- Unawaited async work (`fireAndForget()` without `.catch`, `forEach(async ...)`), unhandled promise rejections, or missing error boundaries around async UI subtrees.

### 5. Missing Boundary & Transaction Handling
- Network, HTTP, database, queue, or filesystem calls with no timeout, retry policy (for idempotent ops), or failure branch.
- Multi-step writes or external side effects lacking a database transaction, rollback, outbox, or compensating action on partial failure.
- Checked return values ignored (for example, non-zero subprocess exit codes, `fetch()` non-2xx `response.ok` not checked, partial write counts ignored).

## Reporting Format

For every finding, report:
```text
[CRITICAL|HIGH|MEDIUM] Short title
Location: path/to/file.ext:line
Issue: What failure path is swallowed, masked, or dropped.
Impact: Concrete user, data-integrity, or debugging consequence.
Fix: Exact propagation, logging, timeout, or rollback change required.
```
