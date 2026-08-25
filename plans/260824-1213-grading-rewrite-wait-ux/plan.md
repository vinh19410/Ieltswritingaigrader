---
title: "Grading rewrite wait UX"
description: "Cải thiện trải nghiệm chờ 20-30s cho API grading & rewrite bằng overlay tiến trình + skeleton, progress panel cho rewrite loading, song song hoá full-test, và telemetry baseline để quyết định đầu tư streaming về sau."
status: in-progress
priority: P1
effort: "1-2 ngày"
tags: [ux, performance, grading, rewrite, telemetry]
created: 2026-08-24
blockedBy: []
blocks: []
---

# Grading rewrite wait UX

## Overview

API grading (~20-30s, OpenAI đồng bộ) và rewrite (~20-30s, DeepSeek 90s budget) đang khiến client hiển thị spinner tĩnh + overlay chặn toàn màn hình với thông điệp cảnh báo. Chưa có dữ liệu drop-off; đây là cải thiện chủ động. Kế hoạch tập trung vào (a) sửa cảm nhận chờ ở client, (b) giấu/giảm thời gian thật với thay đổi backend nhỏ, (c) thêm baseline telemetry để quyết định có đầu tư streaming/SSE về sau. Không tái cấu trúc streaming, không thêm job queue.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Bỏ overlay chặn mù; hiển thị progress giai đoạn + skeleton + kỳ vọng thời gian rõ | P1 |
| 2 | Rewrite loading state có progress + phase message (thay text tĩnh "Đang tạo bài viết cải thiện...") | P2 |
| 3 | Full-test song song hoá 2 `gradeEssay`; PR gate = test delay lệch, không phải p50 ≥40% trên prod | P1 |
| 4 | Thu thập baseline p50/p90 + leave-event để quyết định đầu tư streaming | P1 |
| 5 | Tùy chọn: trim JSON output nếu completion tokens >6k | P2 |

## Non-goals

- Không làm streaming/SSE (hoãn tới khi có data drop-off > 10-15%)
- Không tách grading thành nhiều lần gọi LLM
- Không thêm job queue / polling / notification
- Không auto-retry ở client
- Không optimistic UI cho band scores

## Phases

| # | Phase | Priority | Depends | Status |
|---|-------|----------|---------|--------|
| 1 | [Grading in-progress overlay UX](./phase-01-start.md) | P1 | — | Pending |
| 2 | [Rewrite loading UX (re-scoped)](./phase-02-prefetch-rewrite-after-grading.md) | P2 | 1 | Pending |
| 3 | [Parallelize full test grading](./phase-03-parallelize-full-test-grading.md) | P1 | 5 (server-log) | Pending |
| 4 | [Grading token trim (conditional)](./phase-04-grading-token-trim-conditional.md) | P2 | 5 | Pending |
| 5 | [Wait telemetry baseline](./phase-05-wait-telemetry-baseline.md) | P1 | — | Pending |

**Thứ tự thực thi khuyến nghị** (sau kongming review): Phase 5 server-log → Phase 3 (có baseline sequential để so) → Phase 1 → Phase 5 client + Phase 2 (dùng hook từ Phase 1) → sau 14 ngày data → quyết Phase 4.

## Success Criteria

- [ ] Overlay hiện progress giai đoạn + skeleton kết quả; không còn `backdrop-blur` phủ trắng
- [ ] Thông điệp mới không chứa "Vui lòng không tắt màn hình"; nêu ước lượng "~30 giây"
- [ ] Rewrite loading state hiển thị progress + phase message thay text tĩnh
- [ ] Full-test 2 task start đồng thời (test mock delay lệch); p50 ≥40% là quan sát sau ship, không chặn merge
- [ ] Có bảng số liệu client-side p50/p90 grading + tỉ lệ leave-during-grading sau 2 tuần
- [ ] Không tăng error rate grading/rewrite (log `validationOutcome`)

## Risk Assessment

- **Progress giả lập lộ khi vượt p90** — mitigate: fallback message sau 45s ("Bài dài hơn bình thường…").
- **`Promise.all` full-test — quota**: giảm `reservation.cost` khi task commit, rồi `releaseReservedQuota` phần dư. Không gọi `releaseSlots(1)` rồi throw. Giữ empty-content shortcut; giữ throw khi task1 fail (không thêm `task1Error`).
- **Assumption có thể vỡ**: nếu telemetry cho thấy drop-off > 10-15% → replan sang streaming (không phải chỉnh sửa nhỏ).
- **Assumption có thể vỡ**: đủ traffic 2 tuần để đo p50/p90 ý nghĩa. Nếu < 100 grading/tuần → mở rộng cửa sổ trước khi quyết Phase 4.

<!-- slug: grading-rewrite-wait-ux -->

Tracking: #242

## Validation Log

### Session 1 — 2026-08-24
**Trigger:** `/ak:vibe --ship --beta --advice` trên issue #242; plan đã advise + publish. Không interview lại quyết định đã khóa.
**Questions asked:** 0 (quyết định lấy từ issue body + comment owner)

#### Questions & Answers

1. **[Scope]** Streaming/SSE hoặc job queue trong đợt này?
   - Options: Làm streaming | Không làm (đã khóa) | Hoãn theo data
   - **Answer:** Không làm — issue + non-goals
   - **Rationale:** Chi phí kiến trúc không tương xứng khi chưa có drop-off

