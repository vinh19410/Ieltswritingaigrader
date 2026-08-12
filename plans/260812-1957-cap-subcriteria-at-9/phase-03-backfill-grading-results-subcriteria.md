---
phase: 3
title: "Backfill grading_results subCriteria > 9 → 9"
status: in-progress
priority: P2
effort: "1.5h"
dependencies: [1]
---

# Phase 3: Backfill `grading_results.subCriteria` > 9 → 9

## Overview

User feedback đến từ bài đã persist trên production. Không chỉ fix nguồn (Phase 1) và safety net (Phase 2), phải backfill dữ liệu lịch sử để loại bỏ vĩnh viễn giá trị > 9 khỏi `grading_results`, phục vụ analytics/eval và tránh mọi vector khác vẫn hiển thị ra user (ví dụ shared submission, export PDF, dashboard admin).

**Implementation status (2026-08-12)**: script + test đã viết & pass. Đã chuyển từ `$set` sang `$min` (race-safe, atomic, tự idempotent per code review). Còn lại: ops step (backup + `--apply` trên prod).

Script theo pattern hiện có trong `apps/api/src/scripts/` (mẫu: `migrate-vocabulary-cache-phonetic.ts`): tách builder (pure, testable) + runner (I/O), có `--dry-run` mặc định, `--apply` + `--confirm-db` để mutate, log rõ diff.

## Requirements

- Script CLI TS đơn lẻ, chạy được qua `pnpm --filter api exec tsx ...`.
- Backfill 4 path: `taskResponse.subCriteria.*`, `coherenceCohesion.subCriteria.*`, `lexicalResource.subCriteria.*`, `grammaticalRange.subCriteria.*`.
- Mọi số value > 9 → 9. Value ≤ 9 giữ nguyên.
- Dry-run mặc định. `--apply` bắt buộc kèm `--confirm-db=<db-name>` khớp env `MONGODB_DB_NAME`.
- Idempotent: chạy lần 2 báo 0 doc cần update.
- Log: total docs scanned, docs touched, per-doc sample (essayId, criterion, key, old → new).
- Backup DB trước khi apply (theo user rule) — script in warning nếu không tìm thấy backup marker gần đây (best-effort, không block).

## Related Code Files

Create:
- `apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.ts`
- `apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.test.ts`

Reference (không sửa):
- `apps/api/src/scripts/migrate-vocabulary-cache-phonetic.ts` — pattern (validate config, dry-run, apply).
- `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts` — pattern log & batch.

## Implementation Steps

### 1. Constants

```ts
const COLLECTION_NAME = 'grading_results';
const MAX_BAND = 9;
const CRITERIA = ['taskResponse', 'coherenceCohesion', 'lexicalResource', 'grammaticalRange'] as const;
type Criterion = (typeof CRITERIA)[number];
```

### 2. Builder (pure) — `buildBackfillPlan`

Input: mảng document `{ _id, essayId, taskResponse?, coherenceCohesion?, lexicalResource?, grammaticalRange? }`.

Output:
```ts
type SubCriteriaCapUpdate = {
  _id: unknown;
  essayId: unknown;
  criterion: Criterion;
  key: string;
  oldValue: number;
  newValue: 9;
};

type BackfillPlan = {
  updates: SubCriteriaCapUpdate[];
  scanned: number;
  unchanged: number;
  skippedNonNumeric: Array<{ _id: unknown; criterion: Criterion; key: string; rawValue: unknown }>;
};
```

Logic: với mỗi doc và mỗi criterion, nếu `doc[criterion]?.subCriteria` là object, iterate entries; value là `number` và > 9 → push update; value không phải number → push skipped. Non-numeric log to help spot Decimal128/string edge case.

### 3. Runner

```ts
async function run(): Promise<void> {
  const argv = parseArgs(); // uri, dbName, apply, confirmDb, batchSize, limit?
  const cfg = validateRuntimeConfig(argv); // reuse pattern từ migrate-vocabulary-cache-phonetic
  const client = new MongoClient(cfg.uri);
  await client.connect();
  try {
    const db = client.db(cfg.dbName);
    const collection = db.collection(COLLECTION_NAME);
    // Filter query: chỉ scan doc có ít nhất một subCriteria value > 9
    const filter = {
      $or: CRITERIA.flatMap((c) => [
        // Mongo không index được sub-object > 9 dễ; fallback scan all khi cần
      ]),
    };
    // KHUYẾN NGHỊ: nếu collection nhỏ, scan full; nếu lớn, dùng $expr với $objectToArray:
    const cursor = collection.find(
      {
        $expr: {
          $anyElementTrue: CRITERIA.map((c) => ({
            $anyElementTrue: {
              $map: {
                input: { $objectToArray: { $ifNull: [`$${c}.subCriteria`, {}] } },
                as: 'entry',
                in: { $gt: ['$$entry.v', MAX_BAND] },
              },
            },
          })),
        },
      },
      { batchSize: argv.batchSize ?? 200 },
    );

    const plan = buildBackfillPlan(await cursor.toArray());
    logPlan(plan);
    if (!argv.apply) {
      console.log('[dry-run] no writes performed. Re-run with --apply --confirm-db=<db>.');
      return;
    }
    await applyPlan(collection, plan);
    console.log(`[apply] ${plan.updates.length} field(s) capped to ${MAX_BAND}.`);
  } finally {
    await client.close();
  }
}
```

