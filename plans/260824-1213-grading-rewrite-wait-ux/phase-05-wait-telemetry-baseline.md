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
- Server latency/tokens: **reuse `ai_usage_logs`** (`AiUsageLogService`, `latencyMs`, `completionTokens`, `validationOutcome`). Không nhân đôi vào `telemetry_wait_events`.
- Thêm wall-clock full-test ở `submitFullTestGrading` (hiện chỉ per-task).

## Architecture

- Client `useWaitTelemetry(kind, isPending)` trên `EssaySubmission`, `grading-full-essay-rewrite-section`, **và `full-test-session`**.
- Leave: chỉ `pagehide` = left-during-wait. `visibilitychange` hidden = `tab-hidden` riêng (không tính leave-rate).
- Delivery: `sendBeacon`/`fetch keepalive` **text/plain** (tránh CORS preflight JSON cross-origin `VITE_API_URL`).
- `POST /telemetry/wait-event` **AuthGuard** (Clerk). Không public insert. `userId` từ token. `submissionId` optional ObjectId 24-hex.
- Zod strict: `kind` enum, `elapsedMs` ≤600000, mọi string `.max()`. Controller-local body ≤2KB — **không** đổi global JSON parser.
- Rate limit 30/phút/**userId** — guard riêng (pattern `SharedCommentThrottleGuard`), không tin global 60/IP.
- TTL 30 ngày: `EnsureIndexesService` `{createdAt:1, expireAfterSeconds:2592000}`; `createdAt` server-side.
- Dashboard: query aggregation script trong `scripts/telemetry/report-wait-baseline.ts` để in bảng p50/p90 + leave-rate mỗi tuần

## Related Code Files

- Create: `apps/web/src/app/hooks/use-wait-telemetry.ts`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Modify: `apps/web/src/app/components/full-test-session.tsx`
- Create: `apps/api/src/telemetry/` (module + controller + service)
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts`
- Modify: `apps/api/src/grading/grading.controller.ts` (full-test wall-clock)
- Create: `scripts/telemetry/report-wait-baseline.ts`
## Implementation Steps

1. Scout: reuse `ai_usage_logs` cho p50/p90 tokens/latency grading+rewrite.
2. Controller full-test: log `latencyMs` wall-clock.
3. `POST /telemetry/wait-event` + AuthGuard + Zod + 2KB local + 30/min/user + TTL index.
4. Client hook: pagehide vs hidden; beacon text/plain.
5. Gắn hook 3 surfaces: EssaySubmission, rewrite section, full-test-session.
6. Script `report-wait-baseline.ts`: 7 ngày từ `ai_usage_logs` + `telemetry_wait_events`.
## Success Criteria

- [x] Client gửi leave-event trên `pagehide` khi `isPending` (không tính tab-hidden vào leave-rate)
- [x] Endpoint yêu cầu auth; không PII/essay content
- [x] Script `report-wait-baseline.ts` chạy được, output số liệu hợp lý (không NaN, không 0 count nếu có traffic)
- [x] Sau 14 ngày có báo cáo baseline: median tokens, p50/p90 latency, leave-rate — đủ để quyết định Phase 4 và streaming
- [x] Không PII/essay content trong telemetry log (grep verify)

## Risk Assessment

- **Rủi ro**: telemetry endpoint làm chậm request path. **Mitigate**: log là fire-and-forget (không await), best-effort insert.
- **Rủi ro**: `sendBeacon` bị block bởi ad-blocker. **Mitigate**: fallback `fetch keepalive`; số liệu có thể thiếu nhưng directional vẫn dùng được.

<!-- Updated: Validation Session 1 - auth, reuse ai_usage_logs, full-test hook, no global 2KB -->
- **Rủi ro**: quá nhiều event → Mongo phình. **Mitigate**: TTL index 30 ngày trên collection telemetry.
- **Assumption có thể vỡ**: có đủ traffic 2 tuần để đo p50/p90 ý nghĩa. Nếu quá ít (< 100 grading/tuần) → mở rộng cửa sổ quan sát trước khi ra quyết định Phase 4.
