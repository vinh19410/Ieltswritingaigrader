# Sample Essay Guide-Anchored + Lazy Generation

Status: COMPLETED (2026-08-14) — verified by 766/766 api tests + typecheck + live smoke on question 6a16a00148e1713b2ca37806 (first access generated anchored essay in 11.8s, second access 0.05s cache, 18/30 collocations used verbatim, guide topic sentences reflected in body paragraphs).
Feature: sample essay follows writing guide ideas + uses collocation suggestions; lazy on-demand generation on first access, cached per framework version.

## Context
- Verified same-day: 3 surfaces (sample essay / writing guide / collocations) generated independently; sample-essay endpoint was cache-only 503 because prewarm batch died 2026-07-28 at question 806 and activation never ran (config collection empty; 439/762 dev questions uncached, 248 stale-hash).
- User decisions: Option A (guide-anchored essay, vocabulary from collocation set) + lazy generation (no batch prewarm as primary flow; first access generates, then cached until framework version changes).
- Prior fix same-day: `prewarmFramework` per-question failure isolation (kept; CLI remains optional warm-cache tool).

## Phases
1. Framework plumbing: bump `IELTS_WRITING_FRAMEWORK_VERSION` → `2026-08-14-v2`; extend `createSampleSourceHash` with writingGuide + collocationSuggestions digests; extend doc type.
2. Anchored prompt: `buildSampleEssayMessages` accepts guide + collocations; task2 must develop the guide's 2 body ideas and use ≥6 collocations; task1 anchors on hint sections + ≥4 report collocations.
3. Lazy read path: `SampleEssayService` keys by code version, delegates miss to `SampleEssayFrameworkService.generateOnDemand` (ensure deps via WritingGuideService/CollocationService get-or-generate, in-flight dedupe, lenient `collocation_usage` validator ≥3 verbatim phrases), legacy `sampleEssay` fallback on generation failure.
4. Remove activation machinery: delete `sample-essay-framework-config.ts`, drop `--activate`/`--rollback` from CLI; keep dry-run/`--apply` prewarm (now ensure-deps + anchored).
5. Tests + docs (`docs/deployment-guide.md` rollout section rewrite).

## Acceptance criteria
- GET sample-essay: cache-hit serves instantly; first-access generates anchored essay and caches; second call reads cache.
- Essay prompt contains guide ideas + collocation list; validator enforces ≥3 verbatim phrases with repair.
- Hash mismatch on guide/collocation change → regenerate.
- All api writing-questions + ielts-writing-framework tests green; typecheck clean; smoke curl on question 806 passes (gen then cache).
- No consumer references activation machinery.

## Risks / rollback
- First access slow (~15-60s if guide+collocation+essay all cold); frontend `retry: false`, throttler guards spend.
- Public traffic triggers paid generation (same exposure class as guide/collocation endpoints — accepted).
- Rollback: revert PR; old read path reads (empty) config → legacy/503 as before; new entries live under new version key, old data untouched.

## Reports
(none yet)
