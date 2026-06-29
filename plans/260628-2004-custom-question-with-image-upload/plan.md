---
title: "Custom Question Tab with Image Upload"
description: "Add a 4th 'Custom' tab to question selection so users can type their own prompt and optionally attach a reference image before writing."
status: pending
priority: P2
branch: "develop"
tags: [feature, web, ui]
blockedBy: []
blocks: []
created: "2026-06-28T13:06:45.547Z"
createdBy: "ck:plan"
source: skill
---

# Custom Question Tab with Image Upload

## Overview

Add a **Custom (Đề custom)** tab as the 4th option next to Task 1, Task 2, and Full Test on the question-selection screen. Users type their own question prompt (required) and optionally attach a reference image. On "Start Writing" a synthetic `WritingQuestion` (id: `"custom"`) is constructed and the normal `/submit` flow continues unchanged. The image is stored as a base64 data URL on `WritingQuestion.imageUrl` for display on the submission screen — it is **not** sent to the grading API, so no contract changes are required.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Custom Question UI](./phase-01-custom-question-ui.md) | Done |
| 2 | [Image Handling](./phase-02-image-handling.md) | Done |
| 3 | [i18n Strings](./phase-03-i18n-strings.md) | Done |
| 4 | [Essay Submission Integration](./phase-04-essay-submission-integration.md) | Done |

## Key Decisions

- Image is **client-side display only** — no API or contract changes for MVP.
- Image encoded as base64 data URL and stored on `WritingQuestion.imageUrl`.
- Max image size: 5 MB, accepted MIME types: `image/*` (client-side validation only).
- `canFetchSampleEssay` in `EssaySubmission.tsx` already blocks sample-essay mode for `id === "custom"` — no extra guard needed.
- Task type (Task 1 / Task 2) selectable inside the custom tab because it affects essay structure and grading prompt.
- Essay type defaults to `"opinion"` for Task 2 and `"report"` for Task 1 (can remain as-is; the grading service handles both).

## Acceptance Criteria

- [ ] "Custom" tab appears as 4th tab; layout stays consistent on mobile.
- [ ] Prompt textarea is required; "Start Writing" is disabled when empty.
- [ ] Image upload: drag-and-drop + click; accepts images; rejects >5 MB with inline error.
- [ ] After "Start Writing", user lands on `/submit` with custom prompt pre-filled and image visible.
- [ ] Sample-essay mode is disabled for custom questions (existing guard).
- [ ] i18n keys present in both `en` and `vi` locales.
- [ ] No TypeScript errors; `pnpm run typecheck` passes.
