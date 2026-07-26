# Phase 02 — Server auto-send after grade + settings default + WEB_APP_ORIGIN

## Goal

After a successful grade, if the user's `emailGradingPdf` setting is effectively
true, the server sends one report email (soft-fail, idempotent, daily-capped)
with a `/submissions/{id}` deep link. No PDF, no R2, no client trigger.

## Files

- `packages/contracts/src/user-settings-contracts.ts` (modify — remove `emailGradingPdfPromptSeen`)
- `packages/contracts/test/user-settings-contracts.test.ts` (modify)
- `apps/api/src/user-settings/user-settings.service.ts` (modify — default `emailGradingPdf: true` when missing; preserve stored false; drop promptSeen)
- `apps/api/src/user-settings/user-settings.service.test.ts` (modify)
- `apps/api/src/config/app-config.ts` (new — `WEB_APP_ORIGIN`) OR add to existing config; register in module
- `apps/api/.env.example` (add `WEB_APP_ORIGIN`)
- `apps/api/src/grading/grading-email.service.ts` (rewrite — no PDF; result-link email; keep idempotency+cap; new `autoSendAfterGrade`)
- `apps/api/src/grading/grading-email.service.test.ts` (rewrite)
- `apps/api/src/grading/grading.controller.ts` (modify — fire soft-fail auto-send after grade; drop email-pdf/email-report/pdf-ensure endpoints; drop PDF enqueue)
- `apps/api/src/grading/grading.controller.test.ts` (modify)
- `apps/api/src/grading/full-test-session.service.ts` (moved from `pdf/`)

## Design

- `emailGradingPdf` effective default: `getSettings` returns `true` when field
  missing; stored `false` preserved. `updateSettings` drops promptSeen handling.
- `GradingEmailService.autoSendAfterGrade({ userId, submissionId, mode, overallBand, breakdown })`:
  1. sentLog idempotency on `{userId, sendKey}` (single: submissionId; full-test: sessionId).
  2. read settings; if `emailGradingPdf !== true` → return (no send).
  3. resolve verified primary email; if none → soft return.
  4. daily-cap check + reserve; reserve send slot.
  5. build `resultUrl = {WEB_APP_ORIGIN}/submissions/{deepLinkSubmissionId}`.
  6. `notificationService.sendGradingReport({ to, mode, overallBand, exportedAtIso, breakdown, resultUrl })`.
  7. mark complete; on failure release slot + log (never throw to caller).
- Controller calls `void this.gradingEmailService.autoSendAfterGrade(...)` after
  each successful grade path (`grading`, `grading/from-file`, `grading/full-test`).
  Build breakdown from the in-hand grading result (single) / task results (full-test).
- Full Test deep link: resolved submission id (task1 graded else task2); sendKey = fullTestSessionId.

## Cuts (endpoints/deps removed here)

- `POST grading/email-pdf`, `POST grading/email-report`, `POST grading/pdf/ensure`.
- `enqueueSubmissionPdf`, `gradingPdfJobService.enqueue`, artifact/source/job services from controller + email service.
- `GradingEmailRateLimitedException` stays (still used for cap) but auto-send swallows it.

## Validation

- `pnpm --filter @writebuddy/api test` for grading-email, grading.controller, user-settings.
- Manual/unit: settings on → send once; off → none; missing → send (default true); stored false → none.
