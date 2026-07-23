# Ship Test Report — develop → main (official release)

**Date:** 2026-07-23  
**Scope:** Full required suite (`pnpm test` → `test:deploy-workflow` → `check`)  
**Verdict:** **GREEN**

## Exit codes

| # | Command | Exit | Result |
|---|---------|------|--------|
| 1 | `pnpm test` | **0** | PASS |
| 2 | `pnpm run test:deploy-workflow` | **0** | PASS |
| 3 | `pnpm run check` | **0** | PASS |

Equivalent: `pnpm run test:ci` would also be GREEN (same three steps).

## Test Results Overview

| Package | Tests | Suites | Pass | Fail | Skipped | Duration |
|---------|-------|--------|------|------|---------|----------|
| `@writebuddy/contracts` | 35 | 7 | 35 | 0 | 0 | ~0.9s |
| `@writebuddy/web` | 111 | 34 | 111 | 0 | 0 | ~4.3s |
| `@writebuddy/api` | 244 | 51 | 244 | 0 | 0 | ~4.1s |
| **Total unit** | **390** | **92** | **390** | **0** | **0** | turbo ~8.2s |

Turbo tasks (test): **4/4 successful** (contracts build cached + 3 package test runs).  
Blog: no unit test task in scope (typecheck/build only under `check`).

### Deploy workflow

- `node scripts/validate-api-deploy-workflow.mjs`
- Output: `Deploy workflow safety contract passed`

### Build + typecheck (`pnpm run check`)

- Turbo: **8/8 successful** (build + typecheck across packages)
- Time: ~8.2s (6 cache hits, 2 executed: api build + api typecheck observed in live portion)
- Blog typecheck: **0 errors**, 14 hints (deprecated `z` from `astro:content`, `is:inline` script hints) — non-blocking
- Web build: Vite success (~13s when not cached)
- API: `nest build` + `tsc --noEmit` OK

## Failed Tests

None.

## Coverage Metrics

Not requested / not generated this run. Unit suite only (no coverage flags).

## Performance Metrics

| Step | Wall time (approx) |
|------|--------------------|
| `pnpm test` | ~8.2s turbo |
| `test:deploy-workflow` | <1s |
| `pnpm run check` | ~8.2s turbo |
| **Total ship gate** | **~17–20s** |

No slow-test outliers flagged beyond normal PDF/web suite (~4s package wall).

## Build Status

**Success.** Warnings only (blog Astro deprecation/hints). No build failures, no type errors.

## Critical Issues

None blocking ship.

## Recommendations

1. Optional: regenerate coverage (`test:coverage` if available) for release notes — not required by this gate.
2. Blog `z` deprecation hints from `astro:content` — track separately; non-blocking for this ship.
3. E2E (`pnpm test:e2e`) not in this required ship gate — confirm product owner if e2e is needed post-merge.

## Next Steps

1. Proceed ship develop → main (unit + deploy-workflow + check all GREEN).
2. Tag/release per ship process after merge.
3. Monitor deploy workflow on GitHub after push.

## Unresolved questions

None for this gate.

---

**Status:** DONE  
**Summary:** Full ship suite GREEN — 390/390 unit tests pass, deploy-workflow contract pass, build+typecheck 8/8 pass.  
**Concerns/Blockers:** none
