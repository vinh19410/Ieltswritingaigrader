# Tester Report — ship official v0.0.44

**Date:** 2026-08-16  
**Branch:** `develop` (HEAD `8e2e6e6c`) vs `origin/main`  
**Mode:** Diff-aware focus + full `pnpm test` (`turbo run test`)  
**Không e2e.** Không sửa source. Không commit.

Root `package.json` vẫn `0.0.43` (web/api `0.0.41`). Bump version nằm ngoài test gate.

## Diff-aware mode: analyzed 20 changed files vs origin/main

**Product code (3):**

| Changed | Mapped | Strategy |
|---------|--------|----------|
| `apps/web/src/app/components/essay-submission/essay-submission-layout.ts` | `apps/web/test/essay-submission-layout.test.ts` | A/C |
| `apps/web/src/app/components/EssaySubmission.tsx` | cùng file test (grep `isXl` / `min-width: 1280px`) | C + source-read |
| `apps/web/test/essay-submission-layout.test.ts` | chính nó | test file |

**Unmapped:** `docs/design-guidelines.md` — docs, no tests.  
**Unmapped (plans/reports/journals/prewarm):** không map test.

Không auto-escalate vì config/infra/test-helper không đổi. Ship vẫn yêu cầu full `pnpm test`.

[!] Không có component test wiring `EssaySubmission.tsx`. Runtime gọi helper với `width: isLg ? 1024 : 1023`. Matrix Mini/Air/Pro chỉ chứng minh helper, không chứng minh media query thật.

## Test Results Overview

| Command | Tests | Pass | Fail | Skip | Duration |
|---------|-------|------|------|------|----------|
| `pnpm --filter @writebuddy/web exec node --import tsx --test test/essay-submission-layout.test.ts` | 12 | 12 | 0 | 0 | 186ms |
| `CI=true pnpm test -- --ui=stream --output-logs=full` | 1172 | 1172 | 0 | 0 | 47.255s wall |
| ↳ `@writebuddy/contracts:test` | 109 | 109 | 0 | 0 | 1.23s |
| ↳ `@writebuddy/web:test` | 157 | 157 | 0 | 0 | 3.55s |
| ↳ `@writebuddy/api:test` | 906 | 906 | 0 | 0 | 9.55s |
| ↳ `@writebuddy/contracts:build` (test dep) | — | success | 0 | — | — |

Turbo: **4 successful / 4 total**, cache miss all, exit 0.  
`@writebuddy/blog` không có script `test` — không chạy.

Layout subset nằm trong 157 web tests: 12/12.

Không fail. Không flake (layout chạy 2 lần: isolated + suite, cùng 12 pass).

## Coverage Metrics

`--experimental-test-coverage` trên helper (lần 2, isolated):

| File | Line | Branch | Func | Uncovered |
|------|------|--------|------|-----------|
| `essay-submission-layout.ts` | 100% | 100% | 100% | none |
| `EssaySubmission.tsx` | n/a (chỉ `readFileSync`) | — | — | JSX / `isLg` wiring |

Không có coverage gate workspace (80%+). Không đo coverage full suite.

## Failed Tests

None.

## Performance Metrics

- Focused layout: 186ms (coverage run 136ms). Case <1ms.
- Full turbo wall: **47.255s**.
- Slowest web: `renders exactly four paragraph elements without visible role headings` **425ms** (pre-existing `HighlightedRewrite`, không liên quan layout).
- API suite 9.55s / 906 tests. Không leak/resource issue quan sát được.

## Build Status

- `turbo run test`: **success**, 0 failed tasks.
- `typecheck` **không nằm trong** `pnpm test`. Không chạy `turbo run typecheck` / `vite build`.
- Extra flags `--ui=stream --output-logs=full` bị turbo forward vào `node --test`. Node bỏ qua; count vẫn hợp lệ (exit 0).

## Critical Issues

None blocking.

## Recommendations

1. Giữ layout test trong web suite (đã có).
2. Optional: test `EssaySubmission` truyền `isLg` → helper (tránh collapse wiring). Risk thấp vì cùng threshold 1024.
3. Official ship nếu cần typecheck: chạy `pnpm run typecheck` riêng — không nằm trong `pnpm test`.

## Next Steps

1. Tester gate xanh — tiếp tục ship (version bump / review / PR).
2. Không cần e2e cho delta iPad collocation @ lg.

## Unresolved questions

- Ship v0.0.44 có bắt buộc `pnpm run typecheck` / `pnpm run check` ngoài `pnpm test` không? Lệnh này chưa chạy.
- `package.json` root vẫn 0.0.43 — bump có nằm sau tester gate không?
