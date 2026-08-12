---
phase: 2
title: "Prompt hardening + wire sanitizer into parser with attempt-aware policy"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Prompt hardening + wire sanitizer into parser with attempt-aware policy

## Overview

Layer 1 of the defense goes into `buildGradingPrompt` as a single top-level Rules line — no per-field repetition, keeping the ~480-line prompt from bloating further. Layer 2 wires the Phase-1 sanitizer into `parseValidatedGradingResponse` and threads an `isFinalAttempt` flag from `grading.service.ts` so the parser can pick the right policy:

- **Non-final attempt + foreign glyphs found:** throw `GradingResponseRejection('AI grading response contained non-Latin script text', ...)` — the existing retry loop already treats this class as retryable (`grading.service.ts:144-149`), spending attempt 2 on a cleaner reply.
- **Final attempt + foreign glyphs found:** run `generatedGradingResponseSchema.safeParse` on the sanitized copy; if it still validates, log a structured warning (field paths + captured glyphs) and return the sanitized copy so the learner still gets their grade. If the strip left a required-`.min(1)` field empty (e.g. `logicAnalysisItem.problem`, `strengthsSummary[]`, `vocabularyEnhancements.*`), throw `GradingResponseRejection` even on final attempt — the caller surfaces the standard grading error rather than persisting a blank field.

Historical persisted docs stay untouched because contracts remain unchanged. Runtime read paths for stored grading results do NOT re-validate against `gradingResponseSchema`, so a blank string smuggled in via strip-to-empty would silently persist and render as an empty UI cell — the final-attempt re-validate step above prevents this.

## Requirements

- Functional
  - Add exactly one Rules bullet to the grading system prompt: script constraint (Latin/Vietnamese diacritics/English/digits/punctuation only; forbid Hebrew, Arabic, Cyrillic, Greek, Devanagari, Thai, Hangul, Kana, CJK ideographs).
  - Add `isFinalAttempt: boolean` field to `GradingResponseAttempt` and `learnerInput: { essay: string; question: string }` field carrying the raw learner strings.
  - Extend `parseValidatedGradingResponse` to call `sanitizeGeneratedGradingResponse` **after** schema validation and `applyTask1ErrorCriterionDerivation` + `validateGeneratedGradingResponse` succeed (so the sanitizer never runs on a schema-invalid reply).
  - On final attempt with `foreignFieldPaths.length > 0`, re-run `generatedGradingResponseSchema.safeParse(sanitized)`; if it fails, throw `GradingResponseRejection` regardless of `isFinalAttempt` (prevents strip-to-empty silent persist on `.min(1)` fields).
  - Wire `grading.service.ts:118-142` retry loop to pass `isFinalAttempt: attempt === GRADING_OPENAI_MAX_ATTEMPTS`, `essay`, and `question` into the parser.
  - Use `Logger` (`this.logger` in service) at `warn` level for sanitizer activation on final attempt. Emit structured payload: `{ event: 'grading.script.sanitized', fieldPaths, capturedGlyphs, task, submissionId? }`. Cap `capturedGlyphs` at 20 chars to keep the log line bounded.
- Non-functional
  - No new dep.
  - Preserve current retry semantics — `GradingResponseRejection` remains the sole class of "retryable, application-layer" rejection.
  - Do NOT edit `packages/contracts/src/grading-contracts.ts`.

## Architecture

**Prompt change** (`apps/api/src/grading/grading-prompt-builder.ts`): append to the terminal `Rules:` block a single bullet before the last `- REMEMBER:` line. Draft copy:
> `- All feedback text must use only Latin script (Vietnamese with diacritics or English), digits, and standard punctuation. Do NOT include Hebrew, Arabic, Cyrillic, Greek, Devanagari, Thai, Hangul, Japanese kana, or CJK ideographs anywhere in the output.`

**Parser signature change** (`apps/api/src/grading/grading-response-validation.ts`):
```ts
export type GradingResponseAttempt = {
  aiText: string;
  finishReason: string | null;
  completionTokens: number;
  task: string;
  isFinalAttempt: boolean;
  learnerInput: { essay: string; question: string };
};
```

