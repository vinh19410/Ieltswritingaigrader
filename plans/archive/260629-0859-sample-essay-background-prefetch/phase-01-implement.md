---
phase: 1
title: "Implement"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Implement

## Overview

Add a single `useEffect` to `EssaySubmission` that calls `queryClient.prefetchQuery` on mount and on question change. Update `handleSampleToggle` to check the cache first (`queryClient.getQueryData`) and skip `fetchQuery` when data is already present.

## Related Code Files

- Modify: `apps/web/src/app/components/EssaySubmission.tsx`

## Requirements

- Functional: background prefetch fires on mount/question-change for valid questions; toggle uses cache when warm
- Non-functional: zero UI change, no extra loading states, TypeScript strict

## Architecture

```
Mount / question change
  └─ canFetchSampleEssay? YES
       └─ queryClient.prefetchQuery(sampleEssayQueryOptions(id))  ← silent, no state

Toggle ON
  ├─ queryClient.getQueryData(["sample-essay", id]) → HIT
  │    └─ fillSampleSections() immediately, no isFetchingSample
  └─ MISS (prefetch still in-flight or failed)
       └─ existing fetchQuery path → isFetchingSample spinner as before
```

`sampleEssayQueryOptions` already has `staleTime: Infinity` and `enabled: false`.  
`prefetchQuery` respects `staleTime` — if the cache is fresh, it's a no-op.

## Implementation Steps

1. **Add `fetchSampleEssay` type import** — `EssaySubmission.tsx` already imports from `../server-state-query-options`; add a type-only import of `fetchSampleEssay` from `../api-client` so `Awaited<ReturnType<typeof fetchSampleEssay>>` resolves correctly:

```tsx
import type { fetchSampleEssay } from "../api-client";
```

2. **Add background prefetch effect** — after the existing question-change effect (line ~88), insert:

```tsx
// Background prefetch so toggle feels instant when cache is warm
useEffect(() => {
  if (!canFetchSampleEssay(selectedQuestion) || !enableSampleMode || isRevision) return;
  void queryClient.prefetchQuery(sampleEssayQueryOptions(selectedQuestion.id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [selectedQuestion?.id]);
```

   - Guards match `showSampleSwitch` logic: skip for custom, fallback, revision, or disabled sample mode.
   - `void` the promise — errors are silently ignored; `fetchQuery` in `handleSampleToggle` will retry if needed.

2. **Update `handleSampleToggle` to use cache when available** — replace the `setIsFetchingSample(true)` block with a cache-first path:

```tsx
const handleSampleToggle = async (on: boolean) => {
  if (!canFetchSampleEssay(selectedQuestion) || isFetchingSample) return;

  if (!on) {
    if (userSectionsSnapshot.current) {
      handleSectionsChange(cloneSections(userSectionsSnapshot.current));
    }
    userSectionsSnapshot.current = null;
    setIsSampleMode(false);
    return;
  }

  userSectionsSnapshot.current = cloneSections(sections);
  const requestId = sampleRequestId.current + 1;
  sampleRequestId.current = requestId;
  setIsSampleMode(true);

  // Use cache if background prefetch already finished
  const cached = queryClient.getQueryData<Awaited<ReturnType<typeof fetchSampleEssay>>>(
    sampleEssayQueryOptions(selectedQuestion.id).queryKey
  );
  if (cached) {
    handleSectionsChange(fillSampleSections(taskType, cached.sections));
    return;
  }

  setIsFetchingSample(true);
  try {
    const data = await queryClient.fetchQuery(sampleEssayQueryOptions(selectedQuestion.id));
    if (sampleRequestId.current !== requestId) return;
    handleSectionsChange(fillSampleSections(taskType, data.sections));
  } catch {
    if (sampleRequestId.current !== requestId) return;
    if (userSectionsSnapshot.current) {
      handleSectionsChange(cloneSections(userSectionsSnapshot.current));
    }
    userSectionsSnapshot.current = null;
    setIsSampleMode(false);
    toast.error(t('sampleFetchError'));
  } finally {
    if (sampleRequestId.current === requestId) {
      setIsFetchingSample(false);
    }
  }
};
```

   Key differences from current code:
   - `setIsSampleMode(true)` moves before the cache check (consistent state before any branch).
   - `getQueryData` check: if hit, apply directly — no `isFetchingSample`, no spinner.
   - If miss, fall through to `fetchQuery` exactly as before.

## Success Criteria

- [x] `prefetchQuery` called on mount for valid question, not called for custom/fallback/revision
- [x] Toggling sample mode after prefetch completes shows no loading spinner
- [x] Toggling sample mode before prefetch completes shows spinner as before
- [x] Question change resets sample mode AND triggers a new prefetch
- [x] TypeScript compiles without errors (`pnpm run typecheck`)

## Completion Notes

- Added guarded background prefetch effect keyed by selected question id.
- Added cache-first toggle path before `isFetchingSample` is set.
- Preserved cold-cache `fetchQuery`, draft restore, request-id guard, and toast fallback behavior.

## Risk Assessment

- **Race on question change**: existing `sampleRequestId` ref already guards stale fetches; prefetch results land in TQ cache keyed by question id, so a stale prefetch for the previous question is simply ignored on toggle.
- **Memory**: `staleTime: Infinity` means the cache entry lives for the session — acceptable for essay content.
- **Error in prefetch**: silently swallowed; `fetchQuery` in toggle retries. No user-visible degradation.
