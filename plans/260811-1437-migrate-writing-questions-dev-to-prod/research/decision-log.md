# Decision log — migrate writing_questions DEV→PROD

## User answers

1. Full catalog sync (not image-only)
2. On contentHash match: keep prod status
3. Insert-only: always draft
4. Deliverable: one-shot script + ops runbook

## Kongming

GO on contentHash upsert mirror importer; never drop/replace; dual URI; whitelist fields; new ObjectId on insert; never copy AI caches.

## Red-team

C1–C4 patched into plan contract before GitHub issue.