2. **[Assumptions]** Traffic đủ 100 grading/tuần?
   - Options: ≥100 / 30-100 / <30
   - **Answer:** Owner: query Mongo; <30 thì ship Phase 1+3+5, chưa Phase 4/streaming
   - **Rationale:** Phase 4 điều kiện; vibe này skip Phase 4

3. **[Architecture]** Task1 fail sau parallel?
   - Options: Thêm task1Error | Throw giữ contract | Return partial
   - **Answer:** Throw giữ contract (issue kongming notes)
   - **Rationale:** Không đổi `GradingFullTestResponse`

#### Confirmed Decisions
- Không streaming / job queue / optimistic band / client auto-retry
- Phase 2 = rewrite loading UX, không prefetch
- Phase 4 = ngoài vibe này (chưa có median tokens 7 ngày)
- Telemetry write: AuthGuard (nâng từ "no auth" vì sink insert công khai là lỗ bảo mật thật)
- Overlay callers: EssaySubmission + full-test-session + questions.tsx

#### Action Items
- [x] Ghi verification + red-team vào plan
- [x] Skip Phase 4 khỏi implementation vibe

#### Impact on Phases
- Phase 1: khóa editor bằng `readOnly={isGrading}`; cover 3 overlay callers
- Phase 2: overdue rewrite ~75s
- Phase 3: helper always-resolve + reservation.cost
- Phase 5: reuse `ai_usage_logs`; auth + TTL index

### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 28
- **Verified:** 22 | **Failed:** 4 | **Unverified:** 2

#### Failures
1. [Fact Checker] `gradeFullTest` — không tồn tại; thật: `submitFullTestGrading` `grading.controller.ts:203`
2. [Fact Checker] `providerStarted` trên `gradeEssay` — không có; chỉ rewrite `providerWorkStarted`
3. [Fact Checker] throttler 30/phút/IP — không có; global 60/phút `app.module.ts:41-45`
4. [Contract Verifier] Phase 1 "isGrading đã readOnly editor" — `EssaySubmission.tsx:421` chỉ `readOnly={isSampleMode}`

#### Verified
- Overlay `backdrop-blur` `grading-in-progress-overlay.tsx:14-15`
- Copy "Vui lòng không tắt" `vi/submission.json:30`
- Rewrite mount `GradingResults.tsx:217` + `useQuery` `grading-full-essay-rewrite-section.tsx:53-68`
- Hardcoded "Đang tạo bài viết cải thiện..." line 113
- `releaseReservedQuota` → `releaseSlots(..., reservation.cost)` `grading.controller.ts:352-357`
- `releaseSlots` `quota.service.ts:91`
- Empty-content shortcut `grading.controller.ts:221-240`
- Sequential full-test `grading.controller.ts:224-244`
- Overlay callers: `EssaySubmission.tsx:324`, `full-test-session.tsx:171`, `questions.tsx:44`
- `en/submission.json` tồn tại
- `ai_usage_logs` đã có `latencyMs` + tokens
- `ThrottlerModule` tồn tại
- `grading-prompt-builder.ts` tồn tại
- `max_completion_tokens` grading = 12000

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04, phase-05
- Decision deltas checked: 8
- Reconciled stale references: 8
- Unresolved contradictions: 0

## Red Team Review

### Session — 2026-08-24
**Findings:** 15 unique (11 accepted, 4 rejected)
**Severity breakdown:** 5 Critical, 8 High, 2 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Auth trên POST wait-event | Critical | Accept | Phase 5 |
| 2 | Không fork releaseSlots(1)+throw | Critical | Accept | Phase 3 |
| 3 | Promise.all vs allSettled | Critical | Accept | Phase 3 |
| 4 | Không dùng providerStarted grading | Critical | Accept | Phase 3 |
| 5 | Clear reservation trước throw | Critical | Accept | Phase 3 |
| 6 | Cover 3 overlay callers + readOnly | High | Accept | Phase 1 |
| 7 | Rewrite overdue 45s vs 90s budget | High | Accept | Phase 2 |
| 8 | Reuse ai_usage_logs + full-test hook | High | Accept | Phase 5 |
| 9 | Không đổi global 2KB parser | High | Accept | Phase 5 |
| 10 | TTL qua EnsureIndexesService | High | Accept | Phase 5 |
| 11 | p50≥40% không chặn PR | High | Accept | plan + Phase 3 |
| 12 | Throw sau task2 persist → đổi contract | Critical | Reject | giữ throw, không thêm task1Error |
| 13 | Tracking recompute race | High | Reject | pre-existing, pendingRecompute; không nới scope |
| 14 | Skeleton không swap in-place /results | Medium | Accept | Phase 1 note |
| 15 | startedAt reset mỗi fetch | Medium | Accept | Phase 2 |

**Reject 12 rationale:** Issue đã khóa "task1-fail vẫn throw, không thêm task1Error". Task2 persist đứng một mình như single grade; retry chấm lại. Không đảo quyết định user.

**Reject 13 rationale:** `TrackingStatsService` đã có `recomputeInFlight` + `pendingRecompute`. Hai recompute stats không đổi UX wait.

### Whole-Plan Consistency Sweep
- Files reread: plan.md + 5 phase files after edits
- Decision deltas checked: 11 accepted
- Reconciled stale references: applied in phase files
- Unresolved contradictions: 0
