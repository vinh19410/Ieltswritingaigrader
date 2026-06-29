---
phase: 2
title: "Backend Drill Generation Service"
status: pending
priority: P1
effort: "6h"
dependencies: [1]
---

# Phase 2: Backend Drill Generation Service

## Overview

NestJS module that uses OpenAI to generate drill exercises from grading errors. Persists generated questions to MongoDB for reuse.

## Requirements

- Functional: Generate 5-10 exercises per error category, support all 4 types, validate AI output against Zod schema
- Non-functional: Reuse existing OpenAI client pattern, log AI usage, handle generation failures gracefully

## Architecture

```
POST /drills/generate
  → DrillsService.generateDrills(errors[], userId, difficulty)
  → Build prompt per category
  → OpenAI call (JSON mode)
  → Validate response against drillQuestionSchema
  → Insert valid questions into drill_questions collection
  → Return generated question IDs
```

## Related Code Files

- Create: `apps/api/src/drills/drills.module.ts`
- Create: `apps/api/src/drills/drills.controller.ts`
- Create: `apps/api/src/drills/drills.service.ts`
- Create: `apps/api/src/drills/drill-prompt-builder.ts`
- Modify: `apps/api/src/app.module.ts` (register DrillsModule)
- Modify: `apps/api/src/grading/grading.service.ts` (add auto-generation trigger)

## Implementation Steps

1. Create `apps/api/src/drills/drill-prompt-builder.ts`:
   - `buildDrillGenerationPrompt(category, errorExamples[], difficulty, types[])` → `{system, user}`
   - System prompt instructs AI to generate IELTS-appropriate exercises
   - 3 exercise types only: MCQ, Fill-in-the-blank, Error correction (no rewriting)
   - Specify JSON output format matching `drillQuestionSchema`
   - Include difficulty calibration instructions (1=basic, 5=band 8+ level)

2. Create `apps/api/src/drills/drills.service.ts`:
   - Inject `MONGO_DB`, `ConfigService`, `AiUsageLogService`
   - `generateDrills(request: GenerateDrillsRequest, userId: string)`:
     - For each error category in request:
       - Build prompt via `buildDrillGenerationPrompt`
       - Call OpenAI with `response_format: { type: 'json_object' }`
       - Parse + validate response with Zod
       - Insert valid questions with `sourceUserId`, `sourceSubmissionId`, `createdAt`
       - Log AI usage
     - Return array of inserted question IDs
   - `getDrills(userId, filters: {category?, type?, difficulty?}, limit, skip)`:
     - Query `drill_questions` with filters
     - Exclude questions user has already mastered (join with `drill_progress`)
   - `getDrillById(questionId)`: single question fetch

3. Create `apps/api/src/drills/drills.controller.ts`:
   - `POST /drills/generate` — auth guard, body validated with `generateDrillsRequestSchema`
   - `GET /drills` — query params: category, type, difficulty, limit, skip
   - `GET /drills/:id` — single drill question

6. Add auto-generation hook in `grading.service.ts`:
   - After successful grading, check if `drill_questions` has >= 10 questions per error category
   - If insufficient → call `drillsService.generateDrills()` with grading errors
   - Fire-and-forget (don't block grading response)
   - All generated drills are public (`isPublic: true`) — shared across all users

4. Create `apps/api/src/drills/drills.module.ts`:
   - Import `DatabaseModule`, `AiUsageLogModule`
   - Provide `DrillsService`, `DrillsEnsureIndexesService`
   - Export controller

5. Register `DrillsModule` in `apps/api/src/app.module.ts`

6. Test: call `POST /drills/generate` with sample errors from a real grading result

## Success Criteria

- [ ] `POST /drills/generate` returns valid drill questions
- [ ] Generated questions stored in MongoDB with correct schema
- [ ] AI usage logged for each generation call
- [ ] `GET /drills` returns filtered questions
- [ ] Invalid AI responses handled gracefully (logged, skipped)
- [ ] API compiles and starts without errors

## Risk Assessment

- AI may return malformed JSON → Zod validation catches this, log and retry once
- Token cost per generation (~500-800 tokens per 5 questions) → acceptable for gpt-5.4-mini
- Rate limiting: defer to Phase 7 (not critical for MVP)
