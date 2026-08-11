---
phase: 1
title: "Design lock & field policy"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Design lock & field policy

## Overview

Khóa contract merge DEV→PROD (field whitelist, status rules, safety gates) và ghi runbook skeleton trước khi code script. Không ghi secret/URI thật vào plan.

## Requirements

- Functional: document merge policy khớp importer + user decisions
- Non-functional: zero ambiguity về fields bị `$set` vs never-touch; rollback path mô tả được

## Architecture

Policy mirror `writing-question-repository.ts` upsert:

```ts
// conceptual
filter: { contentHash }
update: {
  $set: { ...whitelistFromDev, updatedAt: now },
  $setOnInsert: { contentHash, createdAt: now, status: 'draft' },
}
upsert: true
```

Insert luôn `draft` kể cả khi doc dev đang `published` (user decision).

## Related Code Files

- Read: `apps/api/src/writing-question-importer/writing-question-repository.ts`
- Read: `apps/api/src/writing-question-importer/build-writing-question-document.ts`
- Read: `apps/api/src/writing-question-importer/create-writing-question-content-hash.ts`
- Read: `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts`
- Read: `apps/api/src/admin/admin-writing-questions.service.ts` (runtime fields + caches)
- Read: `apps/api/src/scripts/migrate-vocabulary-cache-phonetic.ts` (safety pattern)
- Create later (phase 2): script + test

## Implementation Steps

1. Confirm collection/db names: `writing_questions` / `ielts_writing_ai_grader`.
2. Lock field tables in `plan.md` (already filled) — do not expand without re-approval.
3. Document env vars for script (no values in repo):
   - `DEV_MONGODB_URI`, `PROD_MONGODB_URI`
   - `MONGODB_DB_NAME` (default `ielts_writing_ai_grader`)
   - `CONFIRM_PROD_SYNC=YES` (apply only)
4. Document CLI flags:
   - default dry-run
   - `--apply`
   - `--confirm-prod-host <exact-full-hostname>` (exact match, not substring; blocklist weak tokens)
   - `--backup-dir <path>` (required on apply)
   - `--plan-snapshot <file>` (drift check)
   - optional `--sample N` for diff preview
5. Document preflight inventory metrics operator must capture (read-only mongosh or script dry-run):
   - count dev / prod total
   - count by status each side
   - hash overlap / insert candidates / update candidates / prod-only
   - count missing `contentHash` each side (must be 0 or excluded)
6. Document rollback: restore from `mongodump` of prod `writing_questions` only (no `--drop` whole DB).
7. Explicit ban list in runbook: `publish-draft-questions.ts`, `mongorestore --drop` full collection without backup review.

## Todo

- [x] Field policy reviewed against live importer code
- [x] Safety gates list accepted
- [x] Runbook skeleton in phase-03 ready for commands
- [x] Note: admin freeze window during apply

## Success Criteria

- [x] `plan.md` field policy + safety gates complete and non-contradictory
- [x] No secrets in plan files
- [x] Clear go/no-go conditions for phase 3 dry-run sign-off

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Policy drift vs importer | Code review finds extra `$set` fields | Re-lock whitelist only |
| Unknown runtime field on prod | Dry-run sample shows unexpected keys | Fail-closed: never copy unknown keys |

## Security Considerations

- Never commit URI/password.
- Issue/GitHub body: redacted hostnames only (e.g. `cluster0.***`).
- Script must print **redacted** hosts (user:host hidden) for operator confirmation.

## Next Steps

Phase 2: implement one-shot script + unit tests.
