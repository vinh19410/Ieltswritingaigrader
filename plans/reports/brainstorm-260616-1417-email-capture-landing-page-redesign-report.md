# Brainstorm Report: Email Capture — Landing Page Redesign

## Problem Statement

Feature `email-leads` đặt sai vị trí. Cả 2 trigger points hiện tại (`GradingResults`, `QuotaBlockedView`) chỉ tồn tại khi user đã đăng nhập — Clerk đã có email. Điều kiện `shouldShow = !isSignedIn` không bao giờ `true` tại 2 điểm đó.

**Kết quả:** Frontend components là dead code. Backend module hoạt động đúng nhưng không được kích hoạt đúng cách.

## Root Cause

```
Flow thực tế:  Visitor → [Login required] → Dùng app
Email capture: Nằm trong app (sau login) → isSignedIn = true → shouldShow = false
```

## Agreed Solution: Option A — Inline Form trong Hero Section

### Mô tả
Thêm inline email capture form vào hero section của `landing-page.tsx`, ngay dưới CTA "Bắt đầu miễn phí".

```
[Headline]
[Subheadline]
[CTA: Bắt đầu miễn phí →]

──── hoặc ────
[Email input              ] [Nhận tips IELTS →]
"Nhận tips IELTS Writing hàng tuần. Không spam."
```

### Lý do chọn Option A
- Luôn hiển thị, không cần trigger logic
- Visitor chưa sẵn sàng sign up vẫn để được email
- Đơn giản nhất — KISS

## Scope Changes

### Remove (dead code cleanup)
- `apps/web/src/app/components/GradingResults.tsx` — xóa `<EmailCaptureModal />`
- `apps/web/src/app/components/quota-blocked-view.tsx` — xóa `<EmailCaptureInline />`
- `apps/web/src/app/components/email-capture-modal.tsx` — xóa file (unused)

### Modify
- `apps/web/src/app/components/email-capture-inline.tsx` — thêm `source` prop (hiện hardcode `"quota_blocked"`) để reuse trên landing page
- `apps/web/src/app/components/landing-page.tsx` — thêm email capture inline form vào hero section
- `apps/api/src/email-leads/email-leads.controller.ts` — thêm `"landing_page"` vào source enum
- i18n files (`en/`, `vi/`) — thêm keys cho landing page context

### Keep
- `apps/api/src/email-leads/` — giữ nguyên toàn bộ backend
- `apps/web/src/app/hooks/use-email-capture.ts` — giữ nguyên, localStorage logic vẫn đúng

## Implementation Notes

1. `email-capture-inline.tsx` hiện hardcode `source="quota_blocked"` — cần refactor thành prop:
   ```tsx
   interface EmailCaptureInlineProps {
     source: 'landing_page' | 'quota_blocked';
   }
   ```
2. Backend Zod schema cần update: `source: z.enum(['post_grading', 'quota_blocked', 'landing_page'])`
3. Landing page đã guard `!isSignedIn` ở route level → không cần check lại trong component
4. i18n keys mới: `emailCapture.landing.title`, `emailCapture.landing.desc`

## Risks
- `email-capture-modal.tsx` bị xóa — không có usages khác (verified: chỉ import trong GradingResults)
- `quota_blocked` source sẽ không còn được trigger (YAGNI — không có anonymous tier)

## Success Criteria
- Visitor unauthenticated vào landing page thấy email form
- Submit email → record trong `email_leads` collection với `source="landing_page"`
- localStorage flag ngăn form hiện lại trong cùng browser
- Không còn email form nào trong app (GradingResults, QuotaBlockedView)
