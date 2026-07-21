---
phase: 3
title: "BE: Multipart grading endpoint"
status: completed
priority: P2
dependencies: [phase-04]
---

# Phase 3: BE: Multipart grading endpoint

## Overview

Add `POST /grading/from-file` multipart endpoint to `GradingController`. Accepts a file + essay metadata as form fields. Delegates file→text extraction to `FileExtractionService`, then calls the existing `gradeEssay()` with extracted content.

## Requirements

- Route: `POST /grading/from-file`
- Multipart form fields: `file` (binary), `question` (string), `task` (`task1|task2`), `type` (EssayType), `questionId?` (string)
- Validate metadata with Zod (same rules as `essaySubmissionSchema` minus `content`)
- File size limit: 10 MB (multer config)
- **Schema limit for file path** (validated decision): extracted content is capped at 8000 chars (not 5000). Use an inline Zod schema for this endpoint: `z.object({ content: z.string().max(8000), ... })`. Do NOT change `essaySubmissionSchema` in contracts — it remains 5000 for the standard `POST /grading` path. `FileExtractionService.extractText()` should truncate returned string to 8000 chars max.
- On success: return same `GradingSubmitResponse` shape as `POST /grading`
- Apply same throttle/quota guards as existing grading routes

## Related Code Files

- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.module.ts`
- Modify: `apps/api/src/app.module.ts` (if `MulterModule` needs global setup)
- Read: `packages/contracts/src/grading-contracts.ts` (reuse schemas)

## Implementation Steps

1. **`grading.controller.ts`** — add route:
   ```ts
   @Post('from-file')
   @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
   async gradeFromFile(
     @UploadedFile() file: Express.Multer.File,
     @Body() body: Record<string, string>,
   )
   ```
   - Validate `file` present; return 400 if missing
   - Validate `body` fields via Zod: `z.object({ question, task, type, questionId? })` (inline schema, reuse `essayTypeSchema` from contracts)
   - Call `fileExtractionService.extractText(file)` → `content: string`
   - Build `EssaySubmission`: `{ content, question, task, type, questionId }`
   - Call `this.gradingService.gradeEssay(essaySubmission)` (existing method)
   - Return `{ status: 'completed', result }` + quota headers

2. **`grading.module.ts`**:
   - Import `MulterModule` with memory storage (no disk writes — file lives in buffer)
   - Register `FileExtractionService` as provider

3. Add `@types/multer` to `devDependencies` if not present:
   ```bash
   pnpm --filter @writebuddy/api add -D @types/multer
   ```
   (`multer` itself is bundled with `@nestjs/platform-express` — no new runtime dep needed)

## Success Criteria

- [x] `POST /grading/from-file` returns 400 when file missing
- [x] `POST /grading/from-file` returns 400 when metadata invalid
- [x] `POST /grading/from-file` returns 413 when file > 10 MB
- [x] Valid request extracts text and returns grading result
- [x] Quota headers present in response
- [x] `pnpm run typecheck` passes
