## Phase Implementation Report

### Executed Phase
- Phase: phase-05-auto-email-opt-in-and-stretch-server-pdf
- Plan: plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email
- Status: completed

### Files Modified
- `packages/contracts/src/user-settings-contracts.ts` — added `emailGradingPdf`/`emailGradingPdfPromptSeen` (both booleans) to `userSettingsSchema` (required) and `updateUserSettingsRequestSchema` (optional).
- `packages/contracts/test/user-settings-contracts.test.ts` (new) — 7 tests.
- `apps/api/src/user-settings/user-settings.service.ts` — `getSettings` defaults both fields to `false` (no-doc and predates-fields cases); `updateSettings` gains two independent `$set` branches.
- `apps/api/src/user-settings/user-settings.service.test.ts` (new) — 6 tests.
- `apps/api/package.json` — added `src/user-settings/*.test.ts` to the `test` glob (was missing entirely; new tests wouldn't have run otherwise).
- `apps/api/src/grading/grading-email.service.ts` — submission-level idempotency: new `grading_email_sends` collection, unique index `{userId, submissionId}`, checked before the daily-quota reservation and Resend call; a hit short-circuits and returns the cached `messageId`.
- `apps/api/src/grading/grading-email.service.test.ts` — extended fake-db with the send-log collection; fixed the pre-existing daily-limit test (it repeated the same submissionId, which the new idempotency now correctly caps at one send — rewrote to use distinct submissionIds owned by the same user); added 3 new idempotency tests.
- `apps/web/src/app/components/grading-auto-email-visibility.ts` (new) — pure gating helpers: `resolveFullTestSubmissionId`, `resolveFullTestOverallBand`, `isFullTestSettled`, `shouldShowAutoEmailPrompt`, `shouldAutoSendGradingEmail`.
- `apps/web/src/app/components/grading-auto-email-visibility.test.ts` (new) — 19 tests.
- `apps/web/src/app/components/use-grading-result-auto-email.ts` (new) — hook: builds the PDF, calls `emailGradingPdf`, soft-fails via toast; module-level `Set` dedupes by submissionId so remounts don't re-render/re-upload a PDF for an already-attempted submission (server is the real guarantee).
- `apps/web/src/app/components/grading-auto-email-prompt.tsx` (new) — one-time "Enable / Not now" banner; persists both flags via `updateUserSettings`.
- `apps/web/src/app/components/grading-post-grade-auto-email.tsx` (new) — mode-union wrapper (mirrors `GradingResultEmailButtonProps`) mounting the prompt + auto-send hook together; Full Test auto-send waits for both tasks to settle (`isFullTestSettled`) before building the combined document.
- `apps/web/src/app/components/user-settings-form.tsx` — added a `Switch` toggle card; setting it also marks the prompt as seen.
- `apps/web/src/routes/_app/results.tsx` — mounts `GradingPostGradeAutoEmail` (single mode) on the fresh-grade results route only.
- `apps/web/src/app/components/full-test-results.tsx` — mounts `GradingPostGradeAutoEmail` (full-test mode).
- `apps/web/src/i18n/locales/{en,vi}/common.json` — `settings.emailGradingPdf.*`, `grading.autoEmailPrompt.*`; auto-email success/error toasts reuse the existing `grading.emailPdf.*` keys (no new error copy needed).
- `docs/system-architecture.md` — one changelog entry covering the email-PDF flow end-to-end (Phase 4 + this phase), dated 2026-07-25.
- `plans/reports/spike-server-pdf-email-2026-07-25.md` (new) — stretch spike memo; recommends against server-side Chromium rendering, no Chromium code shipped.

### Tasks Completed
- [x] Settings shape locked exactly as specified; both schemas + both service `$set` branches.
- [x] Settings toggle UI + i18n (en/vi).
- [x] One-time Enable/Not-now prompt, gated on `promptSeen === false`, hidden while settings are still loading (avoids a flash).
- [x] Post-grade auto-email wired on the results route (single) and Full Test results (combined PDF, waits for both tasks).
- [x] Auto-email deliberately NOT wired into `submission-detail-view.tsx` (historical viewing) — "post-grade" is read literally as right after a fresh grade, not every time an old submission is opened; otherwise opt-in users would get emailed once per old submission just from browsing history.
- [x] Server idempotency on `{userId, submissionId}` before Resend/daily-quota consumption.
- [x] Spike memo only — no Chromium code.

### Tests Status
- Type check: pass (`apps/api`, `apps/web`, `packages/contracts` build).
- Unit tests: pass — contracts 50/50, API 279/279 (11 in `grading-email.service.test.ts`, 6 in new `user-settings.service.test.ts`), web 147/147 (19 in new `grading-auto-email-visibility.test.ts`).
- No regressions: full suites re-run clean after the daily-rate-limit test fix.

### Issues Encountered
- The pre-existing daily-rate-limit test sent the **same** submissionId `GRADING_EMAIL_DAILY_LIMIT` times, which is exactly what the new submission-level idempotency now blocks after the first call. Fixed by rewriting that one test to use distinct submissionIds (same user) — this is a corrected test, not a design reversal; the new idempotency behavior is the explicit Phase 5 requirement and takes precedence.
- `apps/api/package.json`'s `test` script had no glob for `src/user-settings/*.test.ts` (nor, pre-existing gap, for `src/notification/*.test.ts` from Phase 4 — left untouched, out of this phase's scope). Added the `user-settings` glob so the new tests actually run under `npm test`.

### Next Steps
- None blocking. Phase 5 is the last phase in this plan per the dependency chain (`dependencies: [4]`).

Status: DONE
Summary: Auto-email opt-in shipped end-to-end (contracts, API defaults/idempotency, settings UI, one-time prompt, post-grade wiring for single + Full Test) with all tests green; stretch server PDF is spike-memo-only, no Chromium shipped.
Concerns/Blockers: none. Unresolved questions: none.
