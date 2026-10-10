---
phase: 3
title: "Deep-link results + email CTA gộp"
status: pending
priority: P1
effort: "5h"
dependencies: [2]
---

# Phase 3: Deep-link results + email CTA gộp

## Goal

`/full-test/results?sessionId=X` render đủ cặp kết quả từ server ở tab mới; email Full Test mở đúng trang đó. Gom issue #123, #124.

## Evidence

- `apps/web/src/routes/_fullscreen/full-test.results.tsx`: chỉ đọc Zustand (`task1Result`/`task2Result`); không có state → redirect `/questions?tab=full-test`; chưa đăng nhập → `/sign-in?returnUrl=/full-test/results` (mất query).
- `apps/web/src/app/components/full-test-results.tsx` (207 dòng): đọc thẳng `useAppFlowStore` (question, result, essay content, `task2Error`, retry Task 2).
- `apps/web/src/app/components/submission-detail-view.tsx`: đã map `SubmissionDetail` → `GradingResults` (`gradingResult as GradingResult`, question từ `essay`, `essayContent = essay.content`) → mẫu để map slot `graded`.
- `apps/web/src/app/auth-return-url.ts`: `/full-test` đã nằm trong `SAFE_RETURN_PREFIXES`.
- `apps/web/src/app/server-state-query-options.ts` + `api-client.ts`: pattern `queryOptions` + `fetchX` với `authFetch` + `ApiHttpError`.
- `apps/api/src/grading/grading-email.service.ts:95`: `resultUrl = ${origin}/submissions/${deepLinkSubmissionId}`; `grading.controller.ts` `autoSendFullTestReport` truyền `submissionIdOf(task1) ?? submissionIdOf(task2)`, `sendKey: sessionId`.

## Files to Create / Modify

- Modify: `apps/web/src/app/api-client.ts` — `fetchFullTestSession(id)`, `fetchFullTestSessions(page, limit)` (dùng ở phase 4), `attachFullTestTask2(sessionId, submissionId)`.
- Modify: `apps/web/src/app/use-grading-submission.ts` — gắn bài chấm lại Task 2 vào session.
- Modify: `apps/web/src/app/server-state-query-options.ts` — `fullTestSessionQueryOptions(id)`, `fullTestSessionsQueryOptions(page, limit)`.
- Modify: `apps/web/src/app/components/full-test-results.tsx` — nhận props view-model thay vì đọc store.
- Create: `apps/web/src/app/components/full-test-session-results-view-model.ts` — map store state và `FullTestSessionDetail` về cùng view-model; có test.
- Create: `apps/web/src/app/components/full-test-session-results-view-model.test.ts`
- Modify: `apps/web/src/routes/_fullscreen/full-test.results.tsx` — `validateSearch` `sessionId?: string`; chọn nguồn.
- Modify: `apps/api/src/grading/grading-email.service.ts` — `deepLinkSubmissionId` → `resultPath` (đường dẫn tương đối bắt đầu bằng `/`).
- Modify: `apps/api/src/grading/grading.controller.ts` — single: `/submissions/{id}`; Full Test: `/full-test/results?sessionId={sessionId}` (encodeURIComponent).
- Modify: `apps/api/src/grading/grading-email.service.test.ts`, `apps/api/src/grading/grading.controller.test.ts`.

## Tasks & Steps

- [ ] View-model `FullTestResultsViewModel`: `{ task1, task2, overallBand, task2Error, canRetryTask2, source: 'live' | 'saved' }`, mỗi task = `{ kind: 'graded', result, essayContent, question } | { kind: 'no_response', question } | { kind: 'missing' }`.
  - `fromFlowStore(state)` — giữ nguyên hành vi hiện tại (overall dùng `getFullTestTaskBand` + `fullTestOverallBand`).
  - `fromSessionDetail(detail)` — slot `graded` map như `submission-detail-view.tsx`; `no_response` → panel no-response (question `null`); `failed`/`unknown` → `missing`; `overallBand` lấy từ API; `canRetryTask2 = false`.
- [ ] `FullTestResults` nhận `viewModel` + handlers qua props; route truyền vào. Ẩn nút "Retry Task 2" khi `source === 'saved'`. Slot `missing` hiển thị dòng trạng thái ngắn (i18n vi/en) thay vì trống.
- [ ] Route:
  - Có `sessionId` → `useQuery(fullTestSessionQueryOptions(sessionId))`; loading → skeleton có sẵn hoặc `null`; 404/lỗi → nếu Zustand có `fullTestSessionId === sessionId` thì dùng store, không thì hiện thông báo + nút về `/submissions` (không crash khi API cũ chưa có endpoint).
  - Không `sessionId` → hành vi cũ (store, redirect khi rỗng).
  - Chưa đăng nhập → `returnUrl` giữ nguyên `?sessionId=`.
- [ ] Sau khi nộp Full Test: khi store có `fullTestSessionId`, `navigate` replace URL thành `?sessionId=` để reload/chia sẻ link vẫn mở được (store vẫn là nguồn render cho lần vừa nộp).
<!-- Updated: Validation Session 1 - gắn bài chấm lại Task 2 vào session -->
- [ ] Retry Task 2 (`apps/web/src/app/use-grading-submission.ts` nhánh `fullTestTask2Retry` trong `onSuccess`): sau `setFullTestResult("task2", …)`, nếu store có `fullTestSessionId` và `result.data.submissionId` → gọi `attachFullTestTask2(sessionId, submissionId)` (api-client mới), rồi `invalidateQueries(["full-test-session", sessionId])` và `["full-test-sessions"]`. Lỗi attach chỉ log + không chặn navigate (kết quả vẫn hiện từ store). Navigate tới `/full-test/results?sessionId=`.
- [ ] Email: đổi field sang `resultPath`; single giữ URL cũ; Full Test dùng session path; idempotency `sendKey: sessionId` không đổi. Bỏ điều kiện `if (!deepLinkSubmissionId) return` cho Full Test (session luôn tồn tại khi gọi).
- [ ] Tests: view-model (cả 2 nguồn, no_response, missing, overall null); email service dựng đúng URL cho 2 mode; controller truyền đúng `resultPath`.

## Verification

- `pnpm --filter @writebuddy/web test`
- `pnpm --filter @writebuddy/api test:grading`
- `pnpm run typecheck`
- Thủ công (dev, `localhost:9000`): nộp Full Test → URL có `sessionId` → mở link ở tab ẩn danh sau khi đăng nhập → đủ cặp + overall band; id của tài khoản khác → thông báo not found.

## Risks

- `full-test-results.tsx` đã 207 dòng; tách view-model ra file riêng giữ component dưới ~200 dòng.
- Store persisted (browser) có thể chứa session cũ khác `sessionId` trên URL → chỉ dùng store khi id khớp.
