---
title: "Sửa promise gap landing/pricing + Full Test durable history"
description: "Gỡ các claim tính năng không tồn tại trên landing/pricing, rồi biến mỗi lần thi Full Test thành bản ghi xem lại được qua deep-link, email và lịch sử."
status: pending
priority: P1
effort: ~2.75d
issue: "268"
branch: feat/268-full-test-durable-history
tags: [feature, frontend, backend, api]
blockedBy: []
blocks: []
created: 2026-10-10
---

# Sửa promise gap + Full Test durable history

## Overview

Hai phần độc lập, ship thành 2 PR vào `develop`:

- **A (phase 1):** module drills đã bị xoá (`057d76d`) nhưng landing vẫn quảng cáo "Luyện tập thích ứng", pricing vẫn hứa "Bài tập luyện viết", Premium ghi lịch sử "(sắp ra mắt)" dù đã live. Sửa copy cho khớp tính năng thật.
- **B (phase 2–4):** `full_test_sessions` đã được ghi khi chấm Full Test (`FullTestSessionService.create`, index `{userId, createdAt}`), nhưng không có đường đọc. Kết quả chỉ sống trong Zustand/browser; email CTA trỏ về 1 task lẻ. Thêm read API, deep-link results, email CTA gộp, và lịch sử Full Test. Gom issue #121–#126.

Nguồn: [brainstorm report](../reports/brainstorm-261010-1833-promise-gap-and-full-test-history.md), [advise report 2026-08-03](../reports/advise-260803-1944-full-test-durable-history.md).

## Design Decisions

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Phân biệt no_response vs lỗi chấm | Lưu thêm `task1Outcome`/`task2Outcome` (`graded`/`no_response`/`failed`) khi tạo session; doc cũ thiếu field → `unknown` | Hiện cả no_response lẫn Task 2 lỗi đều lưu `submissionId: null` → không dựng lại được overall band (no_response = 0, lỗi = không có overall). Không migration: doc cũ chỉ mất overall band |
| Band math | Tái dùng `fullTestOverallBand` từ contracts; thêm 1 helper thuần `fullTestSessionOverallBand(slot1Band, slot2Band)` trả `null` khi thiếu band | DRY giữa API detail, list và web |
| Đặt read endpoints | Controller mới `full-test-sessions.controller.ts` trong `GradingModule` (nơi `FullTestSessionService` sống) | Tránh module mới; service đã export |
| Đọc submission của task | Tái dùng `getSubmissionForUser` (owner-scoped); `NotFoundException` → slot `unknown` | Không nhân bản query; submission mất không làm hỏng cả session |
| Results view | Tách `FullTestResults` thành component nhận props; route chọn nguồn: `?sessionId=` → API, không có → Zustand | Một UI cho cả 2 nguồn |
| Email CTA | `AutoSendGradingReportInput` nhận `resultPath` thay vì tự dựng `/submissions/{id}` | Single giữ nguyên đường dẫn; Full Test → `/full-test/results?sessionId=` |
| Lịch sử | Tab "Full Test" riêng trên `/submissions` (list sessions) + badge "Full Test" trên dòng task lẻ | Trộn 2 collection vào 1 list phân trang rất phức tạp; badge giữ quyết định 2026-08-03 "gắn nhãn, không ẩn" |
| Retry Task 2 sau partial | `PATCH /full-test-sessions/:id/task2` owner-scoped, chỉ khi slot Task 2 `failed`; web gọi sau khi chấm lại thành công | Không có bước này, session partial mãi thiếu Task 2 trên deep-link/lịch sử |
| Card landing thay drills | "Thi thử Full Test" | Tính năng live, không bị khoá theo gói, khớp phần B |
| Tier Pro | Giữ nguyên | `SubscriptionPlans.tsx` chỉ render Free + Premium; danh sách Pro không hiển thị |
| i18n `/submissions` | Chuyển cả trang sang locale vi/en | Trang đang hardcode tiếng Anh; chuỗi mới cần i18n nên làm luôn cho đồng bộ |

## Phases