**Parser policy** (append after existing `validateGeneratedGradingResponse` succeeds):
```
result = sanitizeGeneratedGradingResponse(responseForEnforcement, learnerInput);
if (result.foreignFieldPaths.length > 0) {
  if (!isFinalAttempt) {
    throw new GradingResponseRejection(
      'AI grading response contained non-Latin script text.',
      `Non-Latin script in fields: ${result.foreignFieldPaths.join(', ')}; ${context}`,
    );
  }
  // Final attempt: guard strip-to-empty on required `.min(1)` fields — if the
  // sanitized copy no longer satisfies the schema, reject anyway.
  const reValidated = generatedGradingResponseSchema.safeParse(result.sanitized);
  if (!reValidated.success) {
    throw new GradingResponseRejection(
      'AI grading response left required fields empty after script sanitization.',
      `Post-strip schema failure: ${reValidated.error.issues.slice(0, 3).map(i => i.path.join('.')).join(', ')}; ${context}`,
    );
  }
  // Caller logs; parser returns sanitized copy.
}
return { data: result.sanitized, foreignFieldPaths: result.foreignFieldPaths };
```

Return-shape change: parser now returns `{ data, foreignFieldPaths }` so the service can emit the warning log (parser stays logger-free). Adjust the one call site in `grading.service.ts` and the parser's unit tests.

**Service wiring** (`apps/api/src/grading/grading.service.ts:118-142`):
```ts
const parseResult = parseValidatedGradingResponse({
  aiText: choice?.message?.content ?? '',
  finishReason: aiUsage.finishReason,
  completionTokens: aiUsage.completionTokens,
  task: essay.task,
  isFinalAttempt: attempt === GRADING_OPENAI_MAX_ATTEMPTS,
  learnerInput: { essay: essay.content, question: essay.question },
});
validatedResponse = parseResult.data;
if (parseResult.foreignFieldPaths.length > 0) {
  this.logger.warn(
    `grading.script.sanitized task=${essay.task} paths=${parseResult.foreignFieldPaths.join('|')}`,
  );
}
break;
```

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts` (single Rules bullet)
- Modify: `apps/api/src/grading/grading-response-validation.ts` (signature + policy)
- Modify: `apps/api/src/grading/grading.service.ts` (pass `isFinalAttempt`, `learnerInput`; consume new return shape; warn log)
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` (assert new Rules line present)
- Modify: `apps/api/src/grading/grading-response-validation.test.ts` (attempt-aware policy: reject on non-final, strip on final, no-op when clean)
- Modify: `apps/api/src/grading/grading.service.spec.ts` (assert retry loop consumes attempt 2 on script rejection; assert warn log on final-attempt strip)
- Do NOT modify: `packages/contracts/src/grading-contracts.ts`

## Implementation Steps

1. **Sequencing precondition:** commit or stash the in-flight `packages/contracts/src/grading-contracts.ts`, `apps/api/src/grading/grading-prompt-builder.ts`, and `apps/web/src/app/components/grading-sub-criteria-grid.tsx` changes (subCriteria-cap work) before starting Phase-1/2 edits, so this plan's diff can be reviewed cleanly.
2. Prompt: insert the script-constraint bullet into `Rules:` block of `buildGradingPrompt` (both Task 1 and Task 2 paths — the block is shared, one insertion). Update `grading-prompt-builder.test.ts` to assert the string is present in `system`.
3. Extend `GradingResponseAttempt` with `isFinalAttempt` and `learnerInput`.
4. In `parseValidatedGradingResponse`, after the existing enforcement `try/catch`, call the sanitizer, apply the reject / re-validate-on-strip / return-sanitized policy, and return `{ data, foreignFieldPaths }`.
5. Grep for other callers before pushing signature change: `grep -rn "parseValidatedGradingResponse\|GradingResponseAttempt" apps packages --include="*.ts" | grep -v dist`. Expected hits: `apps/api/src/grading/grading.service.ts` and `grading-response-validation.test.ts` only.
6. Update the one call site in `grading.service.ts`: pass new fields, read `parseResult.data`, emit warn log when paths present.
7. Update `grading-response-validation.test.ts` and `grading.service.spec.ts` per the test matrix.
8. Full grading suite: `pnpm --filter @writebuddy/api test`.
9. Typecheck: `pnpm run typecheck`.

