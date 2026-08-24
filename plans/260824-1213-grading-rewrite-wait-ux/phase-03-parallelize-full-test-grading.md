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

- POST `/grading/full-test` chấm 2 task đồng thời qua `Promise.allSettled`
- **Contract fork quyết định (kongming review)**: giữ nguyên `GradingFullTestResponse` (chỉ có `task2Error`, không thêm `task1Error`). Khi task1 rejected → **throw toàn request** (giữ hành vi hiện tại), chấp nhận phí 1 LLM call task2 nếu task2 đã fulfilled. Không đổi client contract, không cần sửa web.
- Task2 grading result persist khi Task2 fail-mid-run vẫn giữ (hành vi hiện tại: `status: 'partial'` + `task2Error`)
- **Quota release đúng đơn vị**: dùng `quotaService.releaseSlots(userId, 1, dateKey)` khi release 1 slot cho task1-fail-before-provider-start, KHÔNG dùng `releaseReservedQuota` (release toàn bộ 2 slot). Tham chiếu: [quota.service.ts:91](apps/api/src/quota/quota.service.ts), [grading.controller.ts:352-358](apps/api/src/grading/grading.controller.ts).
- **Giữ empty-content shortcut**: `createNoResponseGradingResult` cho task có content rỗng ([grading.controller.ts:221-222, 233-241](apps/api/src/grading/grading.controller.ts)) — không đưa vào `Promise.allSettled` LLM path
- Không đổi shape response

## Architecture

- Trong `GradingController.gradeFullTest`: thay `const t1 = await gradeEssay(...); const t2 = await gradeEssay(...);` bằng `const [t1, t2] = await Promise.allSettled([gradeEssay(...), gradeEssay(...)]);`
- Map từng settled result về `{status, result, error}` giữ nguyên `fullTestSessionId` pairing
- Đảm bảo hai `gradeEssay` call độc lập: mỗi call tự insert essay, build prompt, gọi OpenAI, persist grading_result, không share state gây race

## Related Code Files

- Modify: `apps/api/src/grading/grading.controller.ts` (endpoint `full-test`)
- Modify: `apps/api/src/grading/grading.service.ts` (nếu cần assert thread-safety, xác nhận không có shared mutable state)
- Modify: tests liên quan full-test (nếu có unit/integration test dùng sequential expectation)

## Implementation Steps

1. Đọc lại `grading.controller.ts` endpoint `full-test`: sequence hiện tại, cách pair `fullTestSessionId`, empty-content shortcut, quota reservation, release path
2. Tách logic mỗi task thành helper `gradeTaskInFullTest(task, ...)` trả `Promise<{status, result?, error?, providerStarted}>` — bọc `gradeEssay` trong try/catch để không throw ra Promise chain, luôn resolve với outcome object
3. Refactor sequential await → `const [t1, t2] = await Promise.all([gradeTaskInFullTest(1,...), gradeTaskInFullTest(2,...)])` (dùng `Promise.all` vì helper luôn resolve — allSettled thừa)
4. Outcome mapping:
   - Cả 2 success → `status: 'completed'`, pair session, return
   - Task1 error → **throw HttpException giữ hành vi hiện tại**; nếu task2 fulfilled → gọi `quotaService.releaseSlots(userId, 1, dateKey)` cho task1 slot chưa dùng; task2 slot đã tiêu (grading_result persist), không release
   - Task1 success + task2 error → `status: 'partial'`, `task2Error: string`; task2 slot logic: nếu `providerStarted=false` → `releaseSlots(userId, 1, dateKey)`, nếu true → không release (giữ hành vi hiện tại)
   - Cả 2 error → propagate task1 error như case đơn (giữ hành vi cũ)
5. Empty-content shortcut cho task1 và/hoặc task2: chạy TRƯỚC `Promise.all`, dùng `createNoResponseGradingResult` như hiện tại. Nếu cả 2 empty → không cần LLM call.
6. Test path: cập nhật `grading.controller.test.ts` nếu có; thêm mock LLM với delay không đều để verify chạy song song (assert tổng < 1.5x max single); test edge case task1-fail + task2-success xảy ra thật (assert throw + task2 quota release đúng)
7. Verify local: `curl` gửi 2 essay hợp lệ, đo `time`; so với baseline sequential đã log từ Phase 5 server-side

## Success Criteria

- [ ] Full-test p50 giảm ≥40% so với baseline sequential (đo log server hoặc client timing)
- [ ] `status: 'partial'` vẫn kích hoạt đúng khi 1 task fail (integration test pass)
- [ ] Task 1 grading result persist đúng dù Task 2 fail
- [ ] Quota consumption: 2 slot reserve, mỗi task release độc lập theo `providerStarted`
- [ ] Không hồi quy trong log `validationOutcome` (validation vẫn chạy per-task)

## Risk Assessment

- **Rủi ro**: race condition trong prompt builder hoặc validator nếu có shared module-level state. **Mitigate**: đọc `grading.service.ts` scout trước; pure function → an toàn.
- **Rủi ro**: OpenAI rate limit trigger khi 2 request đồng thời trên tài khoản nhỏ. **Mitigate**: OpenAI SDK có retry sẵn (1x); nếu 429 vẫn xảy ra, thêm 200ms stagger giữa 2 call.
- **Rủi ro**: MongoDB write contention khi 2 essay insert cùng lúc. **Mitigate**: 2 doc khác `_id`, không có unique index xung đột — an toàn.
- **Rủi ro**: baseline p50 sequential chưa được đo → không so được trước/sau. **Mitigate**: dependency Phase 5 server-side latency log ship trước Phase 3 vài ngày (lấy 3-5 samples đủ).
- **Assumption có thể vỡ**: LLM latency task1 ≈ task2. Nếu task1 nhanh hơn nhiều, benefit song song nhỏ hơn 50%. Vẫn tốt hơn tuần tự.
