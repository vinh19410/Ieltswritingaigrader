# Remove grading PDF pipeline; keep auto-email with result deep-link

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/93
- Source advice: `plans/reports/advise-260726-2140-remove-grading-pdf-keep-auto-email.md`
- Branch: `feat/issue-93-remove-grading-pdf-keep-auto-email`
- Base/ship target: `develop` (beta)
- Route: feature (removal + refactor)
- Status: in progress

## Outcome

Grading PDF pipeline (client html2canvas/jspdf export, server `@react-pdf`+R2
`grading-pdfs/`, PDF email attachment/link, one-time auto-email prompt) is fully
removed. The grading report email stays: Settings-gated, server-side auto-sent
once per graded submission/session, with a "Xem kết quả" CTA deep-linking to the
durable in-app result `{WEB_APP_ORIGIN}/submissions/{submissionId}`. No PDF is
produced, attached, linked, or stored anywhere in the grading path. Essay-upload
PDF text extraction and sample-essay R2 are untouched.

## Key decisions (from issue + advice, sticky)

- Keep Settings field name `emailGradingPdf` (issue requirement 3); do NOT rename.
- Default `emailGradingPdf: true` for new/missing; preserve stored `false` (no mass flip).
- Remove `emailGradingPdfPromptSeen` field + one-time prompt UI.
- Server-side auto-send after grade (single, from-file, full-test); soft-fail; idempotent; keep daily cap 3.
- CTA → `/submissions/{submissionId}`. Full Test uses the durable resolved submission id (task1, else task2).
- Email has no PDF: drop `pdfUrl`/attachment; add `resultUrl`.
- Delete grading-PDF code/deps/env/docs; purge R2 `grading-pdfs/**` + Mongo `grading_pdf_artifacts`/`grading_pdf_jobs` (ops script).

## Phases

| # | Phase | File | Depends |
|---|-------|------|---------|
| 01 | Email contract + template → resultUrl CTA | `phase-01-email-contract-result-link.md` | — |
| 02 | Server auto-send after grade + settings default + WEB_APP_ORIGIN | `phase-02-server-auto-send-and-settings.md` | 01 |
| 03 | Web: remove PDF/export/email/print/prompt + deps + i18n | `phase-03-web-remove-pdf-surface.md` | 02 |
| 04 | API: delete PDF module + config + contracts + wiring | `phase-04-api-delete-pdf-module.md` | 01,02 |
| 05 | Ops purge script + evergreen docs | `phase-05-ops-purge-and-docs.md` | 04 |

## Acceptance criteria

- [ ] No live grading-PDF export path (`grading-pdf`, `email-pdf`, `GRADING_PDF_`, export/print PDF CTA) except essay-upload extraction — verified by `rg` + typecheck.
- [ ] Grade with settings on + verified email → exactly one email; CTA is an https link to `/submissions/{id}`; opens the owner result when logged in.
- [ ] Settings off → no email for that submission; pre-ship `emailGradingPdf: false` stays false; new/missing behaves as enabled (default true).
- [ ] Full Test: one email per session (idempotent), deep-link resolves to a durable submission.
- [ ] `@react-pdf/renderer`, `html2canvas-pro`, `jspdf` removed from web/api deps; no dead imports.
- [ ] Ops script purges R2 `grading-pdfs/**` + Mongo PDF collections without touching other prefixes.
- [ ] `pnpm typecheck`, focused `pnpm test` (notification template, grading email, user-settings, grading controller), and web build green.
- [ ] Docs (`system-architecture`, `codebase-summary`) no longer claim PDF export/server PDF.

## Risks / rollback

- Default-on silent mail: mitigated by Settings toggle + soft-fail + verified-email gate + idempotency/daily cap.
- Deleting shared helpers used by non-PDF views (e.g. `full-test-overall-band`, `full-test-result-display`): keep those; only delete PDF/export/print/auto-email modules.
- `full-test-session.service.ts` lives under `pdf/` but is required — move to `grading/`, do not delete.
- Rollback: revert the feature branch; email service change is additive-then-removal, so revert restores prior PDF path.
