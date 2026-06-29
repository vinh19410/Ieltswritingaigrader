---
phase: 1
title: "Create QuotaBlockedView component"
status: pending
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Create QuotaBlockedView component

## Overview

Create a full-page blocked view component that replaces the essay form when user has 0 remaining quota.

## Requirements

- Lock icon + message: "Bạn đã hết 3 lượt chấm miễn phí hôm nay"
- Countdown showing reset time: "Lượt mới vào lúc HH:MM ngày DD/MM"
- Primary CTA button → `/plans`: "Nâng cấp để chấm không giới hạn"
- Secondary link → `/questions`: "← Quay lại danh sách đề"
- Responsive, centered layout
- Dark mode support

## Related Code Files

- Create: `apps/web/src/app/components/quota-blocked-view.tsx`
- Reference: `apps/web/src/app/components/quota-usage-banner.tsx` (reuse `formatResetTime` pattern)

## Implementation Steps

1. Create `apps/web/src/app/components/quota-blocked-view.tsx`
2. Import `Lock` icon from lucide-react, `Button` from ui, `Link` from TanStack Router
3. Accept prop `resetAt: string` (ISO date string from quota API)
4. Render centered card layout:
   - Lock icon (large, muted)
   - Heading: "Đã hết lượt chấm hôm nay"
   - Subtext: "Bạn đã sử dụng hết 3 lượt chấm miễn phí. Lượt mới vào lúc {HH:MM} ngày {DD/MM}."
   - Primary Button (Link to `/plans`): "Nâng cấp để chấm không giới hạn"
   - Text link (Link to `/questions`): "← Quay lại danh sách đề"
5. Format reset time using `toLocaleString("vi-VN")` with Asia/Ho_Chi_Minh timezone

## Success Criteria

- [ ] Component renders with all content elements
- [ ] Reset time displays correctly in VN timezone
- [ ] CTA links to `/plans`, back link to `/questions`
- [ ] Looks good on mobile and desktop
- [ ] Dark mode compatible
