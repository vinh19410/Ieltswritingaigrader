---
phase: 1
title: "Research and contracts"
status: completed
priority: P1
dependencies: []
---

# Phase 1: Research and contracts

## Overview

Verify current flow boundaries and decide the minimum contract change for direct submission uploads before UI work starts.

## Requirements

- Functional: identify current Full Test setup, custom-question submit, grading request, and result storage boundaries.
- Non-functional: preserve existing grading behavior for regular published questions; avoid fake upload parsing.

## Architecture

Current verified facts:

- Full Test setup currently has manual and random modes in `apps/web/src/app/components/full-test-setup.tsx`.
- Custom questions currently create a `WritingQuestion` with `id: "custom"`, prompt text, optional image URL, then route to `/submit/custom`.
- `EssaySubmission` currently builds `EssaySubmissionPayload` with `content`, `question`, `task`, `type`, and optional real `questionId`; it intentionally omits sentinel `custom` ids.
- `packages/contracts/src/grading-contracts.ts` currently has no upload metadata fields.
- Docs state real essay upload handling is not implemented yet.

Design split:

1. Keep typed direct submissions on existing `POST /grading` payload.
2. Add upload support only through explicit API multipart/extraction boundary; do not send large base64 essay files in the grading JSON body.
3. Treat prompt image as Task 1 context. Either include it in a future multimodal grading payload or store it as UI-only until API support is implemented. Do not pretend the text model sees the image unless the API consumes it.

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.service.ts`
- Read: `apps/web/src/app/components/EssaySubmission.tsx`
- Read: `apps/web/src/app/components/custom-question-setup.tsx`
- Read: `apps/web/src/app/components/full-test-setup.tsx`

## Implementation Steps

1. Map all current request/response types for normal grading and Full Test grading.
2. Decide whether initial direct submission needs new schema fields or can reuse `essaySubmissionSchema` for typed text.
3. If prompt image must reach the model in this change, add a bounded optional image attachment field and update grading prompt/model call accordingly.
4. If essay upload extraction is in scope, define a separate endpoint such as `POST /grading/extract-submission` with multipart input and real parser/OCR integration.
5. Update API error responses for unsupported file types and extraction failures.

## Success Criteria

- [x] Contract decision documented in implementation notes or code comments by invariant, not plan IDs.
- [x] No large base64 essay documents are added to `gradingRequestSchema` unless bounded and intentionally accepted.
- [x] Existing regular question grading payload remains backward compatible.
- [x] Direct typed submission has a clear path through current grading endpoint.

## Implementation Notes

- Direct typed custom submissions reuse the existing grading contract with no schema change.
- Prompt images are not serialized to grading JSON; they stay browser-side as prompt reference/revision context.
- Non-typed essay sources remain disabled until a real extraction boundary is implemented.

## Risk Assessment

- Risk: sending handwritten image/doc directly to text grading creates fake behavior. Mitigation: require real extraction or block unsupported upload modes with honest UI copy.
- Risk: prompt image not used by API while shown in UI. Mitigation: surface as optional context only when API actually forwards it to the model, or clearly keep it preview-only until Phase 4.
