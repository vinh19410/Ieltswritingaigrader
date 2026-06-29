---
phase: 3
title: "Wire Frontend to Real API"
status: pending
priority: P1
effort: "1h"
dependencies: [1, 2]
---

# Phase 3: Wire Frontend to Real API

## Overview
Replace `generateMockGrading()` call with real API call to `POST /grading`. Add loading state while waiting for AI response. Update `GradingResult` type to use contract type.

## Requirements
- Frontend calls real API instead of mock function
- Loading spinner shown during grading (5-15s expected)
- Error handling for API failures
- `GradingResult` type sourced from contracts package

## Related Code Files
- Modify: `apps/web/src/app/api-client.ts` — add `submitForGrading()`
- Modify: `apps/web/src/app/app-shell.tsx` — replace mock with API call, add loading state
- Modify: `apps/web/src/app/app-flow-context.tsx` — update type + add `isGrading` state
- Delete: `apps/web/src/app/components/mockData.ts` (no longer needed)

## Implementation Steps

### 1. Add API function in `api-client.ts`
```typescript
export async function submitForGrading(essay: EssaySubmission): Promise<GradingResponse> {
  const res = await fetch(`${API_BASE_URL}/grading`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ essay }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `Grading failed: ${res.status}`)
  }
  return res.json()
}
```

### 2. Update `app-flow-context.tsx`
- Import `GradingResponse` from contracts instead of deriving from mock
- Add `isGrading: boolean` to context value
- Export `GradingResult` as alias for `GradingResponse` (or use directly)

### 3. Update `app-shell.tsx`
- Remove `generateMockGrading` import
- Add `isGrading` state (`useState<boolean>(false)`)
- Make `handleEssaySubmit` async:
  - Set `isGrading(true)`
  - Call `submitForGrading(essay)`
  - Set result on success, navigate to `/results`
  - Handle error (show toast or alert)
  - Set `isGrading(false)` in finally
- Pass `isGrading` through context

### 4. Add loading state in `EssaySubmission`
- Read `isGrading` from context
- Disable submit button + show spinner when `isGrading === true`
- Show "Đang chấm điểm..." text

### 5. Delete `mockData.ts`
- Remove file entirely
- Verify no other imports reference it

## Success Criteria
- [ ] Submit button calls real API
- [ ] Loading spinner visible during grading
- [ ] Results page shows AI-generated scores
- [ ] Error state handled (network failure, API error)
- [ ] `mockData.ts` removed
- [ ] `pnpm build` passes for web package
- [ ] No TypeScript errors

## Risk Assessment
- CORS: API already has CORS enabled (verified in NestJS main.ts)
- Long response time: loading state covers this UX-wise
