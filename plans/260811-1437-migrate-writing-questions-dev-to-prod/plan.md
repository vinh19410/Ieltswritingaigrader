---
title: "Migrate writing questions DEV → PROD"
description: "One-shot upsert catalog writing_questions từ MongoDB dev sang prod theo contentHash; giữ status prod; insert mới luôn draft; dry-run + backup bắt buộc."
status: completed
priority: P1
effort: "1d"
branch: develop
scope: project
tags: [mongodb, writing-questions, data-migration, ops, prod]
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/167
blockedBy: []
blocks: []
created: 2026-08-11
---

# Migrate writing questions DEV → PROD

## Overview

Đồng bộ full catalog `writing_questions` từ cluster **dev** sang cluster **prod** bằng upsert an toàn theo `contentHash` — **không** drop/replace collection.

Lý do không dump/restore: `essays.questionId` và cache AI (`sampleEssay*`, `writingGuide`) bám `_id` prod; replace collection sẽ gãy history và xóa cache.

### Quyết định đã chốt (user)

| # | Quyết định |
|---|------------|
| 1 | Full catalog sync (không chỉ image) |
| 2 | Match key: `contentHash` (unique index) |
| 3 | Match → update content từ dev, **giữ status prod** |
| 4 | Hash chỉ có trên dev → insert **luôn `draft`** |
| 5 | Deliverable: one-shot script + ops runbook (không product feature dài hạn) |

### Kongming counsel

**GO** — chiến lược mirror importer (`writing-question-repository.ts`): `$set` content whitelist, `$setOnInsert` status/createdAt, never full-document replace.

## Scope Challenge

- **Existing code:** importer upsert theo contentHash + preserve status; script safety pattern `migrate-vocabulary-cache-phonetic.ts`; indexes `ensure-writing-question-indexes.ts`; watermark backfill dev đã tạo R2 URLs.
- **Requested scope:** migration data question DEV→PROD (full catalog, ops script + runbook).
- **Complexity:** ~3–4 files mới (script + test + package.json script + runbook note); 0 abstraction mới bắt buộc.
- **Selected mode:** HOLD SCOPE (không `--yagni`).
- **Planning mode:** hard (blast radius = prod write).

## Non-goals

- Không migrate collection khác (users, essays, orders, …).
- Không auto-publish draft sau sync.
- Không chạy `publish-draft-questions.ts` (updateMany mọi draft → published).
- Không drop/replace `writing_questions` prod.
- Không copy cache AI (`sampleEssay`, `sampleEssayFrameworks`, `writingGuide`) từ dev.
- Không đổi env Render/VPS; script dùng dual URI explicit.
- Không GC object R2 (có thể đang được prod reference).

## Cross-plan

| Relationship | Plan | Note |
|-------------|------|------|
| Related (không block) | `260807-2019-dev-mongodb-env-isolation-and-seed` | Hướng ngược: seed prod dump → dev |
| Related (precondition ops) | `260810-1326-remove-youpass-watermark-dev-backfill` | Dev đã clean image → R2; đây là lý do content dev “đáng đẩy” |

## Phases

| # | Phase | Priority | Effort | Status | Depends |
|---|-------|----------|--------|--------|---------|
| 1 | [Design lock & field policy](./phase-01-start.md) | P1 | 1h | Pending | — |
| 2 | [One-shot sync script](./phase-02-one-shot-sync-script.md) | P1 | 4h | Pending | 1 |
| 3 | [Prod backup & dry-run](./phase-03-prod-backup-and-dry-run.md) | P1 | 2h | Pending | 2 |
| 4 | [Apply & verify](./phase-04-apply-and-verify.md) | P1 | 2h | Pending | 3 |

## Architecture (merge)

```
DEV Mongo ──read──► script plan ──report──► human sign-off
                         │
                         │ --apply + dual confirm
                         ▼
              PROD Mongo bulkWrite(upsert)
              filter: { contentHash }
              $set: whitelist content fields
              $setOnInsert: { contentHash, createdAt, status: 'draft' }
```

**Never on match:** `status`, `_id`, `createdAt`, `sampleEssay*`, `writingGuide`.

**Insert:** new ObjectId (không copy `_id` dev).

## Field policy (locked)

| Action | Fields |
|--------|--------|
| `$set` from dev | `task`, `type`, `title`, `prompt`, `imageUrl`, **`sourceImageUrl`**, `sourceUrl`, `sourceName`, `tags`, `difficulty`, `sampleAnswer`, `rawPayload`, `updatedAt=now` |
| Omit rule | **Mọi** key whitelist có value `undefined` **không** vào `$set` (kể cả `sourceImageUrl`/`imageUrl`/…) — tránh BSON null wipe prod optional fields. `sourceImageUrl` **bắt buộc có trong whitelist** vì là neo hash + watermark→R2 anchor |
| On update only | Prefer **not** `$set` `importedAt` (preserve prod audit); set `importedAt` only on `$setOnInsert` if desired |
| `$setOnInsert` | `contentHash`, `createdAt`, `status: 'draft'` |
| Never from dev | `status`, `_id`, `createdAt`, `sampleEssay`, `sampleEssayFrameworks`, `writingGuide`, unknown fields |

