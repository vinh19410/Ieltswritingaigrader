# Phase 03 — Web: remove PDF/export/email/print/prompt + deps + i18n

## Goal

Remove all client grading-PDF/export/print/manual-email/auto-email-prompt UI and
code. Keep the Settings toggle (relabel away from "PDF"). Server now handles the
email, so the client has no email trigger.

## Delete (components + tests)

- `grading-result-pdf-export.ts`, `grading-result-pdf-export-model.ts` (+ `.test.ts`),
  `grading-result-pdf-export-translations.ts`, `grading-result-pdf-export-visibility.ts`,
  `grading-result-pdf-capture-styles.ts`
- `grading-result-export-button.tsx`, `grading-result-email-button.tsx`
- `grading-result-print-report.tsx`, `grading-result-print-report-sections.tsx`, `grading-result-print-report-labels.ts`
- `grading-server-pdf-client.ts`
- `use-grading-result-auto-email.ts`, `grading-post-grade-auto-email.tsx`
- `grading-auto-email-prompt.tsx`, `grading-auto-email-visibility.ts` (+ `.test.ts`)
- tests: `apps/web/test/grading-result-pdf-export-render.test.ts`,
  `grading-result-pdf-export-visibility.test.ts`, `grading-result-print-report.test.tsx`,
  `grading-result-pdf-capture-styles.test.ts`, `grading-result-pdf-export-model.test.ts`

## Keep (used by non-PDF views)

- `full-test-overall-band.ts` (+ test), `full-test-result-display.ts` (+ test),
  `full-test-results.tsx`, `full-test-results-summary.tsx`.
  If they import `isGradedFullTestResult` from the deleted export-model, inline a
  small local predicate instead.

## Modify

- `apps/web/src/app/components/GradingResults.tsx`: remove Export/Email buttons + `showExport` prop plumbing.
- `apps/web/src/app/components/full-test-results.tsx`: remove Export/Email buttons + `GradingPostGradeAutoEmail`.
- `apps/web/src/routes/_app/results.tsx`: remove `GradingPostGradeAutoEmail`.
- `apps/web/src/app/api-client.ts`: remove `emailGradingPdf`, `emailGradingReport`, `ensureGradingPdf`, `GradingEmailError`, `GradingPdfScopeRequest` (if unused elsewhere).
- `apps/web/src/app/components/user-settings-form.tsx`: keep toggle; drop `emailGradingPdfPromptSeen` from mutate; relabel via i18n.
- i18n `apps/web/src/i18n/locales/{en,vi}/common.json`: remove `grading.emailPdf.*`, `grading.autoEmailPrompt.*`, export/print keys; update `settings.emailGradingPdf.*` copy to "Email kết quả chấm" (no "PDF").
- `apps/web/package.json`: remove `@react-pdf/renderer`, `html2canvas-pro`, `jspdf`.

## Validation

- `pnpm --filter @writebuddy/web build` and `pnpm typecheck`.
- `rg` shows no residual imports of deleted modules; no `emailGradingPdfPromptSeen` in web.
