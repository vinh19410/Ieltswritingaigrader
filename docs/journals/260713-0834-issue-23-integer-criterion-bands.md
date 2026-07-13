---
Date: 2026-07-13 08:34
Severity: Medium
Component: integer IELTS criterion bands
Status: Completed
---

# Integer Criterion Bands

## Context

Issue #23 implemented the contract split for integer IELTS criterion bands and the grading path had to stay compatible with legacy half-band data.

## What Happened

- Split the grading schema path into generated vs legacy shapes so new responses can carry the integer-band contract without breaking old rows.
- Derived the original and upgraded overall values in the backend, not in the UI, so the contract stays the source of truth.
- Kept legacy half-band replay working for persisted records that still reference the older band format.
- Ran TDD across 65 grading tests and 19 eval tests before treating the contract as stable.

## The Brutal Truth

This was not a cosmetic schema tweak. If the split had been wrong, every downstream score comparison would have become untrustworthy, and the UI would have been forced to guess around inconsistent history. That is the kind of mistake that looks small in a diff and then burns a day in review.

## Technical Details

- Private eval run covered 30 rows.
- 29 rows succeeded.
- 1 row failed on schema handling.
- Mean absolute error was 0.72.
- Within-0.5 accuracy was 51.7%.
- The remaining regression risk is high enough that teacher review and product release review are required before broader rollout.

## What We Tried

- Verified the generated schema path separately from the legacy replay path instead of mixing both into one brittle contract.
- Checked the backend-derived overall math against replayed legacy half-band rows.
- Used TDD to pin the grading behavior before trusting the eval signal.
- Re-ran the private eval after the contract split so the new shape and old data could be judged together.

## Root Cause Analysis

The real risk was contract drift: one path produces integer bands, another still replays half-band history, and the overall score has to stay consistent across both. The bug class here is not a single bad number; it is a split-brain contract where the backend, storage, and review artifacts disagree about what the score means.

## Lessons Learned

- Keep the contract boundary explicit when a system has both generated and replayed shapes.
- Derive shared business values in the backend, not in presentation code.
- Treat private eval variance as a release gate, not a green light.
- Do not relax review just because the schema mostly passes; one schema failure is still a real failure.
- Issue #25 depends on this contract staying stable, so downstream work should use the reviewed issue #23 PR as its base.

## Next Steps

- Unlock issue #25 when the issue #23 PR is reviewed and its head branch/SHA are published; production release review remains a separate gate.
- Hand the private eval result to teacher review and product release review.
- Preserve the legacy replay path while the new integer-band contract is monitored in broader data.
- AgentWiki publishing was skipped because private share was not verified as safe for public publishing.
