# Stack Build, Type & Linker Troubleshooting

Use these surgical recipes during Phase 1-4 of systematic debugging when compilation, bundling, migrations, linking, or runtime setup fails.

## Universal Build-Fix Rules
- **Minimal diffs only**: Fix the blocking error without refactoring unrelated files, renaming symbols, or redesigning architecture.
- **Verify after every fix**: Re-run the build command after each single change—never stack speculative edits.
- **Never paper over**: Do not silence type errors or warnings with `@ts-ignore`, `any`, `//nolint`, `#[allow(...)]`, `#pragma`, `unsafe`, or `.unwrap()` without explicit approval.
- **3-attempt stop rule**: Stop and escalate if the same error persists after 3 attempts, a fix introduces more errors than it solves, or the error requires an architectural change.

---

## 1. TypeScript & Generic JS Builds

### Diagnostics
```bash
npx tsc --noEmit --pretty --incremental false
npm run build
npx eslint . --ext .ts,.tsx,.js,.jsx
```

### Common Fixes
| Error | Minimal Fix |
| :--- | :--- |
| `implicitly has 'any' type` | Add explicit parameter or variable type annotation |
| `Object is possibly 'undefined'` | Add null guard or optional chaining `?.` |
| `Property does not exist on type` | Add field to interface/type or narrow union first |
| `Cannot find module` | Verify `tsconfig.json` `paths`, relative extension, or install missing package |
| `Type 'X' is not assignable to 'Y'` | Convert/parse value or align the declared type |
| `Generic constraint not satisfied` | Add `extends { ... }` bound to type parameter |
| `'await' only allowed in async` | Mark enclosing function `async` |

### Cache Recovery
```bash
rm -rf .next node_modules/.cache && npm run build
```

---

## 2. React (Vite, Next.js, Webpack, CRA, Parcel, Bun)

### Diagnostics
```bash
npm run build --if-present
npm run typecheck --if-present
test -f tsconfig.json && npx --no-install tsc --noEmit -p tsconfig.json
npm ls react        # Must show a single React instance
npm ls @types/react # Major must match installed react
```

### JSX, Bundler & Next.js App Router Fixes
| Error | Cause | Minimal Fix |
| :--- | :--- | :--- |
| `'React' is not defined` | Legacy JSX transform | Set `"jsx": "react-jsx"` in `tsconfig.json` (or import React) |
| `Cannot find module 'react'` types | Missing type definitions | `npm i -D @types/react @types/react-dom` (match React major) |
| `Unexpected token '<'` | Missing JSX loader/plugin | Add `@vitejs/plugin-react` or `babel-loader` + `@babel/preset-react` |
| `needs useState` in Next.js | Hook in Server Component | Add `"use client"` at line 1 or move interactive leaf to a Client Component |
| `Can't resolve 'fs'` in client bundle | Server-only import leaked | Remove server import from client graph or move to Server Component / API route |
| `Functions cannot be passed to Client Components` | Plain callback crossing RSC boundary | Convert to Server Action (`"use server"`) or move handler client-side |
| `Invalid hook call` | Duplicate React in `node_modules` | `npm dedupe` or pin via `overrides`/`resolutions` |
| `Element type is invalid ... got undefined` | Default vs named import mismatch | Match component's actual export style |
| Tailwind styles missing | Content glob / PostCSS order | Fix `content` globs; keep `tailwindcss` before `autoprefixer` in PostCSS |

### Hydration Mismatches
Server HTML diverged from initial client render. Move non-deterministic values (`Date.now()`, `Math.random()`, `toLocaleString()`), browser globals (`window`, `localStorage`), and user-agent branches into `useEffect`; fix invalid HTML nesting (`<p>` containing `<div>`, nested `<a>`); configure SSR style extraction for CSS-in-JS.

---

## 3. Go Builds

### Diagnostics
```bash
go build ./...
go vet ./...
go mod verify
go mod tidy -v
```

### Common Fixes
| Error | Minimal Fix |
| :--- | :--- |
| `undefined: X` | Add missing import, fix typo, or export symbol (uppercase) |
| `cannot use X as type Y` | Convert type or align pointer/value receiver |
| `X does not implement Y` | Implement missing interface method with matching receiver |
| `import cycle not allowed` | Extract shared interfaces/types into a neutral package |
| `cannot find package` | Run `go get pkg@version` and `go mod tidy` |
| `cannot assign to struct field in map` | Use `map[K]*Struct` or copy -> mutate -> reassign |
| Module checksum / version conflict | Inspect `go mod why -m <pkg>` and `replace` lines in `go.mod`; recover with `go clean -modcache && go mod download` |

---

## 4. Rust & Cargo Builds

### Diagnostics
```bash
cargo check 2>&1
cargo clippy -- -D warnings 2>&1
cargo fmt --check 2>&1
cargo tree --duplicates 2>&1
```

