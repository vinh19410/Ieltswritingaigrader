# Code Review — issue #81 teacher framing / rewrite reliability / phonetic / PDF email / auto-email (pending)

Branch: `feat/issue-81-teacher-framing-pdf-email` vs `develop` (same commit; scope = full uncommitted working tree).

## Scope

- Files changed: 43 modified/new (excluding plan/report markdown), ~970 insertions / 126 deletions per `git diff --stat`.
- Key new files reviewed in full: `grading-email.service.ts` (+test), `notification.service.ts` (+test), `grading.controller.ts` (email-pdf endpoint), `phonetic-contracts.ts` / `grading-contracts.ts` (strict phonetic), `grading-rewrite-generation.ts` (+test), `grading-rewrite-prompt-builder.ts`, `use-grading-result-auto-email.ts`, `grading-post-grade-auto-email.tsx`, `grading-auto-email-visibility.ts`, `user-settings.service.ts`, `user-settings-contracts.ts`, `grading-result-pdf-export.ts`.
- Ran: `apps/api` typecheck (clean), `apps/web` typecheck (clean), `apps/api` `npm test` (279/279 pass, 60 suites), `apps/web` `npm test` (147/147 pass, 44 suites), `packages/contracts` `npm test` (50/50 pass).

## Overall Assessment

The feature work is generally careful — ownership checks, fail-closed verified-email resolution, PDF magic-byte validation, size caps, per-user atomic daily-cap reservation, and a real submission-level idempotency guard are all present and unit-tested. Terms/Privacy pages are untouched (confirmed absent from `git status` entirely) and the AI disclosure language is preserved. The generation-only strict phonetic schema is correctly scoped to the rewrite/collocation generation path only, leaving cache/vocabulary reads on the loose schema per the plan. Frontend rewrite retry is still capped at 2 attempts; backend wall-clock budget (90s) correctly bounds both the initial and repair OpenAI calls via a shared deadline.

However, two things undercut the "tests green, spot-checked" claim: (1) the newly-added `NotificationService` test file is silently excluded from the `apps/api` test script glob, so 8 tests covering the fail-closed verified-email/Resend-error contract never execute in CI despite existing and passing when run directly; and (2) the submission-level idempotency guarantee described in code comments does not actually hold under concurrent requests — both racing requests can reach Resend and consume a daily-quota slot before the unique index resolves the duplicate.

## Critical Issues

### C1 — `NotificationService` tests are never executed by CI (false-green signal on a security-sensitive path)

- **Evidence**: `apps/api/package.json:16` test script lists explicit globs (`src/auth/*.test.ts src/feedback/*.test.ts src/grading/*.test.ts ... src/user-settings/*.test.ts src/vocabulary/*.test.ts ...`) — `src/notification/*.test.ts` is absent. Confirmed empirically: running `npm test` in `apps/api` produces 60 suites / 279 passing tests, and the suite list contains no `NotificationService.getVerifiedPrimaryEmail` / `NotificationService.sendGradingReport` entries (verified via `grep -E "^▶|^✔ "` on the full run). The new `apps/api/src/notification/notification.service.test.ts` (8 tests) covers exactly the fail-closed "verified primary email" behavior and the "rethrow, don't swallow, Resend failures" behavior that acceptance criterion #5/#6 depend on.
- **Impact**: The PR narrative ("agents reported green") is accurate only because the tests that would catch a regression in the fail-closed email-verification check or Resend error propagation are dead code from CI's perspective. A future change that silently reverts `getVerifiedPrimaryEmail` to fail-open, or that starts swallowing Resend errors, would ship without any test failure.
- **Fix**: Add `src/notification/*.test.ts` to the `test` script in `apps/api/package.json:16` (and to `test:ci`/turbo if it fans out separately). Re-run `pnpm run test:ci` at the repo root to confirm the notification suite is now picked up.

### C2 — Submission-level email idempotency has a TOCTOU race; concurrent requests double-send and double-charge the daily quota

