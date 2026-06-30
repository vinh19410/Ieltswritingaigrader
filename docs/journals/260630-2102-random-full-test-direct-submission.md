---
date: 2026-06-30
topic: random full test direct submission
---

# Random Full Test Direct Submission

**Date**: 2026-06-30 21:02
**Severity**: Medium
**Component**: Web grading flow
**Status**: Resolved

## What Happened

Implemented the random-only Full Test flow and removed the manual picker from the path. Task 1 and Task 2 now fetch independently from the API with local fallback, and the 2-credit quota gate still blocks submission when credits are exhausted. The custom checker on `/questions?tab=custom` now sends task/type, prompt text, browser-only Task 1 prompt image preview, and typed essay sections straight into the shared `POST /grading` mutation.

## The Brutal Truth

This was a lot of flow surgery in a small surface area. The frustrating part is that the app now depends on several coordinated states staying aligned, and one mismatch would have made the whole grading path feel broken fast. We also still do not have focused UI tests for the touched components, which is the part that makes this feel slightly unfinished even though the build is green.

## Technical Details

- Random Full Test uses no manual question picker.
- Task 1 / Task 2 are fetched separately, with local fallback if the API misses.
- `use-grading-submission` now centralizes result, quota, and navigation behavior for submit route and custom tab.
- Handwriting and document modes stay disabled future modes.
- Grading JSON does not include fake extraction or file payloads.
- Validation passed: contracts build, web typecheck, API typecheck, root build, root check, diff check.
- Existing Astro hints remain as pre-existing noise.

## What We Tried

- Kept the 2-credit gate intact instead of relaxing submission rules.
- Shared submission behavior through one hook instead of duplicating route logic.
- Used browser-only image preview for Task 1 rather than pretending we had extraction support.

## Root Cause Analysis

The earlier flow was too fragmented: picker logic, submission logic, and result handling were split enough that each new mode risked duplicating state bugs. The fix was to collapse the shared submission path and keep the unsupported modes visibly disabled instead of half-wiring them.

## Lessons Learned

- Do not let UI modes imply backend capabilities that do not exist.
- Shared submission behavior belongs in one hook, not in two route copies.
- If the flow changes this much, UI tests should not be optional.

## Next Steps

- Add focused UI tests for the custom checker and random Full Test touched components.
- Keep Phase 4 upload extraction deferred until real extraction support exists.
- Owner: implementation follow-up in the next UI test pass.

## Open Questions

None
