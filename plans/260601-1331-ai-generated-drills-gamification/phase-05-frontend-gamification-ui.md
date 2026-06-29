---
phase: 5
title: "Frontend Gamification UI"
status: pending
priority: P2
effort: "6h"
dependencies: [3, 4]
---

# Phase 5: Frontend Gamification UI

## Overview

Build gamification UI components: XP bar, level display, streak counter, badge showcase, and leaderboard page.

## Requirements

- Functional: Display XP/level, daily streak, earned badges, leaderboard with pagination
- Non-functional: Animations for XP gain and badge unlock, responsive, accessible

## Architecture

Gamification data fetched via `GET /drills/stats` (user's own) and `GET /drills/leaderboard` (global). Components integrated into drill page header and dedicated leaderboard route.

## Related Code Files

- Create: `apps/web/src/app/components/drill-stats-header.tsx`
- Create: `apps/web/src/app/components/drill-streak-indicator.tsx`
- Create: `apps/web/src/app/components/drill-badge-showcase.tsx`
- Create: `apps/web/src/app/components/drill-xp-progress-bar.tsx`
- Create: `apps/web/src/app/components/drill-leaderboard.tsx`
- Create: `apps/web/src/app/components/drill-badge-unlock-toast.tsx`
- Create: `apps/web/src/routes/_app/leaderboard.tsx`
- Modify: `apps/web/src/app/components/DrillExercises.tsx` (integrate stats header)
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx` (add Leaderboard nav item)

## Implementation Steps

1. Create `drill-xp-progress-bar.tsx`:
   - Shows current XP, level, progress to next level
   - Animated fill on XP gain
   - Level formula display: next level at `(level+1)^2 * 100` XP

2. Create `drill-streak-indicator.tsx`:
   - Fire/flame icon with streak count
   - Color changes: 1-6 days (orange), 7+ (red), 30+ (purple)
   - Tooltip showing longest streak

3. Create `drill-badge-showcase.tsx`:
   - Grid of earned badges (icon + name)
   - Greyed-out locked badges with progress hint
   - Badge categories: streak, mastery, milestone

4. Create `drill-stats-header.tsx`:
   - Combines XP bar + streak + quick badge count
   - Compact layout for top of drill page
   - Fetches via `useDrillStats()`

5. Create `drill-badge-unlock-toast.tsx`:
   - Toast notification when new badge earned after answering
   - Animated entrance, auto-dismiss after 5s
   - Shows badge icon + name + description

6. Create `drill-leaderboard.tsx`:
   - Table: rank, Clerk avatar, display name, XP, level, streak
   - Fetch Clerk user info for display (useUser hook or API)
   - Highlight current user's row
   - Pagination (20 per page)
   - Fetches via `useLeaderboard(page)`

7. Create route `apps/web/src/routes/_app/leaderboard.tsx`:
   - Renders `drill-leaderboard` component
   - Add to sidebar navigation

8. Integrate `drill-stats-header` into `DrillExercises.tsx` (top of page)

9. After answer submission: check response for `newBadges[]` → show toast

## Success Criteria

- [ ] XP bar shows correct level and progress
- [ ] Streak counter updates after drill completion
- [ ] Badges display with locked/unlocked states
- [ ] Leaderboard loads and paginates
- [ ] Badge unlock toast appears on new achievement
- [ ] Leaderboard accessible from sidebar
- [ ] All components responsive

## Risk Assessment

- Leaderboard with few users looks empty → show "Be the first!" state
- Badge icons: use Lucide icons mapped to badge types (no custom assets needed)
- Animation performance: use CSS transitions, avoid heavy JS animations
