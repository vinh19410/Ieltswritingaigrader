---
phase: 2
title: "Core UI Strings"
status: completed
priority: P1
effort: "2d"
dependencies: [1]
---

# Phase 2: Core UI Strings

## Overview

Extract và dịch strings từ các component high-visibility nhất: sidebar, landing page, onboarding wizard. Đây là những gì user thấy đầu tiên.

## Related Code Files

- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Modify: `apps/web/src/app/components/account-menu.tsx`
- Modify: `apps/web/src/app/components/landing-page.tsx`
- Modify: `apps/web/src/app/components/onboarding/onboarding-wizard.tsx`
- Modify: `apps/web/src/app/components/onboarding/step-choose-path.tsx`
- Modify: `apps/web/src/app/components/onboarding/step-current-band.tsx`
- Modify: `apps/web/src/app/components/onboarding/step-target-band.tsx`
- Modify: `apps/web/src/app/components/onboarding/step-entry-test.tsx`
- Modify: `apps/web/src/app/components/onboarding/step-completion.tsx`
- Modify: `apps/web/src/i18n/locales/{en,vi}/nav.json`
- Modify: `apps/web/src/i18n/locales/{en,vi}/onboarding.json`
- Modify: `apps/web/src/i18n/locales/{en,vi}/common.json`
- Modify: `apps/web/src/i18n/locales/{en,vi}/auth.json`

## Implementation Steps

### A. nav.json

```json
// en
{
  "brand": { "name": "IELTS Writing", "tagline": "AI Grader" },
  "items": {
    "questions": { "label": "Questions", "desc": "Pick a prompt" },
    "submissions": { "label": "My History", "desc": "Past essays" },
    "tracking": { "label": "Progress", "desc": "Error trends" },
    "leaderboard": { "label": "Leaderboard", "desc": "Top performers" }
  },
  "sidebar": {
    "currentBand": "Current Band",
    "essaysRemaining": "Essays Remaining",
    "upgradePro": "Upgrade to Pro"
  }
}
// vi
{
  "brand": { "name": "IELTS Writing", "tagline": "AI Chấm Bài" },
  "items": {
    "questions": { "label": "Câu hỏi", "desc": "Chọn đề bài" },
    "submissions": { "label": "Lịch sử", "desc": "Bài đã nộp" },
    "tracking": { "label": "Tiến độ", "desc": "Xu hướng lỗi" },
    "leaderboard": { "label": "Xếp hạng", "desc": "Top học viên" }
  },
  "sidebar": {
    "currentBand": "Band hiện tại",
    "essaysRemaining": "Bài còn lại",
    "upgradePro": "Nâng cấp Pro"
  }
}
```

### B. Migrate `app-sidebar-menu.tsx`

```tsx
const { t } = useTranslation('nav')
// "IELTS Writing" → t('brand.name')
// "AI Grader" → t('brand.tagline')
// item.label → t(`items.${item.value}.label`)
// item.description → t(`items.${item.value}.desc`)
// "Upgrade to Pro" → t('sidebar.upgradePro')
// "Current Band" → t('sidebar.currentBand')
// "Essays Remaining" → t('sidebar.essaysRemaining')
```

### C. auth.json — Landing page

Note: landing-page.tsx hiện đang có strings tiếng Việt hardcoded. Cần đổi thành EN base + VI translation:

```json
// en
{
  "landing": {
    "headline": "AI-powered IELTS Writing feedback in 30 seconds",
    "subheadline": "Detailed feedback across all 4 official IELTS criteria",
    "cta": "Start for free",
    "signIn": "Sign in",
    "signUp": "Sign up",
    "features": {
      "grading": { "title": "AI Grading", "desc": "Scored across 4 IELTS criteria: Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range" },
      "progress": { "title": "Track Progress", "desc": "View essay history and progress charts over time" },
      "drills": { "title": "Adaptive Practice", "desc": "Exercises tailored to your weak points" },
      "speed": { "title": "Instant Feedback", "desc": "Results in just 30 seconds" }
    }
  }
}
// vi
{
  "landing": {
    "headline": "AI chấm bài IELTS Writing trong 30 giây",
    "subheadline": "Nhận phản hồi chi tiết theo 4 tiêu chí IELTS chính thức",
    "cta": "Bắt đầu miễn phí",
    "signIn": "Đăng nhập",
    "signUp": "Đăng ký",
    "features": {
      "grading": { "title": "Chấm điểm AI", "desc": "Đánh giá theo 4 tiêu chí IELTS: Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range" },
      "progress": { "title": "Theo dõi tiến độ", "desc": "Xem lịch sử bài viết và biểu đồ tiến bộ theo thời gian" },
      "drills": { "title": "Luyện tập thích ứng", "desc": "Bài tập được tùy chỉnh dựa trên điểm yếu của bạn" },
      "speed": { "title": "Phản hồi tức thì", "desc": "Nhận kết quả chấm bài chỉ trong 30 giây" }
    }
  }
}
```

### D. onboarding.json

Scan `apps/web/src/app/components/onboarding/step-*.tsx` để extract strings. Cấu trúc:
```json
{
  "wizard": { "next": "Next", "back": "Back", "skip": "Skip", "finish": "Finish" },
  "choosePath": { "title": "...", "options": { ... } },
  "currentBand": { "title": "What's your current band?", "label": "Current band score" },
  "targetBand": { "title": "What's your target band?", "label": "Target band score" },
  "entryTest": { "title": "Quick entry test", "submit": "Submit" },
  "completion": { "title": "You're all set!", "cta": "Start practicing" }
}
```

### E. common.json — shared

```json
// en
{
  "actions": { "back": "Back", "next": "Next", "save": "Save", "cancel": "Cancel", "retry": "Retry", "close": "Close" },
  "status": { "loading": "Loading...", "error": "Something went wrong", "empty": "Nothing here yet" },
  "subscription": { "premium": "Premium", "free": "Free", "upgrade": "Upgrade to Pro" },
  "profile": { "title": "Profile", "signOut": "Sign out" },
  "language": { "switchToVi": "Tiếng Việt", "switchToEn": "English" }
}
// vi
{
  "actions": { "back": "Quay lại", "next": "Tiếp theo", "save": "Lưu", "cancel": "Hủy", "retry": "Thử lại", "close": "Đóng" },
  "status": { "loading": "Đang tải...", "error": "Đã xảy ra lỗi", "empty": "Chưa có gì ở đây" },
  "subscription": { "premium": "Premium", "free": "Miễn phí", "upgrade": "Nâng cấp Pro" },
  "profile": { "title": "Hồ sơ", "signOut": "Đăng xuất" },
  "language": { "switchToVi": "Tiếng Việt", "switchToEn": "English" }
}
```

## Success Criteria

- [ ] Sidebar labels hiển thị đúng ngôn ngữ khi toggle
- [ ] Landing page text đúng ngôn ngữ
- [ ] Onboarding wizard steps text đúng ngôn ngữ
- [ ] `pnpm --filter @writebuddy/web typecheck` passes

## Risk Assessment

- **Dynamic keys** (`items.${item.value}.label`): TypeScript không type-check — acceptable, i18next fallback bảo vệ runtime
- **Landing page** hiện mix VI hardcoded — cần replace về EN base rồi apply translation
