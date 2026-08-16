# Tester: iPad collocation right-frame layout

Date: 2026-08-16  
Worktree: `Ieltswritingaigrader-204-ipad-collocation-right-frame`  
Plan: `plans/260816-1558-show-ipad-collocation-right-frame/`  
Mode: Diff-aware + explicit web suite/typecheck. Không start Vite. Không đụng port 9000.

## Diff-aware mode: analyzed 4 changed files

| Changed | Why mapped |
|---------|------------|
| `apps/web/src/app/components/essay-submission/essay-submission-layout.ts` (new) | Strategy A/C → `apps/web/test/essay-submission-layout.test.ts` |
| `apps/web/src/app/components/EssaySubmission.tsx` | Strategy C + source-read trong cùng test (`isXl` / `1280`) |
| `apps/web/test/essay-submission-layout.test.ts` (new) | test file chính |
| `docs/design-guidelines.md` | Unmapped (docs) |

**Unmapped:** `docs/design-guidelines.md` — no tests.  
**[!] No component test for `EssaySubmission.tsx` wiring** — helper được gọi với `width: isLg ? 1024 : 1023`; runtime không truyền 1133/1180/1194. Cùng flag/size nên AC vẫn đúng; quên gọi helper thì matrix Mini/Air/Pro vẫn xanh.

Không auto-escalate workspace-wide: user yêu cầu `@writebuddy/web test` + typecheck. Config/infra không đổi.

## Test Results Overview

| Command | Tests | Pass | Fail | Skip | Duration |
|---------|-------|------|------|------|----------|
| `pnpm --filter @writebuddy/web exec node --import tsx --test test/essay-submission-layout.test.ts` | 12 | 12 | 0 | 0 | 111ms |
| `pnpm --filter @writebuddy/web test` | 157 | 157 | 0 | 0 | 2.6s |
| `pnpm --filter @writebuddy/web typecheck` | — | pass | 0 | — | tsc `--noEmit` exit 0 |

Ran 157/157 web tests (full web suite): 157 passed, 0 failed.  
Layout subset: 12/12.

Không flaky. Chạy 2 lần (isolated + suite) cùng 12 layout pass.

## Coverage Metrics

`--experimental-test-coverage` trên `essay-submission-layout.ts`:

| File | Line | Branch | Func | Uncovered |
|------|------|--------|------|-----------|
| `essay-submission-layout.ts` | 100% | 100% | 100% | none |
| `EssaySubmission.tsx` | n/a (không execute, chỉ `readFileSync`) | — | — | JSX/media-query wiring |

Không có project coverage gate (80%+) trên `@writebuddy/web`.

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| Width ≥1024 + official: `showGuide` + `showCollocations`, editor 56 (22+56+22=100) | PASS | Helper cases 1024/1133/1180/1194/1279/1280/1366 official + sum test |
| Cùng width + custom: guide + editor 78, no collocations | PASS | 1024 + 1366 custom; `collocationDefaultSize === 0` |
| Width <1024: editor only 100 | PASS | width 1023 official |
| `EssaySubmission.tsx` không `isXl` / `min-width: 1280px` | PASS | grep 0 match; test `does not leave isXl or a 1280 media query` |
| Full Test exam pane không sửa | PASS | `git status`/`git diff` không đụng `full-test-session.tsx`. Pane vẫn 45/55 prompt+textarea, không import `EssaySubmission` component, không panel collo |

Grep `EssaySubmission.tsx`: **0** `isXl`, **0** `1280`, **0** `min-width: 1280px`. `isXl` hook đã xóa; chỉ còn `isLg` `(min-width: 1024px)`.

Plan AC (sau review): Full Test **exam pane** không collo. Retry Task 2 `/submit?fullTestTask2Retry` **cố ý** dùng `EssaySubmission` + cùng rule submit — không flag ẩn. `full-test-results.tsx:81-88` không đổi.

## Failed Tests

None.

## Performance Metrics

- Layout unit: 111ms. Suite: 2.6s.
- Slowest pre-existing: `HighlightedRewrite` ~402ms. Layout tests <2ms. Không leak/resource issue.

## Build Status

- Typecheck `@writebuddy/web`: **success**, 0 warning trên stdout.
- Không chạy `vite build` (ngoài scope). Không start long-lived server.

## Critical Issues

None blocking.

## Residual gaps (không fail AC)

1. **Wiring collapse** — production luôn `1024 | 1023`. Matrix Mini/Air/Pro chỉ chứng minh helper, không chứng minh media query. Cùng threshold nên risk thấp.
2. **`isCustomQuestion` derivation** không test: `!selectedQuestion \|\| id === 'custom'`. `fallback-*` = official → 3 cột + generic collo. Plan out of scope.
3. **Không e2e / Safari Mini** — không start Vite. FAB 225px overlap không verify.
4. **1023 + custom** không có row riêng (cùng editor-only vì width).

## Recommendations

1. Optional: source-read assert `EssaySubmission` gọi helper với `isLg ? 1024 : 1023` (chống regress wiring).
2. iPad Mini Safari landscape QA tay + FAB overlap (phase-02), ngoài unit.
3. Không cần full workspace suite trừ khi merge chung API/contracts.

## Next Steps

1. Merge-ready về test/typecheck web.
2. Giữ QA tay Mini nếu muốn lock ratio 22/56/22 trên Safari thật.
3. Không block vì Full Test retry hiện collo — khớp plan AC hiện tại.

## Unresolved questions

- QA Mini Safari / FAB overlap đã làm chưa? Tester không chạy visual.
- Prod cold-cache collo trên cohort iPad mới (prewarm local-only) — ngoài layout AC.

Status: DONE  
Summary: 12/12 layout + 157/157 web pass, typecheck sạch. AC 3-cột lg / custom 2-cột / <1024 editor-only / xóa isXl / Full Test exam pane untouched đều verify.  
Concerns/Blockers: none blocking. Residual: EssaySubmission wiring không execute; e2e/Safari không chạy.
