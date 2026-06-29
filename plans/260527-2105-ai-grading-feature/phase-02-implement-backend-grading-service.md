---
phase: 2
title: "Implement Backend Grading Service"
status: pending
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Implement Backend Grading Service

## Overview
Create `GradingService` that orchestrates: validate request → save essay to MongoDB → call OpenAI → parse/validate response → save grading result → return. Follow the same pattern as `WritingGuideService`.

## Requirements
- Functional: Accept essay submission, return structured grading with band scores + feedback
- Non-functional: Response within 30s timeout, handle AI failures gracefully

## Architecture

```
GradingController (POST /grading)
  → GradingService.gradeEssay(request)
    → Save essay to `essays` collection
    → GradingPromptBuilder.build(task, type, question, content)
    → OpenAI chat.completions.create (gpt-5.4-mini, JSON mode)
    → Zod parse response with gradingResponseSchema
    → Save result to `grading_results` collection
    → Return GradingResponse
```

## Related Code Files
- Create: `apps/api/src/grading/grading.service.ts`
- Create: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.module.ts`

## Implementation Steps

### 1. Create `grading-prompt-builder.ts`
- Export function `buildGradingPrompt(task, type, question, content): { system: string, user: string }`
- System prompt: IELTS examiner role, scoring rubric (band descriptors 4-9), output JSON format spec
- User prompt: question text + essay content
- Language instruction: criteria names English, all feedback/descriptions in Vietnamese
- Differentiate Task 1 vs Task 2 criteria descriptions (Task Achievement vs Task Response)

### 2. Create `grading.service.ts`
- Injectable service with `@Inject(MONGO_DB)` and `ConfigService`
- Initialize OpenAI client (same pattern as WritingGuideService)
- Method `gradeEssay(request: GradingRequest): Promise<GradingResponse>`
  - Insert essay into `essays` collection, get `essayId`
  - Build prompt via `GradingPromptBuilder`
  - Call OpenAI with `response_format: { type: 'json_object' }`, `max_completion_tokens: 2048`
  - Parse JSON response, validate with Zod schema
  - Insert grading result into `grading_results` collection with `essayId` reference
  - Return validated `GradingResponse`
- Error handling: catch OpenAI errors, JSON parse failures, Zod validation failures → throw appropriate NestJS exceptions

### 3. Update `grading.controller.ts`
- Inject `GradingService`
- Replace placeholder logic with `this.gradingService.gradeEssay(parsed.data)`
- Change `@HttpCode` to `HttpStatus.OK` (200, not 202)
- Add async/await

### 4. Update `grading.module.ts`
- Import `DatabaseModule`
- Add `GradingService` to providers

## MongoDB Collections

### `essays`
```typescript
{
  _id: ObjectId,
  content: string,
  question: string,
  task: string,
  type: string,
  wordCount: number,
  submittedAt: Date
}
```

### `grading_results`
```typescript
{
  _id: ObjectId,
  essayId: ObjectId,
  overallBand: number,
  taskResponse: CriteriaScore,
  coherenceCohesion: CriteriaScore,
  lexicalResource: CriteriaScore,
  grammaticalRange: CriteriaScore,
  errors: GrammarError[],
  model: string,
  gradedAt: Date
}
```

## Success Criteria
- [ ] `POST /grading` returns real AI-generated scores
- [ ] Essay saved to `essays` collection
- [ ] Grading result saved to `grading_results` collection
- [ ] Response matches `GradingResponse` Zod schema
- [ ] Handles OpenAI errors gracefully (returns 500 with message)
- [ ] API compiles without errors

## Risk Assessment
- AI may return malformed JSON → Zod validation catches this, throw 502
- AI response may exceed token limit → set `max_completion_tokens: 2048` (sufficient for structured response)
- Band scores outside 4-9 range → clamp in Zod schema with `.min(4).max(9)`
