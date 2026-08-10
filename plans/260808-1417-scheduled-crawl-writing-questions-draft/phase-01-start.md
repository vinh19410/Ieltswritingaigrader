---
phase: 1
title: "Shared in-memory pipeline (crawler + importer core)"
status: completed
priority: P1
effort: "1d"
dependencies: []
---

# Phase 1: Shared in-memory pipeline (crawler + importer core)

## Overview

Refactor nền tảng, **không đổi hành vi CLI hiện có**: (a) gộp 2 crawler youpass thành 1 module tham số hoá trả `records[]` in-memory; (b) tách importer core để nhận `records[]` trực tiếp thay vì bắt buộc đọc file. Đây là điều kiện tiên quyết để scheduler chạy pipeline không đụng filesystem.

## Requirements

- Functional:
  - Crawler mới trả về mảng importer-records in-memory cho cả `task1` và `task2` qua 1 hàm tham số hoá.
  - Importer core mới nhận `records[]` (đã raw, chưa hash) và chạy toàn bộ normalize → hash → dedupe → upsert (apply) / count (dry-run).
  - CLI cũ giữ nguyên chữ ký & output: `crawl-youpass-task1/2 -o <file>` vẫn ghi JSON; `import -i <file> --apply` vẫn đọc file.
- Non-functional:
  - DRY: task1/task2 crawler trùng ~90% (chỉ khác `writing_task_type`, `SOURCE_URL_PREFIX`, tag map, field `task`) → 1 nguồn sự thật.
  - Mỗi file mới ≤ 200 dòng (CLAUDE.md); kebab-case, tên mô tả dài.
  - Không đổi công thức `contentHash`, không đổi enum status.

## Architecture

**Crawler gộp** — tạo `apps/api/src/writing-question-crawler/crawl-youpass.ts`:

```ts
export type YoupassTask = 'task1' | 'task2';

interface YoupassCrawlConfig {
  task: YoupassTask;                 // -> record.task 'task1' | 'task2'
  writingTaskType: '1' | '2';        // buildPageUrl param
  sourceUrlPrefix: string;           // .../task-1 | .../task-2
  extractType: (tags: YouPassTag[]) => string; // task1: TABLE/LINE...; task2: essay type
}

// Thuần fetch, không I/O file. Trả records[] để caller quyết định ghi file hay import.
export async function crawlYoupass(config: YoupassCrawlConfig): Promise<ImporterRecord[]>;
```

- Chuyển toàn bộ hằng số + `fetchPage`/`buildPageUrl`/`cleanTitle`/`mapToImporterRecord`/`sleep` dùng chung; chỉ `extractType` + `sourceUrlPrefix` + `writingTaskType` + `task` khác nhau theo config.
- Thống nhất field `task` = `'task1'`/`'task2'` (bỏ format `'Task 1'` cũ; normalizer vẫn nhận cả hai nên an toàn).
- `crawl-youpass-task1.ts` / `crawl-youpass-task2.ts` trở thành wrapper mỏng: gọi `crawlYoupass(config)` rồi `writeFileSync` (giữ CLI + test cũ). HOẶC xoá và trỏ command sang config trực tiếp — chọn giữ wrapper để tối thiểu blast radius.

**Importer core nhận records** — refactor `run-writing-question-import.ts`:

- Tách logic core (đang từ dòng 33 trở đi: `collectValidRecords` → `removeDuplicateRecords` → upsert/count) thành hàm nhận sẵn `rawRecords: Record<string,unknown>[]`:

```ts
export interface RunWritingQuestionImportRecordsOptions {
  apply: boolean;
  rawRecords: Record<string, unknown>[];
  repository: WritingQuestionRepositoryPort; // bắt buộc (caller sở hữu Mongo client)
  sourceName: string;
}
export async function runWritingQuestionImportRecords(
  options: RunWritingQuestionImportRecordsOptions,
): Promise<RunWritingQuestionImportResult>;
```

- `runWritingQuestionImport` (file-based) hiện tại trở thành wrapper: `parseWritingQuestionImportFile(inputPath)` → gọi `runWritingQuestionImportRecords(...)`. Giữ nguyên xử lý `parsed.issues` (file-level issues) bằng cách cho core nhận thêm `seedIssues?: WritingQuestionImportIssue[]`.
- Giữ path tự-mở Mongo client (`getRepository`) cho wrapper file-based; core records-path yêu cầu `repository` truyền vào (scheduler/CLI đã có `MONGO_CLIENT`).

## Related Code Files

- Create: `apps/api/src/writing-question-crawler/crawl-youpass.ts` (module gộp, tham số hoá)
- Create: `apps/api/src/writing-question-crawler/crawl-youpass.test.ts` (unit: map record, extractType theo task, task field chuẩn hoá)
- Modify: `apps/api/src/writing-question-crawler/crawl-youpass-task1.ts` (→ wrapper quanh `crawlYoupass`)
- Modify: `apps/api/src/writing-question-crawler/crawl-youpass-task2.ts` (→ wrapper quanh `crawlYoupass`)
- Modify: `apps/api/src/writing-question-importer/run-writing-question-import.ts` (tách `runWritingQuestionImportRecords`)
- Reference (không sửa): `normalize-writing-question-record.ts`, `create-writing-question-content-hash.ts`, `writing-question-repository.ts`, `writing-question-import-schema.ts`
- Tests giữ xanh: `run-writing-question-import.test.ts`, `parse-writing-question-import-file.test.ts`

## Implementation Steps

1. Trích shared logic từ 2 crawler → `crawl-youpass.ts`; định nghĩa `YoupassCrawlConfig` + `crawlYoupass()` trả `records[]`.
2. Viết 2 config (`task1`, `task2`) với `extractType`/`sourceUrlPrefix`/`writingTaskType` tương ứng; field `task` = `'task1'`/`'task2'`.
3. Chuyển `crawl-youpass-task1/2.ts` thành wrapper: `const records = await crawlYoupass(cfg); writeFileSync(output, JSON.stringify({records}, null, 2))`.
4. Tách `runWritingQuestionImportRecords()` khỏi `runWritingQuestionImport()`; wrapper file-based gọi core sau khi parse file.
5. Chạy test importer + typecheck; sửa import path nếu lệch.

## Success Criteria

- [ ] `crawlYoupass({task:'task1'|'task2'})` trả `records[]` đúng shape importer (title, prompt, type, topic?, task, imageUrl?, sourceUrl, tags[]).
- [ ] `crawl-youpass-task1/2 -o out.json` vẫn ghi file y hệt trước (spot-check số record + shape).
- [ ] `runWritingQuestionImportRecords({rawRecords, apply:true, repository, sourceName})` insert draft mới, giữ status bản cũ.
- [ ] `pnpm --filter @writebuddy/api test:writing-questions-importer` xanh; `pnpm run typecheck` xanh.
- [ ] Không file mới nào > 200 dòng.

## Risk Assessment

- **Rủi ro:** refactor làm lệch output CLI cũ. **Signal:** test importer/crawler đỏ hoặc file JSON khác shape. **Phản ứng:** giữ wrapper mỏng, so sánh output trước/sau trên cùng fixture; nếu drift → điều chỉnh wrapper, không đổi core.
- **Rủi ro:** file-level issues (parse lỗi) bị mất khi tách core. **Signal:** `run-writing-question-import.test.ts` đỏ ở nhánh issues. **Phản ứng:** truyền `seedIssues` từ wrapper vào core.
