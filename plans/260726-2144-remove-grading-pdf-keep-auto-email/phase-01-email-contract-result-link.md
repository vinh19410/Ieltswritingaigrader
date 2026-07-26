# Phase 01 — Email contract + template → resultUrl CTA

## Goal

Grading report email links to the durable in-app result instead of a PDF. Drop
`pdfUrl`/attachment; add `resultUrl` with CTA "Xem kết quả".

## Files

- `apps/api/src/notification/grading-report-email-template.ts` (modify)
- `apps/api/src/notification/grading-report-email-template.test.ts` (modify)
- `apps/api/src/notification/notification.service.ts` (modify)
- `apps/api/src/notification/notification.service.test.ts` (modify)
- `apps/api/src/grading/grading-report-email-breakdown.ts` (modify — build from grading result, not PdfExportDocument)
- `apps/api/src/grading/grading-report-email-breakdown.test.ts` (modify)

## Steps

1. Template: replace `pdfUrl` field with `resultUrl: string`. CTA button label →
   "Xem kết quả", `href` = `resultUrl`. Remove the "File PDF đính kèm" fallback
   branch; `resultUrl` is always present. Update footer copy if it references PDF.
   Keep band + breakdown blocks unchanged.
2. `GradingReportEmailInput`: remove `attachment` and `pdfUrl`; add
   `resultUrl: string`. `sendGradingReport` validates `resultUrl` is https, drops
   the Resend `attachments` branch.
3. `buildGradingReportEmailBreakdown`: accept the grading result shapes available
   at grade time (single essay criteria → 4 tiles; full test → Task 1/Task 2
   overall bands). Decouple from `PdfExportDocument` (that contract is deleted in
   phase 04). New input type lives in this file or reuses grading contracts.
4. Update the three tests to the new contract (resultUrl, no attachment/pdfUrl).

## Validation

- `pnpm --filter @writebuddy/api test` for notification + breakdown specs.
- `pnpm typecheck` (will still fail until phase 02/04 land; scope-check this file set compiles logically).

## Notes / risk

- TDD: update the template/notification/breakdown tests first to assert
  resultUrl CTA and no attachment, then make them pass.
