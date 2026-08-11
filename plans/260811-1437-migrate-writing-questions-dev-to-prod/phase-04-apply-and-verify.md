---
phase: 4
title: "Apply & verify"
status: pending
priority: P1
effort: "2h"
dependencies: [3]
---

# Phase 4: Apply & verify

## Overview

Apply upsert lên prod sau sign-off phase 3, verify post-checks, rồi publish draft mới **selective** qua admin UI (không bulk publish-all).

## Requirements

- Functional: apply counts ≈ dry-run; published status integrity; public API stable
- Non-functional: rollback path ready; freeze window held through apply+verify

## Architecture

```
freeze admin/crawl writes
  → script --apply
  → post counts + spot-check
  → thaw
  → admin publish selected drafts only
```

## Related Code Files

- Run: `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts`
- Verify via: prod API public `GET /writing-questions`, admin `/admin/questions`
- Ban: `apps/api/src/scripts/publish-draft-questions.ts`

## Implementation Steps

### 1. Freeze

- Pause manual admin bulk edits on questions
- Avoid overlapping crawl apply if possible (cron/manual scan)

### 2. Re-dry-run then apply (same session)

```bash
# 1) Re-plan; abort if counts ≠ phase-03 sign-off snapshot
pnpm --filter @writebuddy/api migrate:writing-questions-dev-to-prod \
  -- --sample 10 --plan-snapshot "$PLAN_SNAPSHOT_PATH"

export CONFIRM_PROD_SYNC=YES
# PROD_HOST = full hostname only, e.g. cluster0.xxxxx.mongodb.net (exact)
pnpm --filter @writebuddy/api migrate:writing-questions-dev-to-prod \
  -- --apply \
  --confirm-prod-host "$PROD_HOST" \
  --backup-dir "$PROD_BACKUP_DIR" \
  --plan-snapshot "$PLAN_SNAPSHOT_PATH" \
  --sample 10
```

Expect: `inserted` == wouldInsert snapshot, `updated` == wouldUpdate snapshot, errors = 0, exit 0.

**Rollback caveat:** if any new drafts were already selectively published, restore from dump drops those new `_id`s (lossy for new public links). Prefer full verify **before** publish.

### 3. Post-verify (mandatory)

1. **Counts**
   - prod total = previous + inserted
   - prod published count: should **not** jump by `inserted` (inserts are draft)
   - draft count: +inserted (± concurrent admin)
2. **Status integrity**
   - diff against **pre-apply snapshot file**: every matched hash status unchanged
3. **ID stability**
   - snapshot `_id` unchanged for matched hashes
   - optional: sample essay submission still loads for old `questionId`
4. **Cache integrity**
   - snapshot flags `hasSampleEssay` / `hasWritingGuide` still true where previously true
   - aggregate counts: docs with sampleEssay before ≤ after (never drop)
5. **Public API**
   - `GET /writing-questions` returns only published; no new draft leak
6. **Images**
   - open 3–5 updated Task1 `imageUrl` (R2) in browser; 200 OK

### 4. Selective publish

- Open admin `/admin/questions`
- Filter `draft` created/updated around apply window
- Review content + image
- Publish individually or filtered bulk **admin UI only**
- **Forbidden:** `publish-draft-questions.ts`

### 5. Optional follow-up

- Re-prewarm sample essay framework for published docs whose prompt/title changed (cache may be stale relative to new content — expected)
- If near-duplicates found (same sourceUrl, different hash): merge manually in admin

### 6. Rollback (only if apply wrong)

Use backup from phase 3:

```bash
mongorestore --uri "$PROD_MONGODB_URI" \
  --nsInclude="${MONGODB_DB_NAME}.writing_questions" \
  --drop \
  "$BACKUP_OUT"
```

Then re-verify published counts and spot-check.

### 7. Cleanup

```bash
unset DEV_MONGODB_URI PROD_MONGODB_URI CONFIRM_PROD_SYNC
```

Do not commit backup dumps.

## Todo

- [ ] Apply exit 0, counts match dry-run
- [ ] Post-verify checklist complete
- [ ] Selective publish done (or consciously deferred)
- [ ] Shell secrets unset
- [ ] Note outcome in journal/issue comment (redacted)

## Success Criteria

- [ ] 0 prod `_id` changes on matched hashes
- [ ] 0 unexpected published demotions
- [ ] New rows all `draft` until admin publish
- [ ] Public list healthy
- [ ] Rollback path documented and backup retained until smoke OK (e.g. 7 days)

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Partial bulkWrite | errors > 0 | stop; restore from dump; fix script |
| Published content quality drop | user report | restore dump or re-edit admin |
| R2 404 | broken image | re-run watermark pipeline on prod or fix URL |

## Security Considerations

- Keep freeze short.
- Do not paste prod URI into chat logs/issue.
- After success, delete local backup only when retention policy allows.

## Next Steps

Plan complete when verify + publish policy done. Optional: short note in `docs/deployment-guide.md` linking this ops procedure (only if maintainers want evergreen docs — not required for acceptance).
