---
phase: 4
title: "API upload grading boundary"
status: deferred
priority: P2
dependencies: [1, 3]
---

# Phase 4: API upload grading boundary

## Overview

Add the real backend boundary needed for non-typed essay sources: handwritten image, `.docx`, and optional PDF. This phase should be skipped if the first release only enables typed text.

Deferred this pass because the first release enables typed text only and accepted extraction formats were not confirmed. The UI shows non-typed sources as disabled future modes and does not send file payloads to grading.

## Requirements

- Functional: accept supported essay source files with strict size/type validation.
- Functional: extract text before grading; never fake extracted essay content.
- Functional: return actionable errors when extraction fails or handwriting is unreadable.
- Functional: support Task 1 prompt image as model-visible context only if the grading model call supports image input.
- Non-functional: do not log raw essays, images, doc contents, or local paths.

## Architecture

Use a separate upload/extraction path before normal grading, not a large JSON payload:

1. Web uploads file using `multipart/form-data`.
2. API validates MIME, extension, and size.
3. API extracts text:
   - `.docx`: use a real docx text extractor dependency if accepted.
   - PDF: use real PDF text extraction only if text PDFs are in scope.
   - Handwritten image: use OCR or a multimodal model extraction call.
4. API returns extracted text to the web for user review, or directly grades only after user confirms extracted text.
5. Web sends confirmed text to existing `POST /grading`.

Safer product flow: extraction returns text first; user edits/confirms; grading consumes text. This avoids charging for bad OCR.

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify/Create: `apps/api/src/grading/*upload*` or `apps/api/src/grading/submission-extraction*`
- Modify: `apps/api/src/grading/grading.module.ts`
- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Modify docs if new env/API dependency added.

## Implementation Steps

1. Confirm accepted formats and size limit.
2. Add contract schemas for extraction response and upload errors.
3. Add API endpoint with multipart handling and strict file validation.
4. Implement real extraction per accepted file type.
5. Add frontend upload UI that calls extraction endpoint and fills editable essay text after success.
6. Add user confirmation before grading extracted text.
7. Add tests for validation failures and extraction success using real minimal fixtures.

## Success Criteria

- [ ] Unsupported files fail before grading.
- [ ] Extracted essay text is visible/editable before charge if quota applies.
- [ ] No raw file contents are logged.
- [ ] API tests cover size/type validation and extraction error handling.

## Risk Assessment

- Risk: OCR/document extraction expands scope and dependencies. Mitigation: ship typed text first, then implement this phase after user confirms file formats.
- Risk: image prompt and handwritten essay image are different concepts. Mitigation: keep separate UI labels and payload fields.
