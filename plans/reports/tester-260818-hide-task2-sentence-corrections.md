# Tester report — hide Task 2 sentence corrections section

Scope: `develop` @ c1445d8 vs `origin/main`.
Functional delta: `apps/web/src/app/components/GradingResults.tsx` — `GradingSentenceCorrectionsSection` giờ được gate bởi `{question?.task !== "task2" && (...)}` (fail-open). Còn lại: docs + journal markdown.

## Diff-aware mapping

```
Changed: apps/web/src/app/components/GradingResults.tsx (M)
         docs/system-architecture.md (M, docs-only)
         plans/journals/2026-08-18-hide-task-2-sentencecorrections-section-in-result-ui.md (A, docs-only)
Mapped:  apps/web/test/grading-results-paragraph-feedback.test.tsx (Strategy C — đọc source GradingResults.tsx)
         apps/web/test/grading-logic-analysis-section.test.tsx   (Strategy C — đọc source GradingResults.tsx)
Unmapped: docs/journal files — non-code, không cần test
```

## Commands + results

| # | Command | Result |
|---|---------|--------|
| 1 | `pnpm --filter @writebuddy/web exec node --import tsx --test test/grading-results-paragraph-feedback.test.tsx test/grading-logic-analysis-section.test.tsx` | 15 pass / 0 fail (306ms) |
| 2 | `pnpm run typecheck` (root, turbo) | 5/5 tasks successful, 0 errors (web cache-miss fresh run) |
| 3 | `pnpm --filter @writebuddy/web test` | 202 pass / 0 fail, 0 skipped (2.9s) |
| 4 | `pnpm --filter @writebuddy/contracts test` | 120 pass / 0 fail, 0 skipped (1.2s) |
| 5 | `pnpm --filter @writebuddy/api exec node --import tsx --test ...` (toàn bộ globs của script `test`, đã bỏ `src/writing-question-importer/*.test.ts` theo ràng buộc) | 1037 pass / 0 fail, 0 skipped (13.1s) |

Tổng: 1359 unit test pass duy nhất (15 focused là subset của 202 web), 0 fail, 0 skipped. Typecheck sạch.

Không chạy (theo ràng buộc): e2e (`test:e2e*`), profile setup, importer tests, prewarm. Không lệnh nào bị environment-blocked.

## Verification của chính thay đổi

- Fail-open đúng ngữ nghĩa: `question?.task !== "task2"` → `undefined !== "task2"` = true → section vẫn render khi thiếu question context (giữ hành vi cũ cho dữ liệu không rõ task).
- `question?.task === "task2"` → section bị ẩn. Khớp spec.
- Test hiện có `grading-results-paragraph-feedback.test.tsx:57` (assert regex `question\?\.task !== "task2"` trên source) vẫn pass vì biểu thức gate xuất hiện cho cả hai section.

## Coverage gap

`[!]` Không có assertion riêng cho gate mới của `GradingSentenceCorrectionsSection`. Regex test hiện tại match chung biểu thức `question?.task !== "task2"` nên không phân biệt được section nào bị gate — nếu ai đó vô tình gỡ gate sentence-corrections mà giữ gate paragraph-feedback, test vẫn xanh.

Đề xuất (không thực hiện — tester read-only): thêm source-guard assertion vào `grading-results-paragraph-feedback.test.tsx` hoặc file test mới, theo pattern dòng 51-58 hiện có, ví dụ assert sự liền kề của `{question?.task !== "task2" && (` và `<GradingSentenceCorrectionsSection sentenceCorrections={result.sentenceCorrections}`.

## Unresolved questions

Không.
