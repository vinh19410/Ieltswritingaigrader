---
title: "Scheduled Crawl Writing Questions Draft"
description: "Job @Cron in-process (hàng tuần) tự crawl YouPass Task 1/2 → import in-memory upsert vào Mongo dưới status draft cho admin review, không auto-publish. Refactor crawler + importer core dùng chung pipeline in-memory, thêm resilience + run tracking (crawl_runs)."
status: completed
priority: P1
effort: "2-3d"
tags: [feature, api, nestjs, mongodb, scheduler, writing-questions, crawler]
created: 2026-08-08
branch: "develop"
mode: hard
scope: expansion
blockedBy: []
blocks: []
---

# Scheduled Crawl Writing Questions Draft

## Overview

Tự động hoá pipeline **crawl → import** đề IELTS Writing Task 1/Task 2 từ YouPass, chạy **định kỳ hàng tuần** bằng `@Cron` in-process trong `SchedulerModule` sẵn có. Mọi đề crawl về (mới hoặc nội dung đổi) luôn nằm ở `status: 'draft'` để admin review tại `/admin/questions` trước khi publish ra public. **Không bao giờ auto-publish, không auto-archive.**

Hiện pipeline là 2 bước thủ công: command `crawl-youpass-task1/2` ghi file JSON → command `import` đọc file JSON → upsert Mongo. Plan này refactor về **pipeline in-memory dùng chung**, rồi bọc bằng scheduler + manual trigger.

## Bối cảnh đã verify (scout + kongming advisory)

| Sự kiện | Bằng chứng |
|---|---|
| Crawler chỉ `writeFileSync`, không ghi DB | `apps/api/src/writing-question-crawler/crawl-youpass-task1.ts:122`, `crawl-youpass-task2.ts:140` |
| Importer chỉ nhận **file path**, không nhận records in-memory | `apps/api/src/writing-question-importer/run-writing-question-import.ts:32` (`parseWritingQuestionImportFile(options.inputPath)`) |
| New record = `draft` (hardcode), re-import **giữ status** | `normalize-writing-question-record.ts:40`; upsert `$setOnInsert:{status}` tại `writing-question-repository.ts:74-78` |
| `contentHash` phủ `title,prompt,type,task,imageUrl,sourceUrl` — **KHÔNG có tags** | `create-writing-question-content-hash.ts:7-14` |
| Đổi nội dung nguồn → hash mới → **record draft mới**; bản cũ (có thể published) thành mồ côi | suy ra từ 2 dòng trên |
| `normalizeTask` chấp nhận cả `'Task 1'` và `'task2'` → chuẩn hoá `task1`/`task2` | `normalize-writing-question-record.ts:106-122` (khác format giữa 2 crawler chỉ là cosmetic) |
| Pattern scheduler sẵn có: `@Cron` in-process, inject `MONGO_DB`, try/catch + Logger, KHÔNG lock | `scheduler/expire-orders.scheduler.ts`, `scheduler/subscription-lifecycle.scheduler.ts`, `scheduler.module.ts`, `app.module.ts:57,63` |
| API chạy **single-instance always-on trên 1 VPS**, không scale replica | `docs/deployment-guide.md:7` ("do not scale API replicas without a new cross-process transport") |
| Unique index `contentHash` là backstop idempotent | `writing-question-importer/ensure-writing-question-indexes.ts` |

## Locked decisions (user chốt)

| Quyết định | Chọn | Lý do |
|---|---|---|
| Tần suất | **Hàng tuần** | Pool IELTS đổi chậm; lịch sự với nguồn (user chốt) |
| Cơ chế chạy | **`@Cron` in-process, KHÔNG lock** | API single-instance VPS → không có double-run; khớp pattern 2 scheduler hiện có; unique `contentHash` là backstop (user chốt sau khi verify deployment) |
| Ngữ nghĩa update | **Hash mới = draft mới; hash khớp = refresh field (gồm tags) + giữ status** | KISS, đúng invariant "giữ publish"; yêu cầu "update → draft" đã tự thoả nhờ contentHash (user chốt) |
| Không auto-archive bản cũ | Chỉ **báo cáo** cặp cùng `sourceUrl` khác `contentHash`; admin archive tay | `submissions`/`grading_results` tham chiếu `questionId`; tự archive có rủi ro dữ liệu |
| Nguồn | **Chỉ YouPass**, thiết kế mở đa nguồn sau | YAGNI; chỉ có 2 crawler youpass trong repo (user chốt) |
| tags trên published | Giữ `$set` (tags refresh cả bản published) | tags cosmetic; admin chưa sửa tags tay (mặc định, ghi ở Risks) |

