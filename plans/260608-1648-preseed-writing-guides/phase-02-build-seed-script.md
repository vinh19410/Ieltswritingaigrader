---
phase: 2
title: "Build Seed Script"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Build Seed Script

## Overview

Standalone `tsx` script that fetches all published questions without a `writingGuide`, calls OpenAI with `buildWritingGuidePrompt`, writes the result back to MongoDB, and supports resume via a progress file. Mirrors `seed-vocabulary-cache.ts` pattern.

## Requirements

- Functional:
  - Skip questions that already have `writingGuide` (idempotent)
  - Concurrency: 5 parallel requests (low — avoid rate-limit; only ~100–200 docs)
  - Resume: JSON progress file tracking completed/failed IDs
  - Dry-run flag: `--dry-run` prints count without calling AI
- Non-functional: must run from `apps/api/` with `npx tsx --env-file .env`

## Related Code Files

- Create: `apps/api/src/scripts/seed-writing-guides.ts`
- Modify: `apps/api/package.json` — add `"seed:writing-guides"` script

## Architecture

```
seed-writing-guides.ts
  1. connect MongoDB
  2. --dry-run: count docs missing writingGuide, exit
  3. load progress file (completed[], failed[])
  4. fetch all published docs WHERE writingGuide does not exist AND _id NOT IN completed
  5. pLimit(5): for each doc
       a. buildWritingGuidePrompt(doc) → OpenAI gpt-5.4-mini → parse JSON sections
       b. $set writingGuide { sections, generatedAt: now }
       c. push _id to completed
       d. save progress file every 10 completions
  6. print summary: seeded / skipped / failed
```

## Implementation Steps

1. Create `apps/api/src/scripts/seed-writing-guides.ts`:

```ts
import { MongoClient, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import pLimit from 'p-limit';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { buildWritingGuidePrompt } from '../writing-questions/writing-guide-prompt-builder';

const CONCURRENCY = 5;
const MODEL = 'gpt-5.4-mini';
const PROGRESS_FILE = resolve(__dirname, 'seed-writing-guides-progress.json');

// ... (see seed-vocabulary-cache.ts for retry/progress/main patterns)
```

Key differences from vocabulary seed:
- Query: `db.collection('writing_questions').find({ status: 'published', writingGuide: { $exists: false } })`
- Prompt: `buildWritingGuidePrompt(doc)` (single string, not `{ system, user }`)
- Parse: same JSON parse + `sections` array extraction as `WritingGuideService.generateWithAI`
- Update: `$set { writingGuide: { sections, generatedAt: new Date() } }`

2. Add script to `apps/api/package.json`:
   ```json
   "seed:writing-guides": "npx tsx --env-file .env src/scripts/seed-writing-guides.ts"
   ```
   Dry-run variant: `pnpm --filter @writebuddy/api seed:writing-guides -- --dry-run`

3. Run dry-run to verify count: `pnpm --filter @writebuddy/api seed:writing-guides -- --dry-run`

4. Run full seed: `pnpm --filter @writebuddy/api seed:writing-guides`

5. Verify in MongoDB: `db.writing_questions.countDocuments({ status: 'published', writingGuide: { $exists: true } })`

## Success Criteria

- [ ] `--dry-run` prints correct count of unseeded questions
- [ ] Full run completes: all published questions have `writingGuide` in MongoDB
- [ ] Re-run is idempotent (skips already-seeded docs)
- [ ] `pnpm typecheck` passes
- [ ] Opening any question in the app shows guide instantly (no spinner)

## Risk Assessment

| Risk | Mitigation |
|------|-----------|
| Rate limit on many questions | `pLimit(5)` + exponential backoff retry (copy from vocab seed) |
| AI returns malformed JSON | Same parse guard as `WritingGuideService` — log and mark failed, don't crash |
| Script interrupted mid-run | Progress file + `$exists: false` filter = safe resume |
