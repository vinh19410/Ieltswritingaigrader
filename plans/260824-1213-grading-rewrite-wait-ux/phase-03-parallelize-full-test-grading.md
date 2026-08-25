---
title: "Phase 3: Parallelize full test grading"
phase: 3
status: todo
priority: P1
effort: "0.25 ngày"
dependencies: [5]
---

# Phase 3: Parallelize full test grading

## Overview

Full-test endpoint đang chấm Task 1 và Task 2 tuần tự (~50s tổng). Chuyển sang `Promise.all` để 2 LLM call chạy song song, giảm ~50% thời gian thật với vài dòng code, không thay đổi contract.

## Requirements

- POST `/grading/full-test` (`submitFullTestGrading`) chạy 2 task qua helper **luôn resolve** + `Promise.all` (không `allSettled` trên `gradeEssay` trần — reject sớm mất sibling).
- **Contract:** giữ `GradingFullTestResponse` (chỉ `task2Error`). Task1 fail → **throw** (không thêm `task1Error`). Task2 nếu đã persist đứng như single submission; không pair session.
- **Quota:** không gọi `releaseSlots(userId, 1)` rồi throw. `releaseReservedQuota` refund `reservation.cost`. Mỗi task commit: `reservation.cost -= 1` (floor 0). Throw/return xong gọi `releaseReservedQuota` một lần cho phần dư. Không dùng `providerStarted` — flag đó chỉ có trên rewrite.
- Empty-content: `createNoResponseGradingResult` vẫn cho ra `task1Result`/`task2Result` (band 0). Shortcut không LLM nhưng **vẫn nằm trong mapping 2 slot**, không để undefined.
- Không đổi shape response

## Architecture

- Helper `gradeTaskInFullTest` bọc empty-content + `gradeEssay` try/catch, luôn resolve `{ok, result?, error?}`. `const [t1, t2] = await Promise.all([gradeTaskInFullTest(1), gradeTaskInFullTest(2)])`.
- Map từng settled result về `{status, result, error}` giữ nguyên `fullTestSessionId` pairing
- Đảm bảo hai `gradeEssay` call độc lập: mỗi call tự insert essay, build prompt, gọi OpenAI, persist grading_result, không share state gây race

## Related Code Files

- Modify: `apps/api/src/grading/grading.controller.ts` (endpoint `full-test`)
- Modify: `apps/api/src/grading/grading.service.ts` (nếu cần assert thread-safety, xác nhận không có shared mutable state)
- Modify: tests liên quan full-test (nếu có unit/integration test dùng sequential expectation)

## Implementation Steps

1. Đọc `submitFullTestGrading` (`grading.controller.ts:199-260`): sequential await, empty-content, `releaseReservedQuota` trên task1 catch.
2. Helper luôn resolve; empty-content shortcut bên trong helper (không LLM) để mapping luôn 2 slot.
3. `Promise.all` 2 helper — không `Promise.all([gradeEssay, gradeEssay])`.
4. Mapping: cả 2 ok → completed + persist session. Task1 fail → `releaseReservedQuota` phần dư rồi throw (task2 persist nếu có, không pair). Task1 ok + task2 fail → `partial` + `task2Error` như hiện tại. Cả 2 fail → throw task1 error.
5. Quota: sau mỗi task **thành công** (LLM hoặc no-response), `reservation.cost = max(0, cost-1)`. Không `releaseSlots(1)` rời. Filter `ReleaseReservedQuotaOnErrorFilter` an toàn vì reservation đã giảm/clear.
6. Test: mock LLM delay lệch — tổng < 1.5× max(single). Task1-fail + task2-success: throw, không double-refund. Empty task vẫn trả no-response object.
7. Log wall-clock full-test (`route=grading/full-test`, `latencyMs`) — `ai_usage_logs` hiện chỉ per-task.
8. Verify local: đo wall-clock 2 essay hợp lệ sau khi có log request-level.

## Success Criteria

- [x] Hai `gradeEssay` start đồng thời (test delay lệch). p50 ≥40% quan sát sau ship, không chặn merge.
- [x] `status: 'partial'` vẫn kích hoạt đúng khi 1 task fail (integration test pass)
- [x] Task 1 grading result persist đúng dù Task 2 fail
- [x] Quota: reservation.cost giảm theo task commit; leftover chỉ qua `releaseReservedQuota`
- [x] Không hồi quy trong log `validationOutcome` (validation vẫn chạy per-task)

## Risk Assessment

- **Rủi ro**: race condition trong prompt builder hoặc validator nếu có shared module-level state. **Mitigate**: đọc `grading.service.ts` scout trước; pure function → an toàn.
- **Rủi ro**: OpenAI rate limit trigger khi 2 request đồng thời trên tài khoản nhỏ. **Mitigate**: OpenAI SDK có retry sẵn (1x); nếu 429 vẫn xảy ra, thêm 200ms stagger giữa 2 call.
- **Rủi ro**: MongoDB write contention khi 2 essay insert cùng lúc. **Mitigate**: 2 doc khác `_id`, không có unique index xung đột — an toàn.
- **Rủi ro baseline p50:** per-task `ai_usage_logs` không phải wall-clock full-test. Mitigate: log request-level latency ở controller.
- **Assumption:** LLM latency task1 ≈ task2. Song song vẫn ≤ tuần tự.
- **Assumption có thể vỡ**: LLM latency task1 ≈ task2. Nếu task1 nhanh hơn nhiều, benefit song song nhỏ hơn 50%. Vẫn tốt hơn tuần tự.

<!-- Updated: Validation Session 1 - Promise.all helper; reservation.cost; no providerStarted -->
