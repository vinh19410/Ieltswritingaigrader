---
phase: 1
title: "Add single-question API endpoint"
status: pending
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Add single-question API endpoint

## Overview

Add `GET /writing-questions/:id` to the API so the web app can fetch a single question by ID on page load.

## Requirements

- Functional: Return a single `WritingQuestionResponse` by `_id`, filtered to `published` status only.
- Non-functional: Reuse existing `WritingQuestionsService` and MongoDB collection.

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.service.ts`

## Implementation Steps

1. Add `findOneById(id: string)` method to `WritingQuestionsService`:
   - Query `writing_questions` collection with `{ _id: new ObjectId(id), status: 'published' }`.
   - Return mapped `WritingQuestionResponse | null`.
   - Handle invalid ObjectId gracefully (return null).
2. Add `@Get('writing-questions/:id')` to `WritingQuestionsController`:
   - Call `findOneById(id)`.
   - If null, throw 404.
   - Return the response.
   - Place this route ABOVE the existing `writing-questions/:id/writing-guide` route to avoid path conflicts (or use distinct path ordering).

## Success Criteria

- [ ] `GET /writing-questions/<valid-id>` returns 200 with question data
- [ ] `GET /writing-questions/<invalid-id>` returns 404
- [ ] Only `published` questions are returned
