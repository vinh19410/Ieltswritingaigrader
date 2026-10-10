---
phase: 4
title: "Lịch sử Full Test trên /submissions"
status: pending
priority: P2
effort: "4h"
dependencies: [2, 3]
---

# Phase 4: Lịch sử Full Test trên /submissions

## Goal

Người dùng thấy mỗi lần thi Full Test là 1 dòng (overall band, ngày, band từng task) và mở được trang session; bài Task 1/Task 2 lẻ thuộc Full Test có badge "Full Test". Gom issue #126.

## Evidence

- `apps/web/src/routes/_app/submissions.index.tsx`: 1 list `submissionsQueryOptions(page, 10)` + `SubmissionHistoryList`; empty state riêng.
- `apps/web/src/app/components/submission-history-list.tsx` (119 dòng): row có badge task/type; `renderItemLink` cho admin tái dùng.
- `apps/api/src/submissions/submission-query-helpers.ts` `listSubmissionsForUser`: aggregate `essays` + `$lookup grading_results`; dùng chung cho admin.
- `submissionListItemSchema` chưa có trường Full Test. `full_test_sessions` lưu submission id dạng chuỗi hex.
- Quyết định 2026-08-03: task lẻ GẮN NHÃN, không ẩn.

## Files to Create / Modify

- Modify: `packages/contracts/src/submission-history-contracts.ts` — `submissionListItemSchema` thêm `fullTestSessionId: z.string().optional()`.
- Modify: `apps/api/src/submissions/submission-query-helpers.ts` — `$lookup` `full_test_sessions` (pipeline: `userId` khớp + `$in` id chuỗi của essay vào `[task1SubmissionId, task2SubmissionId]`, `$limit 1`) → `fullTestSessionId`.
- Modify: `apps/api/src/submissions/submission-query-helpers.test.ts`
- Create: `apps/web/src/app/components/full-test-session-history-list.tsx` — list session, phân trang giống `SubmissionHistoryList`.
- Modify: `apps/web/src/app/components/submission-history-list.tsx` — badge "Full Test" khi có `fullTestSessionId`.
- Modify: `apps/web/src/routes/_app/submissions.index.tsx` — tabs "Tất cả bài" / "Full Test" (search param `tab`), mỗi tab có empty state.
<!-- Updated: Validation Session 1 - i18n cả trang /submissions -->
- Modify: `apps/web/src/i18n/locales/{vi,en}/submission.json` — toàn bộ chuỗi trang lịch sử (hiện hardcode tiếng Anh trong `submissions.index.tsx`: "My History", "No essays yet", "Browse Questions"…; và "words" trong `submission-history-list.tsx`) + nhãn tab, badge, empty state Full Test.

## Tasks & Steps

- [ ] Contracts: thêm `fullTestSessionId` optional (không phá admin list).
- [ ] API helper: thêm `$lookup` sau `$limit` (chỉ chạy cho ≤ 50 essay/trang); lookup pipeline lọc `userId` trước để dùng index `{userId, createdAt}`; `$project` `fullTestSessionId: { $toString: first._id }` khi có.
- [ ] Test helper: essay thuộc session → có `fullTestSessionId`; essay lẻ → không có; session của user khác không được gán.
- [ ] Web list session: row = ngày, overall band (`—` khi `null`), band T1/T2 (`no_response` → 0, `failed`/`unknown` → "—"); click → `/full-test/results?sessionId=`.
- [ ] Badge "Full Test" trên `SubmissionHistoryList` (cả admin dùng chung — badge vô hại ở admin).
- [ ] i18n cả trang: thay mọi chuỗi hardcode của `submissions.index.tsx` và `submission-history-list.tsx` bằng `t()` namespace `submission` (vi + en).
- [ ] Tab trên `/submissions`: mặc định "Tất cả bài" (hành vi cũ); tab "Full Test" dùng `fullTestSessionsQueryOptions`. Tab lưu trên URL search param để back/refresh giữ tab.

## Verification

- `pnpm --filter @writebuddy/api test`
- `pnpm --filter @writebuddy/web test`
- `pnpm run typecheck`
- Thủ công: tab Full Test hiện đúng số lần thi; click mở session; tab "Tất cả bài" có badge trên 2 bài của lần thi đó.

## Risks

- `$lookup` theo `$in` trên mảng chuỗi không dùng index trên submission id; giới hạn bằng filter `userId` + chỉ chạy trên trang hiện tại. Nếu user có rất nhiều session, cân nhắc ghi ngược `fullTestSessionId` vào essay — ngoài phạm vi.
