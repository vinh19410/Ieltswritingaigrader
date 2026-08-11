---
phase: 2
title: "Remove Task 2 paragraph feedback end-to-end"
status: completed
priority: P1
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Remove Task 2 paragraph feedback end-to-end

## Overview

Implement the three defense layers so Task 2 never requests, never persists, and never displays paragraph-level analysis, while Task 1 is unchanged.

## Requirements

### Functional

- Task 2 grading prompt does **not** instruct or template `paragraphFeedback`
- Task 2 prompt explicitly bans `paragraphFeedback` (mirror Task 1 ban of logic/sentence blocks)
- `parseValidatedGradingResponse` deletes `paragraphFeedback` when `task === 'task2'` before schema validation/persist
- `GradingResults` does not render `GradingParagraphFeedbackSection` when `question?.task === 'task2'`
- Task 1 prompt + strip + UI paths unchanged for PF

### Non-functional

- No schema contract break
- No Mongo migration
- Do not lower completion token cap in this PR
- Do not reject Task 2 responses merely for containing PF (strip instead — avoid wasted retries)

## Architecture

```text
buildGradingPrompt(task)
  task1 → keep PF guidance + labels + JSON template + rules
  task2 → omit PF guidance/template; rules include must-NOT-include paragraphFeedback
         keep logicAnalysis + sentenceCorrections MUST

parseValidatedGradingResponse(attempt)
  task1 → delete logicAnalysis, sentenceCorrections (existing)
  task2 → delete paragraphFeedback (new); cap sentenceCorrections (existing)

GradingResults
  question?.task !== 'task2' && <GradingParagraphFeedbackSection ... />
```

### Prompt change shape (pseudocode)

```ts
// Remove TASK_2_PARAGRAPH_FEEDBACK_RULE inject from Task 2 idea-depth branch.

// Wrap shared PF section:
const paragraphFeedbackSection = isTask1
  ? `Also provide paragraph-level feedback:
- Detect paragraph boundaries...
- return at least 2 paragraphFeedback entries
- labels: ${paragraphLabels}
...`
  : ''

// JSON template: include "paragraphFeedback": [...] only when isTask1
// Rules bullet for PF only when isTask1
// Task 2 rules line:
// - Task 2 must NOT include "paragraphFeedback"; must include non-empty logicAnalysis + sentenceCorrections
```

### Sanitizer change shape

```ts
if (task === 'task1') {
  delete record.logicAnalysis
  delete record.sentenceCorrections
} else {
  delete record.paragraphFeedback
  if (Array.isArray(record.sentenceCorrections)) {
    record.sentenceCorrections = record.sentenceCorrections.slice(0, SENTENCE_CORRECTIONS_MAX)
  }
}
```

### UI change shape

```tsx
{question?.task !== "task2" && (
  <GradingParagraphFeedbackSection feedback={result.paragraphFeedback} />
)}
```

Do **not** gate on presence of `logicAnalysis` (would hide PF incorrectly if Task 1 ever had noise).

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-response-validation.ts`
- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Optional docs touch (only if evergreen docs claim PF for both tasks): `docs/codebase-summary.md`, `docs/project-changelog.md` — prefer changelog one-liner when product surface changes
- Do not modify: `packages/contracts/src/grading-contracts.ts` schema shape
- Do not modify: rewrite generation / email paths

## Implementation Steps

1. **Prompt — delete Task 2 PF depth rule**
   - Remove `TASK_2_PARAGRAPH_FEEDBACK_RULE` constant usage (and constant if unused).
   - Keep Task 2 idea-depth + logic/sentence rules.

2. **Prompt — task-gate shared PF block**
   - Move "Also provide paragraph-level feedback…" block behind `isTask1`.
   - Move JSON `"paragraphFeedback": [...]` fragment behind `isTask1` (or empty string for T2).
   - Move Rules bullet requiring PF entries behind `isTask1`.
   - Keep `paragraphLabels` only on Task 1 branch (avoid dead Task 2 labels string if unused).

3. **Prompt — explicit Task 2 ban**
   - Next to existing Task 2 MUST logic/sentence rule, add: Task 2 must NOT include `"paragraphFeedback"`.
   - Symmetric with Task 1 "must NOT include logicAnalysis/sentenceCorrections".

4. **API strip**
   - In `parseValidatedGradingResponse`, when `task !== 'task1'` (or `task === 'task2'`), `delete record.paragraphFeedback` before `generatedGradingResponseSchema.safeParse`.
   - Preserve existing sentenceCorrections cap.

5. **UI gate**
   - In `GradingResults.tsx`, wrap paragraph section with `question?.task !== "task2"`.
   - Leave `GradingParagraphFeedbackSection` internals alone (empty still returns null).

6. **Persistence / shared mappers**
   - No required change: if PF absent, existing spread omit works.
   - Leave shared-submissions forward of PF as-is (historical Task 1 / accidental data).

## Success Criteria

- [ ] Task 2 system prompt does not contain PF JSON template or "at least 2 paragraphFeedback" instruction
- [ ] Task 2 system prompt contains explicit ban of paragraphFeedback
- [ ] Task 1 system prompt still contains full PF contract
- [ ] Chatty Task 2 model reply with PF is accepted but PF stripped from validated output
- [ ] Task 1 reply with PF still retains PF
- [ ] UI source gates section for Task 2 via `question?.task`

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Incomplete prompt gate | Task 2 prompt still matches `"paragraphFeedback"` | Fail phase 3 prompt tests; fix before merge |
| Reject-on-PF (wrong) | Task 2 grades retry/fail when model emits PF | Must strip, never reject for PF presence |
| UI missing `question` on some route | Historical T2 PF briefly shows | Fail-open OK; add question prop if a real route found |
| Token cap premature cut | truncation rises | Do not change cap this PR; observe post-deploy |

## Rollback

Revert the three file edits. Historical data unchanged; new grades without PF remain valid optional absence.
