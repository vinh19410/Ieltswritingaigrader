# Phase 05 — Ops purge script + evergreen docs

## Goal

Provide a one-shot ops script to purge R2 `grading-pdfs/**` and drop Mongo
`grading_pdf_artifacts` / `grading_pdf_jobs`. Update evergreen docs.

## Files

- `apps/api/src/commands/` — add a purge command/script (reuse existing command
  patterns) OR a standalone `scripts/` node script. Must:
  - list + delete only R2 objects under prefix `grading-pdfs/` (never other prefixes);
  - drop/clear `grading_pdf_artifacts`, `grading_pdf_jobs`;
  - default dry-run; `--apply` to execute; read creds from env like the importer.
- `docs/system-architecture.md`, `docs/codebase-summary.md`: remove grading-PDF
  export/server-PDF claims; describe server auto-email + `/submissions/{id}` link.

## Execution note

Actual R2/Mongo purge requires live production credentials not available in CI.
The script is delivered and documented; running it against prod is an operator
step (external to this PR's CI). Record as external blocker if it cannot run here.

## Validation

- Script dry-run runs and reports counts without deleting.
- Docs reviewed: no stale PDF claims; links valid.
