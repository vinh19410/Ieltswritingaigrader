---
phase: 4
title: "Update Frontend Polling + Queued State"
status: pending
priority: P1
effort: "3h"
dependencies: [3]
---

# Phase 4: Update Frontend Polling + Queued State

## Overview

Update FE `submitForGrading` to handle the new envelope response. When status is "queued", show a waiting UI and poll `GET /grading/:jobId` until result is ready.

## Requirements

- Functional: handle all 3 response statuses (`completed`, `queued`, `rejected`); poll with 10s interval; show progress indicator during queue wait
- Non-functional: abort polling on navigation away; no UX degradation for instant path

## Architecture

```
submitForGrading()
  → response.status === "completed" → same as before (show result)
  → response.status === "queued" → enter polling mode:
      show "Bài đang được chấm, kết quả sẽ có trong ~Xp"
      poll GET /grading/:jobId every 10s
      when "completed" → show result
      when "failed" → show error + retry option
  → response.status === "rejected" → show "Hết quota hôm nay" + reset time
```

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` (handle envelope, add `pollGradingJob`)
- Modify: `apps/web/src/app/app-flow-store.ts` (add queued state)
- Modify: `apps/web/src/routes/_app/results.tsx` (show polling UI)
- Modify: `packages/contracts/src/grading-contracts.ts` (export envelope types for FE)

## Implementation Steps

1. Add to `api-client.ts`:
   ```ts
   export async function pollGradingJob(jobId: string): Promise<GradingJobStatus> {
     const authHeaders = await getAuthHeaders()
     const res = await fetch(`${API_BASE_URL}/grading/${jobId}`, { headers: authHeaders })
     if (!res.ok) throw new Error(`Poll failed: ${res.status}`)
     return res.json()
   }
   ```
2. Update `submitForGrading` return type:
   - Parse response body → check `status` field
   - If `"completed"` → return `{ data: result, quota }` (same as current)
   - If `"queued"` → return `{ queued: true, jobId, estimatedWaitMinutes }`
   - If `"rejected"` → throw `QuotaExceededError` (same as current 429 handling)
3. Update `app-flow-store.ts`:
   - Add state: `gradingJobId: string | null`, `gradingPolling: boolean`
   - Add action: `startPolling(jobId)`, `stopPolling()`, `setGradingResult(result)`
4. Update results page (`results.tsx`):
   - If `gradingPolling` → show "Đang chấm bài..." card with countdown/spinner
   - Use `useEffect` with `setInterval(10000)` to poll
   - Cleanup interval on unmount or when result arrives
   - On "completed" → call `setGradingResult(result)` → render existing result view
   - On "failed" → show error with "Thử lại" button
5. Handle edge cases:
   - User refreshes during poll → store `jobId` in sessionStorage, resume polling
   - Timeout after 10 minutes → show "Quá thời gian, vui lòng thử lại"
6. Typecheck: `pnpm --filter @writebuddy/web typecheck`

## Success Criteria

- [ ] Instant grading (under threshold) works exactly as before — no UX change
- [ ] Queued grading shows waiting state with estimated time
- [ ] Poll resolves to result within expected delay + processing time
- [ ] Failed jobs show error with retry option
- [ ] Polling stops on navigation/unmount (no memory leak)
- [ ] Rejected (over soft cap) shows quota exceeded message
- [ ] Typecheck passes

## Risk Assessment

- Poll too frequent → 10s interval is safe; endpoint is lightweight MongoDB read
- User leaves and comes back → sessionStorage jobId resumption handles this
- Network errors during poll → retry silently, show error after 3 consecutive failures
