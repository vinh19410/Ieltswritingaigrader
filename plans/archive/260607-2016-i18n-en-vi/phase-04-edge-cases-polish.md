---
phase: 4
title: "Edge Cases & Polish"
status: completed
priority: P3
effort: "1d"
dependencies: [2, 3]
---

# Phase 4: Edge Cases & Polish

## Overview

Xử lý strings còn sót: toast notifications, error boundaries, quota banners, renewal reminders, subscription cards, profile forms. Final scan + typecheck + build verification.

## Related Code Files

- Modify: `apps/web/src/app/components/quota-blocked-view.tsx`
- Modify: `apps/web/src/app/components/quota-usage-banner.tsx`
- Modify: `apps/web/src/app/components/renewal-reminder-banner.tsx`
- Modify: `apps/web/src/app/components/subscription-status-card.tsx`
- Modify: `apps/web/src/app/components/subscription-payment-history.tsx`
- Modify: `apps/web/src/app/components/error-boundary-fallback.tsx`
- Modify: `apps/web/src/app/components/custom-profile-form.tsx`
- Modify: `apps/web/src/app/components/user-settings-form.tsx`
- Modify: `apps/web/src/app/components/checkout-countdown-timer.tsx`
- Modify: `apps/web/src/i18n/locales/{en,vi}/common.json` — add remaining keys

## Implementation Steps

### A. common.json additions

```json
// en additions
{
  "quota": {
    "blocked": {
      "title": "Daily limit reached",
      "desc": "You've used all {{limit}} free essays today. Upgrade to Pro for unlimited grading.",
      "upgradeCta": "Upgrade to Pro",
      "resetNote": "Free quota resets at midnight."
    },
    "banner": {
      "remaining": "{{remaining}} of {{total}} essays remaining today",
      "upgrade": "Upgrade for unlimited"
    }
  },
  "errorBoundary": {
    "title": "Something went wrong",
    "desc": "An unexpected error occurred. Please refresh the page.",
    "retry": "Refresh"
  },
  "renewal": {
    "expiringSoon": "Your Pro subscription expires in {{days}} days.",
    "renew": "Renew now"
  }
}
// vi additions
{
  "quota": {
    "blocked": {
      "title": "Đã đạt giới hạn ngày",
      "desc": "Bạn đã dùng hết {{limit}} bài miễn phí hôm nay. Nâng cấp Pro để chấm không giới hạn.",
      "upgradeCta": "Nâng cấp Pro",
      "resetNote": "Quota miễn phí reset lúc nửa đêm."
    },
    "banner": {
      "remaining": "Còn {{remaining}}/{{total}} bài hôm nay",
      "upgrade": "Nâng cấp không giới hạn"
    }
  },
  "errorBoundary": {
    "title": "Đã xảy ra lỗi",
    "desc": "Lỗi không mong muốn. Vui lòng tải lại trang.",
    "retry": "Tải lại"
  },
  "renewal": {
    "expiringSoon": "Gói Pro của bạn hết hạn sau {{days}} ngày.",
    "renew": "Gia hạn ngay"
  }
}
```

### B. Toast calls outside React tree

`toast()` calls gọi ngoài React component không dùng được `useTranslation` hook. Dùng `i18n.t()` trực tiếp:

```ts
import i18n from '../i18n'
// thay vì useTranslation hook:
toast.success(i18n.t('submission:toast.submitSuccess'))
```

### C. Final string scan

```bash
# Tìm hardcoded English sentences trong JSX (> 3 words)
grep -rn ">[A-Z][a-z]* [a-z]* [a-z]*" apps/web/src --include="*.tsx" | grep -v "//\|\.test\."
```

Review kết quả: migrate strings còn sót hoặc document tại sao giữ nguyên.

### D. Typecheck + build

```bash
pnpm --filter @writebuddy/web typecheck
pnpm --filter @writebuddy/web build
```

## Success Criteria

- [ ] Quota blocked/banner strings đúng ngôn ngữ
- [ ] Error boundary message đúng ngôn ngữ
- [ ] Renewal banner đúng ngôn ngữ
- [ ] `pnpm --filter @writebuddy/web typecheck` passes
- [ ] `pnpm --filter @writebuddy/web build` passes
- [ ] Manual smoke test: toggle EN↔VI, mọi visible UI strings đổi ngay

## Risk Assessment

- **Toast outside component**: cần `i18n.t()` trực tiếp thay vì hook — documented above
- **Missing keys**: i18next fallback sang `en` — không crash, nhưng dùng `saveMissing: true` trong dev để detect
