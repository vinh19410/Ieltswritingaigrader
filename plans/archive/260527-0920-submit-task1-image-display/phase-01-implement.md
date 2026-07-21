---
phase: 1
title: Implement
status: completed
priority: P2
effort: 30m
dependencies: []
---

# Phase 1: Implement

## Overview

Add image rendering in `EssaySubmission.tsx` — when `selectedQuestion.imageUrl` is set (Task 1 only), display the image above the prompt textarea.

## Architecture

- `WritingQuestion.imageUrl?: string` already exists in `writing-questions.ts`
- `EssaySubmission` already receives `selectedQuestion: WritingQuestion | null`
- No new props, types, or API calls needed — pure conditional render

## Related Code Files

- Modify: `apps/web/src/app/components/EssaySubmission.tsx`

## Implementation Steps

1. In `EssaySubmission.tsx`, locate the `Question/Prompt` section (around line 108)
2. Between the `<Label>Question/Prompt</Label>` and the `<Textarea>`, add a conditional image block:

```tsx
{selectedQuestion?.imageUrl && (
  <img
    src={selectedQuestion.imageUrl}
    alt={selectedQuestion.title}
    className="w-full rounded-md border object-contain max-h-72"
  />
)}
```

3. Keep the textarea editable (user can still override the prompt text)
4. No changes needed to `question-selection.tsx`, `writing-questions.ts`, or contracts

## Success Criteria

- [ ] Task 1 question with `imageUrl` → image renders above prompt textarea on `/submit`
- [ ] Task 1 question without `imageUrl` → no image, no layout shift
- [ ] Task 2 question → no image shown
- [ ] Image is responsive and doesn't overflow card on mobile
- [ ] No TypeScript errors (`pnpm run typecheck` passes)