## Success Criteria

- [ ] Prompt contains the exact script-constraint bullet, verified by a test regex on `system`.
- [ ] Parser: with `isFinalAttempt: false` + Hebrew glyph in `strengths[0].upgradeHint` → throws `GradingResponseRejection` with `usageError` starting `'AI grading response contained non-Latin script text.'`.
- [ ] Parser: with `isFinalAttempt: true` + same input → returns `{ data: <sanitized>, foreignFieldPaths: [...] }`, `data.taskResponse.strengths[0].upgradeHint` ends with `"…của một bên."`.
- [ ] Parser: clean input with `isFinalAttempt: false` → returns `{ data, foreignFieldPaths: [] }`, no throw.
- [ ] Parser: essay containing Hebrew glyph AND same glyph in `weaknesses[0]` → `foreignFieldPaths: []`, no throw.
- [ ] Parser: final attempt + leak that would leave a `.min(1)` field empty after strip (e.g. `logicAnalysisItem.problem` = `"בלבד"` alone) → throws `GradingResponseRejection` with `usageError` mentioning "left required fields empty".
- [ ] Service: attempt 1 raises script rejection → retry loop enters attempt 2; if attempt 2 clean → grade succeeds.
- [ ] Service: attempt 1 & 2 both leak (survivable strip) → attempt 2 returns sanitized data, `logger.warn` called once with a message containing `grading.script.sanitized`, request returns 200 with sanitized grade.
- [ ] Service: attempt 1 & 2 both leak (strip-to-empty on required field) → 500 with standard grading error, no blank data persisted.
- [ ] Diff introduced by THIS plan does not touch `packages/contracts/` (verify with `git diff <baseline-commit> -- packages/contracts` where `<baseline-commit>` is the commit before Phase-1 work; the working tree may carry unrelated in-flight changes to `grading-contracts.ts` from the subCriteria-cap work).
- [ ] `pnpm --filter @writebuddy/api test` green; `pnpm run typecheck` green.

## Risk Assessment

- **Risk:** Return-shape change to parser breaks any callsite besides `grading.service.ts`. **Signal:** typecheck fails. **Response:** grep confirms `parseValidatedGradingResponse` is imported only by grading.service.ts (verify at implementation time); adjust any additional callsite discovered.
- **Risk:** Prompt change slightly alters model output distribution and destabilizes existing tests that assert on exact prompt strings. **Signal:** `grading-prompt-builder.test.ts` fails on unrelated assertions. **Response:** only assertions counting sub-strings should exist — no snapshot-based prompt test; if snapshot exists, update it.
- **Risk:** Final-attempt strip cleans a leak that also empties a schema-required `.min(1)` field (`logicAnalysisItem.problem`, `strengthsSummary[]`, `vocabularyEnhancements.*`). Runtime read paths for stored grading results do NOT re-parse via `gradingResponseSchema`, so a blank field would silently persist and render as an empty UI cell. **Signal:** shared-link view shows a blank hint / logic-problem row after a sanitized grade. **Response:** on final attempt with `foreignFieldPaths.length > 0`, re-run `generatedGradingResponseSchema.safeParse(sanitized)`; if invalid, throw `GradingResponseRejection` regardless of attempt index — the caller surfaces the standard grading error rather than persisting garbage. Unit-tested via the strip-to-empty case in Success Criteria.
- **Risk:** `warn` log spam if a bad model version regresses. **Signal:** log volume spike. **Response:** alerting is outside scope; the structured log line is greppable and gives ops a lever.
