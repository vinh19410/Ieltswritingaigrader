# 2026-07-08 Grading UX Device Guard Rewrite Score

Implemented the grading UX/device guard/rewrite score plan with TDD.

Key changes:

- Rewrite contract/API/UI now support `upgradedBands`, derived `upgradedOverallBand`, and `wordCount`; complete cached rewrites replay metadata and stale cached overall is repaired from the four bands.
- Inline grading errors are deduped after quote alignment, persisted normalized, and malformed legacy criteria render as uncategorized instead of crashing annotation styling.
- Prompt wording now requires complete contextual sentence corrections.
- Product route groups block phones and ask portrait tablets to rotate while public routes stay reachable.
- Grading results use criterion-colored controlled tabs, essay highlight click-to-tab behavior, active annotation flash, and `lg` split layout.
- Rewrite endpoint now uses existing tier-aware quota/throttle guard and releases reserved quota on generation failure.

Validation included API grading tests, web targeted tests, typechecks/check, and viewport smoke. Reviewer concerns were addressed before docs sync.

Unresolved questions: None.
