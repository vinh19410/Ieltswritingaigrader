# Vibe red-team blockers — issue #69

Date: 2026-07-23
Status: accepted — user selected `1A`, `2A`, `3A`

## Verified new findings

1. Production Task 1 rewrite cannot guarantee source-fact preservation because it receives essay/question text but never loads the published visual.
2. The grading-eval runner is grading-only; sample/rewrite cases require a discriminated surface contract and dedicated production adapters.
3. Prewarming into the single live `sampleEssay` slot activates content before the new binary and makes binary rollback data-unsafe.
4. The web query caches sample essays forever by `questionId`, so server framework-version invalidation does not refresh an open browser session.
5. Public sample GET can trigger paid provider calls on cache misses; version bumps amplify the cost surface.
6. Rewrite concurrent misses can duplicate provider calls; persistence CAS only resolves the winner after generation.
7. Rewrite errors currently refund quota even after provider work may have been charged.
8. Generic importer `contentHash` and `updatedAt` are broader/noisier than the semantic source identity required by sample generation.
9. Attempt telemetry is fire-and-forget and lacks framework/attempt/validation dimensions, so it cannot support the planned canary guarantee as written.
10. Multimodal input and prompt-injection gates need explicit URL/content boundaries and mandatory adversarial eval metrics.

## Safe plan corrections

- Add a discriminated eval surface for grading, rewrite and sample using production adapters.
- Introduce a sample-specific semantic source hash; do not use generic `updatedAt` as cache identity.
- Add multimodal URL/content validation and mandatory injection-resistance eval gates.
- Correct branch/path metadata and complete the whole-plan consistency sweep after decisions below.

## Accepted decisions

1. Sample rollout/cost boundary: cache-only public GET with staged versioned cache and finite web revalidation.
2. Task 1 rewrite source boundary: load published visual for standard questions and mark custom/missing-visual completeness as unverifiable.
3. Cost/concurrency boundary: preserve no distributed lock with process-local coalescing and per-request budget; charge quota once provider work starts; await critical attempt telemetry while general logging remains best-effort.

## Unresolved questions

- None.
