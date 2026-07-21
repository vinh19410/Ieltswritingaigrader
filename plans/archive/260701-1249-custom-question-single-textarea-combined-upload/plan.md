---
title: "Custom Question: single essay textarea + combined file upload"
description: "Replace 4-section essay form with single textarea; merge handwriting+document upload into one button; add BE file extraction + multipart grading endpoint"
status: completed
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-07-01T05:54:55.405Z"
createdBy: "ck:plan"
source: skill
---

# Custom Question: single essay textarea + combined file upload

## Overview

Three changes to the "Đề custom" flow:

1. **Essay writing area** — replace the 4-section `StructuredEssayForm` with a single tall `Textarea` + total word count, matching the `FullTestSession` UX pattern.
2. **Upload source** — remove the 3-button `CustomQuestionEssaySourceSelector`; add one combined file-upload button accepting `image/*` (handwriting photos) and `.pdf`/`.docx` (documents).
3. **Backend** — new `POST /grading/from-file` multipart endpoint; `FileExtractionService` auto-detects file type from extension and converts to text before passing to existing `gradeEssay()`.

Text-only submissions continue through existing `POST /grading` JSON path unchanged.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [FE: Single essay textarea](./phase-01-fe-single-essay-textarea.md) | Completed |
| 2 | [FE: Combined upload button](./phase-02-fe-combined-upload-button.md) | Completed |
| 3 | [BE: Multipart grading endpoint](./phase-03-be-multipart-grading-endpoint.md) | Completed |
| 4 | [BE: File extraction service](./phase-04-be-file-extraction-service.md) | Completed |

## Key files

| File | Change |
|------|--------|
| `apps/web/src/app/components/custom-question-setup.tsx` | Main: replace StructuredEssayForm → Textarea; wire upload |
| `apps/web/src/app/components/custom-question-essay-source-selector.tsx` | Delete |
| `apps/web/src/app/components/custom-question-essay-upload.tsx` | New combined upload component |
| `apps/web/src/app/api-client.ts` | Add `submitForGradingWithFile()` |
| `apps/api/src/grading/grading.controller.ts` | Add `POST /grading/from-file` multipart route |
| `apps/api/src/grading/file-extraction.service.ts` | New — image OCR + PDF + DOCX extraction |
| `apps/api/src/grading/grading.module.ts` | Register FileExtractionService |

## Dependencies

- Phases 3 & 4 are tightly coupled — implement together (service consumed by controller).
- Phase 2 FE can proceed in parallel with phases 3-4 once API contract is agreed.
- Phase 1 is fully independent.
