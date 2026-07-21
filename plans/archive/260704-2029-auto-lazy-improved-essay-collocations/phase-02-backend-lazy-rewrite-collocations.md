---
phase: 2
title: "Backend Lazy Rewrite Collocations"
status: completed
priority: P2
dependencies: [1]
---

# Phase 2: Backend Lazy Rewrite Collocations

## Context Links

- Plan: [Auto Lazy Improved Essay Collocations](./plan.md)
- Rewrite controller: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts`
- Rewrite service: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite.service.ts`
- Rewrite prompt: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite-prompt-builder.ts`

## Overview

Extend the existing authenticated rewrite endpoint into the single lazy generation path for improved essay plus collocations. Keep grading fast by removing vocabulary generation from the synchronous grading prompt and by making rewrite/collocation generation zero-quota.

## Requirements

- Functional: `POST /grading/:submissionId/rewrite` returns cached `{ fullEssayRewrite, collocations }` when both fields exist.
- Functional: cold generation asks OpenAI for JSON, validates via the shared schema, stores `fullEssayRewrite` and `improvedEssayCollocations`, then returns the validated data.
- Functional: collocations must be derived from the improved essay, not the original grading prompt.
- Functional: new synchronous grading prompt stops requesting `vocabularyEnhancements`.
- Non-functional: endpoint remains auth-scoped and ownership-checked by `userId` + `essayId`.
- Non-functional: endpoint does not reserve or release grading quota.

## Architecture

```text
UI auto query
  -> POST /grading/:submissionId/rewrite
  -> AuthGuard only
  -> GradingRewriteService.generateFullEssayRewrite(userId, submissionId)
  -> essays + grading_results ownership lookup
  -> cached fullEssayRewrite + improvedEssayCollocations?
       yes: return without OpenAI
       no: OpenAI JSON response -> Zod validate -> persist -> return
```

Use JSON mode or another strict parse path for rewrite generation. The prompt should require:

- one improved essay string
- exactly 10 collocations from the improved essay
- `phrase` copied exactly as it appears in the improved essay when possible
- `phonetic` as readable IPA or phonetic approximation
- `meaningVi` as concise Vietnamese meaning

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.controller.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite.service.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/submissions/submissions.service.ts`
- Modify tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.controller.test.ts`
- Modify tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-result-persistence.spec.ts`
- Modify tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts`

## Implementation Steps

1. Remove `TierAwareQuotaGuard` from `generateRewrite`; keep `AuthGuard`.
2. Remove quota release handling from rewrite failures because no quota reservation exists for that route.
3. Update `GradingRewriteService` return type to shared `GradingRewriteResponse`.
4. Change cached lookup to require both `grading.fullEssayRewrite` and `grading.improvedEssayCollocations`; if old rewrite exists without collocations, regenerate once and backfill both fields.
5. Change rewrite prompt builder to request strict JSON instead of plain text.
6. Call OpenAI with JSON response format, parse response, validate with `gradingRewriteResponseSchema`, and reject invalid/missing/short collocation output.
7. Persist `{ fullEssayRewrite, improvedEssayCollocations: collocations }` in `grading_results`.
8. Update `SubmissionsService.findOne()` to replay `improvedEssayCollocations` when cached.
9. Remove `vocabularyEnhancements` instructions and JSON example from `grading-prompt-builder.ts`.
10. Stop persisting new `vocabularyEnhancements` from `GradingService`; keep replay code tolerant for old rows.
11. Add focused backend tests for cache hit, cold generation, old-cache backfill, ownership failure, no quota release on rewrite failure, and no vocabulary prompt instructions.

## Success Criteria

- [ ] Rewrite endpoint uses auth but does not consume daily quota.
- [ ] Cached rewrite + collocations return without an OpenAI call.
- [ ] Old cached `fullEssayRewrite` without collocations is backfilled on first lazy request.
- [ ] Cold generation validates exactly 10 collocations and persists them.
- [ ] New grading prompt no longer asks for `vocabularyEnhancements`.
- [ ] Saved submission detail can replay cached `improvedEssayCollocations`.
- [ ] API grading tests pass.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| JSON rewrite output fails more often than plain-text rewrite. | Medium | Use shared Zod validation, clear prompt, and log invalid output metadata without essay content. |
| Collocation phrase not found in improved essay. | Low | Do not fail the response solely on matching; UI lists unmatched phrases without highlight. |
| Removing quota guard accidentally removes auth. | High | Keep `AuthGuard`; add controller test for ownership/service call path. |
| Old cached rewrite causes no collocations. | Medium | Treat old cache as partial and backfill once. |
