---
date: "2026-07-22 10:15"
session: "official develop to main ship"
status: "resolved"
---

# Release v0.0.25 — PDF Production CSS Fix

## Context

Official ship from `develop` to `main` for issue `#61`. Patch versions are now `0.0.25` in root, `apps/web`, and `apps/api`. Merge target included `origin/main` at `a3d5c80`; the PDF production CSS fix lived in commit `6f2291b`.

## What Happened

We shipped the PDF production CSS fix after confirming the generated export was still carrying the wrong stylesheet behavior in production. The release also absorbed the latest `origin/main` merge cleanly, so the final state is `main` plus the PDF fix, not a half-broken branch splice.

## The Brutal Truth

This was annoying in the exact way release work always is: the bug looked small until production proved it was real. Local checks were not enough. The frustrating part is that we had to trust the probe, not the happy-path screenshot, and that means the browser capture path still needs better automation. Manual visual checks saved us here, but that is a brittle habit, not a strategy.

## Technical Details

- Version bump: `0.0.24 -> 0.0.25` across root, web, and API packages.
- Verification gate: `283` tests passed.
- Build/typecheck gate: `8/8` tasks passed.
- Review result: `0 critical`, `1 informational`.
- Informational gap: browser-level capture automation still leaves a visual-verification hole.
- Production probe confirmed the linked-stylesheet clone root cause, which matched the bad PDF output seen in the release candidate.

## What We Tried

- Kept the fix scoped to the PDF production CSS path instead of broadening into a render pipeline rewrite.
- Merged `origin/main` first, then validated the resulting tree against the release checks.
- Used production probing to confirm the root cause before calling the fix done.

## Root Cause Analysis

The real bug was not "PDF export is broken" in the abstract. The bug was that the production clone path still depended on linked stylesheet behavior, so the exported artifact did not match the CSS surface we expected. That is a pipeline mismatch, not a UI typo. We should have treated the clone/export boundary as a first-class contract earlier instead of assuming local rendering parity would hold.

## Lessons Learned

- If the artifact is generated through cloning, verify the clone boundary explicitly. Do not trust local render parity.
- A clean test suite does not prove visual export correctness.
- Informational review findings are only safe when there is a real follow-up owner and a real next check, not just a note in the margin.

## Next Steps

- Owner: web/QA.
- Run follow-up visual checks on the production PDF path before the next patch train.
- Add browser-level capture automation coverage so the linked-stylesheet failure class is checked automatically.
- Keep the release note as history only; do not promote it into product authority.

## Unresolved Questions

None.
