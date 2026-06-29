---
phase: 2
title: "Backend API Module"
status: pending
effort: "2h"
dependencies: [1]
---

# Phase 2: Backend API Module

## Overview

Create NestJS `vocabulary` module with controller, service, and prompt builder. Implements cache-first lookup: check MongoDB → miss triggers OpenAI call → save result → return.

## Requirements

- POST `/vocabulary/lookup` endpoint (no auth required — unlimited access)
- MongoDB collection `vocabulary_cache` with unique index on `{ word, direction }`
- OpenAI call with retry (2 attempts) following grading.service.ts pattern
- AI usage logging via existing AiUsageLogService
- JSON response format from OpenAI, validated with Zod schema

## Architecture

```
POST /vocabulary/lookup { word, direction }
  → VocabularyController (validate request)
    → VocabularyService.lookup(word, direction)
      → db.vocabulary_cache.findOne({ word, direction })
        → HIT: return cached result
        → MISS: buildPrompt(word, direction)
          → OpenAI chat.completions.create
          → validate response with vocabularyResultSchema
          → db.vocabulary_cache.insertOne(...)
          → log AI usage
          → return result
```

## Related Code Files

- Create: `apps/api/src/vocabulary/vocabulary.module.ts`
- Create: `apps/api/src/vocabulary/vocabulary.controller.ts`
- Create: `apps/api/src/vocabulary/vocabulary.service.ts`
- Create: `apps/api/src/vocabulary/vocabulary-prompt-builder.ts`
- Modify: `apps/api/src/app.module.ts` (register VocabularyModule)
- Modify: `apps/api/src/database/ensure-indexes.service.ts` (add vocabulary_cache index)

## Implementation Steps

1. **Create `vocabulary-prompt-builder.ts`** — Build system + user prompts:
   - System prompt: "You are an IELTS vocabulary expert. Output JSON matching the schema..."
   - Include field descriptions, band level guidance (B5-6, B6-7, B7-8, B8-9)
   - Direction-aware: en-vi gives Vietnamese definition; vi-en gives English equivalents with Vietnamese context
   - Instruct output language: Vietnamese definitions/tips, English examples

2. **Create `vocabulary.service.ts`** — Following grading.service.ts pattern:
   - Constructor: inject `Db`, `ConfigService`, `AiUsageLogService`
   - `lookup(word, direction)`:
     - Normalize: `word.trim().toLowerCase()`
     - Query: `db.collection('vocabulary_cache').findOne({ word, direction })`
     - If found: return `{ cached: true, result }`
     - If miss: call OpenAI with built prompt, parse JSON, validate with Zod
     - Save to `vocabulary_cache` with `createdAt: new Date()`
     - Log usage via `aiUsageLogService.logUsage({ type: 'vocabulary', ... })`
     - Return `{ cached: false, result }`
   - Retry: 2 attempts for timeout/5xx errors (same pattern as grading)

3. **Create `vocabulary.controller.ts`**:
   - `@Post('vocabulary/lookup')` — no auth guard (unlimited access)
   - Validate body with `vocabularyLookupRequestSchema.safeParse(body)`
   - Return `VocabularyLookupResponse`

4. **Create `vocabulary.module.ts`**:
   - Import: `DatabaseModule`, `AiUsageLogModule`
   - Providers: `VocabularyService`
   - Controllers: `VocabularyController`

5. **Register module** in `app.module.ts` imports array

6. **Add index** in `ensure-indexes.service.ts`:
   ```ts
   await db.collection('vocabulary_cache').createIndex(
     { word: 1, direction: 1 },
     { unique: true }
   )
   ```

## Success Criteria

- [ ] POST /vocabulary/lookup returns valid response for new word (AI-generated)
- [ ] Same word + direction returns cached result (no AI call)
- [ ] Invalid input returns 400 with validation errors
- [ ] AI usage logged in ai_usage_logs collection
- [ ] Unique index prevents duplicate entries
- [ ] `pnpm build` passes for api app

## Risk Assessment

- **OpenAI timeout on first call**: mitigated by 2-attempt retry + 25s timeout
- **Malformed AI JSON**: mitigated by Zod validation, returns 500 if invalid
- **Race condition (2 users lookup same word simultaneously)**: mitigated by unique index — second insert fails silently, service catches duplicate key error and returns existing doc
