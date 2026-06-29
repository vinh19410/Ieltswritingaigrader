---
phase: 2
title: "Integrate guard into submit route"
status: pending
priority: P2
effort: "30m"
dependencies: [1]
---

# Phase 2: Integrate guard into submit route

## Overview

Modify the submit route to force-fetch quota and conditionally render `QuotaBlockedView` when remaining=0 instead of the essay form.

## Related Code Files

- Modify: `apps/web/src/routes/_app/submit.$questionId.tsx`
- Reference: `apps/web/src/app/server-state-query-options.ts` (quotaQueryOptions)

## Implementation Steps

1. In `submit.$questionId.tsx`, import `useSuspenseQuery` for quota (already imported) and `quotaQueryOptions`
2. Import `QuotaBlockedView` component
3. In both `QuestionSubmitView` and `CustomSubmitView`:
   - Add `useSuspenseQuery({ ...quotaQueryOptions(), staleTime: 0 })` to force fresh fetch
   - Check `data.remaining === 0` → render `<QuotaBlockedView resetAt={data.resetAt} />`
   - Otherwise → render existing `EssaySubmission` as before
4. Remove the existing `QuotaUsageBanner` conditional render (now redundant for quota=0 case — the full blocked view replaces it)
5. Keep `QuotaUsageBanner` for remaining=1 case (last warning) by checking quota in the normal flow
6. Update route `loader` option to prefetch quota with staleTime:0:
   ```ts
   loader: ({ context }) => {
     context.queryClient.ensureQueryData({ ...quotaQueryOptions(), staleTime: 0 });
   }
   ```
   This ensures quota is fetched before component renders (no flash)

## Edge Cases

- **No auth**: existing auth guard redirects to sign-in before quota check runs
- **Network error fetching quota**: Suspense errorComponent handles this; fallback allows submission (graceful degradation)
- **Custom submit view**: Same guard logic applies

## Success Criteria

- [ ] Navigate to `/submit/:id` with quota=0 → see QuotaBlockedView (no essay form)
- [ ] Navigate to `/submit/:id` with quota>0 → see EssaySubmission normally
- [ ] Navigate to `/submit/custom` with quota=0 → same blocked view
- [ ] No flash of essay form before blocked view appears
- [ ] QuotaUsageBanner still shows for remaining=1 warning state
- [ ] Existing grading mutation flow unchanged when quota>0
