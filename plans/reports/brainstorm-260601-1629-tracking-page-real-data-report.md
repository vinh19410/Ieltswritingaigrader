# Brainstorm: Tracking Page — Replace Hardcoded Data with Real User Progress

## Problem Statement
Page `/tracking` (`ErrorTracking.tsx`) renders fully static/mock data. Need to wire it to real user practice data from `essays` + `grading_results` MongoDB collections.

## Requirements

| # | Requirement | Source |
|---|-------------|--------|
| 1 | Keep existing UI structure (3 tabs + overview cards), replace hardcoded data | User confirmed |
| 2 | Empty state with CTA when user has 0 submissions | User confirmed |
| 3 | User can set target band (4.0–9.0) in a settings page | User confirmed |
| 4 | Pre-computed aggregation + cache strategy | User confirmed |
| 5 | Band Progress chart shows all-time data | User confirmed |

## Existing Data Available

- `essays`: userId, task, type, wordCount, submittedAt, questionId
- `grading_results`: userId, essayId, overallBand, taskResponse, coherenceCohesion, lexicalResource, grammaticalRange, errors[], gradedAt
- Indexes already support `{ userId: 1, gradedAt: -1 }` queries

## Agreed Solution

### Architecture

```
[Submission graded] → update pre-computed stats in `user_progress_stats` collection
                    ↓
GET /tracking/progress → read from `user_progress_stats` → return to frontend
                    ↓
ErrorTracking.tsx → useSuspenseQuery → render real data
```

### Backend Changes (apps/api)

1. **New collection: `user_progress_stats`**
   - One document per user, updated after each grading completes
   - Fields: overallBand (latest), firstBand, bandHistory[], errorBreakdown[], criteriaHistory[], totalSubmissions, lastUpdatedAt

2. **New collection: `user_settings`**
   - Fields: userId (unique), targetBand (number 4.0-9.0 step 0.5), updatedAt

3. **New module: `tracking`**
   - `GET /tracking/progress` — returns pre-computed stats for authenticated user
   - Recompute logic triggered after grading completes (in `grading.service.ts`)

4. **New module: `user-settings`**
   - `GET /user-settings` — get user settings
   - `PATCH /user-settings` — update targetBand

5. **Stats recomputation** — triggered in `grading.service.ts` after successful grade save:
   - Fetch all user's grading_results (sorted by gradedAt)
   - Compute: bandHistory, errorBreakdown aggregation, criteria averages over time
   - Upsert into `user_progress_stats`

### Contracts (packages/contracts)

- `tracking-contracts.ts`: TrackingProgressResponse schema (Zod)
- `user-settings-contracts.ts`: UserSettings, UpdateUserSettingsRequest schemas

### Frontend Changes (apps/web)

- `api-client.ts`: add `fetchTrackingProgress()`, `fetchUserSettings()`, `updateUserSettings()`
- `server-state-query-options.ts`: add query options for tracking + settings
- `ErrorTracking.tsx`: replace hardcoded data with query data, add loading/empty states
- Empty state component: message + CTA link to practice page
- Settings page: add target band selector (dropdown 4.0–9.0)

### Response Shape (tracking/progress)

```ts
{
  overallBand: number;          // latest band score
  bandImprovement: number;      // latest - first
  totalSubmissions: number;
  totalErrors: number;          // sum of all error counts
  errorReduction: number;       // % change recent vs early
  targetBand: number | null;    // from user_settings
  targetProgress: number;       // % toward target (0-100)
  errorBreakdown: Array<{ category: string; count: number; percentage: number }>;
  bandHistory: Array<{ date: string; band: number }>;
  criteriaProgress: Array<{ name: string; current: number; previous: number }>;
}
```

## Scope Boundary (OUT)

- No UI redesign
- No time-range filter (all-time only)
- No real-time WebSocket updates
- No leaderboard/comparison features
- Settings page: only target band for now (expandable later)

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Stats stale if recompute fails | Fallback: compute on-the-fly if stats doc missing/stale |
| First-time user has no stats doc | Empty state UI handles gracefully |
| Large bandHistory array for heavy users | Cap at last 100 entries in response |

## Implementation Order

1. Contracts (types first)
2. Backend: user-settings module
3. Backend: tracking module + stats recomputation
4. Frontend: API client + query options
5. Frontend: wire ErrorTracking component
6. Frontend: empty state + settings page target band

## Success Criteria

- Tracking page shows real band scores matching user's grading history
- Error breakdown reflects actual grammar errors from grading results
- Band progress chart plots real historical data points
- New user sees empty state with CTA
- User can set target band in settings, reflected on tracking page
