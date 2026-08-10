---
phase: 2
title: "Schema: sourceImageUrl + hash-source-first"
status: pending
priority: P1
effort: 45m
dependencies: [1]
---

# Phase 2: Schema: sourceImageUrl + hash-source-first

## Overview
Thêm field `sourceImageUrl` (optional) vào normalized/hashed schema + document builder. Sửa `createWritingQuestionContentHash` để hash trên `sourceImageUrl ?? imageUrl` → contentHash mới của record với YouPass URL == contentHash cũ trước feature.

## Requirements
- Functional:
  - `NormalizedWritingQuestionRecord` có thêm `sourceImageUrl?: string`.
  - `HashedWritingQuestionRecord` inherit.
  - `WritingQuestionDocument` có field `sourceImageUrl?: string` (persist vào Mongo).
  - `createWritingQuestionContentHash(record)` sử dụng `record.sourceImageUrl ?? record.imageUrl` cho slot `imageUrl` trong hash input.
  - `normalizeWritingQuestionRecord` pick key `sourceImageUrl` / `source_image_url` từ raw record.
  - `buildWritingQuestionDocument` copy `sourceImageUrl` xuống document.
- Non-functional:
  - Legacy record (không có `sourceImageUrl`) hash **giống hệt** legacy behavior.
  - Zod schema không strip field mới.

## Architecture

Hash input hiện tại:
```json
{ imageUrl, prompt, sourceUrl, task, title, type }
```

Sau feature (record có `sourceImageUrl`):
```json
{ imageUrl: normalizeHashText(sourceImageUrl ?? imageUrl), prompt, sourceUrl, task, title, type }
```

Key nằm trong hash input vẫn là `imageUrl` (string) — cho backward compat.

## Related Code Files
- Modify:
  - [writing-question-import-schema.ts](apps/api/src/writing-question-importer/writing-question-import-schema.ts) — add `sourceImageUrl` to zod schema.
  - [normalize-writing-question-record.ts](apps/api/src/writing-question-importer/normalize-writing-question-record.ts) — pick + assign `sourceImageUrl`.
  - [create-writing-question-content-hash.ts](apps/api/src/writing-question-importer/create-writing-question-content-hash.ts) — swap slot.
  - [build-writing-question-document.ts](apps/api/src/writing-question-importer/build-writing-question-document.ts) — copy field.
- Create:
  - `apps/api/src/writing-question-importer/create-writing-question-content-hash.test.ts` (nếu chưa có; expand nếu có).

## Implementation Steps
1. Extend zod `normalizedWritingQuestionRecordSchema` với `sourceImageUrl: z.string().optional()`.
2. Update `NormalizedWritingQuestionRecord` type (auto qua z.infer).
3. Update `normalize-writing-question-record.ts` pick: `sourceImageUrl: normalizeOptionalString(pickString(raw, ['sourceImageUrl', 'source_image_url']))`.
4. Update hash function:
   ```ts
   const imageUrlForHash = record.sourceImageUrl ?? record.imageUrl
   const hashInput = { imageUrl: normalizeHashText(imageUrlForHash), ... }
   ```
5. Update `WritingQuestionDocument` interface + `buildWritingQuestionDocument` copy field.
6. Test hash stability:
   ```
   const legacy = { imageUrl: 'https://cms.youpass.vn/assets/xyz', ... }
   const migrated = { imageUrl: 'https://r2.example/writing-questions/xyz.png', sourceImageUrl: 'https://cms.youpass.vn/assets/xyz', ... }
   expect(hash(legacy)).toBe(hash(migrated))
   ```

## Success Criteria
- [ ] Unit test hash stability pass (legacy vs migrated cùng YouPass URL → cùng hash).
- [ ] Unit test hash change: khác YouPass URL → khác hash.
- [ ] Unit test record không có `sourceImageUrl` (backward compat) → hash không đổi so với hiện tại.
- [ ] Field `sourceImageUrl` được persist vào Mongo doc (test có thể check builder output).
- [ ] `pnpm --filter @writebuddy/api build` + type check pass.

## Risk Assessment
- **Risk**: zod strip unknown key `sourceImageUrl` nếu schema đang `.strict()`. → Kiểm tra current schema mode; nếu strict, thêm field explicitly. Nếu passthrough, vẫn nên khai báo explicit để có type.
- **Risk**: Test existing crawler-integration test có snapshot hash cứng → cần update snapshot với record mới có `sourceImageUrl`. Nhưng snapshot với legacy input KHÔNG được thay đổi (chốt chặn).
- **Assumption**: Không có consumer khác của `WritingQuestionDocument` cần biết field mới. Signal: `rg "WritingQuestionDocument" apps/`. Response: nếu có, chỉ cần optional field, không breaking.
