---
phase: 4
title: "Frontend API + Query"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 4: Frontend API + Query

## Overview

Add API client functions and TanStack Query options for tracking progress and user settings endpoints.

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/server-state-query-options.ts`

## Implementation Steps

1. Add to `api-client.ts`:
   ```ts
   export async function fetchTrackingProgress(options: FetchOptions = {}): Promise<TrackingProgressResponse> {
     const authHeaders = await getAuthHeaders()
     const res = await fetch(`${API_BASE_URL}/tracking/progress`, {
       headers: authHeaders,
       signal: options.signal,
     })
     if (!res.ok) {
       const err = await res.json().catch(() => ({}))
       throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
     }
     return res.json()
   }

   export async function fetchUserSettings(options: FetchOptions = {}): Promise<UserSettings> {
     const authHeaders = await getAuthHeaders()
     const res = await fetch(`${API_BASE_URL}/user-settings`, {
       headers: authHeaders,
       signal: options.signal,
     })
     if (!res.ok) {
       const err = await res.json().catch(() => ({}))
       throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
     }
     return res.json()
   }

   export async function updateUserSettings(data: UpdateUserSettingsRequest): Promise<UserSettings> {
     const authHeaders = await getAuthHeaders()
     const res = await fetch(`${API_BASE_URL}/user-settings`, {
       method: 'PATCH',
       headers: { 'Content-Type': 'application/json', ...authHeaders },
       body: JSON.stringify(data),
     })
     if (!res.ok) {
       const err = await res.json().catch(() => ({}))
       throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
     }
     return res.json()
   }
   ```

2. Add to `server-state-query-options.ts` (use **function** pattern matching existing codebase):
   ```ts
   export function trackingProgressQueryOptions() {
     return queryOptions({
       queryKey: ['tracking', 'progress'] as const,
       queryFn: ({ signal }) => fetchTrackingProgress({ signal }),
       retry: false,
       staleTime: 60 * 1000,
     })
   }

   export function userSettingsQueryOptions() {
     return queryOptions({
       queryKey: ['user-settings'] as const,
       queryFn: ({ signal }) => fetchUserSettings({ signal }),
       retry: false,
       staleTime: 5 * 60 * 1000,
     })
   }
   ```

3. Import types from `@ielts-writing-ai-grader/contracts` in api-client.ts

<!-- Red Team: Fixed to function pattern, added staleTime/retry, parse error body on failure -->

## Success Criteria

- [ ] `pnpm --filter @ielts-writing-ai-grader/web run typecheck` passes
- [ ] Query options use function pattern matching existing codebase conventions
- [ ] Error responses parse body for user-safe message (matching grading endpoint pattern)
