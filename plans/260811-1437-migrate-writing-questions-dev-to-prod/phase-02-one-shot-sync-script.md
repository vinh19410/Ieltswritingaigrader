---
phase: 2
title: "One-shot sync script"
status: pending
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: One-shot sync script

## Overview

Implement script one-shot `migrate-writing-questions-dev-to-prod.ts` + unit tests cho plan/upsert field policy. Dry-run default; dual-URI; hard-fail safety gates.

## Requirements

- Functional:
  - Read all `writing_questions` from DEV
  - Plan insert/update against PROD by `contentHash`
  - Apply bulkWrite only with explicit flags
  - Preserve prod `status` on match; insert `draft` always
  - Whitelist `$set` fields including `sourceImageUrl`; **omit-undefined for every optional `$set` key**
- Non-functional:
  - No Nest boot required (tsx + native Mongo driver, like other scripts)
  - Unit-test pure plan functions without live DB
  - Exit non-zero on missing env / confirm mismatch / bulkWrite hard error
  - Logs: counts + sample diffs; never log full URI or full essay prompts bulk

## Architecture

```
parseArgs / env
    ↓
connect DEV (read) + PROD (read; write only if --apply)
    ↓
ensure indexes on PROD (idempotent) when --apply
    ↓
load DEV docs (skip missing contentHash)
load PROD contentHash → { _id, status, sample fields present? }
    ↓
build plan: inserts[], updates[], skippedInvalid[]
    ↓
print report (dry-run default)
    ↓
if --apply + confirms: bulkWrite ordered:false
    ↓
post-verify counts
```

### Pseudocode bulk op

```ts
// update path
{
  updateOne: {
    filter: { contentHash },
    update: {
      $set: setFieldsFromDevWhitelist, // no status
      $setOnInsert: { contentHash, createdAt: now, status: 'draft' },
    },
    upsert: true,
  },
}
```

Reuse ideas from:
- `writing-question-repository.ts` (sourceImageUrl omit)
- `migrate-vocabulary-cache-phonetic.ts` (confirm-db pattern — extended to dual host)

Do **not** require exporting private Nest services. Prefer pure functions in the script file (or thin shared helper only if duplication hurts tests).

## Related Code Files

- **Create:** `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts`
- **Create:** `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.test.ts`
- **Modify:** `apps/api/package.json` — script e.g.
  ```json
  "migrate:writing-questions-dev-to-prod": "tsx --env-file-if-exists=.env src/scripts/migrate-writing-questions-dev-to-prod.ts"
  ```
- **Reuse (import):** `ensureWritingQuestionIndexes` if practical without heavy deps; otherwise document “run once via API boot” as fallback

## Implementation Steps

1. Scaffold CLI: `--apply`, `--confirm-prod-host`, `--sample <n>`, `--help`.
2. Env / CLI validation (`validateRuntimeConfig`):
   - require `DEV_MONGODB_URI`, `PROD_MONGODB_URI`, `MONGODB_DB_NAME` (or default)
   - **never** fall back to single `MONGODB_URI` for dual ends
   - parse hosts; fail if equal
   - on `--apply` require **all**:
     - `CONFIRM_PROD_SYNC=YES`
     - `--confirm-prod-host` **exact equality** with parsed prod hostname (not substring)
     - host length ≥ 12; blocklist weak tokens (`mongodb.net`, `localhost`, `127.0.0.1`, bare `cluster0`)
     - confirm host must not equal / not be suffix of dev host
     - `--backup-dir` path with non-empty writing_questions dump (bson size > 0)
     - optional `--plan-snapshot <file>` from last dry-run; default abort if insert/update counts differ
3. Export pure functions for test:
   - `buildSyncPlan(devDocs, prodByHash)`
   - `toBulkOps(plan, now)` — omit-undefined for **every** optional `$set` key
   - `validateRuntimeConfig(...)`
   - `assertBackupDir(path)`
   - `buildSourceUrlOverlapReport(wouldInsert, prodDocs)`
4. `buildSyncPlan` rules:
   - missing/empty contentHash → invalid
   - hash in prod → update candidate (content whitelist)
   - hash not in prod → insert candidate (status forced draft, new ObjectId)
   - never plan delete
5. `toBulkOps`:
   - only whitelist keys
   - **omit any key whose value is `undefined`** (imageUrl, sampleAnswer, difficulty, sourceImageUrl, …)
   - never include status/_id/createdAt/sampleEssay*/writingGuide in `$set`
6. Report format (stdout):
   - redacted `READ_HOST` / `WRITE_HOST`
   - totals: read / wouldInsert / wouldUpdate / invalid / prodOnly
   - **mandatory** sourceUrl overlap: would-insert vs prod published (count + sample)
   - warn if wouldInsert > 25% prod total
   - N sample updates: contentHash short, title before→after, imageUrl host before→after, status before
7. Dry-run writes local plan snapshot JSON (path flag / tmp) with counts + matched hash list for apply drift check.
8. Apply path:
   - re-build plan; compare to snapshot; abort on drift
   - write pre-apply integrity snapshot (status/cache flags)
   - `bulkWrite` batches (e.g. 500), `ordered:false`
   - exit non-zero on any error; print partial summary for restore decision
9. Unit tests:
   - preserve status on update
   - insert always draft even if dev published
   - omit **all** undefined optional fields (not only sourceImageUrl)
   - denylist fields never in `$set`
   - refuse apply without exact host / CONFIRM / backup-dir
   - reject weak confirm tokens and same-as-dev host
10. Wire package.json script.
11. Run unit tests for the new file.

## Todo

- [x] Script + pure plan helpers
- [x] Unit tests green
- [x] package.json script entry
- [x] Help text documents ban on publish-all

## Success Criteria

- [x] Dry-run is default; no writes without `--apply`
- [x] Unit tests: status preserve, draft insert, omit-undefined all optionals, denylist
- [x] Dual URI required; same-host fails; exact host confirm; weak tokens rejected
- [x] Apply without `CONFIRM_PROD_SYNC=YES` or without valid `--backup-dir` fails
- [x] sourceUrl overlap report always printed
- [x] No Nest module wiring required

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| bulkWrite partial failure | errors > 0 | exit non-zero; operator restore from dump |
| Memory for full collection | OOM on large set | stream cursor + batch if counts large |
| Index missing | ensureIndexes fail | hard-fail before write |

## Security Considerations

- Print redacted Mongo hosts only.
- Never accept single shared `MONGODB_URI` for both ends.
- Do not embed prod URI in code or tests.

## Next Steps

Phase 3: real-cluster dry-run + prod backup.
