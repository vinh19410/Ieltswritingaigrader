---
Date: 2026-07-01 20:06
Severity: Medium
Component: grading prompt
Status: Code fixed, live AI verification pending
---

# Grading Prompt Enrichment

## Context

Actual testing did not show the `Phân tích từng đoạn văn` section, even though evidence screenshots and frontend components supported it. Root cause was not UI: the production grading prompt never requested `paragraphFeedback`, and the contract kept that field optional.

## What Changed

- Added prompt instructions for quoted strengths/weaknesses, per-criterion `subCriteria`, and top-level `paragraphFeedback`.
- Increased grading completion cap from 4096 to 8000.
- Removed old hard word caps that made feedback too shallow for the enriched UI.
- Added regression tests proving the prompt output contract includes `subCriteria` and `paragraphFeedback`.
- Synced plan/docs status so the old "prompt phase blocked" note does not mislead future work.

## Verification

- `pnpm --filter @writebuddy/api test:grading` passed, 26 tests.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm --filter @writebuddy/web typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.

## Next

- Run one live OpenAI grading sample and inspect raw response for `subCriteria` on all 4 criteria and at least 2 `paragraphFeedback` entries.
- Continue treating calibration acceptance as separate from this enrichment prompt fix.

Unresolved questions:
- None.
