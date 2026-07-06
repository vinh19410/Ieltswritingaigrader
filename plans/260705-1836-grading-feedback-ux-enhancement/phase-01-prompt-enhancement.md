---
phase: 1
title: "Prompt Enhancement"
status: pending
priority: P1
dependencies: []
---

# Phase 1: Prompt Enhancement

## Overview

Update both AI prompts (`grading-prompt-builder.ts` and `grading-rewrite-prompt-builder.ts`) to produce richer, essay-specific feedback and a smarter improved essay.

## Requirements

### 1. Grading prompt (`grading-prompt-builder.ts`)

**Strengths — must be specific + upgrade hint:**
- Each `strengths` item must cite an exact phrase from the essay (already enforced).
- Add a NEW field `canUpgradeFurther: boolean` per strength item — true if this strength could be pushed to the next band level.
- Add `upgradeHint: string` (Vietnamese, one sentence) when `canUpgradeFurther` is true, empty string when false.
- Example output: `"Cụm "rising concerns about" cho thấy từ vựng học thuật tốt — có thể nâng cấp bằng cách dùng collocations phức tạp hơn như "growing apprehension about""`

**Suggestions — must be concrete + essay-tied:**
- Each suggestion must include:
  - `problem`: one quoted phrase from the essay showing the weakness (exact verbatim copy).
  - `fix`: a rewritten version of that phrase at a higher band level (English).
  - `explanation`: Vietnamese explanation of WHY this fix improves the band.
- Remove generic boilerplate suggestions like "cần cải thiện từ vựng".

**4-criteria feedback JSON shape change:**
```json
"strengths": [
  {
    "text": "<Vietnamese sentence with quoted essay phrase>",
    "canUpgradeFurther": true,
    "upgradeHint": "<Vietnamese hint>"
  }
],
"suggestions": [
  {
    "problem": "<exact phrase from essay>",
    "fix": "<improved English phrase>",
    "explanation": "<Vietnamese explanation>"
  }
]
```

### 2. Rewrite prompt (`grading-rewrite-prompt-builder.ts`)

**Improved essay — preserve student ideas:**
- Add explicit instruction: "You MUST preserve the student's original main arguments, examples, and position. If an argument is logically flawed, correct the logic but keep the same topic/point. Never replace the student's chosen examples with different ones."
- For Task 2: "Keep the student's thesis direction. If they argued 'technology benefits outweigh drawbacks', the rewrite must also argue that side."
- For Task 1: "Keep all the data points and comparisons the student chose to highlight."
- Add instruction: "The rewrite must contain exactly 4 complete paragraphs: introduction, body 1, body 2, conclusion (Task 2) or introduction, overview, body 1, body 2 (Task 1)."

**Collocations — topic-related vocabulary:**
- Change framing: "Select 10 topic-related vocabulary collocations that are highly useful for this IELTS topic. Prioritize collocations that are topic-specific (not just general academic), appear in the improved essay, and would help the student on future essays about the same topic."
- Rename the JSON key from `collocations` to `topicCollocations` to make the intent explicit (contract change tracked in Phase 2).

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`

## Implementation Steps

1. Open `grading-prompt-builder.ts`.
2. Update the system prompt's `strengths` instruction to require `canUpgradeFurther` + `upgradeHint` fields.
3. Update the system prompt's `suggestions` instruction to require `problem` + `fix` + `explanation` fields.
4. Update the example JSON in the system prompt to reflect the new shape for `strengths` and `suggestions` in all four criteria.
5. Update the "Before returning JSON" self-check instruction to also verify `suggestions` all have `problem`/`fix`/`explanation`.
6. Open `grading-rewrite-prompt-builder.ts`.
7. Add the idea-preservation constraint paragraph to the system prompt.
8. Add the 4-paragraph structure requirement.
9. Change collocation framing to "topic-related vocabulary" and rename the key to `topicCollocations` in the user prompt template.

## Success Criteria

- [ ] Grading prompt system prompt contains `canUpgradeFurther` and `upgradeHint` instructions for strengths
- [ ] Grading prompt system prompt requires `problem`/`fix`/`explanation` for each suggestion
- [ ] Rewrite prompt system prompt explicitly forbids switching the student's position/examples
- [ ] Rewrite prompt requires 4-paragraph structure in output
- [ ] Rewrite prompt uses "topic-related vocabulary" framing and `topicCollocations` key name
- [ ] Both prompt files pass TypeScript typecheck (`pnpm typecheck`)

## Risk Assessment

- Changing the JSON shape for `strengths` and `suggestions` is a **breaking contract change** — Phase 2 must update the Zod schemas before Phase 3 can render them.
- Model may not always respect the idea-preservation instruction. This is an acceptable limitation for v1; can add a validator in the grading service if needed.
- **[VALIDATED]** 4-paragraph count will be validated at runtime in `grading-rewrite.service.ts`. Count blank-line-separated paragraphs after the rewrite arrives. If count ≠ 4, retry once. Log a warning if retry also fails (don't block the response).
- The `upgradeHint` field will be empty string for Band 9 strengths — frontend must handle this gracefully.