Empty array `tags: []` is a real value (allowed). `null` from BSON read: treat as omit unless field is required.

## Safety gates

### Script-enforced (exit non-zero)

1. Dual URI: `DEV_MONGODB_URI` + `PROD_MONGODB_URI` — **cấm** fallback `MONGODB_URI` cho cả hai.
2. Parse hostname exact; fail nếu `devHost === prodHost`.
3. Dry-run default; write chỉ với `--apply`.
4. `--apply` requires **all** of:
   - `CONFIRM_PROD_SYNC=YES`
   - `--confirm-prod-host` equals **full** prod hostname (exact match, not substring)
   - confirm host length ≥ 12 and not in blocklist (`mongodb.net`, `localhost`, `127.0.0.1`, bare `cluster0`)
   - confirm host **≠** and **not suffix-equal** to dev host
   - `--backup-dir <path>` exists, contains non-empty `writing_questions.bson` (or dump tree), size > 0
5. Ensure unique index `contentHash` on prod before write.
6. Print redacted `READ_HOST` / `WRITE_HOST` before any write.
7. Re-plan immediately before apply; abort if insert/update counts differ from last dry-run snapshot file (threshold: any delta ≠ 0 unless `--accept-plan-drift` explicitly set — default no drift).
8. Write pre-apply snapshot JSON (local, untracked): matched hashes `{contentHash,_id,status,hasSampleEssay,hasWritingGuide,imageUrlHost}`.
9. bulkWrite `ordered:false`; exit non-zero if any write error; summarize partial state.
10. Denylist assert in unit tests: never `$set` status/_id/createdAt/sampleEssay*/writingGuide.

### Ops-enforced (human / phase-03–04; not code alone)

1. Backup path **outside repo** (e.g. `$HOME/writebuddy-backups/...`) or ensure `backups/` gitignored before any in-tree dump.
2. Human sign-off dry-run numbers + sourceUrl overlap report.
3. GO/NO-GO abort if: `wouldInsert > 25%` of prod total **or** sourceUrl overlap between would-insert and prod published > 20 rows (hash-drift signal) — unless operator documents override.
4. Admin/crawl freeze during apply+verify.
5. Cấm `publish-draft-questions.ts`; selective publish via admin only.
6. Rollback is **lossy** after selective publish of new drafts — document before apply.

## Success criteria

- [ ] Dry-run zero writes; apply blocked without backup-dir + exact host confirm + CONFIRM_PROD_SYNC
- [ ] 0 prod doc mất / đổi `_id`
- [ ] 0 published bị flip sang draft/archived
- [ ] Inserts = `status: draft`; public API không lộ draft mới
- [ ] Updates: content = dev whitelist (omit-undefined); `status`/`createdAt`/`_id` = prod cũ
- [ ] Post-verify vs pre-apply snapshot: status/cache flags intact
- [ ] Unit tests: status preserve, draft insert, omit-undefined all optional, denylist, host confirm exact
- [ ] Runbook phase-03/04; backup outside repo
- [ ] Không secret/URI full trong plan/issue
- [ ] Red-team must-fix C1–C4 applied to plan contract (see `reports/red-team-2026-08-11.md`)

## Open questions

None for product scope. Ops thresholds (25% insert / 20 sourceUrl overlap) are plan defaults — operator may override with written rationale in session notes only.

## Risks (top)

| Risk | Severity | Mitigation |
|------|----------|------------|
| Nhầm URI / wrong cluster | Critical | Dual URI + **exact** hostname confirm + blocklist + READ/WRITE host print |
| Optional field null wipe | Critical | Omit-undefined for **all** `$set` keys |
| Apply without backup | Critical | `--backup-dir` hard-require on apply |
| TOCTOU dry-run→apply | High | Re-plan same session; abort on count drift; pre-apply snapshot |
| Admin hash drift → mass insert | High | Mandatory sourceUrl overlap report + GO/NO-GO thresholds |
| Partial bulkWrite dirty state | High | exit non-zero; restore from dump |
| Rollback after selective publish | High | Document lossy; freeze; prefer verify before publish |
| R2 GC breaks prod imageUrl | Medium | No R2 delete of referenced keys |
| publish-all drafts | High | Ban script; admin UI only |

## Red-team

- Report: [`reports/red-team-2026-08-11.md`](./reports/red-team-2026-08-11.md)
- Initial verdict: BLOCK → plan patched for C1–C4 + H1/H2 gates; re-check at cook time against tests.

## Cook handoff

```text
/ak:cook plans/260811-1437-migrate-writing-questions-dev-to-prod/plan.md --advice
```

## Research notes

- Kongming: GO merge strategy; dual-URI importer-style; never drop.
- Scout: field inventory, essay FK, vocabulary script safety pattern, importer preserve-status contract.
