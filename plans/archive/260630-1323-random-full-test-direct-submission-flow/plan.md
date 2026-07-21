---
title: "Random Full Test and Direct Submission Flow"
description: "Simplify Full Test to random-only and turn custom questions into direct typed grading submissions with browser-only Task 1 prompt image reference."
status: completed
priority: P2
branch: "develop"
tags: [writing-flow, full-test, grading, uploads]
blockedBy: []
blocks: []
created: "2026-06-30T13:23:31.164Z"
createdBy: "ck:plan"
source: skill
---

# Random Full Test and Direct Submission Flow

## Overview

Change the writing entry flow so Full Test has one path only: random Task 1 + random Task 2. Replace the current custom-question builder with a direct typed submission checker: user enters the prompt, optionally attaches a browser-only Task 1 prompt image reference, and submits typed essay content. Handwritten image and document extraction are deferred.

WebFetch for the Lexibot URL returned 502, so this plan uses the user's described target flow plus current repo patterns verified in README/docs/code.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Research and contracts](./phase-01-research-and-contracts.md) | Complete |
| 2 | [Full Test random-only setup](./phase-02-full-test-random-only-setup.md) | Complete |
| 3 | [Direct custom submission inputs](./phase-03-direct-custom-submission-inputs.md) | Complete |
| 4 | [API upload grading boundary](./phase-04-api-upload-grading-boundary.md) | Deferred |
| 5 | [Tests and docs](./phase-05-tests-and-docs.md) | Complete |

## Dependencies

- Phase 1 blocks all implementation phases.
- Phase 2 can ship independently after Phase 1.
- Phase 3 implements the first direct checker UX.
- Phase 4 adds durable API support for uploaded essay sources when real extraction is chosen.
- Phase 5 validates and updates docs.

## Acceptance Criteria

- [x] Full Test tab no longer offers manual question picking; random selection is the only setup option.
- [x] Random Full Test still respects 2-credit quota and API fallback question behavior.
- [x] The old custom question setup becomes a direct submission entry flow, not a question-selection pre-step.
- [x] Direct submission supports prompt text and Task 1 prompt image.
- [x] Direct submission supports typed essay text in the initial implementation.
- [x] Handwritten essay image and doc/docx/pdf upload are designed behind a real extraction boundary, not fake parsed text.
- [x] Shared contracts/API validation remain explicit; no unbounded file payloads in JSON.
- [x] Focused typecheck/build/tests pass for changed workspaces.

## Implementation Notes

- Typed direct custom submissions reuse the existing `POST /grading` JSON shape: `task`, `type`, `question`, and typed `content`.
- Task 1 prompt images are browser-only prompt references and revision context; grading still uses prompt text until multimodal support exists.
- Handwritten image and document essay sources are visible as disabled future modes. Real extraction remains deferred until accepted formats and parser/OCR choices are confirmed.

## Key Files

- `apps/web/src/app/components/full-test-setup.tsx`
- `apps/web/src/app/components/full-test-setup-parts.tsx`
- `apps/web/src/app/components/custom-question-setup.tsx`
- `apps/web/src/app/components/EssaySubmission.tsx`
- `apps/web/src/app/app-flow-store.ts`
- `apps/web/src/app/api-client.ts`
- `apps/web/src/routes/questions.tsx`
- `apps/web/src/routes/submit.tsx`
- `packages/contracts/src/grading-contracts.ts`
- `apps/api/src/grading/grading.controller.ts`
- `apps/api/src/grading/grading.service.ts`

## Validation Commands

- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/web typecheck`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm run build` when shared contracts or route behavior changes broadly.

## Open Questions

None for this pass. Upload extraction is deferred.
