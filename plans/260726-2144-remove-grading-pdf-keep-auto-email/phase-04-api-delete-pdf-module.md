# Phase 04 — API: delete PDF module + config + contracts + wiring

## Goal

Delete the server-side PDF pipeline entirely. Keep `full-test-session.service.ts`
(moved to `grading/`).

## Delete

- `apps/api/src/grading/pdf/` — all except `full-test-session.service.ts`:
  `grading-pdf-artifact.service.ts`, `grading-pdf-job.service.ts`,
  `grading-pdf-source.service.ts`, `grading-pdf-storage.service.ts`,
  `grading-pdf-renderer.tsx` (+ test), `grading-pdf-template.tsx`,
  `grading-pdf-sample-document.ts`, `grading-pdf-object-key.ts` (+ test),
  `assets/NotoSans-Regular.ttf`, `html/`.
- `apps/api/src/config/grading-pdf-config.ts`.
- Contracts: `packages/contracts/src/grading-pdf-document-contracts.ts`,
  `grading-pdf-document-builder.ts`, `grading-pdf-contracts.ts`,
  `grading-email-contracts.ts` (+ their tests). Remove exports from `packages/contracts/src/index.ts`.
- `apps/api/package.json`: remove `@react-pdf/renderer` and any PDF-only deps.

## Move / modify

- Move `full-test-session.service.ts` → `apps/api/src/grading/full-test-session.service.ts`; fix imports.
- `apps/api/src/grading/grading.module.ts`: drop PDF providers, `gradingPdfConfig` import + `ConfigModule.forFeature`; keep `FullTestSessionService`; remove `GradingPdfArtifactService` from exports (check external importers first).
- `apps/api/.env.example`: remove only `GRADING_PDF_PUBLIC_URL`, `GRADING_PDF_BUCKET_NAME`, `GRADING_PDF_RETENTION_DAYS`, `GRADING_PDF_RENDER_CONCURRENCY`, `GRADING_PDF_ENSURE_WAIT_MS`. KEEP generic `CLOUDFLARE_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_PUBLIC_URL` — verified used by `sample-essay-framework.service.ts`, `grading-rewrite-source.ts`, `grading-question-source-identity.ts`, `scripts/remove-youpass-watermarks-batch.ts`.
- Remove `SERVER_PDF_DISABLED_CODE` / `SERVER_PDF_NOT_READY_CODE` usages left over.

## Guardrails

- Do NOT touch essay-upload PDF text extraction (`file-extraction.service.ts`) or sample-essay R2.
- Verify no other module imports `GradingPdfArtifactService` before removing from exports.

## Validation

- `pnpm typecheck` clean across api + contracts + web.
- `rg "grading-pdf|GradingPdf|GRADING_PDF|SERVER_PDF|@react-pdf"` returns only plans/reports/docs (no live src).
