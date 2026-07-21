---
phase: 1
title: "Contract & Backend"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Contract & Backend

## Overview

Add lazy AI-generated sample essay support following the same pattern as `WritingGuideService`. On first request, the sample essay is generated with OpenAI and cached in MongoDB; subsequent requests return the cached version. `WritingQuestionResponse` is NOT changed.

## Related Code Files

- Create: `apps/api/src/writing-questions/sample-essay.service.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts`
- Create: `packages/contracts/src/sample-essay-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (re-export new contract)

## Architecture

```
GET /writing-questions/:id/sample-essay
  → SampleEssayService.getOrGenerateSampleEssay(id)
      ├── findOne by _id → check doc.sampleEssay field
      ├── Cache hit  → return cached { sections, generatedAt }
      └── Cache miss → generateWithAI(doc) → $set sampleEssay → return

MongoDB writing_questions document (new field, same collection):
  sampleEssay: {
    sections: [{ id: "introduction", content: "..." }, ...],
    generatedAt: Date
  }
```

Section `id` values must match `getDefaultSections()`:
- task2: `introduction`, `body1`, `body2`, `conclusion`
- task1: `introduction`, `overview`, `body1`, `body2`

## New Contract (`sample-essay-contracts.ts`)

```ts
export const sampleEssaySectionSchema = z.object({
  id: z.string(),
  content: z.string(),
})

export const sampleEssayResponseSchema = z.object({
  questionId: z.string(),
  sections: z.array(sampleEssaySectionSchema),
  generatedAt: z.string(),
})

export type SampleEssayResponse = z.infer<typeof sampleEssayResponseSchema>
```

## Implementation Steps

1. **Create `sample-essay-contracts.ts`** in `packages/contracts/src/` with the schema above. Re-export from `packages/contracts/src/index.ts`.

2. **Create `sample-essay.service.ts`** in `apps/api/src/writing-questions/`:
   - Inject `MONGO_DB`, `ConfigService`, `AiUsageLogService` (same pattern as `WritingGuideService`)
   - `getOrGenerateSampleEssay(questionId)`: check `doc.sampleEssay`, return cached or generate
   - `generateWithAI(doc)`: call OpenAI with a prompt asking for a model IELTS essay divided into sections
   - Prompt must return `{ sections: [{ id, content }] }` JSON
   - Log usage via `AiUsageLogService` with type `'sample_essay'`
   - Use `max_completion_tokens: 2048` (essays are longer than guides)

3. **Register in `writing-questions.module.ts`** — add `SampleEssayService` to providers.

4. **Add endpoint in `writing-questions.controller.ts`**:
   ```ts
   @Get('writing-questions/:id/sample-essay')
   async getSampleEssay(@Param('id') id: string) { ... }
   ```
   Error handling mirrors `getWritingGuide`.

5. **Build check**:
   ```bash
   cd packages/contracts && pnpm build
   cd apps/api && pnpm build
   ```

## AI Prompt Design

Prompt for task2:
```
Bạn là giáo viên IELTS Writing. Viết bài mẫu Task 2 band 7.0+ cho đề sau.
Trả về JSON: {"sections": [{"id": "introduction", "content": "..."}, {"id": "body1", "content": "..."}, {"id": "body2", "content": "..."}, {"id": "conclusion", "content": "..."}]}
Đề bài: {prompt}
Dạng đề: {type}
Yêu cầu: mỗi đoạn 80-120 từ, tiếng Anh học thuật.
```

Prompt for task1 uses ids: `introduction`, `overview`, `body1`, `body2`.

## Success Criteria

- [x] `GET /writing-questions/:id/sample-essay` returns sections on first call (generates + caches)
- [x] Second call returns cached data (no AI call)
- [x] `WritingQuestionResponse` contract unchanged
- [x] AI usage logged with type `'sample_essay'`
- [x] TypeScript build passes with no errors

## Completion Notes

- Added `SampleEssayResponse` as an additive contract and re-exported it.
- Added exact section-id validation for Task 1/Task 2 sample essays, including duplicate/extra id rejection.
- Added focused Node test-runner coverage for cached sample essays and malformed section ids.
- Verified with `pnpm --filter @writebuddy/contracts build`, `pnpm --filter @writebuddy/api build`, and `pnpm exec tsx --test src/writing-questions/*.test.ts`.

## Risk Assessment

- First-request latency ~3-5s (AI generation) — frontend must show loading state
- OpenAI may return malformed JSON — parse defensively, throw on invalid format (same as WritingGuideService)
- Section IDs in AI response may not match expected IDs — validate and throw if mismatch
