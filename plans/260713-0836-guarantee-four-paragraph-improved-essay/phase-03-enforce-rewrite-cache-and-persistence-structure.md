---
phase: 3
title: "Enforce Rewrite Cache And Persistence Structure"
status: completed
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Enforce Rewrite Cache And Persistence Structure

## Context Links

- [Plan](./plan.md)
- Rewrite service: `apps/api/src/grading/grading-rewrite.service.ts`
- Submission cache: `apps/api/src/submissions/submission-rewrite-cache.ts`
- Collocation alignment: `packages/contracts/src/improved-essay-collocation-alignment.ts`

## Overview

Apply the shared four-paragraph invariant to service cache hits, fallback selection, persistence, and saved-submission replay. Structurally invalid cached rewrites regenerate and are never served as fallback.

## Requirements

- Functional: valid four-paragraph cache plus valid collocations/metadata returns without OpenAI.
- Functional: 1/3/5-paragraph cache regenerates even when scores and collocations are otherwise complete.
- Functional: invalid structure is excluded from legacy fallback; valid four-paragraph cache missing metadata may retain current fallback behavior.
- Functional: submission replay omits invalid rewrite data so web can request regeneration.
- Non-functional: persist/return only canonical `fullEssayRewrite`, existing collocation field, and #23 score metadata; no migration and no essay/phrase text in diagnostics.

## Architecture

```text
stored fullEssayRewrite
  -> shared split helper
  -> exactly four?
       no: regenerate; never fallback/replay
       yes: collocation + score metadata gates
  -> fresh internal paragraphs -> canonical join -> conditional $set (CAS)
  -> lost race? re-read and return the canonical stored winner
```

## File Inventory

| Action | File | Test impact |
| --- | --- | --- |
| Modify | `apps/api/src/grading/grading-rewrite.service.ts` | Cache/fallback/persist paths |
| Modify | `apps/api/src/submissions/submission-rewrite-cache.ts` | Replay validity |
| Modify | `apps/api/src/grading/grading-rewrite.service.test.ts` | Four-paragraph fixtures and regeneration cases |
| Modify | `apps/api/src/grading/grading-result-persistence.spec.ts` | Canonical stored string |
| Add | `apps/api/src/submissions/submission-rewrite-cache.test.ts` | Valid/invalid replay |

## Test Scenario Matrix

| Cache state | Expected |
| --- | --- |
| Four paragraphs + 10 matching collocations + metadata | Cache hit, no OpenAI |
| Four paragraphs + missing metadata | Regenerate; valid legacy fallback allowed on failure |
| 1/3/5 paragraphs + complete metadata | Regenerate and replace |
| Invalid structure + OpenAI error | Throw existing rewrite error; never serve invalid fallback |
| Valid fresh payload | Persist canonical joined string and collocations atomically |
| Concurrent regeneration loses conditional update | Re-read and return stored valid winner |
| Submission replay valid | Expose compatible fields |
| Submission replay invalid | Omit rewrite/cache metadata |

## Implementation Steps

1. Convert existing single-paragraph rewrite fixtures to canonical four-paragraph fixtures; add RED invalid-cache and fallback tests.
2. Gate both primary cache-hit logic and `legacyCachedRewrite` assignment with the shared structural helper before collocation/metadata checks.
3. Use a compare-and-set filter against the cache state read by this request; when `matchedCount === 0`, re-read and return the structurally valid stored winner instead of returning an unpersisted loser.
4. Keep generated-response output mapping in one Mongo `$set`; assert no paragraph role/content array reaches persistence.
5. Apply the same structural gate in `getReplayableRewriteCache` before returning rewrite/collocations/scores.
6. Redact validation/cache diagnostics to counts and error codes; never include paragraph or collocation phrase text.
7. Verify collocations continue to compare against the full joined string and valid legacy four-paragraph strings replay unchanged when existing gates pass.

## Tests Before

- RED cases for invalid cache regeneration, invalid fallback rejection, invalid submission replay omission, redacted diagnostics, and a lost CAS race.

## Refactor

- Centralize service and replay decisions on the shared split helper; keep score/collocation logic intact.

## Tests After

- Assert canonical DB update, no OpenAI on valid cache, and compatibility for valid legacy rows.

## Regression Gate

```bash
pnpm --filter @writebuddy/api exec node --import tsx --test \
  src/grading/grading-rewrite.service.test.ts \
  src/grading/grading-result-persistence.spec.ts \
  src/submissions/submission-rewrite-cache.test.ts
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/api typecheck
```

## Todo

- [x] RED cache/replay/fallback tests fail correctly.
- [x] Invalid caches regenerate; valid caches remain fast.
- [x] Persistence and replay preserve public compatibility.

## Success Criteria

- [x] No structurally invalid rewrite is persisted from fresh generation, replayed, or served as fallback.
- [x] Valid four-paragraph legacy rewrites remain readable without migration when existing replay gates pass.

## Risk Assessment

- Invalid cached rewrite with complete metadata can suppress regeneration. Mitigation: structural gate precedes metadata completeness.
- Legacy fallback can leak invalid structure after OpenAI failure. Mitigation: construct fallback only from structurally valid cache.
- Concurrent requests can return content that lost the persistence race. Mitigation: conditional update plus stored-winner re-read.
- Validation logs can expose learner text through collocation phrases. Mitigation: log only counts/codes.

## Unresolved Questions

None.
