---
phase: 2
title: "Frontend dead code cleanup"
status: completed
effort: "1h"
dependencies: []
---

# Phase 2: Frontend dead code cleanup

## Overview

Xóa tất cả email capture integration hiện tại khỏi bên trong app. Tất cả đều là dead code vì điều kiện `!isSignedIn` không bao giờ đúng tại các điểm đó.

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx` — xóa import + render `<EmailCaptureModal />`
- Modify: `apps/web/src/app/components/quota-blocked-view.tsx` — xóa import + render `<EmailCaptureInline />`
- Modify: `apps/web/src/app/components/email-capture-inline.tsx` — thêm `source` prop (thay vì hardcode `"quota_blocked"`) để reuse trên landing page
- Delete: `apps/web/src/app/components/email-capture-modal.tsx` — không còn được dùng ở đâu

## Implementation Steps

1. **Xóa modal khỏi GradingResults:**
   - Mở `apps/web/src/app/components/GradingResults.tsx`
   - Xóa dòng `import { EmailCaptureModal } from './email-capture-modal'`
   - Xóa JSX `<EmailCaptureModal />` (hoặc toàn bộ section render nó)

2. **Xóa inline form khỏi QuotaBlockedView:**
   - Mở `apps/web/src/app/components/quota-blocked-view.tsx`
   - Xóa import `EmailCaptureInline`
   - Xóa JSX `<EmailCaptureInline />`

3. **Refactor `email-capture-inline.tsx` — thêm source prop:**
   ```tsx
   interface EmailCaptureInlineProps {
     source: 'landing_page' | 'quota_blocked';
   }
   
   export function EmailCaptureInline({ source }: EmailCaptureInlineProps) {
     // thay 'quota_blocked' hardcode bằng source prop trong submit call
   }
   ```

4. **Xóa `email-capture-modal.tsx`:**
   - Verify không còn import nào trỏ đến file này sau bước 1
   - Xóa file: `rm apps/web/src/app/components/email-capture-modal.tsx`

5. Chạy compile: `pnpm --filter web build` hoặc `pnpm tsc --noEmit`

## Success Criteria

- [x] `GradingResults.tsx` không còn import/render `EmailCaptureModal`
- [x] `quota-blocked-view.tsx` không còn import/render `EmailCaptureInline`
- [x] `email-capture-modal.tsx` đã bị xóa
- [x] `email-capture-inline.tsx` nhận `source` prop thay vì hardcode
- [x] Compile không có lỗi

## Risk Assessment

- `email-capture-modal.tsx` bị xóa — cần verify không còn import nào khác trước khi xóa
  - Mitigation: chạy `grep -r "email-capture-modal" apps/web/src` trước khi xóa
