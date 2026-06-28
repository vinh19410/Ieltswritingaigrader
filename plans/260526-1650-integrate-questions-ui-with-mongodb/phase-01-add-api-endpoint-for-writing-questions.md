---
phase: 1
title: Add API endpoint for writing questions
status: completed
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Add API endpoint for writing questions

## Overview

Add `GET /writing-questions` endpoint to the Hono API that queries MongoDB `writing_questions` collection and returns paginated results filtered by task type.

## Requirements

- Functional: List questions with filter by `task` (task1/task2), pagination (limit/offset), return only `status: 'draft'` or published records
- Non-functional: Response < 500ms, handle MongoDB connection errors gracefully

## Architecture

```
GET /writing-questions?task=task1&limit=20&offset=0
  → MongoDB query on writing_questions collection
  → Map document to API response shape
  → Return JSON array with total count
```

## Related Code Files

- Modify: `apps/api/src/index.ts` (add route)
- Create: `apps/api/src/writing-questions/get-writing-questions-route.ts`
- Create: `apps/api/src/writing-questions/create-writing-questions-mongo-client.ts`
- Reuse: `apps/api/src/writing-question-importer/writing-question-import-schema.ts` (types)

## Implementation Steps

1. Create `apps/api/src/writing-questions/` directory for the route module
2. Create a shared MongoDB client initialization (reuse `create-mongodb-client.ts` pattern from importer)
3. Create route handler that:
   - Parses query params: `task` (optional, "task1"|"task2"), `limit` (default 50), `offset` (default 0), `type` (optional filter)
   - Queries `writing_questions` collection with filters
   - Projects only needed fields (exclude `rawPayload`, `contentHash`)
   - Returns `{ items: [...], total: number }`
4. Register route in `apps/api/src/index.ts`
5. Add CORS middleware for local dev (web on :9000, api on :9001)

## Success Criteria

- [ ] `GET /writing-questions` returns all questions
- [ ] `GET /writing-questions?task=task1` filters by task
- [ ] `GET /writing-questions?type=bar+chart` filters by type
- [ ] Response includes `total` count for pagination
- [ ] Graceful error when MongoDB unavailable

## Risk Assessment

- MongoDB connection string must be available at runtime via env
- If collection empty, endpoint returns empty array (not error)