## Invariants KHÔNG được phá

1. Public API `/writing-questions*` chỉ trả `status:'published'` — pipeline crawl KHÔNG được publish.
2. Re-import (hash khớp) **giữ nguyên** `status` bản cũ (không reset admin publish về draft).
3. `contentHash` unique là identity upsert — không đổi công thức hash.
4. CLI file-based cũ (`crawl-youpass-task1/2`, `import`) vẫn chạy được sau refactor (backward-compatible).
5. Không tự động xoá/archive bất kỳ question nào.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Refactor crawler → module dùng chung, trả `records[]` in-memory (giữ CLI file output) | P1 |
| 2 | Tách importer core nhận `records[]` trực tiếp (giữ CLI file-based làm wrapper) | P1 |
| 3 | Crawl orchestration service: crawl task1+task2 → import apply → draft, có resilience | P1 |
| 4 | Run tracking `crawl_runs` + báo cáo cặp cùng-sourceUrl-khác-hash | P2 |
| 5 | `@Cron` hàng tuần in-process + manual trigger (CLI command mới) | P1 |
| 6 | Cập nhật docs (deployment-guide, README limits) | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Shared in-memory pipeline (crawler + importer core)](./phase-01-start.md) | Completed |
| 2 | [Phase 2: Crawl service resilience and run tracking](./phase-02-crawl-service-resilience-and-run-tracking.md) | Completed |
| 3 | [Phase 3: Weekly scheduler manual trigger and docs](./phase-03-weekly-scheduler-manual-trigger-and-docs.md) | Completed |

## Success Criteria

- [ ] Chạy scheduler/command 2 lần liên tiếp: lần 2 `inserted=0`, `updated=n`, không record trùng.
- [ ] Đề crawl mới luôn `status:'draft'`, không xuất hiện public trước khi admin publish.
- [ ] Sửa nội dung ở fixture → sinh draft mới, bản published cũ giữ nguyên status.
- [ ] Kill network giữa chừng → exit code ≠ 0 (CLI) / log error (cron), DB không có record hỏng, lần sau bù đủ.
- [ ] CLI cũ (`crawl-youpass-task1/2 -o file`, `import -i file --apply`) vẫn hoạt động.
- [ ] `pnpm --filter @writebuddy/api test:writing-questions-importer` xanh; typecheck + build xanh.

## Kiến trúc tổng thể

```mermaid
flowchart TD
    Cron["@Cron weekly (SchedulerModule)"] --> Svc
    CLI["CLI: crawl-writing-questions (manual)"] --> Svc
    Svc["CrawlWritingQuestionsService (orchestrator)"] --> C1["crawlYoupass('task1') -> records[]"]
    Svc --> C2["crawlYoupass('task2') -> records[]"]
    C1 --> Merge["merge + guard (0-records / invalid-rate)"]
    C2 --> Merge
    Merge --> Core["runWritingQuestionImportRecords(records[], apply)"]
    Core --> Repo["upsert Mongo: new=draft (setOnInsert), match=set fields keep status"]
    Repo --> Runs["write crawl_runs summary + same-sourceUrl-diff-hash report"]
    Repo --> Admin["/admin/questions: admin review + publish"]
```

## Unresolved questions

- Admin có sửa `tags` bằng tay trên bản published không? Nếu có → chuyển `tags` sang `$setOnInsert` (fix 1 dòng ở `writing-question-repository.ts`). Mặc định hiện tại: không, giữ `$set`.
- Cần index non-unique trên `sourceUrl` để query cặp mồ côi? Mặc định: thêm (rẻ, phục vụ báo cáo Phase 2).

<!-- slug: scheduled-crawl-writing-questions-draft -->
