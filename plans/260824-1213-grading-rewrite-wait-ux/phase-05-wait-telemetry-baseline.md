---
title: "Phase 5: Wait telemetry baseline"
phase: 5
status: todo
priority: P1
effort: "0.25 ngày"
dependencies: []
---

# Phase 5: Wait telemetry baseline

## Overview

Thu thập số liệu p50/p90 grading + rewrite, tỉ lệ user rời trang lúc đang chấm, và completion tokens thực tế. Đây là dữ liệu quyết định (a) có cần Phase 4 token trim không, (b) có cần đầu tư streaming/SSE về sau không. Không có telemetry → mọi quyết định lớn tiếp theo đều là cảm tính.

## Requirements

- Client-side timing: đo từ `submitForGrading()` start → response return (ms), log kèm `submissionId` + `task` (task1/task2/full)
- Client leave-event: khi `isPending` (grading hoặc rewrite) và tab vào `visibilitychange` hidden hoặc `pagehide` → gửi sự kiện "left-during-wait" với elapsed time
- Server-side đã có latency log? Nếu chưa → thêm log ngắn: `{route, submissionId, latencyMs, completionTokens, model}` cho grading + rewrite
- Sink: bảng riêng trong Mongo (`telemetry_wait_events`) hoặc reuse hệ thống log hiện có (scout trước khi quyết)
- Không PII, không essay content trong log

## Architecture

- Client hook `useWaitTelemetry(eventKind, isPending)`:
  - `useEffect` gắn listener `visibilitychange` + `pagehide` khi `isPending=true`
  - Khi fire, gọi `POST /telemetry/wait-event` (best-effort, `keepalive: true` với `fetch`) với `{kind, elapsedMs, submissionId?}`
- Server:
  - Middleware/interceptor lấy `latencyMs` cho grading + rewrite routes (nếu chưa có)
  - Extract `completion_tokens` từ OpenAI/DeepSeek response usage → log
  - Endpoint `POST /telemetry/wait-event` — validate schema strict (Zod), enum whitelist cho `kind`, payload size cap ≤2KB, rate limit nhẹ (30 req/phút/IP), không auth (best-effort). **Ship server-side latency log TRƯỚC Phase 3** để có baseline sequential đo được (Phase 3 dependency).
- Dashboard: query aggregation script trong `scripts/telemetry/report-wait-baseline.ts` để in bảng p50/p90 + leave-rate mỗi tuần

## Related Code Files

- Create: `apps/web/src/app/hooks/use-wait-telemetry.ts`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (gắn hook khi grading)
- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` (gắn hook khi fetching rewrite)
- Modify or Create: `apps/api/src/telemetry/` (module + controller + service)
- Modify: `apps/api/src/grading/grading.service.ts` + `grading-rewrite.service.ts` (log latency + tokens)
- Create: `scripts/telemetry/report-wait-baseline.ts`

## Implementation Steps

1. Scout: kiểm hệ thống logging hiện tại (`console.log`? Winston? MongoDB collection?) — reuse thay vì tạo mới nếu có
2. Server: thêm latency + completion_tokens log cho grading (`grading.service.ts`) và rewrite (`grading-rewrite.service.ts`) trong success + error path
3. Server: tạo endpoint `POST /telemetry/wait-event` chấp nhận `{kind: 'grading' | 'rewrite' | 'full-test', elapsedMs: number ≤600000, submissionId?: string, phase?: string}` — Zod validate strict, payload cap 2KB (`body-parser` limit hoặc guard), rate limit 30 req/phút/IP (throttler module đã có), TTL index 30 ngày trên `telemetry_wait_events`, insert Mongo best-effort
4. Client: tạo `use-wait-telemetry.ts` với listener `visibilitychange` + `pagehide`, dùng `navigator.sendBeacon` hoặc `fetch({keepalive: true})` để đảm bảo delivery khi tab đóng
5. Gắn hook vào `EssaySubmission` và `grading-full-essay-rewrite-section`
6. Script `report-wait-baseline.ts`: aggregate 7 ngày, output bảng markdown `{p50, p90, count, leaveRate%}` cho grading/rewrite/full-test
7. Sau 2 tuần: chạy report → cập nhật quyết định cho Phase 4 và ghi vào `docs/wait-baseline-report.md`

## Success Criteria

- [ ] Server log có latency + completion_tokens cho ≥95% grading/rewrite request
- [ ] Client gửi leave-event khi tab hidden/close trong lúc `isPending` (verify bằng DevTools Network tab)
- [ ] Script `report-wait-baseline.ts` chạy được, output số liệu hợp lý (không NaN, không 0 count nếu có traffic)
- [ ] Sau 14 ngày có báo cáo baseline: median tokens, p50/p90 latency, leave-rate — đủ để quyết định Phase 4 và streaming
- [ ] Không PII/essay content trong telemetry log (grep verify)

## Risk Assessment

- **Rủi ro**: telemetry endpoint làm chậm request path. **Mitigate**: log là fire-and-forget (không await), best-effort insert.
- **Rủi ro**: `sendBeacon` bị block bởi ad-blocker. **Mitigate**: fallback `fetch keepalive`; số liệu có thể thiếu nhưng directional vẫn dùng được.
- **Rủi ro**: quá nhiều event → Mongo phình. **Mitigate**: TTL index 30 ngày trên collection telemetry.
- **Assumption có thể vỡ**: có đủ traffic 2 tuần để đo p50/p90 ý nghĩa. Nếu quá ít (< 100 grading/tuần) → mở rộng cửa sổ quan sát trước khi ra quyết định Phase 4.
