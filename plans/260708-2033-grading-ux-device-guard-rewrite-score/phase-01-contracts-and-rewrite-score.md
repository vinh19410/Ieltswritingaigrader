---
phase: 1
title: "Contracts And Rewrite Score"
status: completed
priority: P2
dependencies: []
effort: "medium"
---

# Phase 1: Contracts And Rewrite Score

## Context Links

- Brainstorm: [grading UX device guard rewrite score report](../reports/brainstorm-260708-2027-grading-ux-device-guard-rewrite-score-report.md)
- Contract boundary: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`
- Rewrite service: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite.service.ts`
- Rewrite prompt module: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/`
- Rewrite UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- API client: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts`

## Overview

Add upgraded overall band to the improved-essay rewrite contract, persist it beside existing rewrite metadata, and show it in the rewrite card for both fresh and complete cached responses.

## Requirements

- Functional: `gradingRewriteResponseSchema` exposes optional `upgradedOverallBand`.
- Functional: API derives/normalizes `upgradedOverallBand` from `upgradedBands` using the same nearest-0.5 rule as grading overall.
- Functional: rewrite cache is complete only when rewrite, 10 valid collocations, upgraded bands, upgraded overall band, and word count exist.
- Functional: UI shows upgraded overall band above the four criterion bands and word count.
- Non-functional: backward compatible for legacy saved rows missing score metadata; do not crash or show fake score.

## Architecture

Flow:

```text
OpenAI rewrite JSON -> contract parse -> server derives upgradedOverallBand
  -> grading_results.$set { fullEssayRewrite, improvedEssayCollocations, upgradedBands, upgradedOverallBand, wordCount }
  -> POST /grading/:submissionId/rewrite returns full score metadata
  -> rewrite card renders overall + criterion grid + word count
```

Cache rule: legacy cached rewrite without score metadata must regenerate instead of silently hiding the improved overall score.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts` — add optional `upgradedOverallBand` to rewrite response.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite.service.ts` — derive, persist, return cache metadata.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-rewrite.service.test.ts` — cache/regenerate score tests.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` — render upgraded overall.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts` — ensure typed response carries new optional field.

## Implementation Steps

### Tests Before

1. Add contract test coverage in existing API grading tests or a small contract-adjacent test that accepts `upgradedOverallBand` and still accepts legacy rewrite responses without it.
2. Extend `grading-rewrite.service.test.ts`:
   - cached rewrite with complete score metadata returns without OpenAI call and includes `upgradedOverallBand`;
   - cached rewrite missing score metadata regenerates;
   - fresh OpenAI response persists `upgradedBands`, derived `upgradedOverallBand`, and `wordCount`.
3. Add a web rendering test if practical with current test setup; otherwise plan a manual DOM check in Phase 5.

### Refactor

4. Add `upgradedOverallBand?: number` to `gradingRewriteResponseSchema`.
5. Add a small local helper in `grading-rewrite.service.ts` or nearby API file to average four upgraded bands and round to nearest 0.5.
6. Treat cache as complete only when all rewrite display metadata exists.
7. Persist score metadata in `grading_results` with the same update that persists rewrite and collocations.
8. Return score metadata from both cache and regenerated paths.
9. Update `UpgradedBandsGrid` or split a small `UpgradedScoreSummary` inside `grading-full-essay-rewrite-section.tsx`.

### Tests After

10. Assert UI does not render a fake score when metadata is missing.
11. Assert complete cached metadata renders overall + four bands + word count.
12. Run contract/API focused checks.

### Regression Gate

```bash
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/contracts typecheck
pnpm --filter @writebuddy/web typecheck
```

## Success Criteria

- [x] Fresh rewrite response returns `upgradedOverallBand`.
- [x] Complete cached rewrite response returns `upgradedOverallBand` without OpenAI call.
- [x] Legacy cached rewrite missing score metadata regenerates instead of suppressing score UI forever.
- [x] Rewrite card displays upgraded overall band, criterion bands, and word count when available.
- [x] Legacy rows without score metadata still render rewrite/collocations or retry cleanly.

## Risk Assessment

- Risk: regenerating legacy cached rewrites changes saved display text. Mitigation: only regenerate when score metadata missing and route is explicitly requesting rewrite.
- Risk: model returns inconsistent overall. Mitigation: server derives overall from four bands; prompt may request it, but backend is source of truth.
- Risk: cached Mongo rows have mixed field names. Mitigation: keep existing `improvedEssayCollocations` persistence and `topicCollocations` API response shape.

## Security Considerations

- No new auth surface. Keep existing auth-only rewrite endpoint behavior.
- Do not log essay text or full rewrite in new diagnostics.
