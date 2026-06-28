---
phase: 3
title: "Landing page integration + i18n"
status: completed
effort: "1.5h"
dependencies: [1, 2]
---

# Phase 3: Landing page integration + i18n

## Overview

Thêm inline email capture form vào hero section của `landing-page.tsx`. Visitor unauthenticated thấy form ngay khi vào trang — không cần trigger logic, không cần delay.

## Architecture

```
LandingPage
├── hero section: Headline + Subheadline + CTA button (unchanged)
├── features section: 4 feature cards (unchanged)
└── email capture section  ← NEW (after features)
    └── EmailCaptureInline source="landing_page"
        ├── Title: "Nhận tips IELTS Writing hàng tuần"
        ├── Desc: "Cùng 500+ học viên. Không spam."
        ├── Email input
        └── Submit button
```

Guard: `use-email-capture.ts` hook đã có `!isSignedIn && !localStorage.wb_email_captured` — landing page route level đã đảm bảo `!isSignedIn`.

## Related Code Files

- Modify: `apps/web/src/app/components/landing-page.tsx`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Implementation Steps

1. **Thêm i18n keys** vào cả 2 locale files (namespace `emailCapture` trong `common.json`):

   `en/common.json`:
   ```json
   "emailCapture": {
     "landing": {
       "title": "Get weekly IELTS Writing tips",
       "desc": "Join 500+ students. No spam."
     }
   }
   ```

   `vi/common.json`:
   ```json
   "emailCapture": {
     "landing": {
       "title": "Nhận tips IELTS Writing hàng tuần",
       "desc": "Cùng 500+ học viên. Không spam."
     }
   }
   ```

2. **Cập nhật `landing-page.tsx`** — thêm section mới sau features section:
   ```tsx
   import { EmailCaptureInline } from './email-capture-inline';
   
   // Sau </section> của features section:
   <section className="py-16 px-6 text-center">
     <div className="max-w-md mx-auto">
       <EmailCaptureInline source="landing_page" />
     </div>
   </section>
   ```

3. Chạy compile + dev server để verify UI: `pnpm dev`

4. Test flow thủ công:
   - Mở landing page khi chưa đăng nhập
   - Scroll xuống cuối → thấy email form sau features
   - Nhập email → submit → kiểm tra MongoDB `email_leads` collection có record với `source="landing_page"`
   - Reload page → form không hiện lại (localStorage flag)

## Success Criteria

- [x] Landing page hero section hiển thị email form cho unauthenticated visitor
- [x] Submit email → record trong `email_leads` với `source="landing_page"`
- [x] localStorage `wb_email_captured` được set sau submit → form ẩn khi reload
- [x] i18n keys hiển thị đúng cho cả EN và VI
- [x] Compile không có lỗi

## Risk Assessment

- i18n key `common:or` có thể đã tồn tại — check trước khi thêm để tránh duplicate
  - Mitigation: `grep -r '"or"' apps/web/src/i18n`
