---
phase: 2
title: "Vocabulary prompt, persistence, and on-demand rewrite"
status: completed
priority: P1
dependencies: [1]
---

# Phase 2: Vocabulary prompt, persistence, and on-demand rewrite

## Overview

Request vocabulary enhancements during normal grading, then add a separate on-demand rewrite endpoint that generates, persists, and replays `fullEssayRewrite`. Keep scoring, quote-alignment behavior, and normal grading latency as stable as possible.

## Requirements

- Functional: `buildGradingPrompt` asks for 8-10 vocabulary enhancements only; it does not ask for `fullEssayRewrite`.
- Functional: `GradingService` adds `submissionId` to returned grading results and persists `vocabularyEnhancements` into `grading_results` when present.
- Functional: `POST /grading/:submissionId/rewrite` generates `fullEssayRewrite` on demand for the authenticated owner.
- Functional: rewrite endpoint returns cached `fullEssayRewrite` when already persisted, avoiding duplicate model cost.
- Functional: `SubmissionsService.findOne` returns `submissionId`, `vocabularyEnhancements`, and `fullEssayRewrite` inside `gradingResult` when present.
- Non-functional: Do not log raw essays or model output to committed reports.
- Non-functional: Keep normal grading and eval completion-token caps aligned if either changes.
- Non-functional: Reuse existing auth/quota primitives; do not add new quota tiers or payment policy.

## Architecture

The normal grading path stays additive and vocabulary-only:

```text
buildGradingPrompt()
  -> OpenAI JSON mode
  -> gradingResponseSchema.omit({ essay: true })
  -> GradingService adds essay + submissionId back
  -> grading_results insert
  -> SubmissionsService detail replay
```

The rewrite path is separate:

```text
POST /grading/:submissionId/rewrite
  -> AuthGuard + existing quota guard
  -> user-scoped essays/grading_results lookup
  -> return cached fullEssayRewrite if present
  -> buildFullEssayRewritePrompt()
  -> OpenAI JSON/text response validation
  -> grading_results update
  -> { fullEssayRewrite }
```

Add vocabulary prompt instructions and JSON example entries to the existing grading prompt. Add rewrite prompt logic in a small dedicated file/service rather than further growing the existing prompt builder.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.ts`
- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.module.ts`
- Modify: `apps/api/src/submissions/submissions.service.ts`
- Create: `apps/api/src/grading/grading-rewrite.service.ts`
- Create: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Modify: `apps/api/src/grading/grading.controller.test.ts`
- Modify: `apps/api/src/grading/grading-result-persistence.spec.ts`
- Conditional modify: `apps/api/src/grading-evals/call-grading-model.ts`

## Implementation Steps

1. Add prompt instructions for `vocabularyEnhancements`:
   - exactly 8-10 useful words or short phrases from the essay
   - `meaningVi` in Vietnamese
   - `exampleSentenceWithBlank` uses a blank marker and tests the word in context
   - no need for quote alignment; do not add quote field
2. Do not add `fullEssayRewrite` to the normal grading prompt or JSON example.
3. Extend the normal grading JSON output example with `vocabularyEnhancements`.
4. Add prompt tests asserting the vocabulary field names and key safety rules are present, and `fullEssayRewrite` is absent from the normal grading prompt.
5. Persist normal grading optional fields:
   - add `submissionId: essayId.toHexString()` to the returned grading result
   - `...(gradingResult.vocabularyEnhancements && { vocabularyEnhancements: gradingResult.vocabularyEnhancements })`
6. Create `buildFullEssayRewritePrompt` for the on-demand endpoint:
   - improved complete essay in English
   - preserve the original task, position, and Task 1 data
   - do not invent statistics, examples, or claims not supported by the prompt/essay
   - target one band level higher, not a perfect unrelated sample
7. Implement `GradingRewriteService.generateFullEssayRewrite(userId, submissionId)`:
   - reject invalid ObjectId as not found
   - load essay by `_id` and `userId`
   - load matching `grading_results`
   - return cached `fullEssayRewrite` if already present
   - call OpenAI with the rewrite prompt
   - validate non-empty rewrite text
   - `$set` `fullEssayRewrite` on `grading_results`
8. Add controller route `POST /grading/:submissionId/rewrite` with `AuthGuard` and the existing `TierAwareQuotaGuard` default cost, without adding new quota tiers.
9. Return optional fields from `SubmissionsService.findOne`.
10. Update persistence/controller tests to assert service result, MongoDB doc, submission detail, cached rewrite replay, cross-user rejection, and endpoint response all preserve expected fields.
11. Keep `GRADING_MAX_COMPLETION_TOKENS` at 8000 for normal grading first. If vocabulary live eval truncates, update production and eval constants together, then rerun Phase 4. Use a separate small rewrite cap in the rewrite service if needed.

## Success Criteria

- [ ] System prompt contains `vocabularyEnhancements` field names and generation rules.
- [ ] System prompt does not request `fullEssayRewrite` during normal grading.
- [ ] Rewrite endpoint generates and persists `fullEssayRewrite` on demand.
- [ ] Rewrite endpoint returns cached rewrite without a second model call.
- [ ] Rewrite endpoint rejects cross-user or missing submissions.
- [ ] Prompt still requires error examples to be exact contiguous essay text.
- [ ] New fields pass schema validation in service tests.
- [ ] Persisted grading result includes vocabulary fields when present.
- [ ] Saved submission detail replays vocabulary and rewrite fields.
- [ ] No changes to scoring calibration rules except additive output instructions.

## Risk Assessment

- Risk: rewrite endpoint adds cost outside normal grading. Mitigation: return cached rewrites and reuse existing auth/quota primitives without adding new payment policy.
- Risk: rewrite invents Task 1 data. Mitigation: prompt explicitly preserves source data and tests assert the rule text.
- Risk: calibration plan conflict in `grading-prompt-builder.ts`. Mitigation: start only after blocker plan resolves or consciously merge current calibration prompt.

<!-- Updated: Validation Session 1 - switch fullEssayRewrite to on-demand endpoint now -->
