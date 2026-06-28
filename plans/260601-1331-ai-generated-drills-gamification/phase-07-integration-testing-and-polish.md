---
phase: 7
title: "Integration Testing and Polish"
status: pending
priority: P2
effort: "4h"
dependencies: [4, 5, 6]
---

# Phase 7: Integration Testing and Polish

## Overview

End-to-end testing of the full drill flow, edge case handling, rate limiting, and UX polish.

## Requirements

- Functional: Full flow works (grade → generate → drill → answer → progress → review), error states handled
- Non-functional: Rate limit drill generation, handle AI failures gracefully, empty states

## Related Code Files

- Modify: `apps/api/src/drills/drills.service.ts` (add rate limiting)
- Modify: `apps/api/src/drills/drills.controller.ts` (error responses)
- Modify: `apps/web/src/app/components/DrillExercises.tsx` (empty/error states)
- Create: `apps/api/src/drills/drills.service.spec.ts`

## Implementation Steps

1. Rate limiting for drill generation:
   - Max 3 generation requests per user per hour
   - Track in `drill_user_stats.lastGenerationAt` + count
   - Return 429 with retry-after header when exceeded

2. Error handling polish:
   - AI generation fails → return partial results + error message
   - No drills available for category → show "Generate more drills" CTA
   - Network error on answer submit → retry with exponential backoff
   - Empty leaderboard → "Be the first to practice!" state

3. Edge cases:
   - User answers same question twice in same session → only count first attempt for SM-2
   - Streak timezone: document that UTC midnight is the cutoff
   - Badge duplicate prevention: check before inserting

4. Write integration tests (`drills.service.spec.ts`):
   - Test generate → fetch → answer → progress update flow
   - Test XP calculation with streak bonus
   - Test SM-2 state transitions
   - Test leaderboard ordering
   - Test rate limiting

5. UX polish:
   - Skeleton loaders while fetching drills
   - Smooth transitions between exercises
   - Confetti animation on session completion (optional, CSS-only)
   - Category mastery progress rings in drill selection

6. Performance:
   - Ensure leaderboard query uses index (`xp: -1`)
   - Review queue query uses compound index (`userId, nextReviewAt`)
   - Paginate drill fetches (default 10 per page)

## Success Criteria

- [ ] Full flow: grade essay → generate drills → practice → see progress
- [ ] Rate limiting prevents abuse
- [ ] Empty states render correctly
- [ ] Integration tests pass
- [ ] No N+1 queries in drill/progress endpoints
- [ ] Error states don't crash the app

## Risk Assessment

- Integration test setup: needs MongoDB test instance → use existing test infrastructure
- Confetti animation: skip if time-constrained (pure polish)
