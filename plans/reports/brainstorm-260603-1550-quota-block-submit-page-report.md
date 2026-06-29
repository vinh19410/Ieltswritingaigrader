# Brainstorm: Block Submit Page When Quota Exhausted

## Problem Statement

Free user (3 lượt/ngày) hết quota nhưng vẫn navigate được vào `/submit/:questionId`, viết essay xong mới bị chặn khi bấm "Chấm điểm" (nhận toast lỗi). UX tệ — user mất thời gian viết rồi mới biết không submit được.

## Requirements

- **Expected output**: Khi user hết quota navigate vào submit page → thấy full-page blocked view thay vì form viết bài
- **Acceptance criteria**:
  - quota=0 → render `QuotaBlockedView` (message + countdown reset + CTA → /plans + back link)
  - quota>0 → render `EssaySubmission` bình thường
  - Quota được force refetch khi vào route (không dùng stale cache)
  - Trang /questions không thay đổi
- **Scope boundary**: Không sửa trang /questions, không sửa trang /plans, không implement payment flow
- **Constraints**: Dùng hệ thống quota hiện có (Zustand store + React Query + GET /quota API)

## Chosen Approach: Route-level Guard Component

```
User click đề → navigate /submit/:questionId → route loader refetch quota
  ├── remaining > 0 → render EssaySubmission (unchanged)
  └── remaining === 0 → render QuotaBlockedView
```

### QuotaBlockedView Content

- Lock icon / illustration
- "Bạn đã hết 3 lượt chấm miễn phí hôm nay"
- Countdown: "Lượt mới vào lúc HH:MM ngày DD/MM"
- CTA primary: "Nâng cấp để chấm không giới hạn" → `/plans`
- Secondary link: "← Quay lại danh sách đề" → `/questions`

### Technical Implementation

| Touchpoint | Change |
|-----------|--------|
| `apps/web/src/routes/_app/submit.$questionId.tsx` | Add `ensureQueryData` with staleTime:0 for quota; conditional render based on remaining |
| New: `apps/web/src/app/components/quota-blocked-view.tsx` | ~50-line component: lock icon, message, countdown timer, CTA button, back link |
| `apps/web/src/app/server-state-query-options.ts` | No change needed — `quotaQueryOptions()` already exists |

### Quota Freshness Strategy

- Route loader calls `queryClient.ensureQueryData(quotaQueryOptions())` with `staleTime: 0` override
- Ensures every navigation to submit page gets fresh quota from API
- Avoids race condition: quota resets at midnight but cached data says 0

### Edge Cases

- **Quota resets while on blocked view**: User must re-navigate (acceptable — countdown shows exact time)
- **Network error on quota fetch**: Fallback to cached data; if no cache, show loading then check
- **Direct URL access**: Same flow — route loader runs regardless of entry method

## Rejected Alternative

**Approach B — Redirect to /plans**: Abrupt UX, user loses context, trang /plans đang show "Sắp ra mắt" nên redirect tới đó gây confusion.

## Risks

| Risk | Mitigation |
|------|-----------|
| Flash of form before blocked view | Use Suspense/loader — quota resolves before render |
| Stale quota allowing form then 429 on submit | Force refetch eliminates this |

## Next Steps

- Implement `QuotaBlockedView` component
- Modify submit route to conditional render
- Test: exhaust quota → navigate to submit → verify blocked view appears
