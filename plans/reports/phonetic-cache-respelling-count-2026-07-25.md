# Phonetic cache respelling count — dry run

**Date:** 2026-07-25
**Scope:** Phase 3 (`phonetic-mandatory-ipa-enforcement`) optional step 5 — read-only count of how many cached `vocabulary_cache` / stored `improvedEssayCollocations` entries currently hold English-respelling-style `phonetic` values, before any read-path tightening is considered.

## Status: skipped — no live Mongo in this cook session

This worktree has no reachable `MONGODB_URI` / live database connection, so the aggregation query below could not be executed against real data. Ship strict-on-generate now (already implemented); do not enable any read-path rejection until this query has actually been run against production/staging data.

## Query to run when Mongo access is available

```js
// vocabulary_cache: flag values matching the same looksLikeEnglishRespelling heuristic
// (ALL-CAPS run, or hyphen followed by an uppercase run) used in
// packages/contracts/src/phonetic-contracts.ts.
db.vocabulary_cache.aggregate([
  {
    $project: {
      word: 1,
      phonetic: 1,
      looksLikeRespelling: {
        $regexMatch: { input: '$phonetic', regex: /[A-Z]{2,}|[A-Za-z]+-[A-Z]+/ },
      },
    },
  },
  { $group: { _id: '$looksLikeRespelling', count: { $sum: 1 } } },
])

// gradings collection: same heuristic applied to each stored improvedEssayCollocations[].phonetic
db.gradings.aggregate([
  { $match: { improvedEssayCollocations: { $exists: true, $ne: [] } } },
  { $unwind: '$improvedEssayCollocations' },
  {
    $project: {
      phrase: '$improvedEssayCollocations.phrase',
      phonetic: '$improvedEssayCollocations.phonetic',
      looksLikeRespelling: {
        $regexMatch: {
          input: '$improvedEssayCollocations.phonetic',
          regex: /[A-Z]{2,}|[A-Za-z]+-[A-Z]+/,
        },
      },
    },
  },
  { $group: { _id: '$looksLikeRespelling', count: { $sum: 1 } } },
])
```

## Why this is safe to defer

Phase 3 ships strict validation on the **generation** boundary only (`generatedImprovedEssayCollocationsSchema`, used by `generatedGradingRewriteResponseSchema.topicCollocations`). The read/cache boundary (`phoneticSchema`, `tryNormalizePhonetic`, `improvedEssayCollocationsCacheSchema`, `vocabularyResultSchema`) is untouched — already-cached respelling entries keep serving exactly as before. This count only matters before a future decision to fail-closed the read path; it does not gate this phase's ship.

## Unresolved questions

1. Actual `MONGODB_URI` for staging/production was not available in this session — someone with DB access must run the two aggregations above and record counts here before any read-path rejection work starts.
