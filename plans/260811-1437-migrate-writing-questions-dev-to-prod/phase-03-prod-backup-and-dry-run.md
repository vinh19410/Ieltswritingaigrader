---
phase: 3
title: "Prod backup & dry-run"
status: pending
priority: P1
effort: "2h"
dependencies: [2]
---

# Phase 3: Prod backup & dry-run

## Overview

Chạy inventory read-only trên dev + prod, backup prod collection, dry-run sync, và **human sign-off** trên số liệu trước bất kỳ write nào.

## Requirements

- Functional: backup non-empty; dry-run report lưu local (không commit secret)
- Non-functional: admin freeze window planned; zero prod writes in this phase

## Architecture

Operator workstation only:

```
mongodump PROD writing_questions → ./backups/writing-questions-prod-YYYYMMDD-HHMM/
script dry-run DEV→PROD → report.txt (redacted)
human reviews numbers → GO/NO-GO phase 4
```

## Related Code Files

- Run: `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts`
- Tools: `mongodump`, `mongorestore` (local install)
- Docs optional note: `docs/deployment-guide.md` (only if operator wants permanent pointer — optional, not blocking)

## Implementation Steps

### 1. Preflight env (local shell — do not commit)

```bash
# paste URIs into shell vars only; never echo full URI into git-tracked files
read -rs DEV_MONGODB_URI; export DEV_MONGODB_URI
read -rs PROD_MONGODB_URI; export PROD_MONGODB_URI
export MONGODB_DB_NAME=ielts_writing_ai_grader
# sanity: hosts must differ (script will re-check)
```

### 2. Backup prod collection (**outside repo**)

```bash
# NEVER write under the git worktree unless backups/ is gitignored first.
OUT="$HOME/writebuddy-backups/writing-questions-prod-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
mongodump --uri "$PROD_MONGODB_URI" \
  --db "$MONGODB_DB_NAME" \
  --collection writing_questions \
  --out "$OUT"
# verify non-empty bson + record counts
ls -la "$OUT/$MONGODB_DB_NAME/"
# optional: count docs live vs dump metadata for operator notes
export PROD_BACKUP_DIR="$OUT"
```

If a repo-local path is preferred during cook: add `backups/` to root `.gitignore` **before** any dump.

### 3. Dry-run sync

```bash
export CONFIRM_PROD_SYNC=  # empty — dry-run only
pnpm --filter @writebuddy/api migrate:writing-questions-dev-to-prod \
  -- --sample 20
# capture: wouldInsert, wouldUpdate, invalid, sample diffs
```

### 4. Human review checklist

Operator must answer before phase 4:

- [ ] wouldInsert + wouldUpdate match expectation (order of magnitude)
- [ ] invalid == 0 (or documented exclusion)
- [ ] sample updates: status column unchanged
- [ ] sample imageUrl changes look correct (e.g. youpass → R2) if that was intent
- [ ] no surprise mass title/prompt rewrites on published (if unexpected → STOP, re-scope)
- [ ] **sourceUrl overlap report reviewed** (would-insert vs prod published)
- [ ] **GO abort default** if wouldInsert > 25% prod total OR sourceUrl overlaps > 20 (hash-drift) — override only with written rationale
- [ ] admin freeze window agreed (no concurrent admin edit/crawl apply)
- [ ] dry-run plan snapshot file path saved for phase-04 drift check

### 5. Optional near-duplicate scan

If dry-run insert count high, spot-check shared `sourceUrl` between prod published and new drafts (admin edited hash on prod).

### 6. Sign-off

Record in session notes (not necessarily in git):

```text
Dry-run sign-off: YYYY-MM-DD
wouldInsert: N
wouldUpdate: M
invalid: 0
backup path: backups/writing-questions-prod-...
GO / NO-GO
```

## Todo

- [ ] Prod dump verified non-empty
- [ ] Dry-run report reviewed
- [ ] Admin freeze window scheduled
- [ ] GO/NO-GO recorded

## Success Criteria

- [ ] Backup exists and bson size > 0
- [ ] Dry-run completed with exit 0
- [ ] Human GO for apply (or explicit NO-GO halt)
- [ ] Zero writes to prod in this phase

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Dry-run shows huge content rewrites on published | sample title/prompt mass change | NO-GO; consider image-only flag follow-up |
| Missing contentHash on legacy docs | invalid > 0 | fix/backfill hash or exclude; do not apply |
| Backup to tracked path | git status shows bson | move outside / gitignore |

## Security Considerations

- Backups may contain full question content — treat as sensitive; do not upload to public issue.
- Redact numbers-only when posting to GitHub issue comments if needed.

## Rollback note (prepared here, executed in phase 4 if needed)

```bash
# restore collection from dump (review carefully; may need --drop for this collection only)
mongorestore --uri "$PROD_MONGODB_URI" \
  --nsInclude="${MONGODB_DB_NAME}.writing_questions" \
  --drop \
  "$OUT"
```

Only after apply failure; requires confirm again.

## Next Steps

Phase 4: apply + verify + selective publish via admin UI.
