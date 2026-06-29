---
phase: 1
title: "Extract Prompt Builder"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Extract Prompt Builder

## Overview

The `buildPrompt` method in `WritingGuideService` is private. The seed script needs the same prompt logic without importing the full NestJS service. Extract it to a standalone function, mirroring the `buildVocabularyPrompt` pattern.

## Requirements

- Functional: standalone exported function usable by both the service and the seed script
- Non-functional: no behavior change to existing service

## Related Code Files

- Create: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` (delete private method, import function)

## Implementation Steps

1. Create `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`:
   ```ts
   export interface WritingQuestionForPrompt {
     task: string;
     type: string;
     prompt: string;
   }

   export function buildWritingGuidePrompt(question: WritingQuestionForPrompt): string {
     // move existing task1/task2 prompt logic here verbatim
   }
   ```
2. In `writing-guide.service.ts`, delete `private buildPrompt(...)` and replace call site with `buildWritingGuidePrompt(doc)`.
3. Run `pnpm typecheck` from repo root — zero errors.

## Success Criteria

- [ ] `buildWritingGuidePrompt` exported from new file
- [ ] `WritingGuideService` imports and calls it — no behavior change
- [ ] `pnpm typecheck` passes
