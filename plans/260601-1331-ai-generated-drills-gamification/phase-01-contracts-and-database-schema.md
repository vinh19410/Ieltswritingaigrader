---
phase: 1
title: "Contracts and Database Schema"
status: pending
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Contracts and Database Schema

## Overview

Define shared TypeScript contracts (Zod schemas) for drill exercises, progress tracking, and gamification. Set up MongoDB indexes for the new collections.

## Requirements

- Functional: Shared types for all 4 exercise formats, progress records, user stats, leaderboard
- Non-functional: Contracts must be importable by both API and web apps via `@ielts-writing-ai-grader/contracts`

## Architecture

Extends existing contracts package pattern. New file `drill-contracts.ts` exports all drill-related schemas.

Collections:
- `drill_questions` — generated exercises
- `drill_progress` — per-user per-question SM-2 state
- `drill_user_stats` — XP, level, streak, badges, category mastery

## Related Code Files

- Create: `packages/contracts/src/drill-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (re-export)
- Create: `apps/api/src/drills/drills-ensure-indexes.service.ts`

## Implementation Steps

1. Create `packages/contracts/src/drill-contracts.ts` with these schemas:
   - `drillTypeSchema` — enum: `mcq`, `fill_blank`, `error_correction`
   - `drillDifficultySchema` — z.number().int().min(1).max(5)
   - `drillQuestionSchema` — full question document shape
   - `drillAnswerRequestSchema` — user's answer submission
   - `drillAnswerResponseSchema` — correctness + explanation + XP earned
   - `drillProgressSchema` — SM-2 fields (easeFactor, interval, repetitions, nextReviewAt)
   - `drillUserStatsSchema` — XP, level, streak, badges, categoryMastery
   - `drillLeaderboardEntrySchema` — userId, displayName, xp, level
   - `generateDrillsRequestSchema` — errors array + difficulty preference
   - `generateDrillsResponseSchema` — array of generated questions

2. Export all from `packages/contracts/src/index.ts`

3. Create `apps/api/src/drills/drills-ensure-indexes.service.ts`:
   - `drill_questions`: compound index on `{category: 1, difficulty: 1, type: 1}`
   - `drill_questions`: index on `{sourceUserId: 1, createdAt: -1}`
   - `drill_progress`: unique compound `{userId: 1, questionId: 1}`
   - `drill_progress`: index on `{userId: 1, nextReviewAt: 1}` (review queue)
   - `drill_user_stats`: unique index on `{userId: 1}`
   - `drill_user_stats`: index on `{xp: -1}` (leaderboard)

4. Build contracts: `pnpm --filter contracts build`

## Success Criteria

- [ ] All Zod schemas compile without errors
- [ ] Contracts importable from both `apps/api` and `apps/web`
- [ ] Index service registered in API module
- [ ] `pnpm build` passes across workspace

## Risk Assessment

- Low risk phase — only types and indexes, no runtime behavior changes
- Ensure Zod schemas match what AI will actually return (validated in Phase 2)
