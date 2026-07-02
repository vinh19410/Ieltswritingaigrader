# PM Status Sync - 260701 Enrich Grading Feedback Prompt

## Snapshot

| Item | State |
|---|---|
| Plan | `plans/260701-2001-enrich-grading-feedback-prompt` |
| Status | Completed |
| Phases | 2/2 completed |
| Main files | `grading-prompt-builder.ts`, `grading.service.spec.ts` |
| Follow-up files | `grading-evals/call-grading-model.ts`, `grading-evals/call-grading-model.test.ts` |

## Done

- Prompt asks for quote-anchored strengths/weaknesses and `at least 2` feedback items.
- Prompt asks for task-specific `subCriteria` integer scores.
- Prompt asks for `paragraphFeedback` quote/comment/rewrite with schema-safe labels only.
- Prompt hard word caps removed; grammar quote rules kept.
- Tests updated for prompt contract and Task 1/Task 2 branching.
- Eval runner completion cap aligned to 8000 for enriched shared prompt.

## Validation

| Check | Result |
|---|---|
| `pnpm exec tsx --test src/grading/grading.service.spec.ts` | 21 pass |
| `pnpm exec tsx --test src/grading/grading-result-persistence.spec.ts` | 1 pass |
| `pnpm --filter @writebuddy/api test:grading` | 27 pass |
| `pnpm --filter @writebuddy/api test:grading-evals` | 16 pass |
| `pnpm --filter @writebuddy/api typecheck` | pass |
| `pnpm --filter @writebuddy/api build` | pass |
| `git diff --check` | pass |

## Review

- Tester: DONE, criteria verified.
- Debugger: DONE_WITH_CONCERNS, paragraph label/schema risk fixed.
- Code reviewer: DONE_WITH_CONCERNS, eval token cap fixed.
- Remaining landing note: include untracked `call-grading-model.test.ts`.

## Unresolved Questions

None.
