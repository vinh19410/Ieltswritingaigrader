---
phase: 2
title: "Update SubscriptionPlans UI component"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Update SubscriptionPlans UI component

## Overview

Replace the current 3-tier USD pricing cards with a 2-tier VND pricing layout (Free + Student), monthly/annual toggle, and Vietnamese copy. Hide B2B tab or show "Coming Soon".

## Requirements

- Functional: Show Free and Student tiers with VND pricing. Monthly/Annual toggle. B2B section hidden or muted.
- Non-functional: Responsive, matches existing design system. Vietnamese UI copy.

## Architecture

- Import `PRICING_TIERS` from contracts package for tier data.
- Add a `billingPeriod` state toggle (monthly/annual).
- Render 2 cards side by side on desktop, stacked on mobile.
- "Most Popular" badge on Student tier.

## Related Code Files

- Modify: `apps/web/src/app/components/SubscriptionPlans.tsx`

## Implementation Steps

1. Remove existing `b2cPlans` and `b2bPlans` arrays.
2. Import `PRICING_TIERS` from `@ielts-writing-ai-grader/contracts`.
3. Add billing period toggle state:
   ```tsx
   const [annual, setAnnual] = useState(false);
   ```
4. Render two pricing cards:
   - **Free card**: "Miễn phí", 0đ, 3 features, CTA "Bắt đầu ngay" (primary outline).
   - **Student card**: "Student", 59,000đ/tháng or 499,000đ/năm (~42k/tháng), highlighted with badge "Phổ biến nhất", CTA "Nâng cấp" (primary solid).
5. Annual toggle: simple switch/tabs showing monthly vs annual price with savings callout: "Tiết kiệm 30%".
6. Below cards: text "Tất cả gói bao gồm 7 ngày dùng thử miễn phí" (keep existing trial copy, localized).
7. Remove B2B `Tabs` component entirely. Add a small note at bottom: "Giải pháp cho trung tâm? Liên hệ chúng tôi" with mailto link.
8. CTA buttons: disabled with tooltip "Sắp ra mắt" until payment integration exists.

## Success Criteria

- [ ] Only 2 B2C tiers displayed (Free + Student)
- [ ] Prices shown in VND (59,000đ/tháng)
- [ ] Monthly/Annual toggle works
- [ ] Annual shows 499,000đ with savings badge
- [ ] No B2B pricing cards visible
- [ ] Vietnamese copy throughout
- [ ] Responsive on mobile
- [ ] Typecheck passes