### 4. `applyPlan`

Group updates by `_id`, dùng `bulkWrite` với `updateOne` + `$set` từng path (`{criterion}.subCriteria.{key}`). Chunk size 500. Log tiến độ mỗi 100 doc.

### 5. Test — `backfill-grading-subcriteria-cap-at-9.test.ts`

Chỉ test builder (pure). Fixture 3 doc:
- Doc 1: `taskResponse.subCriteria.wordCount = 10` → 1 update, newValue 9.
- Doc 2: mọi subCriteria ≤ 9 → 0 update, unchanged +1.
- Doc 3: `lexicalResource.subCriteria.vocabularyRange = "10"` (string) → skippedNonNumeric.

Assertion: `updates.length`, `scanned`, `unchanged`, `skippedNonNumeric.length`, exact path values.

### 6. Runbook (thêm vào doc string trên đầu script)

```
# Dry-run (prod URI, prod db name)
MONGODB_URI=... MONGODB_DB_NAME=writebuddy_prod \
  pnpm --filter api exec tsx src/scripts/backfill-grading-subcriteria-cap-at-9.ts

# Apply
MONGODB_URI=... MONGODB_DB_NAME=writebuddy_prod \
  pnpm --filter api exec tsx src/scripts/backfill-grading-subcriteria-cap-at-9.ts \
  --apply --confirm-db=writebuddy_prod
```

## Success Criteria

- [ ] `backfill-grading-subcriteria-cap-at-9.test.ts` pass, cover 3 case trên.
- [ ] Dry-run trên dev báo count > 0 khi có seed record với value = 10; báo 0 sau apply lần 1 (idempotent verified).
- [ ] Backup prod DB dump được lưu (theo user rule) trước `--apply` — timestamp/notes lưu trong plan report.
- [ ] Apply trên prod: 0 doc còn `*.subCriteria.*` > 9.
- [ ] Sanity query sau apply:
  ```js
  db.grading_results.countDocuments({
    $expr: { $anyElementTrue: [
      { $anyElementTrue: { $map: { input: { $objectToArray: { $ifNull: ['$taskResponse.subCriteria', {}] } }, as: 'e', in: { $gt: ['$$e.v', 9] } } } },
      { $anyElementTrue: { $map: { input: { $objectToArray: { $ifNull: ['$coherenceCohesion.subCriteria', {}] } }, as: 'e', in: { $gt: ['$$e.v', 9] } } } },
      { $anyElementTrue: { $map: { input: { $objectToArray: { $ifNull: ['$lexicalResource.subCriteria', {}] } }, as: 'e', in: { $gt: ['$$e.v', 9] } } } },
      { $anyElementTrue: { $map: { input: { $objectToArray: { $ifNull: ['$grammaticalRange.subCriteria', {}] } }, as: 'e', in: { $gt: ['$$e.v', 9] } } } },
    ]}
  })
  // Kỳ vọng: 0
  ```
- [ ] Mở URL user báo (`https://writebuddy.io.vn/shared/gMm7QvHGk8EKzIENNctayQ`) — Word Count = 9.0 từ dữ liệu thật (kể cả với display clamp đã revert cũng phải hiển thị 9.0).

## Risk Assessment

- **Chạy nhầm DB prod**: mitigation `--confirm-db` phải khớp `MONGODB_DB_NAME`; refuse nếu không match. Không có default cho `--apply`.
- **Backup thiếu**: user rule bắt buộc backup trước. Không có tự động → checklist thủ công trước khi chạy `--apply`, kèm lệnh mẫu `mongodump` ghi trong runbook.
- **Assumption structure `criterion.subCriteria.key = number`**: nếu MongoDB lưu Decimal128, `> 9` compare không đúng ở tầng Node. Signal: builder log `skippedNonNumeric` > 0 cho path đó → dừng apply, chuyển sang branch xử lý Decimal128 (mở rộng builder). Response quyết trước khi apply.
- **Race với grading mới**: nếu apply lúc traffic cao, có thể có doc mới insert vẫn 10 do build/deploy Phase 1 chưa xong. Mitigation: apply backfill SAU khi deploy Phase 1 (prompt + schema) lên prod. Thứ tự deploy = Phase 1 → Phase 2 → Phase 3 (script).
- **Idempotent**: filter dùng `$expr` chỉ match doc còn value > 9, chạy lại tự nhiên báo 0.
- **Blast radius**: chỉ update field cụ thể, không đụng band, description, strengths, suggestions, errors. `$set` theo path chính xác.
