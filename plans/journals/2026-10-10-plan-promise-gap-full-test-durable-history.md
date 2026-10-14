---
title: "Plan: promise gap + Full Test durable history"
date: 2026-10-10
summary: "Lập plan 4 phase (issue #268) sửa claim drills trên landing/pricing và thêm đường đọc cho full_test_sessions"
---

# Plan: promise gap + Full Test durable history

## What happened

- Brainstorm "cải thiện app" dẫn tới 2 hướng: A sửa promise gap, B Full Test durable history (#121–#126).
- Đã lập plan `plans/261010-1155-promise-gap-and-full-test-history/` và tạo issue #268 (label `ready to review`).

## Findings

- Module drills đã bị xoá ở `057d76d`, nhưng `landing.features.drills` (vi/en `auth.json`) và `pricing-tiers.ts` vẫn quảng cáo "Luyện tập thích ứng" / "Bài tập luyện viết". Premium vẫn ghi lịch sử "(sắp ra mắt)" dù đã live.
- `full_test_sessions` lưu `submissionId: null` cho cả no_response (band 0) lẫn Task 2 chấm lỗi (không có overall), nên không dựng lại được overall band từ DB. Plan thêm `task1Outcome`/`task2Outcome`; session cũ được coi là `unknown`, không backfill.
- Task 2 chấm lại sau partial được lưu như bài lẻ, session trên server không biết. Plan thêm `PATCH /full-test-sessions/:id/task2`.
- Tier Pro không được render (`SubscriptionPlans.tsx` chỉ render Free + Premium), nên danh sách tính năng Pro không ai nhìn thấy.

## Decision

- Card landing thay drills = "Thi thử Full Test".
- Lịch sử: tab Full Test riêng trên `/submissions`, cộng badge trên bài lẻ.
- i18n cả trang `/submissions`.
- Email CTA dùng `resultPath`, không còn dựng URL từ `deepLinkSubmissionId`.

## Next steps

- `/ak:cook plans/261010-1155-promise-gap-and-full-test-history/plan.md`: phase 1 thành PR A; phase 2–4 thành PR B, merge vào `develop`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
