---
phase: 3
title: "Vocabulary cache migration and rollout contract"
status: completed
priority: P1
effort: "2.5h"
dependencies: [1, 2]
---

# Phase 3: Vocabulary cache migration and rollout contract

## Context Links

- Runtime boundary: `./phase-02-vocabulary-contract-and-normalization.md`
- Database config: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/config/database-config.ts`
- Operator runbook: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/docs/docker-hub-vps-deploy-runbook.md`

## Overview

Provide a one-time, non-runtime migration with dry-run/apply modes, complete preflight validation, deterministic conflict handling, post-apply verification, and explicit backup/rollback instructions. Do not run it against production during beta ship.

## Requirements

- Dry-run is default; only `--apply --confirm-db <exact-name>` writes. `MONGODB_URI` and `MONGODB_DB_NAME` are required; production rejects implicit/default targets.
- Read all candidate documents first and perform zero writes when any row lacks a usable pronunciation.
- Valid existing `phonetic` wins; legacy value is fallback only; conflicts are counted and identified safely.
- Apply in bounded `bulkWrite` batches with per-document compare-and-set filters: set canonical `phonetic`, remove legacy field atomically per document. A failed batch returns non-zero and can be safely resumed.
- Rerun is a no-op; post-check confirms no legacy fields and all canonical values before strict API deploy. Any concurrent write detected by CAS or post-check blocks rollout.
- No OpenAI/model call. Use configured DB name and never print URI or full document payloads.

## Architecture

Keep migration planning as pure functions separated from the CLI/Mongo adapter so edge cases are unit-testable. The migration artifact is not imported by application runtime. The production sequence is stop/verify writers → snapshot → dry-run → apply/resume if interrupted → verify → deploy strict code → smoke test. The production image command is `node dist/scripts/migrate-vocabulary-cache-phonetic.js`; local package command is `pnpm --filter @writebuddy/api migrate:vocabulary-cache`.

## File Inventory

| Action | Absolute file | Change | Test impact |
|---|---|---|---|
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/scripts/migrate-vocabulary-cache-phonetic.ts` | CLI/Mongo adapter and pure planner | New migration suite |
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/src/scripts/migrate-vocabulary-cache-phonetic.test.ts` | Preflight/conflict/idempotency tests | API test glob |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/api/package.json` | Add exact local migration command and include migration tests | Typecheck/CI |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/docs/docker-hub-vps-deploy-runbook.md` | Backup, maintenance, migration, smoke, rollback | Manual verification |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/docs/deployment-guide.md` | Record one-time ordering and separate web deploy | Docs verification |

## Dependency Map

Phase 1 helper normalizes values. Phase 2 strict API defines target document shape and writer DB selection. Phase 4 validates docs/search and full suite. Production execution remains operator-owned after beta.

## Tests Before

1. Add pure planner cases for legacy-only, canonical-only, equal dual values, conflicts, invalid canonical with valid legacy fallback, both invalid, and rerun.
2. Confirm `--apply` gating and no-write-on-invalid behavior fail before implementation.

## Refactor

1. Implement document classification without mutating inputs.
2. Preflight the full candidate set; stop on invalid rows.
3. Build ordered CAS batch updates and safe summary counts; test interruption/resume.
4. Add required target binding, CLI connection lifecycle, verification queries, exit codes, and exact package/image commands.
5. Document writer fencing/order, backup dependency, least-privilege operator credentials, and rollback.

## Tests After

| Scenario | Expected |
|---|---|
| legacy-only valid | canonical set, legacy removed |
| canonical-only raw/wrapped | canonical normalized, no conflict |
| both valid but different | canonical wins, conflict count increments |
| canonical invalid + legacy valid | fallback migrates safely |
| both invalid | non-zero result, zero writes |
| second run | zero pending updates |
| missing `--apply` | report only |
| wrong `--confirm-db` or implicit production DB | refuse before connect/write |
| batch interruption or changed document | non-zero, no overwrite; rerun completes |

## Implementation Steps

1. Write pure migration tests.
2. Implement planner and CLI adapter with dry-run default.
3. Add exact package command, production-image `node dist/...` smoke, and test inclusion.
4. Update operator documentation: stop/verify writers before snapshot, explicit DB confirmation, dry-run/apply/resume/post-check, least privilege, and rollback.

## Todo

- [x] Full preflight blocks invalid writes; per-document CAS makes interruption resumable.
- [x] Conflict precedence matches user decision.
- [x] Apply path is idempotent and verified.
- [x] Target DB is explicit and confirmed; implicit production defaults are rejected.
- [x] Production image command is executable after `apps/api` build.
- [x] Backup/smoke/rollback steps documented.
- [x] Production migration is not executed during beta pipeline.

## Regression Gate

`pnpm --filter @writebuddy/api test && pnpm --filter @writebuddy/api typecheck && pnpm --filter @writebuddy/api build && node apps/api/dist/scripts/migrate-vocabulary-cache-phonetic.js --help`

## Success Criteria

- [x] Old cache can be converted without regeneration or value loss.
- [x] Operator can preview exact counts before applying.
- [x] Strict new API can safely deploy after migration verification.

## Risk Assessment

- Removing the old field makes code rollback insufficient; require snapshot restore.
- Concurrent seed/writes can invalidate preflight; stop and verify writers before snapshot, then rely on CAS/post-check to fail closed.
- Large collection writes can spike load; use bounded batches and ordered summaries.

## Security Considerations

Never log credentials or full vocabulary documents. Log only counts and sanitized document identifiers needed to resolve conflicts/invalid rows.
