---
phase: 3
title: Migrate HTTP routes to NestJS controllers
status: completed
priority: P1
effort: 1.5h
dependencies:
  - 2
---

# Phase 3: Migrate HTTP routes to NestJS controllers

## Overview

Convert the 3 existing Hono routes (`/health`, `/grading`, `/writing-questions`) into NestJS controllers with proper service layer separation.

## Requirements

- Functional: All 3 endpoints return identical responses to current Hono implementation
- Non-functional: Validation via Zod (keep existing schemas from contracts), proper HTTP status codes

## Architecture

```
src/
├── health/
│   └── health.controller.ts
├── grading/
│   ├── grading.controller.ts
│   └── grading.module.ts
├── writing-questions/
│   ├── writing-questions.controller.ts
│   ├── writing-questions.service.ts
│   └── writing-questions.module.ts
```

## Related Code Files

- Create: `src/health/health.controller.ts`
- Create: `src/grading/grading.controller.ts`, `src/grading/grading.module.ts`
- Create: `src/writing-questions/writing-questions.controller.ts`
- Create: `src/writing-questions/writing-questions.service.ts`
- Create: `src/writing-questions/writing-questions.module.ts`
- Delete: `src/writing-questions/get-writing-questions-route.ts` (old Hono route)
- Modify: `src/app.module.ts` (import new modules)

## Implementation Steps

1. **Health controller** (`src/health/health.controller.ts`):
   - `@Controller()` with `@Get('health')`
   - Returns `{ ok: true, service: 'ielts-writing-ai-grader-api' }`
   - Replace the placeholder in `app.controller.ts` from phase 1

2. **Grading module** (`src/grading/`):
   - `grading.controller.ts`: `@Post('grading')` endpoint
   - Parse body, validate with `gradingRequestSchema.safeParse()`
   - On invalid: return 400 with `{ ok: false, message, issues }`
   - On valid: return 202 with `createPlaceholderGradingResponse(parsed.data)`
   - Import `@ielts-writing-ai-grader/contracts`

3. **Writing Questions module** (`src/writing-questions/`):
   - `writing-questions.service.ts`:
     - Inject `MONGO_DB` token
     - Method `findQuestions(filter, limit, offset)` — queries `writing_questions` collection
     - Method `countQuestions(filter)` — count documents
     - Same projection and filter logic as current route
   - `writing-questions.controller.ts`:
     - `@Get('writing-questions')` with `@Query()` params
     - Validate/clamp `limit` (1-50, default 20) and `offset` (>=0)
     - Validate `task` against allowed values
     - Return `{ items, total }` — same shape as current

4. **Register modules** in `app.module.ts`:
   - Import `GradingModule`, `WritingQuestionsModule`
   - Health controller stays in AppModule or its own module

5. **Delete old Hono route file**: `src/writing-questions/get-writing-questions-route.ts`

6. Verify: `nest start`, hit all 3 endpoints, compare responses to current.

## Success Criteria

- [ ] `GET /health` → `{ ok: true, service: '...' }`
- [ ] `POST /grading` with valid body → 202 placeholder response
- [ ] `POST /grading` with invalid body → 400 with issues
- [ ] `GET /writing-questions` → `{ items: [...], total: N }`
- [ ] `GET /writing-questions?task=task1&limit=5&offset=0` → filtered results
- [ ] CORS enabled for `http://localhost:9000`

## Risk Assessment

- Contracts package ESM import — if CJS can't resolve, add a CJS build target to contracts or use dynamic import
- Zod validation in controller (not NestJS pipes) — keeps parity with current behavior, avoids class-validator dependency
