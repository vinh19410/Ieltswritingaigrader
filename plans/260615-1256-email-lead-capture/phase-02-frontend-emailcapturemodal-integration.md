---
phase: 2
title: "Frontend EmailCaptureModal + integration"
status: completed
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Frontend EmailCaptureModal + integration

## Overview

Build a reusable `EmailCaptureModal` component and wire it into two trigger points:
1. `GradingResults` — auto-open once after first grading result (unauthenticated users only)
2. `QuotaBlockedView` — show inline form under the upgrade CTA

Suppress after first successful submit via `localStorage` key `wb_email_captured`.

## Requirements

- Functional:
  - Modal shows once per browser session (localStorage suppression)
  - Only shown to unauthenticated users (skip if Clerk `useUser().isSignedIn`)
  - Email input with basic client-side validation
  - Loading state during submit, success state after
  - i18n strings in `vi` and `en` common namespace
- Non-functional:
  - Uses existing shadcn/ui `Dialog` + `Input` + `Button` components
  - No new dependencies

## Architecture

```
GradingResults
  └── EmailCaptureModal (auto-open, source="post_grading")

QuotaBlockedView
  └── EmailCaptureInline (inline form, source="quota_blocked")
```

Shared hook `useEmailCapture`:
- `shouldShow`: `!isSignedIn && !localStorage.getItem('wb_email_captured')`
- `submit(email, source)`: calls `POST /email-leads`, sets localStorage on success

## Related Code Files

- Create: `apps/web/src/app/components/email-capture-modal.tsx`
- Create: `apps/web/src/app/components/email-capture-inline.tsx`
- Create: `apps/web/src/app/hooks/use-email-capture.ts`
- Modify: `apps/web/src/app/components/GradingResults.tsx` — add modal trigger
- Modify: `apps/web/src/app/components/quota-blocked-view.tsx` — add inline form
- Modify: `apps/web/src/i18n/locales/vi/common.json` — add `emailCapture.*` keys
- Modify: `apps/web/src/i18n/locales/en/common.json` — add `emailCapture.*` keys

## i18n Keys to Add

```json
"emailCapture": {
  "modal.title": "Lưu kết quả của bạn",
  "modal.desc": "Nhập email để nhận kết quả + tips IELTS hàng tuần miễn phí.",
  "inline.title": "Nhận nhắc nhở ngày mai",
  "inline.desc": "Nhập email — chúng tôi sẽ nhắc bạn khi quota reset.",
  "placeholder": "email@example.com",
  "cta": "Gửi",
  "success": "Đã lưu! Kiểm tra email của bạn.",
  "skip": "Bỏ qua"
}
```

(EN equivalents in `en/common.json`)

## Implementation Steps

1. Create `apps/web/src/app/hooks/use-email-capture.ts`:
   ```ts
   const LS_KEY = 'wb_email_captured';
   const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:9001';
   export function useEmailCapture() {
     const { isSignedIn, isLoaded } = useUser();
     const shouldShow = isLoaded && !isSignedIn && !localStorage.getItem(LS_KEY);
     const [submitted, setSubmitted] = useState(false);
     async function submit(email: string, source: string) {
       await fetch(`${API_BASE_URL}/email-leads`, {
         method: 'POST',
         body: JSON.stringify({ email, source }),
         headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
       });
       localStorage.setItem(LS_KEY, '1');
       setSubmitted(true);
     }
     return { shouldShow, submitted, submit };
   }
   ```

2. Create `apps/web/src/app/components/email-capture-modal.tsx`:
   - Uses shadcn `Dialog` (controlled open state)
   - Auto-opens **after 3-second delay** on mount if `shouldShow === true` (use `setTimeout` in `useEffect`)
   - Email input, submit button, success message, skip link
   - `source="post_grading"`
   - No consent checkbox — modal copy explains purpose

3. Create `apps/web/src/app/components/email-capture-inline.tsx`:
   - Inline (no modal), renders below CTA in quota-blocked view
   - Same form logic, `source="quota_blocked"`

4. Modify `GradingResults.tsx`:
   - Import and render `<EmailCaptureModal />` at bottom of component
   - Only render for unauthenticated flow (hook handles guard)

5. Modify `quota-blocked-view.tsx`:
   - Add `<EmailCaptureInline />` below existing upgrade button
   - Only render when `!hasActiveSub`

6. Add i18n keys to both `vi/common.json` and `en/common.json`

7. Verify API base URL: check how other fetch calls are made in the codebase (likely `VITE_API_URL` env) and use the same pattern

## Success Criteria

- [ ] Modal auto-opens on grading results page for unauthenticated user
- [ ] Modal does NOT open if `wb_email_captured` key exists in localStorage
- [ ] Modal does NOT open if user is signed in
- [ ] Inline form shows in quota-blocked view for non-subscribers
- [ ] Submit sends `POST /email-leads` with correct source
- [ ] After submit: success message shown, localStorage set, modal/form hidden
- [ ] Both VI and EN strings display correctly
- [ ] No console errors

## Risk Assessment

- Clerk `useUser()` may return `isSignedIn: undefined` during loading — guard with `isLoaded` check to avoid flash
- API base URL pattern must match existing fetch calls (check `VITE_API_URL`)
