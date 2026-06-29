---
phase: 5
title: "Link User to Existing Data"
status: done
priority: P2
effort: "1h"
dependencies: [4]
---

# Phase 5: Link User to Existing Data

## Overview

Add MongoDB indexes on userId fields. Handle existing documents (pre-auth) that have no userId — they remain orphaned. Ensure queries filter by userId where appropriate.

## Related Code Files

- Modify: `apps/api/src/grading/grading.service.ts` (add index creation on startup)
- Create: `apps/api/src/database/ensure-indexes.ts` (centralized index management)

## Implementation Steps

1. Create `apps/api/src/database/ensure-indexes.ts`:
   - On app bootstrap, ensure indexes exist:
     ```ts
     db.collection('essays').createIndex({ userId: 1, submittedAt: -1 })
     db.collection('grading_results').createIndex({ userId: 1, gradedAt: -1 })
     ```

2. Call `ensureIndexes()` from DatabaseModule `onModuleInit` or a dedicated provider

3. Existing documents without userId:
   - No migration needed — they remain with `userId: null`
   - Future queries for user history filter by `{ userId: <clerk_id> }` — orphaned docs excluded naturally

4. Verify grading flow end-to-end:
   - Sign in → select question → submit essay → verify MongoDB doc has userId

## Success Criteria

- [ ] Indexes created on `essays.userId` and `grading_results.userId`
- [ ] New submissions have userId field populated
- [ ] Old documents without userId don't break any queries
- [ ] Full flow works: sign-in → grade → result stored with userId

## Risk Assessment

- Existing data has no userId — acceptable for personal project, no migration needed
- If Clerk user is deleted, orphaned docs remain — acceptable tradeoff
