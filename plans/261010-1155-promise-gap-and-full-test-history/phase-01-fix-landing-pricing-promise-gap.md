---
phase: 1
title: "Sửa promise gap landing/pricing"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Sửa promise gap landing/pricing

## Goal

Mọi claim tính năng trên landing và pricing khớp tính năng đang live. Ship thành PR riêng (PR A) từ `develop`.

## Evidence

- Drills module xoá ở `057d76d`; không còn route/component drills trong `apps/web/src`.
- `apps/web/src/app/components/landing-page.tsx:62-66` render `landing.features.drills` (icon `Target`).
- `apps/web/src/i18n/locales/vi/auth.json:79` "Luyện tập thích ứng"; `en/auth.json:79` "Adaptive Practice".
- `packages/contracts/src/pricing-tiers.ts`: Free "Bài tập luyện viết cơ bản", Premium "Bài tập luyện viết đầy đủ", Premium "Lịch sử bài viết (sắp ra mắt)" (lịch sử đã live ở `/submissions`).
- Landing đã có card `progress` ("Theo dõi tiến độ") → card thay drills không được trùng.
- `PRICING_TIERS` dùng ở `SubscriptionPlans.tsx`, `app-sidebar-menu.tsx`, `full-test-session.tsx`, `use-grading-submission.ts`, `api-client.ts`, `apps/api/src/payment/payment.service.ts` — chỉ đổi chuỗi trong `features`, không đổi `id`/`price`/`dailyGradingLimit`.

## Files to Create / Modify

- Modify: `apps/web/src/app/components/landing-page.tsx` — đổi card drills sang tính năng live (key i18n mới, icon phù hợp từ `lucide-react`).
- Modify: `apps/web/src/i18n/locales/vi/auth.json`, `apps/web/src/i18n/locales/en/auth.json` — thay key `landing.features.drills` bằng key mới.
- Modify: `packages/contracts/src/pricing-tiers.ts` — bỏ 2 dòng "Bài tập luyện viết…", bỏ hậu tố "(sắp ra mắt)" của lịch sử.

## Tasks & Steps

<!-- Updated: Validation Session 1 - card thay drills = Full Test -->
- [ ] Card thay thế: **Thi thử Full Test** (vi: "Thi thử Full Test" / mô tả 60 phút, đủ Task 1 + Task 2 như phòng thi; en: "Full Test Mock Exam"). Icon gợi ý `Timer` hoặc `ClipboardCheck` từ `lucide-react`.
- [ ] Đổi key `landing.features.drills` → key mới (ví dụ `landing.features.fullTest`) ở cả vi + en; cập nhật `landing-page.tsx`.
- [ ] Sửa `features` của tier `free` và `premium` trong `pricing-tiers.ts`; giữ nguyên số lượng claim hợp lý (thay drills bằng tính năng live nếu cần để Free không chỉ còn 2 dòng, ví dụ "Thi thử Full Test").
- [ ] `grep -rniE "drill|luyện tập thích ứng|bài tập luyện viết|sắp ra mắt" apps/web/src packages/contracts/src` không còn kết quả.
- [ ] Tier Pro giữ nguyên: `SubscriptionPlans.tsx` chỉ render Free + Premium nên danh sách Pro không hiển thị cho người dùng.
- [ ] Mở landing + `/plans` trên dev server (vi và en) kiểm tra hiển thị.

## Verification

- `pnpm run typecheck`
- `pnpm --filter @writebuddy/web test`
- Grep ở trên trả về rỗng.

## Risks

- Đổi key i18n mà quên 1 locale → hiển thị key thô. Kiểm tra cả 2 ngôn ngữ.