- **Evidence**: `apps/api/src/grading/grading-email.service.ts:75-119`. The guard sequence is: `findOne` on `sentLog` (line 81) → `getVerifiedPrimaryEmail` → `reserveDailySlot` (atomic increment, line 95) → `sendGradingReport` (Resend call, line 99) → `recordSend` (`insertOne`, line 122, duplicate-key errors swallowed). The uniqueness constraint on `{userId, submissionId}` (line 69) only protects the *final* `insertOne` — it does nothing to stop two concurrent requests for the same pair from both passing the earlier `findOne` (line 81), both reserving a daily-quota slot, and both calling Resend. The code comment at lines 79-80 explicitly claims the idempotency check happens "before touching the daily quota or Resend", which is only true for the *sequential* case, not concurrent requests.
- **Repro path**: two tabs open on the same graded result (each has its own in-memory `attemptedSubmissionIds` guard in `use-grading-result-auto-email.ts:18`, so the client-side dedupe does not help across tabs), or a double-click that lands before React commits `setSending(true)` in `grading-result-email-button.tsx:104-106`. Both requests race through steps 1-3 above before either's `insertOne` lands.
- **Impact**: user receives two duplicate emails for one submission, and two daily-quota slots are consumed for what the product treats as a single idempotent action (tightens the effective daily cap from 3 to as low as 1.5 under repeated races).
- **Fix**: Make the reservation atomic and happen *before* calling Resend — e.g. `insertOne({ userId, submissionId, status: 'pending', createdAt })` on `sentLog` first; treat a duplicate-key error there as "someone else is already sending/sent" and short-circuit with the best-effort cached result (or a 202/soft-success); only call Resend and then `updateOne` the same document with `messageId`/`status: 'sent'` after success. This turns the existing unique index into the actual concurrency guard instead of a post-hoc cleanup mechanism.

## Important

### I1 — `emailGradingPdf` calls the Clerk API before checking the daily cap, on every request

- **Evidence**: `apps/api/src/grading/grading-email.service.ts:75-95` — `getVerifiedPrimaryEmail` (external Clerk API call, `notification.service.ts:102-112`) runs *before* `reserveDailySlot` (line 95). This means once a user has exhausted their daily cap, every subsequent request they send still pays for a full round-trip to Clerk before being rejected with 429.
- **Impact**: the endpoint is guarded only by `AuthGuard` (no `ThrottlerGuard`/`ThrottleGuard`, unlike the tier-aware grading endpoints in the same controller which go through `TierAwareQuotaGuard`). An authenticated user (or a compromised/buggy client) can send an unbounded number of 8 MB multipart uploads per minute; each one still triggers a real Clerk API call regardless of the (already-exhausted) daily cap, since the cheap/local check happens last.
- **Fix**: reorder so the daily-cap check (a read of the counter, not the increment) and/or a lightweight per-user throttle happens before the Clerk round-trip; reserve the slot only once verification email + Resend are confirmed necessary. At minimum, do a read-only "already at cap?" short-circuit before calling `getVerifiedPrimaryEmail`.

### I2 — Duplicate-email risk is compounded by no cross-tab / cross-request server-side lock (see C2), but also note the auto-email path has no rate limit distinct from the manual button

Not a separate code defect from C2, but worth calling out for triage: both `GradingResultEmailButton` (manual) and `useGradingResultAutoEmail` (auto opt-in) funnel into the same racy endpoint, so fixing C2 fixes both call sites at once — prioritize C2 over adding client-side mitigations.

## Medium / Low

- `apps/api/src/grading/grading-email.service.ts:130-138` — `assertPdfMagic` only checks the `%PDF-` header, not the trailer/EOF marker. This is consistent with the stated scope ("magic bytes" check per acceptance criteria) and is not a security gap on its own (Resend/PDF viewers will reject a malformed body); no action needed.
- `apps/web/src/app/components/use-grading-result-auto-email.ts:18` — `attemptedSubmissionIds` is a module-level `Set` that grows for the lifetime of the tab with no eviction. Low impact (bounded by submissions per session), not worth fixing now.

## Verification of acceptance criteria

