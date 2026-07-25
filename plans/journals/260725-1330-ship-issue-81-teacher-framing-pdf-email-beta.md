# Ship #81 — Teacher Framing / Rewrite Reliability / Phonetic / PDF Email → beta (develop)

**Date**: 2026-07-25 13:30
**Severity**: Medium (2 critical review findings caught pre-merge, not post-incident)
**Component**: `apps/api/src/grading`, `apps/api/src/notification`, `apps/web` copy/i18n, `packages/contracts`
**Status**: Resolved — PR #82 open against `develop`, mergeable, review fixes applied

## What Happened

Shipped issue #81 as one PR (`feat/issue-81-teacher-framing-pdf-email` → `develop`, commit `a043b2a`): de-AI teacher-framing copy across web i18n/marketing/onboarding (terms/privacy left untouched, confirmed by zero diff), rewrite-generation reliability (`RewriteValidationFailureCode`, shared 90s wall-clock budget across initial + repair calls, frontend still capped at 2 attempts), a generation-only `strictPhoneticSchema` scoped strictly to the rewrite/collocation path (cache and vocabulary reads stay on the loose schema), a new owner-gated "email grading PDF" endpoint via Resend (8MB cap, magic-byte check, 3/day per-user cap), and an opt-in post-grade auto-email flow defaulting to off for all users.

## The Brutal Truth

The first review pass (`plans/reports/code-review-2026-07-25-issue-81-pending.md`) came back `REQUEST_CHANGES` with 2 critical findings on the exact surface area you'd least want to get wrong — email delivery and quota enforcement. Both were real, not nitpicks. The idempotency guard we thought we had (unique index on `{userId, submissionId}`) only protected the *final* insert; two concurrent requests could both sail past the `findOne` pre-check, both burn a Resend send, and both consume a daily-quota slot before the index ever caught the duplicate. That's a TOCTOU bug in code whose comment explicitly claimed the opposite ("idempotency check happens before touching the daily quota or Resend"). Comments lie when the code around them changes and nobody re-reads them against concurrency.

## Technical Details

- **C1** — `apps/api/package.json`'s `test` script glob-listed suite directories explicitly and simply omitted `src/notification/*.test.ts`. Result: 8 tests covering the fail-closed verified-email check and Resend-error-not-swallowed contract ran green locally and never ran in CI at all — a false-green on a security-sensitive path.
- **C2** — `grading-email.service.ts`: `findOne` (dedupe check) → `getVerifiedPrimaryEmail` → `reserveDailySlot` (atomic $inc) → Resend call → `insertOne` (log). The unique index only fired on the last step, after both racing requests had already reserved a quota slot and called Resend.
- **I1** — `getVerifiedPrimaryEmail` (a real Clerk API round-trip) ran before the daily-cap check, so an already-capped user's every subsequent request still paid for a Clerk call before getting a 429.

## What We Tried (and shipped)

- C1 fix: added `src/notification/*.test.ts` to the `apps/api` `test` script glob (`apps/api/package.json:16`). Confirmed picked up by CI.
- C2 fix: rewrote the guard to insert-then-send-then-update. `tryReserveSendSlot` now does the unique `insertOne({status: 'pending'})` *before* calling Resend; a duplicate-key error means another request already owns the send, so it short-circuits with the cached/pending result instead of calling Resend again. `markSendComplete` flips the row to `sent` only after Resend succeeds; `releaseSendSlot` clears the pending row on failure so retries aren't permanently blocked.
- I1 fix: added a cheap read-only `assertDailyCapAvailable` check right before the daily-cap reservation, ordered ahead of `getVerifiedPrimaryEmail`, so an exhausted user short-circuits locally instead of round-tripping to Clerk on every request.
- Stretch item (server-side PDF rendering for auto-email) stayed spike-only, deliberately not built. `plans/reports/spike-server-pdf-email-2026-07-25.md` lays out why: the client already renders the same PDF for the manual "Email PDF" button, so auto-email reuses that render + upload path with zero new server surface. Headless Chromium would mean a ~300MB runtime dependency, a duplicated render pipeline, and new sandboxing concerns for essay-derived HTML — none justified without a concrete server-only trigger (e.g. scheduled/batch sends) that doesn't exist yet.

## Root Cause Analysis

The idempotency bug happened because the unique-index insert was placed as the *last* write in the flow instead of the *first*. It's the classic "check-then-act" trap: the code checked for an existing row, then did expensive work, then recorded the row — leaving the entire expensive-work window unguarded. The CI-glob miss happened because the test script enumerates directories by hand instead of a wildcard over `src/**/*.test.ts`; a new module (`notification/`) with tests doesn't fail loudly when forgotten, it just silently never runs.

## Lessons Learned

- Idempotency locks must be the *first* write in the flow, not the last. If a unique constraint is meant to serialize concurrent requests, acquire it (`insertOne` as a pending marker) before any external side effect, not after.
- A hand-maintained test-script glob per module is a silent trap — adding a new service directory with tests doesn't fail CI, it just quietly excludes them. Worth revisiting for a `src/**/*.test.ts` wildcard so this class of miss becomes structurally impossible.
- Order cheap local checks (quota/cap reads) before expensive external calls (Clerk, Resend) on every guarded path, not just the happy path.

## Next Steps

- PR #82 (`feat/issue-81-teacher-framing-pdf-email` → `develop`) is open and `MERGEABLE`; review fixes for C1/C2/I1 are committed in `a043b2a`. Merge to `develop` to complete the beta ship.
- Consider a follow-up (not blocking this ship) to switch the `apps/api` test script to a recursive glob so future new-module test files can't silently drop out of CI again.
- Revisit server-side PDF rendering only if a genuine server-only trigger (no open client tab) emerges — do not build it speculatively.
