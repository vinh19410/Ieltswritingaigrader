---
phase: 4
title: "BE: File extraction service"
status: completed
priority: P2
dependencies: []
---

# Phase 4: BE: File extraction service

## Overview

`FileExtractionService` receives an in-memory `Express.Multer.File`, detects format from file extension, and returns the essay text. Images and PDFs use OpenAI Vision (already available); DOCX uses `mammoth` (new dep).

## File type → extraction strategy

| Extension | MIME | Strategy |
|-----------|------|----------|
| `.jpg .jpeg .png .webp .heic` | `image/*` | OpenAI Vision — OCR for handwritten text |
| `.pdf` | `application/pdf` | OpenAI Vision — handles both typed and handwritten |
| `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `mammoth.extractRawText()` → plain string |

Detection is by **lowercase extension** from `file.originalname` (not MIME type — MIME can be spoofed or wrong).

## Related Code Files

- Create: `apps/api/src/grading/file-extraction.service.ts`
- Modify: `apps/api/src/grading/grading.module.ts` (register provider)
- Add dep: `pnpm --filter @writebuddy/api add mammoth`
- Add dep: `pnpm --filter @writebuddy/api add -D @types/mammoth` (if types not bundled)

## Implementation Steps

1. **Install `mammoth`**:
   ```bash
   pnpm --filter @writebuddy/api add mammoth
   ```

2. **Create `file-extraction.service.ts`**:
   ```ts
   @Injectable()
   export class FileExtractionService {
     constructor(private readonly openai: OpenAI) {}

     async extractText(file: Express.Multer.File): Promise<string> {
       const ext = path.extname(file.originalname).toLowerCase();
       if (['.jpg','.jpeg','.png','.webp','.heic','.pdf'].includes(ext)) {
         return this.extractViaVision(file, ext);
       }
       if (ext === '.docx') {
         return this.extractDocx(file);
       }
       throw new BadRequestException(`Unsupported file type: ${ext}`);
     }
   }
   ```

3. **Vision extraction** (`extractViaVision`):
   - Convert `file.buffer` to base64
   - Determine `media_type`: for `.pdf` use `application/pdf`; for images use actual MIME from `file.mimetype` or derive from ext
   - Call `openai.chat.completions.create()` with:
     - model: `gpt-4o-mini` (cost-efficient, sufficient for OCR)
     - Single user message with `image_url` content block (base64 data URL)
     - System prompt: "Extract all essay text verbatim from this image/document. Output only the essay text, no commentary."
   - Return `response.choices[0].message.content ?? ""`

4. **DOCX extraction** (`extractDocx`):
   ```ts
   import mammoth from 'mammoth';
   const result = await mammoth.extractRawText({ buffer: file.buffer });
   return result.value.trim();
   ```

5. **Error handling**:
   - OpenAI call failure → throw `InternalServerErrorException('Failed to extract text from file')`
   - Empty extraction result → throw `UnprocessableEntityException('No text could be extracted')`
   - Unsupported extension → `BadRequestException`

6. **OpenAI injection**: The existing `GradingService` likely constructs `OpenAI` inline. Check if there's an injectable `OpenAI` provider; if not, construct directly using `ConfigService` to read `OPENAI_API_KEY`.

## Success Criteria

- [x] JPEG/PNG image of handwritten text returns extracted essay string
- [x] PDF (typed) returns full text content
- [x] DOCX returns plain text via mammoth
- [x] Unsupported extension throws 400
- [x] Empty extraction throws 422
- [x] `pnpm run typecheck` passes
