---
phase: 1
title: Build Gold Eval Dataset
status: completed
priority: P1
effort: 4h
dependencies: []
---

# Phase 1: Build Gold Eval Dataset

## Context Links

- Current request: evaluate before deciding whether to change grading model.
- Grading contract: `packages/contracts/src/grading-contracts.ts`
- Current prompt: `apps/api/src/grading/grading-prompt-builder.ts`
- Privacy rule: do not commit confidential learner essays or API credentials.

## Overview

Define the gold dataset shape and prepare sanitized eval cases. This phase creates only safe schemas/templates in git; real essays stay in a local ignored folder or external storage.

## Key Insights

- Model quality cannot be judged from one anecdotal user complaint.
- IELTS grading needs per-criterion labels, not only `overallBand`.
- Feedback quality needs human-readable rubrics; automatic score accuracy alone misses "too generic" comments.
- Raw essays may contain personal data. Default must be local/private.

## Requirements

- Functional: dataset supports Task 1 and Task 2, essay prompt, essay text, target bands, teacher notes, and optional feedback-quality annotations.
- Non-functional: no private essay content committed; schema validates before runner calls OpenAI.
- Acceptance: at least 20 cases before final A/B; smaller 3-case synthetic sample allowed for smoke tests only.

## Architecture

```
private/local eval data
  -> Zod dataset schema
  -> runner input cases
  -> model outputs
  -> metrics/report
```

Dataset case shape:

```ts
{
  id: "task2-band6-opinion-001",
  task: "task1" | "task2",
  type: EssayType,
  question: string,
  essay: string,
  target: {
    overallBand: number,
    taskResponse: number,
    coherenceCohesion: number,
    lexicalResource: number,
    grammaticalRange: number
  },
  teacherNotes?: string,
  expectedIssueTags?: string[]
}
```

## Related Code Files

- Create: `apps/api/src/grading-evals/grading-eval-contracts.ts` — Zod schema and types for eval cases/results.
- Create: `apps/api/src/grading-evals/fixtures/README.md` — how to prepare private cases.
- Create: `apps/api/src/grading-evals/fixtures/sample-cases.json` — tiny synthetic smoke fixture only.
- Modify: `.gitignore` — ignore private eval inputs and raw eval outputs.

## Implementation Steps

1. Add `grading-eval-contracts.ts` with case schema using existing `essayTypeSchema` where possible.
2. Define strict target band validation: 4.0-9.0, 0.5 increments, all 4 criteria required.
3. Add fixture README with redaction checklist:
   - remove names, emails, phone numbers, school IDs;
   - replace personal stories with neutral equivalents when needed;
   - keep IELTS-relevant language errors intact.
4. Add `sample-cases.json` with 2-3 synthetic cases for runner smoke tests.
5. Add `.gitignore` entries:
   - `apps/api/src/grading-evals/fixtures/private/`
   - `apps/api/src/grading-evals/output/`
6. Prepare real local dataset under ignored private folder after user supplies essays.
7. Validate fixture load locally before any API calls.

## Todo List

- [x] Schema validates synthetic fixture.
- [x] Private fixture path ignored by git.
- [x] Dataset README explains minimum sample distribution.
- [x] Real eval cases prepared or explicitly marked pending.

## Success Criteria

- [x] At least 20 private eval cases planned; 30 preferred.
- [x] Balanced coverage: Task 1 >= 8 cases, Task 2 >= 12 cases.
- [x] Target labels exist for overall and all 4 criteria.
- [x] `git status` shows no raw private fixture data staged.

## Risk Assessment

- Risk: dataset too small, decision noisy. Mitigation: no switch decision below 20 cases.
- Risk: teacher labels inconsistent. Mitigation: track reviewer/source and allow disagreement notes.
- Risk: privacy leak. Mitigation: ignored private path + redaction checklist + no raw output commit.

## Security Considerations

- Do not log full essay text in terminal summaries.
- Do not upload private eval data to public services beyond configured OpenAI API calls.
- Do not commit API keys, raw learner essays, or teacher notes.

## Next Steps

- Phase 2 consumes validated fixtures and runs candidates offline.
