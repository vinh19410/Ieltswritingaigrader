---
phase: 1
title: "Unify grading loading to single label"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Unify grading loading to single label

## Overview

Thống nhất Full Test loading với overlay essay: một spinner + một câu từ `gradingInProgressHint`. Cập nhật test; dọn i18n keys không còn dùng.

## Requirements

- Functional: Full Test submit loading chỉ hiện `Bài viết đang được gửi đến giáo viên. Vui lòng không tắt màn hình hoặc đóng trang.` (locale VI)
- Functional: locale EN hiện `Your essay is being sent to your teacher. Please keep this screen open.`
- Non-functional: reuse component hiện có; không thêm abstraction mới
- Non-goal: không đổi text nút submit khi đang grading

## Architecture

```text
Essay / Custom / Questions
  └─ GradingInProgressOverlay → t("gradingInProgressHint")  [already OK]

Full Test (isSubmitting)
  └─ BEFORE: custom dual <p> gradingFullTest + gradingFullTestHint
  └─ AFTER:  <GradingInProgressOverlay /> (same copy source)
```

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-session.tsx`
- Modify: `apps/web/src/i18n/locales/vi/common.json` (remove unused `fullTest.session.grading*` nếu orphan)
- Modify: `apps/web/src/i18n/locales/en/common.json` (same)
- Modify: `apps/web/test/grading-teacher-framing-copy.test.ts`
- Optional verify only: `apps/web/src/app/components/grading-in-progress-overlay.tsx` (no change expected)
- Optional verify only: `apps/web/src/i18n/locales/{vi,en}/submission.json` (`gradingInProgressHint` already correct)

## Implementation Steps

1. Trong `full-test-session.tsx`: import `GradingInProgressOverlay`; thay block dual-line loading bằng `<GradingInProgressOverlay />` (parent đã `relative`).
2. Grep `gradingTask1|gradingTask2|gradingFullTest|gradingFullTestHint` — nếu chỉ còn i18n + test, xóa keys khỏi `common.json` VI/EN.
3. Cập nhật `grading-teacher-framing-copy.test.ts`:
   - Giữ assert `gradingInProgressHint` VI/EN đúng canonical string
   - Bỏ / thay loop assert `fullTest.session.gradingTask*` nếu keys đã xóa
   - Thêm assert (file-level hoặc overlay) rằng Full Test không còn dual hint "1-2 phút" trong UI path nếu hữu ích
4. Chạy test hẹp: `pnpm --filter @writebuddy/web exec node --test test/grading-teacher-framing-copy.test.ts` (hoặc script test tương đương trong package).

## Success Criteria

- [ ] `full-test-session.tsx` không còn `gradingFullTest` / `gradingFullTestHint` trong JSX
- [ ] Overlay Full Test dùng chung `GradingInProgressOverlay`
- [ ] VI overlay text === `Bài viết đang được gửi đến giáo viên. Vui lòng không tắt màn hình hoặc đóng trang.`
- [ ] Teacher-framing copy tests pass; không regress essay overlay

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| Full Test mất context "cả 2 task / 1-2 phút" | User explicitly muốn single label; chấp nhận |
| Import overlay kéo wrong i18n ns | Overlay tự `useTranslation("submission")` — OK từ Full Test |
| Dead keys còn sót trong test | Grep trước khi merge |

## Todo

- [ ] Replace Full Test dual-line overlay with `GradingInProgressOverlay`
- [ ] Clean unused `fullTest.session.grading*` i18n keys
- [ ] Update `grading-teacher-framing-copy.test.ts`
- [ ] Run focused copy/overlay tests
