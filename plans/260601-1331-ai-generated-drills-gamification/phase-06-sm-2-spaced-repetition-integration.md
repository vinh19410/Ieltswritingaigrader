---
phase: 6
title: "SM-2 Spaced Repetition Integration"
status: pending
priority: P1
effort: "4h"
dependencies: [3, 4]
---

# Phase 6: SM-2 Spaced Repetition Integration

## Overview

Implement SM-2 algorithm for scheduling drill reviews. Incorrect answers resurface at optimal intervals for long-term retention.

## Requirements

- Functional: Calculate next review date after each answer, serve review queue sorted by due date, track mastery threshold
- Non-functional: Pure function (testable), no external dependencies, timezone-agnostic (UTC)

## Architecture

SM-2 runs server-side in `drill-progress.service.ts`. After each answer, recalculates `easeFactor`, `interval`, `repetitions`, and `nextReviewAt`. Frontend fetches review queue via `GET /drills/review-queue`.

```
Answer submitted → quality score (0-5) → SM-2 calculation → update drill_progress → next review scheduled
```

Quality mapping:
- Correct on first try → quality 5
- Correct after hesitation (>10s) → quality 4
- Correct (previously wrong) → quality 3
- Incorrect but close → quality 2
- Incorrect → quality 1
- No attempt / skip → quality 0

## Related Code Files

- Create: `apps/api/src/drills/sm2-algorithm.ts`
- Modify: `apps/api/src/drills/drill-progress.service.ts` (integrate SM-2 after answer)
- Modify: `apps/web/src/app/components/DrillExercises.tsx` (add "Review Due" mode)
- Modify: `apps/web/src/app/hooks/use-drill-queries.ts` (add useReviewQueue)

## Implementation Steps

1. Create `apps/api/src/drills/sm2-algorithm.ts`:
   ```typescript
   interface SM2Input {
     quality: number;        // 0-5
     repetitions: number;    // current repetition count
     easeFactor: number;     // current ease factor (default 2.5)
     interval: number;       // current interval in days
   }

   interface SM2Output {
     repetitions: number;
     easeFactor: number;
     interval: number;
     nextReviewAt: Date;
   }

   function calculateSM2(input: SM2Input): SM2Output
   ```
   - If quality >= 3 (correct):
     - repetitions = 0 → interval = 1
     - repetitions = 1 → interval = 6
     - repetitions > 1 → interval = prev_interval * easeFactor
     - repetitions++
   - If quality < 3 (incorrect):
     - repetitions = 0, interval = 1
   - easeFactor = max(1.3, EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02)))
   - nextReviewAt = now + interval days
   - Mastery: if repetitions >= 5 AND easeFactor >= 2.0 → mark mastered

2. Modify `drill-progress.service.ts`:
   - After evaluating answer correctness, map to quality score
   - Call `calculateSM2` with current progress state
   - Update `drill_progress` document with new SM-2 values
   - If mastered → set `mastered: true`, update `drill_user_stats.categoryMastery`

3. Modify `DrillExercises.tsx`:
   - Add "Review Queue" tab/mode alongside category browsing
   - When in review mode: fetch `useReviewQueue(10)`
   - Show badge "X items due for review" in drill stats header
   - After completing review queue: show "All caught up!" state

4. Write unit tests for `sm2-algorithm.ts`:
   - Test quality 5 → interval grows exponentially
   - Test quality 0 → resets to 1 day
   - Test ease factor floor at 1.3
   - Test mastery threshold

## Success Criteria

- [ ] SM-2 correctly calculates intervals for all quality scores
- [ ] Review queue returns only items where nextReviewAt <= now
- [ ] Mastered items no longer appear in review queue
- [ ] Category mastery percentage updates when items mastered
- [ ] Unit tests pass for SM-2 algorithm
- [ ] Frontend shows review queue with due count

## Risk Assessment

- Cold start: new users have no review items → default to "New Drills" mode, show review tab only when items are due
- Interval explosion: very high ease factor → cap interval at 180 days
- Clock skew: use server time for all calculations (not client)
