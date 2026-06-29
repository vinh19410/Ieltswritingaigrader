---
phase: 3
title: "Backend Progress and Gamification APIs"
status: pending
priority: P1
effort: "6h"
dependencies: [1]
---

# Phase 3: Backend Progress and Gamification APIs

## Overview

APIs for submitting answers, tracking progress, managing XP/levels/streaks/badges, and serving leaderboard data.

## Requirements

- Functional: Answer submission with correctness check, XP award, streak tracking, badge unlocking, leaderboard query
- Non-functional: Atomic XP updates, streak calculated server-side, leaderboard cached or indexed

## Architecture

```
POST /drills/:id/answer → check correctness → update drill_progress → award XP → check badges → return result
GET /drills/stats → user's XP, level, streak, badges, category mastery
GET /drills/leaderboard → top N users by XP
GET /drills/review-queue → SM-2 due items for today
```

## Related Code Files

- Create: `apps/api/src/drills/drill-progress.service.ts`
- Create: `apps/api/src/drills/drill-gamification.service.ts`
- Modify: `apps/api/src/drills/drills.controller.ts` (add endpoints)
- Modify: `apps/api/src/drills/drills.module.ts` (register services)

## Implementation Steps

1. Create `apps/api/src/drills/drill-progress.service.ts`:
   - `submitAnswer(userId, questionId, userAnswer)`:
     - Fetch question from `drill_questions`
     - Evaluate correctness:
       - MCQ: exact index match
       - Fill-blank: case-insensitive string match (trim whitespace)
       - Error correction: compare corrected text (case-insensitive, trimmed)
     - Upsert `drill_progress` record: increment attempts, update correctCount
     - Return `{isCorrect, correctAnswer, explanation, xpEarned}`
   - `getReviewQueue(userId, limit)`:
     - Query `drill_progress` where `nextReviewAt <= now` and `mastered == false`
     - Join with `drill_questions` for full question data
     - Sort by `nextReviewAt` ascending

2. Create `apps/api/src/drills/drill-gamification.service.ts`:
   - `awardXp(userId, difficulty, isCorrect)`:
     - XP table: correct → 10/20/30 (easy/med/hard), incorrect → 2 (participation)
     - Streak bonus: +5 per active streak day
     - Upsert `drill_user_stats`: increment XP, recalculate level
     - Level formula: `floor(sqrt(xp / 100))`
   - `updateStreak(userId)`:
     - Check `lastDrillDate` vs today
     - Same day → no change
     - Yesterday → increment `currentStreak`
     - Older → reset to 1
     - Update `longestStreak` if current > longest
   - `checkBadges(userId, stats)`:
     - Evaluate badge conditions against current stats
     - Insert newly earned badges into `drill_user_stats.badges[]`
     - Return newly earned badges (for UI notification)
   - `getStats(userId)`: return full `drill_user_stats` document
   - `getLeaderboard(limit, skip)`:
     - Query `drill_user_stats` sorted by `xp` descending
     - Project: userId, xp, level, currentStreak

3. Add endpoints to `drills.controller.ts`:
   - `POST /drills/:id/answer` — validate with `drillAnswerRequestSchema`
   - `GET /drills/stats` — user's gamification stats
   - `GET /drills/leaderboard?limit=20&skip=0`
   - `GET /drills/review-queue?limit=10`

4. Wire services in `drills.module.ts`

## Success Criteria

- [ ] Answer submission correctly evaluates all 4 exercise types
- [ ] XP awarded and level calculated correctly
- [ ] Streak increments on consecutive days, resets on gap
- [ ] Badges unlock at correct thresholds
- [ ] Leaderboard returns sorted results
- [ ] Review queue returns only due items
- [ ] All endpoints auth-guarded

## Risk Assessment

- Race condition on XP update → use MongoDB `$inc` atomic operator
- Streak timezone: use UTC date comparison (acceptable for MVP)