| # | Phase | Status | Effort | PR |
|---|-------|--------|--------|----|
| 1 | [Sửa promise gap landing/pricing](./phase-01-fix-landing-pricing-promise-gap.md) | Pending | 2h | PR A |
| 2 | [Contracts + read API Full Test sessions](./phase-02-full-test-session-contracts-and-read-api.md) | Pending | 1d + 2h | PR B |
| 3 | [Deep-link results + email CTA gộp](./phase-03-full-test-results-deep-link-and-email-cta.md) | Pending | 5h | PR B |
| 4 | [Lịch sử Full Test trên /submissions](./phase-04-full-test-history-in-submissions.md) | Pending | 4h | PR B |

Thứ tự: 1 độc lập. 2 → 3 → 4 tuần tự (3 và 4 cùng phụ thuộc contracts/API của 2).

## Success Criteria

- [ ] Landing + pricing không còn claim drills/"Bài tập luyện viết"/"(sắp ra mắt)" cho tính năng đã live hoặc không tồn tại (vi + en).
- [ ] `GET /full-test-sessions/:id` trả detail đúng schema; id của user khác hoặc id rác → 404.
- [ ] `GET /full-test-sessions?page&limit` trả list phân trang, chỉ của user, mới nhất trước.
- [ ] Chấm lại Task 2 sau partial → session có Task 2 `graded` và overall band; gắn lần 2 hoặc vào slot `no_response` → 409.
- [ ] Overall band API == `fullTestOverallBand` khi cả 2 slot có band; `null` khi thiếu.
- [ ] Mở `/full-test/results?sessionId=X` ở tab mới (không browser state) hiện đủ cặp + overall band; lần vừa nộp vẫn render từ Zustand.
- [ ] Email Full Test CTA mở `/full-test/results?sessionId=…`; email single không đổi; idempotency vẫn key theo sessionId.
- [ ] `/submissions` có tab Full Test (1 dòng/lần thi, link session); dòng task lẻ thuộc Full Test có badge "Full Test".
- [ ] `pnpm run typecheck`, `pnpm test` xanh.

## Non-goals

- Xây lại drills / luyện tập thích ứng; thiết kế lại gói Pro hay giá.
- Resume bài thi dang dở, analytics riêng cho Full Test, teacher/cohort.
- Backfill outcome cho session cũ.

## Risks

- Session cũ (trước deploy) không có outcome → không có overall band trên deep-link/list. Chấp nhận; UI hiện "—".
- Gắn Task 2 thất bại (mạng) sau khi chấm lại → session vẫn `failed`; kết quả vẫn xem được như bài lẻ. Chấp nhận, chỉ log.
- Email Full Test của lần partial không gửi lại sau khi chấm lại Task 2 (non-goal).
- Deploy skew web/API: web mới gọi endpoint mới trên API cũ → 404 → results route phải fallback về Zustand/redirect như hiện tại, không crash.

## Validation Log

### Session 1 — 2026-10-10

**Verification Results**
- Claims checked: 20
- Verified: 18 | Failed: 0 | Unverified: 0
- Tier: Standard (4 phases)
- Hai mục kiểm tra không khớp là việc plan sẽ làm hoặc cần điều chỉnh, không phải claim sai: route `full-test.results.tsx` chưa có `validateSearch` (phase 3 thêm); trang `/submissions` hardcode tiếng Anh (đưa thành câu hỏi 4).
- Phát hiện thêm: no_response và Task 2 lỗi đều lưu `submissionId: null` → thêm outcome (quyết định thiết kế, không cần hỏi vì chỉ có 1 cách đúng). Pro tier không render → câu hỏi mở của brainstorm tự giải.

**Questions asked: 4**

| # | Câu hỏi | Trả lời |
|---|---|---|
| 1 | Card landing thay drills | Thi thử Full Test |
| 2 | Gắn bài chấm lại Task 2 vào session | Có, PATCH owner-scoped |
| 3 | Vị trí lịch sử Full Test | Tab riêng + badge trên task lẻ |
| 4 | i18n trang `/submissions` | i18n cả trang |

**Propagation:** phase 1 (card Full Test, Pro giữ nguyên), phase 2 (PATCH attach), phase 3 (web gọi attach sau retry), phase 4 (i18n cả trang).

### Whole-Plan Consistency Sweep
- Đã rà `plan.md` + 4 phase: không còn "chờ validate", "xem câu hỏi validate", hay đề xuất card "Theo dõi lỗi & tiến độ".
- Effort cập nhật ~2.75d (phase 2 +2h cho attach).
- Không còn mâu thuẫn chưa giải.
