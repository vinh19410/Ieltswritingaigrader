---
phase: 1
title: "API Endpoint & AI Service"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: API Endpoint & AI Service

## Overview

Create a new API endpoint that returns an AI-generated writing guide for a specific question. Implements lazy generation with MongoDB caching.

## Requirements

- Functional: `GET /writing-questions/:id/writing-guide` returns 4 guide sections tailored to the question prompt
- Functional: First call triggers AI generation; subsequent calls return cached result
- Non-functional: AI generation should complete within 10s; cached responses < 100ms

## Architecture

```
WritingQuestionsController
  └── GET /:id/writing-guide
        └── WritingGuideService
              ├── checkCache(questionId) → MongoDB lookup
              ├── generateGuide(question) → Gemini API call
              └── saveGuide(questionId, guide) → MongoDB update
```

**MongoDB schema addition** to `writing_questions` document:
```typescript
writingGuide?: {
  sections: {
    title: string;    // e.g. "1. Introduction"
    content: string;  // AI-generated advice specific to this prompt
  }[];
  generatedAt: Date;
}
```

## Related Code Files

- Create: `apps/api/src/writing-questions/writing-guide.service.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts` (add new endpoint)
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts` (register service)
- Modify: `packages/contracts/src/writing-question-contracts.ts` (add response type)
- Modify: `apps/api/package.json` (add `@google/generative-ai` dependency)

## Implementation Steps

1. Add `@google/generative-ai` to `apps/api/package.json`
2. Add `WritingGuideResponse` type to contracts:
   ```typescript
   export interface WritingGuideSection {
     title: string;
     content: string;
   }
   export interface WritingGuideResponse {
     questionId: string;
     sections: WritingGuideSection[];
     generatedAt: string;
   }
   ```
3. Create `writing-guide.service.ts`:
   - Inject `Db` from MongoDB
   - `getOrGenerateGuide(questionId: string)`:
     - Fetch question doc from `writing_questions`
     - If `writingGuide` field exists → return cached
     - Else → call `generateWithAI(question)` → `$set` the `writingGuide` field → return
   - `generateWithAI(question)`:
     - Build prompt based on task type (task1 vs task2) and question prompt text
     - Use `gemini-2.0-flash` model with structured output (JSON array of 4 sections)
     - Output language: Vietnamese with English IELTS terms (e.g. "Introduction", "Overview")
     - Parse and validate response
   - No concurrency lock needed — accept duplicate calls on race condition
4. Add `GET writing-questions/:id/writing-guide` to controller
5. Register `WritingGuideService` in module
6. Add `GEMINI_API_KEY` to ConfigModule usage

## AI Prompt Design

**For Task 1:**
```
Bạn là giáo viên IELTS Writing. Dựa vào đề bài Task 1 sau, hãy viết hướng dẫn cụ thể cho học sinh gồm 4 phần:
1. Introduction - Cách paraphrase đề bài này cụ thể
2. Overview - Những xu hướng/đặc điểm nổi bật cần nêu
3. Body 1 - Nhóm dữ liệu nào nên mô tả trước, cách triển khai
4. Body 2 - Nhóm dữ liệu còn lại, cách so sánh

Đề bài: {question.prompt}
Loại biểu đồ: {question.type}
```

**For Task 2:**
```
Bạn là giáo viên IELTS Writing. Dựa vào đề bài Task 2 sau, hãy viết hướng dẫn cụ thể cho học sinh gồm 4 phần:
1. Introduction - Cách paraphrase và nêu quan điểm cho đề này
2. Body 1 - Ý chính cần triển khai, gợi ý lập luận
3. Body 2 - Ý phụ hoặc phản biện, gợi ý lập luận
4. Conclusion - Cách kết bài phù hợp với dạng đề này

Đề bài: {question.prompt}
Dạng đề: {question.type}
```

## Success Criteria

- [ ] `GET /writing-questions/:id/writing-guide` returns 4 sections on first call (triggers AI)
- [ ] Second call to same endpoint returns cached result (no AI call)
- [ ] Response time < 100ms for cached guides
- [ ] Handles missing question ID with 404
- [ ] Handles AI failure gracefully with 503

## Risk Assessment

- **Gemini rate limits:** Mitigated by caching — each question only generates once
- **AI output format:** Use structured output / JSON mode to ensure parseable response; fallback to static guide if parsing fails
- **Cost:** Minimal — one call per question lifetime, not per user visit
