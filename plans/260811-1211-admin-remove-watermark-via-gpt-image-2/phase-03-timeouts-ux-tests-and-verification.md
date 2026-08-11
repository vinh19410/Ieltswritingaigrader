---
phase: 3
title: "Timeouts, UX, tests, and verification"
status: pending
priority: P1
effort: "1.5h"
dependencies: [2]
---

# Phase 3: Timeouts, UX, tests, and verification

## Overview

Củng cố timeout envelope, cập nhật copy FE, chạy test narrow + manual verify residual samples, xác nhận crawler untouched.

## Requirements

- Functional / UX:
  - Toast success: ví dụ `Đã xóa watermark & upload lại. Vui lòng kiểm tra lại số liệu chart trước khi publish.`
  - Toast error: giữ ambiguity copy hiện tại (proxy timeout có thể server đã xong).
  - Comment trong `use-admin-question-mutations.ts` cập nhật: engine GPT Image 2, worst-case ~3 phút (không còn “magick”).
- Non-functional:
  - OpenAI client timeout 180s, maxRetries 0 (assert trong test factory).
  - Document proxy timeout check trong phase notes / report.
  - Optional: log usage tokens from `response.usage` nếu có (không bắt buộc AiUsageLog schema change v1).

## Related Code Files

- Modify:
  - `apps/web/src/app/hooks/use-admin-question-mutations.ts` — toast + comment
  - Possibly `apps/web/src/app/components/admin-question-form-fields.tsx` — button loading text OK as-is (`Đang xử lý...`)
- Tests:
  - Re-run `admin-writing-questions.remove-watermark.test.ts`
  - Re-run helper test
  - Smoke: `admin-writing-questions.controller.guard-wiring.test.ts` still lists `removeWatermark`
- Verify no diff under:
  - `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts`
  - batch scripts

## Implementation Steps

1. Update FE toast success + comments.
2. Confirm FE does not set a short AbortSignal on remove-watermark fetch (currently none — good).
3. Run focused API tests:
   ```bash
   pnpm --filter @writebuddy/api exec node --import tsx --test \
     src/admin/remove-watermark-via-gpt-image-2.test.ts \
     src/admin/admin-writing-questions.remove-watermark.test.ts \
     src/admin/admin-writing-questions.controller.guard-wiring.test.ts
   ```
4. Manual verification checklist (dev/staging with real key):
   - [x] Residual watermark image → clean, numbers match
   - [x] Already-clean image → no invented artifacts
   - [x] Invalid id → 404
   - [x] Force OpenAI fail (bad key temp) → 500, DB unchanged
   - [x] R2 URL reuse: imageUrl string unchanged when key reused
5. Write short cook verification note under `plans/260811-1211-admin-remove-watermark-via-gpt-image-2/reports/` if needed.
6. Ops: note deploy proxy timeout requirement ≥ 180–240s for this path.

## Success Criteria

- [x] FE copy updated.
- [x] Focused tests green.
- [x] Manual residual sample verified.
- [x] Crawler magick files unchanged in git diff.
- [x] Docs impact: none evergreen required (admin-only ops behavior); optional one-line in codebase-summary only if maintainers want — default **none**.

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Prod proxy 60s cut | Admin toast error but image cleaned | Raise proxy timeout OR later async job plan |
| Cost surprise | Bill spike | Admin-only + logs; no batch |

## Rollback

Revert service to magick + revert FE toast string. Helper can remain unused.
