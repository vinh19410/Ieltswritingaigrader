---
phase: 4
title: "Validation and eval gates"
status: completed
priority: P1
dependencies: [1, 2, 3]
---

# Phase 4: Validation and eval gates

## Overview

Prove the additive feedback does not degrade grading reliability. Unit tests catch schema/persistence/UI regressions; grading eval metrics catch vocabulary omissions and quote-alignment regressions; endpoint tests catch on-demand rewrite persistence, ownership, and replay issues.

## Requirements

- Functional: grading eval reports include vocabulary enhancement count and presence coverage.
- Functional: on-demand rewrite tests verify non-empty rewrite generation, cached replay, persistence, and owner scoping.
- Functional: acceptance gate checks schema success, finish reason, quote alignment, vocabulary coverage, and rewrite endpoint reliability.
- Non-functional: private eval essays remain in ignored paths; reports omit full essay text.
- Non-functional: do not relax existing score calibration gates to make this pass.

## Architecture

The eval harness already parses model output through `gradingEvalModelOutputSchema`, computes score/quote/cost metrics, and writes Markdown/CSV/JSON reports. Add vocabulary metrics without storing raw essays in reports. Do not add `fullEssayRewrite` presence as a grading eval gate because rewrite is no longer requested during grading.

Recommended metrics:

```text
vocabularyEnhancementCount
hasVocabularyEnhancements
```

Aggregate:

```text
averageVocabularyEnhancementCount
vocabularyEnhancementPresenceRate
```

## Related Code Files

- Modify: `apps/api/src/grading-evals/grading-eval-feedback-metrics.ts`
- Modify: `apps/api/src/grading-evals/grading-eval-metrics.ts`
- Modify: `apps/api/src/grading-evals/grading-eval-metrics.test.ts`
- Modify: `apps/api/src/grading-evals/write-grading-eval-report.ts`
- Modify: `apps/api/src/grading/grading-result-persistence.spec.ts`
- Modify: `apps/api/src/grading/grading.controller.test.ts`
- Read: `apps/api/src/grading-evals/call-grading-model.ts`
- Read: `apps/api/src/grading-evals/fixtures/sample-cases.json`

## Implementation Steps

1. Add helper functions for vocabulary count and vocabulary presence.
2. Add vocabulary fields to `GradingEvalDetail` and aggregate fields to `GradingEvalModelMetrics`.
3. Include new columns in Markdown/CSV/JSON reports.
4. Add tests for:
   - output with 10 vocab items
   - output without optional fields
   - mixed rows aggregate correctly
5. Add rewrite endpoint tests for:
   - first call generates and persists `fullEssayRewrite`
   - second call returns cached rewrite without calling OpenAI again
   - missing submission returns not found
   - cross-user submission returns not found
   - response omits raw essay text
6. Run fast checks:
   - `pnpm --filter @writebuddy/api test:grading`
   - `pnpm --filter @writebuddy/api test:grading-evals`
   - `pnpm --filter @writebuddy/contracts build`
   - `pnpm --filter @writebuddy/api typecheck`
   - `pnpm --filter @writebuddy/web typecheck`
7. Run dry eval:
   - `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run`
8. Run live grading eval when `OPENAI_API_KEY` is available:
   - `pnpm --filter @writebuddy/api eval:grading -- --input <private-cases> --models gpt-4o-mini --repeat 2`
   - `pnpm --filter @writebuddy/api score:grading-eval -- --input <private-cases> --runs <output.jsonl> --report-dir <report-dir>`
9. Run a limited live rewrite smoke when `OPENAI_API_KEY` is available and private data policy allows it:
   - generate rewrite for one owned private submission
   - verify non-empty rewrite, no raw prompt in report, and cached second call
10. Accept the feature only if:
   - provider/parse/schema failure rate unchanged
   - non-stop finish rate is 0
   - quote alignment remains >= current accepted gate
   - average vocabulary count >= 8
   - vocabulary presence rate is 100%
   - normal grading cost/latency increase is explicitly accepted
   - rewrite endpoint tests pass
   - live rewrite smoke passes when credentials/private data are available

## Success Criteria

- [ ] New vocabulary eval metrics appear in Markdown, CSV, and JSON reports.
- [ ] Rewrite endpoint ownership/cache/persistence tests pass.
- [ ] Unit/typecheck/build commands above pass.
- [ ] Dry-run eval passes without API key.
- [ ] Live grading eval confirms vocabulary coverage without quote/schema/finish regression.
- [ ] Live rewrite smoke passes when available, or absence of credentials/private data is documented.
- [ ] No unresolved contradiction between plan, phase files, and blocker plans.

## Risk Assessment

- Risk: optional fields make schema pass even when model omits new data. Mitigation: explicit eval coverage metrics and acceptance thresholds.
- Risk: rewrite endpoint works in unit tests but not live model calls. Mitigation: limited live smoke when credentials/private data are available.
- Risk: prompt edits worsen existing quote alignment. Mitigation: keep quote alignment as a blocking acceptance gate even though new fields are not quote-aligned.

<!-- Updated: Validation Session 1 - eval gates reflect on-demand rewrite -->