### Common Fixes
| Error | Minimal Fix |
| :--- | :--- |
| `cannot borrow as mutable` (E0502) | End immutable borrow before mutating (for example, `.cloned()` before `map.insert`) |
| `does not live long enough` | Return owned type (`String`/`Vec`) or extend lifetime scope |
| `cannot move out of` | Use `.clone()`, `.to_owned()`, or `vec.swap_remove(i)` |
| `async fn is not Send` | Drop non-`Send` guards/values before `.await` |
| `trait X is not implemented` / `no method named` | Add `#[derive(Trait)]`, `use Trait;`, or generic trait bound |
| `multiple applicable items` | Disambiguate with `<Type as Trait>::method()` |
| Edition / MSRV mismatch | Check `rustc --version` vs `edition` and `rust-version` in `Cargo.toml` |
| Workspace / feature / lockfile issues | Run `cargo check --workspace`, `cargo tree -f "{p} {f}"`, or `cargo update -p <crate>` |

---

## 5. Django & Python Builds / Migrations

### Diagnostics
```bash
which python && python --version && python -m django --version
pip check
python manage.py check --deploy 2>&1 || python manage.py check 2>&1
python manage.py showmigrations 2>&1
python manage.py migrate --check 2>&1
python manage.py collectstatic --dry-run --noinput 2>&1
```

### Common Fixes
| Area | Error / Symptom | Minimal Fix |
| :--- | :--- | :--- |
| **Deps** | `ModuleNotFoundError` / `DistributionNotFound` | Verify active venv; install into venv and pin compatible version |
| **Migrations** | `Multiple leaf nodes in migration graph` | `python manage.py makemigrations --merge --no-input` |
| **Migrations** | `Table already exists` / `InconsistentMigrationHistory` | Inspect DB state; use `migrate --fake-initial` or targeted `--fake` (never delete applied migration files; stop if destructive) |
| **Config** | `DJANGO_SETTINGS_MODULE not set` / `ImproperlyConfigured` | Export settings module, check `python manage.py diffsettings`, add app to `INSTALLED_APPS` |
| **Circular import** | `ImportError` / `Apps aren't loaded yet` | Move model import inside function or use `django.apps.apps.get_model('app', 'Model')` |
| **Static (4.2+)** | `STATICFILES_DIRS` overlap or `'str' has no attribute 'path'` | Keep `STATIC_ROOT` out of `STATICFILES_DIRS`; update `STORAGES` dict; run `collectstatic --clear --noinput` |

---

## 6. C++ & CMake Builds

### Diagnostics
```bash
cmake -B build -S . -DCMAKE_VERBOSE_MAKEFILE=ON
cmake --build build --verbose 2>&1 | head -100
ctest --test-dir build --output-on-failure
```

### Common Fixes
| Error | Minimal Fix |
| :--- | :--- |
| `undefined reference to X` | Add missing `.cpp` to target sources or link library in `CMakeLists.txt` |
| `multiple definition of` | Mark header function `inline`, move definition to `.cpp`, or add `#pragma once`/include guards |
| `use of undeclared identifier` / `incomplete type` | Add full `#include` where forward declaration is insufficient |
| `no matching function` / `template argument deduction failed` | Fix argument types, explicit template args, or overload signature |
| Stale CMake cache | `cmake --build build --clean-first` or reconfigure clean build directory |

---

## 7. PyTorch & CUDA Runtime Failures

### Diagnostics
```bash
python -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU')"
nvidia-smi 2>/dev/null || echo "nvidia-smi not available"
```

### Common Fixes
| Error | Minimal Fix |
| :--- | :--- |
| `mat1 and mat2 shapes cannot be multiplied` | Print `tensor.shape` before layer; align `nn.Linear(in_features, ...)` |
| `Expected all tensors to be on the same device` | Move model and all input/target tensors consistently via `.to(device)` |
| `CUDA out of memory` | Test `batch_size=2`, wrap eval in `with torch.no_grad():`, enable gradient checkpointing / `torch.cuda.amp.autocast()`, clear refs (`del t; torch.cuda.empty_cache()`) |
| `does not require grad` / `reused freed autograd graph` | Remove premature `.detach()`/`.item()` before loss, or avoid reusing graph without `retain_graph=True` |
| `modified by an inplace operation` | Replace `x += 1` or `inplace=True` activations with out-of-place ops |
| `stack expects each tensor to be equal size` | Pad/truncate in `Dataset.__getitem__` or provide custom `collate_fn` |
| `IndexError: index out of range in self` | Align `nn.Embedding` vocab size with max token ID |
| `CUDNN_STATUS_INTERNAL_ERROR` | Isolate with `torch.backends.cudnn.enabled = False`; verify CUDA/cuDNN driver compatibility |
