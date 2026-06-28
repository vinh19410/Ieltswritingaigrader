---
phase: 2
title: "Build Seed Script"
status: pending
effort: "3h"
priority: P1
dependencies: [1]
---

# Phase 2: Build Seed Script

## Overview

Build `seed-vocabulary-cache.ts` — a standalone script that batch-processes the word list through OpenAI gpt-4o-mini and inserts results into MongoDB.

## Requirements

- Functional: process 5000 words with concurrency control, retry logic, progress tracking, resume from checkpoint
- Non-functional: complete within 30 minutes, handle rate limits gracefully, no data loss on crash

## Architecture

```
Script Flow:
1. Load word list from JSON
2. Load progress file (skip already-seeded words)
3. Process in batches of 50 concurrent requests
4. Each request: buildVocabularyPrompt → OpenAI → validate → insertOne
5. Update progress file after each batch
6. Log stats: success/fail/skip counts, elapsed time, ETA
```

## Related Code Files

- Reuse: `apps/api/src/vocabulary/vocabulary-prompt-builder.ts`
- Reuse: `packages/contracts/src/vocabulary-contracts.ts` (vocabularyResultSchema)
- Ref pattern: `apps/api/src/scripts/publish-draft-questions.ts`
- Create: `apps/api/src/scripts/seed-vocabulary-cache.ts`
- Create: `apps/api/src/scripts/data/ielts-word-list.json`

## Implementation Steps

1. Create `apps/api/src/scripts/seed-vocabulary-cache.ts` following the pattern of existing scripts (direct MongoClient, no NestJS DI)

2. Script structure:
   ```ts
   // Config
   const CONCURRENCY = 200;
   const MODEL = 'gpt-4o-mini';
   const DIRECTION = 'en-vi';
   const PROGRESS_FILE = './seed-progress.json';

   // Progress tracking
   interface Progress {
     completed: string[];
     failed: string[];
     lastBatchIndex: number;
   }
   ```

3. Core logic:
   ```ts
   async function seedWord(openai, collection, word): Promise<'success'|'skip'|'fail'> {
     // Check if already in DB (idempotent)
     const existing = await collection.findOne({ word, direction: 'en-vi' });
     if (existing) return 'skip';

     // Build prompt using existing function
     const { system, user } = buildVocabularyPrompt(word, 'en-vi');

     // Call OpenAI with retry (max 3 attempts, exponential backoff)
     const response = await callWithRetry(openai, system, user);

     // Validate with Zod schema
     const validated = vocabularyResultSchema.safeParse(JSON.parse(response));
     if (!validated.success) return 'fail';

     // Insert
     await collection.insertOne({ ...validated.data, createdAt: new Date() });
     return 'success';
   }
   ```

4. Concurrency control using `p-limit` (already in monorepo or install):
   ```ts
   import pLimit from 'p-limit';
   const limit = pLimit(CONCURRENCY);
   ```

5. Rate limit handling:
   - Catch 429 errors → exponential backoff (1s, 2s, 4s, 8s)
   - If 429 persists after 4 retries → log failure, continue to next word
   - Add 20ms delay between requests to avoid burst (50 concurrent × 20ms = 1s spread)

6. Progress/resume mechanism:
   - After each batch of 50 words: write progress JSON to disk
   - On script restart: load progress, skip completed words
   - Track: completed[], failed[], stats

7. Logging:
   ```
   [1234/5000] ✓ "abandon" (342ms)
   [1235/5000] ✗ "abbreviate" (err: validation failed)
   [1236/5000] → "abstract" (skip: already cached)
   --- Batch 25/100 complete | Success: 1200 | Failed: 3 | Skipped: 33 | ETA: 12min
   ```

8. Add npm script to `apps/api/package.json`:
   ```json
   "seed:vocabulary": "npx tsx src/scripts/seed-vocabulary-cache.ts"
   ```

## Success Criteria

- [ ] Script runs without NestJS bootstrap (standalone, like publish-draft-questions.ts)
- [ ] Processes 50 words concurrently
- [ ] Retries on 429/5xx with exponential backoff
- [ ] Saves progress to JSON file for resume capability
- [ ] Validates each response with vocabularyResultSchema before insert
- [ ] Skips words already in vocabulary_cache (idempotent)
- [ ] Logs progress with ETA
- [ ] Handles graceful shutdown (SIGINT saves progress)

## Risk Assessment

- Rate limit: gpt-4o-mini tier-2+ = 3500 RPM → 200 concurrent, complete in ~5 min
- MongoDB write throughput: 50 inserts/sec trivial for Atlas
- Script crash: resume from progress file, no data loss
- Invalid responses: log + skip, don't block batch
