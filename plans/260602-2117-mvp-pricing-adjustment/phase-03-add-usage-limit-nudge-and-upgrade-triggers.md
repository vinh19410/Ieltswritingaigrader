---
phase: 3
title: "Add usage limit nudge and upgrade triggers"
status: pending
priority: P2
effort: "2h"
dependencies: [1]
---

# Phase 3: Add usage limit nudge and upgrade triggers

## Overview

Add UI nudges that show remaining daily gradings and prompt upgrade when limit is hit. This is the primary Free→Paid conversion trigger.

## Requirements

- Functional: Show remaining count after each grading. Show warning at 1 remaining. Show upgrade CTA when quota exceeded.
- Non-functional: Non-intrusive UX — banner/toast, not blocking modal.

## Architecture

API already returns `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers in the grading response. Web app needs to read these and display state.

```
[Grading API response]
  → headers: X-RateLimit-Remaining, X-RateLimit-Reset
  → Web reads headers via TanStack Query onSuccess
  → Zustand store: { remaining: number, resetAt: string }
  → UI: QuotaBanner component
```

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx` (add banner)
- Create: `apps/web/src/app/components/quota-usage-banner.tsx`
- Modify: Zustand store (add quota slice) or use a local query state

## Implementation Steps

1. Create `quota-usage-banner.tsx` component:
   - Props: `{ remaining: number; resetAt: string; total: number }`
   - States:
     - `remaining > 1`: subtle text "Còn {remaining}/{total} lượt chấm hôm nay"
     - `remaining === 1`: yellow warning "Còn 1 lượt cuối! Nâng cấp để chấm không giới hạn"
     - `remaining === 0`: red banner "Đã hết lượt chấm hôm nay. Nâng cấp Student chỉ 59,000đ/tháng" + CTA button to /plans

2. Read rate-limit headers from grading mutation response:
   - TanStack Query `useMutation` onSuccess callback can access response headers.
   - Store in component state or lightweight Zustand slice.

3. Display `QuotaUsageBanner` above or below `GradingResults`.

4. When API returns 429 (QUOTA_EXCEEDED):
   - Parse response body `{ code: 'QUOTA_EXCEEDED', remaining: 0, resetAt }`
   - Show full-page-width upgrade CTA instead of grading result
   - Include countdown to reset: "Lượt chấm miễn phí sẽ reset lúc {time}"

## Success Criteria

- [ ] Banner shows remaining count after successful grading
- [ ] Yellow warning at 1 remaining
- [ ] Red upgrade CTA at 0 remaining / 429 response
- [ ] Link to /plans route works
- [ ] Reset time displayed in user's timezone (ICT)
- [ ] Non-blocking UX — user can still navigate