1. **Teacher-sent loading copy VI/EN** — confirmed via `apps/web/test/grading-teacher-framing-copy.test.ts` (passing): `submission.json` VI/EN `gradingInProgress*`, Full Test session strings, custom-question CTA all reframed around "giáo viên"/"teacher", no `AI` token.
2. **De-AI marketing/SEO/i18n; terms/privacy unchanged** — confirmed: `index.html`, nav tagline, auth landing/signup copy, onboarding entry-test description, README tagline, logo/app-shell all de-AI'd and tested. `apps/web/src/routes/terms.tsx` and `privacy.tsx` do **not** appear anywhere in `git status` output — zero diff, confirmed untouched.
3. **Rewrite collocation repair + failureCode + 90s budget; frontend 2 attempts** — confirmed: `RewriteValidationFailureCode`/`AiFailureCode` added and logged per attempt (`grading-rewrite-generation.ts`, `ai-usage-log.types.ts`); `classifyRepairIssues` correctly buckets phonetic vs. collocation vs. framework repair instructions (`grading-rewrite-prompt-builder.ts`); `REWRITE_WALL_BUDGET_MS = 90_000` shared across initial+repair via `withTimeout` on remaining budget, tested for both the "already exhausted, skip repair call" and "in-flight call exceeds remaining budget" cases. Frontend `REWRITE_MAX_ATTEMPTS = 2` untouched.
4. **`strictPhoneticSchema` generation-only; cache/read safe** — confirmed: `strictPhoneticSchema` only wired into `generatedImprovedEssayCollocationSchema` → `generatedGradingRewriteResponseSchema.topicCollocations` (rewrite generation path). `vocabulary.service.ts` and the plain `improvedEssayCollocationsCacheSchema`/`phoneticSchema` are untouched — grep confirms `strictPhoneticSchema` has zero references in `apps/api/src` outside the contracts import chain used by the rewrite parser. Contract tests explicitly assert the shared `phoneticSchema`/`tryNormalizePhonetic` are not tightened.
5. **Owner email PDF: ownership + 8MB + 3/day; Resend errors surface as 502** — ownership (`essays` lookup by `_id` + `userId`) and 8 MB cap (`GRADING_EMAIL_MAX_PDF_BYTES`, enforced both at Multer's `FileInterceptor` limits and again in the controller) are correct and tested. Daily cap of 3 is atomic per-user (`findOneAndUpdate` with `$lte`) and tested including the multi-user isolation case. Resend failures correctly map to `BadGatewayException` (502) without swallowing the error (`notification.service.test.ts` covers `error` response and missing `data.id`; **however, this test file is not wired into CI — see C1**). See C2 for the idempotency-vs-daily-cap race not fully closed under concurrency, and I1 for the Clerk-call-before-cap-check ordering issue.
6. **Opt-in auto-email + server idempotency `{userId, submissionId}`** — opt-in defaults to `false` for all users (new + existing, verified in `user-settings.service.ts` and its tests), prompt-seen tracking is separate from the opt-in flag, and the prompt/auto-send only mount on the post-grade result routes (`results.tsx`, `full-test-results.tsx`), not on historical/read-only submission views (verified by grep — no other call sites). The idempotency mechanism exists (unique index + duplicate-key handling) but is not race-free — see C2.
7. **Focused tests + typecheck green** — `apps/api` and `apps/web` typecheck clean. All wired test suites pass (279 api / 147 web / 50 contracts). The one exception is C1: the notification test file exists and passes when run directly but is excluded from the wired `test` script.

## Recommended Actions (priority order)

1. Fix C1: add `src/notification/*.test.ts` to `apps/api/package.json`'s `test` script; confirm `pnpm run test:ci` picks it up.
2. Fix C2: make the `{userId, submissionId}` reservation atomic and precede the Resend call (insert-then-send-then-update pattern), not insert-after-send.
3. Address I1: reorder `reserveDailySlot`'s read-only cap check ahead of the Clerk API call in `sendGradingPdfEmail`, or add a lightweight endpoint-level throttle ahead of the Clerk call.

## Unresolved Questions

- None — all findings above are verified against the running test suites and source, not inferred from the plan documents.

---

Status: REQUEST_CHANGES
Critical: 2
Important: 1
Summary: Feature scope (teacher framing, rewrite reliability, strict phonetic, PDF email, auto-email opt-in) is well-built and correctly scoped — terms/privacy untouched, strict phonetic schema correctly generation-only, 90s wall budget and 2-attempt frontend cap verified, ownership/size/verified-email/Resend-error-mapping all correct and unit-tested. Two concrete defects block approval: the new `NotificationService` tests are silently excluded from the `apps/api` test script and never run in CI (false-green on a security-sensitive path), and the grading-email idempotency guard has a real TOCTOU race that lets concurrent requests double-send and double-charge the daily quota before the unique index can catch the duplicate. A related but lower-severity ordering issue calls Clerk's API before checking the (already-exhausted) daily cap on every request.

## Findings Index

| # | Severity | Location | Fix |
|---|----------|----------|-----|
| C1 | Critical | `apps/api/package.json:16` | Add `src/notification/*.test.ts` to the `test` script |
| C2 | Critical | `apps/api/src/grading/grading-email.service.ts:75-128` | Reserve `{userId, submissionId}` atomically before calling Resend, not after |
| I1 | Important | `apps/api/src/grading/grading-email.service.ts:75-95` | Check daily cap (read-only) before the Clerk API round-trip |
