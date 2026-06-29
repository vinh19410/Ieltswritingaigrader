---
phase: 2
title: "API Endpoint"
status: pending
priority: P2
effort: "1.5h"
dependencies: [1]
---

# Phase 2: API Endpoint

## Overview

Add `GET /writing-questions/:id/collocations` endpoint to the NestJS API. Mirrors the existing `/writing-guide` pattern exactly: check MongoDB cache on the question doc → generate via OpenAI if missing → store back → return.

## Requirements

- Functional:
  - Return `CollocationSuggestionsResponse` for a valid published questionId
  - Cache result in the writing question doc (field: `collocationSuggestions`)
  - Return 404 for unknown/unpublished question
  - Log AI usage via `AiUsageLogService`
- Non-functional: Same model (`gpt-5.4-mini`), same error handling pattern as `WritingGuideService`

## Architecture

```
WritingQuestionsController
  GET /writing-questions/:id/collocations
    → CollocationService.getOrGenerateSuggestions(id)
        → find question doc in MongoDB
        → if doc.collocationSuggestions exists → return cached
        → else → OpenAI call → parse JSON → $set on doc → return
```

AI prompt returns: `{"groups": [{"category": "...", "items": ["...", "..."]}]}`

5–6 groups, ~5 items each, e.g.:
- Task 1: "Mô tả xu hướng", "So sánh", "Nêu đặc điểm nổi bật", "Liên kết câu", "Số liệu"
- Task 2: "Nêu quan điểm", "Đưa ra lý do", "Ví dụ minh họa", "Nhượng bộ / Phản biện", "Kết luận"

## Related Code Files

- Create: `apps/api/src/writing-questions/collocation.service.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts`

## Implementation Steps

1. Create `collocation.service.ts`:
   - Inject `MONGO_DB` and `ConfigService` and `AiUsageLogService` (same as `WritingGuideService`)
   - Method `getOrGenerateSuggestions(questionId: string): Promise<CollocationSuggestionsResponse | null>`
   - Check `doc.collocationSuggestions` field; if present return it
   - Otherwise call OpenAI with prompt tailored to task type + question prompt
   - Parse JSON, validate groups array, store to `$set: { collocationSuggestions: { groups, generatedAt } }`
   - Log via `aiUsageLogService.logUsage({ type: 'collocation_suggestions', ... })`

2. Add route in `WritingQuestionsController`:
   ```ts
   @Get('writing-questions/:id/collocations')
   async getCollocationSuggestions(@Param('id') id: string) { ... }
   ```

3. Register `CollocationService` in `WritingQuestionsModule` providers array.

4. Verify `pnpm typecheck` and run existing writing-questions tests.

### Prompt template (task2 example)

```
Bạn là giáo viên IELTS Writing. Gợi ý collocations NGẮN GỌN cho đề Task 2 sau.
Trả về JSON: {"groups": [{"category": "...", "items": ["...", ...]}]}

Quy tắc:
- 5-6 groups, mỗi group 4-6 items
- items là collocations/phrases tiếng Anh học thuật (2-5 từ)
- category là tiếng Việt mô tả mục đích sử dụng

Đề bài: {question.prompt}
Dạng đề: {question.type}
```

## Success Criteria

- [ ] `GET /writing-questions/:id/collocations` returns `CollocationSuggestionsResponse`
- [ ] Second call returns cached result (no second OpenAI call)
- [ ] Returns 404 for non-existent questionId
- [ ] `pnpm typecheck` passes

## Risk Assessment

- **OpenAI parse failure**: wrap in try/catch, throw 503 (same as writing-guide)
- **Missing OPENAI_API_KEY**: constructor throws on startup (same as existing)
- Low blast radius — existing endpoints untouched
