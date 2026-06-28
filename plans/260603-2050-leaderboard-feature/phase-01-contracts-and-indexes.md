# Phase 1 — Contracts & Indexes

## Context Links
- Parent: `plan.md`
- Brainstorm: `../reports/brainstorm-260603-2050-leaderboard-ranking-criteria-report.md`
- Existing indexes: `apps/api/src/database/ensure-indexes.service.ts`
- Contracts pattern: `packages/contracts/src/grading-contracts.ts`

## Overview
- Priority: High (blocks Phase 2 & 3)
- Status: pending
- Define shared Zod schemas for leaderboard request/response and add MongoDB indexes for performant aggregation.

## Requirements

**Functional:**
- Zod schema for query params: `tab`, `period`, `task`, `limit`, `skip`
- Zod schema for response: `entries[]`, `currentUser`, `total`
- New compound index on `grading_results` for time-window queries

**Non-functional:**
- Follow existing contract patterns (Zod + inferred types)
- Background index creation (non-blocking)

## Related Code Files

**Modify:**
- `packages/contracts/src/index.ts` — export new contracts
- `apps/api/src/database/ensure-indexes.service.ts` — add leaderboard indexes
- `apps/api/src/grading/grading.service.ts` — add `task` field to `grading_results` insert

**Create:**
- `packages/contracts/src/leaderboard-contracts.ts` — Zod schemas
- `apps/api/src/leaderboard/backfill-task-field.ts` — migration script

## Implementation Steps

1. Create `packages/contracts/src/leaderboard-contracts.ts`:
   - `leaderboardTabSchema` = z.enum(['highest_band', 'most_improved', 'most_active'])
   - `leaderboardPeriodSchema` = z.enum(['weekly', 'monthly', 'all_time'])
   - `leaderboardTaskSchema` = z.enum(['all', 'task1', 'task2'])
   - `leaderboardQuerySchema` = z.object({ tab, period, task, limit: z.coerce.number().default(20), skip: z.coerce.number().default(0) })
   - `leaderboardEntrySchema` = z.object({ rank, userId, displayName, avatarUrl, value, totalSubmissions })
   - `leaderboardResponseSchema` = z.object({ entries: z.array(leaderboardEntrySchema), currentUser: leaderboardEntrySchema.nullable(), total: z.number() })
   - Export inferred types: `LeaderboardQuery`, `LeaderboardEntry`, `LeaderboardResponse`

2. Export from `packages/contracts/src/index.ts`

3. Add indexes in `ensure-indexes.service.ts`:
   - `grading_results: { gradedAt: -1, userId: 1 }` — time-window aggregation
   - `essays: { _id: 1, task: 1 }` — task lookup during aggregation (only if not covered by existing `_id` index)

4. Create migration script `apps/api/src/leaderboard/backfill-task-field.ts`:
   - Filter: `{ task: { $exists: false } }` (idempotent — safe to re-run)
   - Process in batches of 500 using cursor with `batchSize(500)`
   - For each batch, lookup `essays` by `essayId` → get `task` value
   - `bulkWrite` with `ordered: false` for parallel updates
   - Log progress every 500 docs
   - Run standalone: `npx ts-node apps/api/src/leaderboard/backfill-task-field.ts`
   - After backfill, Phase 2 service writes `task` field on every new grading result

5. Modify `apps/api/src/grading/grading.service.ts`:
   - Add `task: essay.task` to the `grading_results` insert doc (~line 131)
   - Ensures all new records have `task` field from now on

## Todo

- [ ] Create leaderboard-contracts.ts with Zod schemas
- [ ] Export from contracts index
- [ ] Add new indexes to ensure-indexes service
- [ ] Create backfill migration script for task denormalization
- [ ] Run `pnpm run typecheck` to verify contracts build

## Success Criteria
- `pnpm run typecheck` passes
- Contracts package builds and exports leaderboard types
- Indexes are declared (will be created on next API startup)

## Risk Assessment
- Low risk: additive changes only, no breaking modifications

## Next Steps
- Phase 2 imports these contracts for controller validation and response typing
