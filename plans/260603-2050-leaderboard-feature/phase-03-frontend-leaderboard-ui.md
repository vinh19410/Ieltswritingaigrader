# Phase 3 — Frontend Leaderboard UI

## Context Links
- Parent: `plan.md`
- Depends on: `phase-02-backend-leaderboard-module.md`
- Existing route: `apps/web/src/routes/_app/leaderboard.tsx`
- Query options pattern: `apps/web/src/app/server-state-query-options.ts`
- API client: `apps/web/src/app/api-client.ts`
- UI components: `apps/web/src/app/components/ui/`

## Overview
- Priority: Medium
- Status: pending
- Replace "Coming soon" placeholder with full leaderboard UI: tabs, filters, ranked table, current user highlight, pagination.

## Requirements

**Functional:**
- 3 tabs: Highest Band, Most Improved, Most Active
- Period filter: Weekly / Monthly / All-time (default: Monthly)
- Task filter: All / Task 1 / Task 2 (default: All)
- Table with columns: Rank, User (avatar + name), Score/Value, Submissions
- Current user row highlighted (sticky or inline with different bg)
- Pagination: 20 per page, prev/next buttons
- Loading skeleton while fetching
- Empty state when no data

**Non-functional:**
- Responsive: table on desktop, card list on mobile
- Follow existing shadcn/Tailwind patterns
- Use TanStack Query for data fetching with proper query keys

## Architecture

```
leaderboard.tsx (route)
├── LeaderboardFilters (tabs + period/task dropdowns)
├── LeaderboardTable (ranked entries)
│   ├── LeaderboardRow (per entry)
│   └── CurrentUserRow (highlighted)
└── LeaderboardPagination (prev/next)
```

Component kept in single file unless exceeds 200 lines — split into `components/leaderboard/` if needed.

## Related Code Files

**Modify:**
- `apps/web/src/routes/_app/leaderboard.tsx` — replace placeholder
- `apps/web/src/app/api-client.ts` — add `getLeaderboard()` method
- `apps/web/src/app/server-state-query-options.ts` — add leaderboard query options

**Create (if modularization needed):**
- `apps/web/src/app/components/leaderboard/leaderboard-table.tsx`
- `apps/web/src/app/components/leaderboard/leaderboard-filters.tsx`

## Implementation Steps

1. Add API client method in `api-client.ts`:
   - `getLeaderboard(params: LeaderboardQuery): Promise<LeaderboardResponse>`
   - URL: `${baseUrl}/leaderboard?${searchParams}`

2. Add query options in `server-state-query-options.ts`:
   - `leaderboardQueryOptions(params)` with queryKey: `['leaderboard', tab, period, task, skip]`
   - staleTime: 60_000 (1 min client-side, server caches 5 min)

3. Rewrite `leaderboard.tsx`:
   - State: tab, period, task, page (URL search params via TanStack Router)
   - useSuspenseQuery or useQuery with leaderboardQueryOptions
   - Tab component (shadcn Tabs): Highest Band | Most Improved | Most Active
   - Filter row: period Select + task ToggleGroup
   - Table rendering with rank medals (1st/2nd/3rd), avatar, name, value, submissions
   - Current user banner/row if not in current page
   - Pagination with total count

4. Styling:
   - Use existing `Table`, `Tabs`, `Select`, `Avatar`, `Badge` from shadcn ui
   - Medal icons: 🥇🥈🥉 for top 3 or lucide Trophy icon
   - Current user row: `bg-primary/5 border-l-2 border-primary`
   - Mobile: stack columns or use card layout below sm breakpoint

5. Empty states:
   - No data: "Be the first to submit an essay and appear on the leaderboard!"
   - Loading: skeleton rows (4-5 placeholder rows)

## Todo

- [ ] Add getLeaderboard to api-client
- [ ] Add leaderboard query options
- [ ] Replace leaderboard route with full UI
- [ ] Implement tab navigation
- [ ] Implement period + task filters
- [ ] Implement ranked table with avatars
- [ ] Implement current user highlight
- [ ] Implement pagination
- [ ] Add loading/empty states
- [ ] Test responsive layout

## Success Criteria
- Leaderboard page loads and displays ranked users
- Tabs switch between 3 ranking modes
- Filters update results (period + task)
- Current user highlighted in list
- Pagination works
- Responsive on mobile
- No TypeScript errors

## Risk Assessment
| Risk | Mitigation |
|------|-----------|
| Large avatar images slow page | Use Clerk thumbnail URL (small size) |
| Frequent tab/filter switching → many requests | TanStack Query deduplication + staleTime |
| Empty leaderboard for new app | Meaningful empty state + encourage submission |

## Next Steps
- Phase 4: integration testing and polish
