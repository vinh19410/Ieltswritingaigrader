# Phase 4 — Integration Testing & Polish

## Context Links
- Parent: `plan.md`
- Depends on: `phase-02-backend-leaderboard-module.md`, `phase-03-frontend-leaderboard-ui.md`

## Overview
- Priority: Medium
- Status: pending
- End-to-end verification, edge case handling, performance check, and final polish.

## Requirements

**Functional:**
- Full flow works: grading creates data → leaderboard reflects it
- Edge cases handled: 0 submissions, < 3 threshold, single user, identical scores
- Pagination boundary: last page with fewer than 20 entries

**Non-functional:**
- Aggregation completes within 2s for realistic data volume
- Redis cache key verified (hit/miss behavior correct)
- No console errors or TypeScript warnings

## Implementation Steps

1. Backend verification:
   - Run API locally, submit test grading requests
   - Verify leaderboard endpoint returns correct rankings
   - Test each tab with weekly/monthly/all_time periods
   - Test task filter (task1, task2, all)
   - Verify Redis cache: first request slow, second fast
   - Verify current user position when not in top 20

2. Frontend verification:
   - Open leaderboard page in browser
   - Switch tabs, verify data changes
   - Switch period/task filters
   - Verify current user row highlighting
   - Test pagination (if enough data)
   - Test mobile responsive layout
   - Test empty state (new user with 0 submissions)

3. Edge cases:
   - User with exactly 3 submissions (threshold boundary)
   - User with 2 submissions (should NOT appear in highest_band/most_active)
   - "Most Improved" with only 1 submission in window (improvement = 0, excluded)
   - All users tied at same band score (stable sort by totalSubmissions as tiebreaker)
   - Period filter: weekly with no recent submissions → empty

4. Polish:
   - Ensure loading skeleton matches table layout
   - Verify avatar fallback (user without Clerk avatar)
   - Add aria-labels for accessibility
   - Verify tab focus/keyboard navigation

## Todo

- [ ] Test backend endpoint with all parameter combinations
- [ ] Verify Redis caching behavior
- [ ] Test frontend E2E in browser
- [ ] Test edge cases (threshold, ties, empty periods)
- [ ] Verify mobile responsiveness
- [ ] Check accessibility (keyboard nav, aria labels)
- [ ] Run typecheck: `pnpm run typecheck`

## Success Criteria
- All 3 tabs × 3 periods × 3 tasks (27 combinations) return valid responses
- Redis cache hit on repeated requests
- Frontend renders correctly across desktop and mobile
- No console errors
- Typecheck passes
- Edge cases handled gracefully

## Risk Assessment
- Low: all code is additive, no breaking changes to existing features

## Next Steps
- Feature complete — ready for PR
