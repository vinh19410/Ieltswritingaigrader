---
title: "Admin manual crawl scan and concurrency guard"
description: "Thêm nút 'Quét thủ công' ở /admin/questions để admin chủ động crawl YouPass on-demand, dùng chung CrawlWritingQuestionsService với cron. Chống chạy đè bằng in-process mutex trong service (cron + manual + CLI cùng 1 guard); manual chạy fire-and-forget trả 202/409, UI poll trạng thái từ crawl_runs. 'Đánh dấu' = source='admin-manual' trong crawl_runs (audit theo run). KHÔNG per-question marker: contentHash đã chống trùng document ở tầng DB."
status: completed
priority: P1
effort: "1-1.5d"
tags: [feature, api, nestjs, mongodb, scheduler, writing-questions, crawler, admin, web, react]
created: 2026-08-09
branch: "feat/issue-149-admin-manual-crawl-scan"
mode: hard
scope: expansion
blockedBy: []
blocks: []
github: "https://github.com/vinh19410/Ieltswritingaigrader/issues/149"
---

# Admin manual crawl scan and concurrency guard

> GitHub issue (visibility projection, `ready to review`): https://github.com/vinh19410/Ieltswritingaigrader/issues/149
> Plan review: kongming go/no-go = **GO-WITH-FIXES**, đã áp dụng (sketch 202/409 khớp quyết định + `.catch()` phân biệt `ConcurrentCrawlError` + risk record-loss).

## Overview

Bổ sung khả năng **admin chủ động quét (crawl) YouPass on-demand** bằng một nút trong console `/admin/questions`, song song với `@Cron` hàng tuần đã có. Hai đường chạy (cron + manual, và cả CLI cũ) **dùng chung** `CrawlWritingQuestionsService.runCrawl` nên logic/dedup/run-tracking không đổi.

Yêu cầu gốc của user: "đánh dấu bài nào đã scan manual để cron không duplicate data với manual". Sau khi verify + counsel (kongming), chốt: **manual KHÔNG thêm trùng lặp so với cron-alone** — re-crawl nội dung y hệt là idempotent qua unique `contentHash` (`$setOnInsert` chỉ chạy khi insert); trùng do content-drift (cùng `sourceUrl`, khác hash) vẫn tạo draft mới nhưng đã được `orphanCandidates` báo cáo (report-only). Per-question marker không sửa được drift → KHÔNG cần. "Đánh dấu" đúng nghĩa = ghi `source:'admin-manual'` vào `crawl_runs` (audit theo *run*). Failure mode thật duy nhất còn lại là **hai run chạy đè nhau** (admin bấm lúc cron đang chạy, hoặc double-click) → double tải lên YouPass (risk 403) + 2 record `crawl_runs` gây nhiễu. Giải bằng **in-process mutex** trong service.

## Bối cảnh đã verify (scout + kongming advisory)

| Sự kiện | Bằng chứng |
|---|---|
| `runCrawl({apply, source})` là entry dùng chung cho cron + CLI | `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts:50` |
| Dedup = unique index `contentHash`; upsert `$set` fields + `$setOnInsert:{contentHash,createdAt,status:'draft'}` | `writing-question-importer/writing-question-repository.ts:55-88`; `ensure-writing-question-indexes.ts` |
| → Re-crawl nội dung y hệt chỉ chạm `updatedAt`, **không** tạo document trùng | suy ra từ upsert trên |
| Cron `@Cron('0 3 * * 1')` gọi `runCrawl({apply:true, source:'youpass-scheduled'})`, try/catch nuốt lỗi | `scheduler/crawl-writing-questions.scheduler.ts:16-32` |
| `crawl_runs` là append-only, đã có field `source` ('youpass-scheduled','cli-manual') | `crawl-run-summary.ts:18-31`; service ghi tại `:143-158` |
| Admin controller `@Controller('admin/questions')` `@UseGuards(AuthGuard, AdminGuard)` | `admin/admin-writing-questions.controller.ts:29-30` |
| `WritingQuestionCrawlerModule` **export** `CrawlWritingQuestionsService`; `DatabaseModule` là `@Global` | `writing-question-crawler/writing-question-crawler.module.ts` |
| Có decorator `@UserId()` lấy `request.userId` (AuthGuard gán `payload.sub`) | `auth/user-id.decorator.ts:6-7`; `auth/auth.guard.ts:38` |
| API single-instance always-on trên 1 VPS, không scale replica | `docs/deployment-guide.md`; comment `scheduler:11-15` |
| Web admin dùng TanStack Query mutations + `authFetch` api-client | `apps/web/src/app/hooks/use-admin-question-mutations.ts`; `apps/web/src/app/api-client.ts:738-796` |
| Fetch YouPass fail-loud khi 403 (nguồn có thể chặn khi double-load) | `crawl-youpass.ts` (fail-loud path) |

## Locked decisions (user chốt + kongming)

| Quyết định | Chọn | Lý do |
|---|---|---|
| Cơ chế chống trùng | **KHÔNG per-question marker** | Manual KHÔNG thêm trùng lặp so với cron-alone; re-crawl nội dung y hệt là idempotent qua unique `contentHash`; trùng do content-drift (cùng `sourceUrl`, khác hash) được xử lý report-only qua `orphanCandidates`. Marker per-question không giải quyết drift nên vô ích. (KHÔNG dùng lý do "trùng bất khả thi tuyệt đối" — sai; drift vẫn tạo draft mới.) |
| Chống chạy đè | **In-process mutex trong `CrawlWritingQuestionsService`** | Cron+manual+CLI-in-process cùng 1 guard (DRY); single-instance nên đủ; mutex an toàn hơn Mongo lock (chết process = hết lock, không stale) |
| Kiểu chạy manual | **Fire-and-forget: POST trả `202 {started}` / `409 {running}`; GET status** | Crawl 2 task + phân trang có thể vượt timeout proxy; tránh double-submit (user chốt) |
| "Đánh dấu" | **`source:'admin-manual'` trong `crawl_runs`** (+ `triggeredBy: userId` nếu rẻ) | Audit theo run, không theo question |
| Cooldown cron sau manual | **KHÔNG làm** | Theater ở cadence weekly + upsert idempotent; chỉ thêm nếu YouPass rate-limit xuất hiện |
| Mongo lock doc + TTL | **KHÔNG** | Single-instance là locked decision; tạo bài toán stale-lock không cần thiết |

## Invariants KHÔNG được phá

1. Public API `/writing-questions*` chỉ trả `status:'published'` — manual crawl KHÔNG publish (giống cron: luôn `draft`).
2. Re-crawl (hash khớp) **giữ nguyên** `status` bản cũ; `contentHash` unique là identity upsert — không đổi công thức hash.
3. Cron/CLI cũ vẫn chạy đúng như trước (backward-compatible); chỉ thêm 1 nhánh reject-if-running.
4. Concurrency-reject **KHÔNG** được ghi `crawl_runs` record `failed` (nó không phải lỗi crawl) và KHÔNG làm crash cron.
5. Endpoint manual crawl chịu `@UseGuards(AuthGuard, AdminGuard)` như mọi route admin khác.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | In-process mutex trong `runCrawl` (reject-if-running, không ghi failed run) + `triggeredBy?` xuyên suốt summary | P1 |
| 2 | Contracts: response cho trigger (started/running) + status (running + lastRun tóm tắt, dates ISO) | P1 |
| 3 | Admin endpoints: `POST /admin/questions/crawl` (202/409 fire-and-forget) + `GET /admin/questions/crawl-status` | P1 |
| 4 | Scheduler log rõ khi gặp mutex-held (skip, không phải fail) | P2 |
| 5 | Web UI: nút "Quét thủ công" + disable-while-running + poll + banner lastRun summary | P1 |
| 6 | Docs: README limits + deployment-guide (mô tả manual scan + mutex) | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Service concurrency guard and contracts](./phase-01-start.md) | Completed |
| 2 | [Phase 2: Admin crawl endpoints and scheduler skip](./phase-02-admin-crawl-endpoints-and-scheduler-skip.md) | Completed |
| 3 | [Phase 3: Admin web manual scan button and docs](./phase-03-admin-web-manual-scan-button-and-docs.md) | Completed |

## Success Criteria

- [ ] Gọi `runCrawl` đồng thời 2 lần: đúng 1 chạy, 1 nhận lỗi concurrency; chỉ 1 record `crawl_runs`, KHÔNG có record `failed` do reject.
- [ ] `POST /admin/questions/crawl` khi rảnh → `202 {started:true}`; khi đang chạy → `409 {running:true}`. Không await crawl trong request.
- [ ] `GET /admin/questions/crawl-status` → `{running, lastRun}` với lastRun tóm tắt (source, status, inserted, updated, startedAt/finishedAt ISO).
- [ ] Cron fire lúc manual đang chạy → log "skipped: crawl already in progress", process không crash, không ghi failed run.
- [ ] Đề manual crawl luôn `status:'draft'`; không lộ public trước khi admin publish.
- [ ] UI: nút disable + spinner khi running; sau khi xong hiện summary; poll dừng khi `running=false`.
- [ ] `pnpm run typecheck` + `pnpm --filter @writebuddy/api test:writing-questions-importer` + `pnpm run build` xanh; unit test mutex xanh.

## Kiến trúc tổng thể

```mermaid
flowchart TD
    Btn["Admin UI: nút 'Quét thủ công'"] -->|POST /admin/questions/crawl| Ctl
    Poll["UI poll (refetchInterval khi running)"] -->|GET /admin/questions/crawl-status| Ctl
    Ctl["AdminWritingQuestionsController (Auth+Admin guard)"] -->|fire-and-forget| Svc
    Cron["@Cron weekly"] --> Svc
    CLI["CLI crawl-writing-questions"] --> Svc
    Svc["CrawlWritingQuestionsService.runCrawl (in-process mutex)"] -->|đang chạy?| Reject["throw ConcurrentCrawlError → 409 / cron log skip"]
    Svc -->|rảnh| Run["crawl task1+task2 → import upsert (draft) → crawl_runs (source, triggeredBy)"]
    Run --> Status["GET status đọc crawl_runs mới nhất + cờ running"]
```

## Unresolved questions

- `triggeredBy` lưu Clerk `userId` thô trong `crawl_runs` có chấp nhận về privacy/audit không? Mặc định: có (chỉ admin đọc, cùng cụm với `admin-users`). Nếu không muốn → bỏ field, chỉ giữ `source`.
- Có cần hiển thị `orphanCandidates` của lastRun trên UI để admin xử lý drift ngay không? Mặc định Phase 3: chỉ hiện count, chưa làm UI xử lý (giữ nguyên hành vi "report-only" của plan tiền nhiệm).
- Lỗ hổng CLI-vs-server: mutex in-process không chặn CLI (process khác) chạy đè server. Chấp nhận (CLI là thao tác dev hiếm, `contentHash` backstop) — ghi 1 dòng comment, không build cross-process lock.

## Red Team Review

3 reviewers hostile (Security Adversary + Assumption Destroyer + Failure Mode Analyst), mọi finding có `file:line`. Không có Critical; trust boundary admin (`admin-writing-questions.controller.ts:29-30`) vững, không authz/SSRF/injection gap. Findings accepted đã áp vào phase files:

| ID | Finding | Disposition | Áp vào |
|---|---|---|---|
| H1 | `buildImportConfig()` ở `service.ts:51-52` NGOÀI try → nếu wrap sai, `running` kẹt `true` vĩnh viễn | Accept | phase-01: `running=true` liền `try{`, đưa startedAt+config vào try + test config-throw |
| H1b | fetch không settle → deadlock | Downgrade | undici default headers/bodyTimeout ~300s tự nhả; note, không làm watchdog (YAGNI) |
| H2 | `buildSummary` 7 positional args → thêm `triggeredBy` dễ rớt field nhánh failed | Accept | phase-01: refactor options-object + test failed-path |
| M1 | 409 body bị global filter bọc `{ok:false,...}` (`global-exception-filter.ts:32-39`) | Accept (doc) | phase-01 contract note; client hardcode nên vẫn đúng |
| M2 | raw `error.message` (host/URI) lộ ra UI admin | Accept | phase-02: `toCrawlRunDto` sanitize error |
| M3 | mapper phải reduce orphan hashes→count | Accept (test) | phase-02: test khẳng định không có `publishedHash/newHash/sourceUrl` |
| M4a | list không refresh khi crawl fail nhanh hơn 1 poll | Accept | phase-03: invalidate theo `lastRun.finishedAt` đổi |
| M4b | `crawl_runs` thiếu index → COLLSCAN in-memory sort | Accept | phase-02: `createIndex({finishedAt:-1})` trong `ensure-indexes.service.ts` |
| L6 | comment scheduler `:28-29` stale (không có failed record cho ConcurrentCrawlError) | Accept (trivial) | phase-02: sửa comment |
| — | route-ordering `:id` nuốt `crawl` | Reject (non-issue) | không có `@Get(':id')`/`@Post(':id')`; per-method matching |
| — | cooldown/min-interval server-side (Security M4) | Reject | đảo locked decision `plan.md:52`; giữ accepted-risk đã ghi |
| — | rationale "trùng bất khả thi tuyệt đối" | Accept (doc) | reword Overview + locked decision |

### Whole-Plan Consistency Sweep
Re-read plan.md + 3 phase files sau khi áp. Reconciled: rationale "impossible" → "no extra dup" ở CẢ Overview lẫn locked-decision; `buildSummary` options-object nhất quán phase-01 requirement/steps/related-files/success-criteria; index M4b nhất quán phase-02 requirement/steps/related/success; invalidate-theo-finishedAt nhất quán phase-03 requirement/architecture/steps/success. Zero unresolved contradiction. Ready for implementation.

## Validation Log

### Verification Results (Standard tier, 3 phases)
- Claims checked: 15 | Verified: 15 | Failed: 0 | Unverified: 0
- Backend: `runCrawl(RunCrawlOptions{source})` @ service:50/36; `CrawlRunSummary`+`buildSummary(status,source)` @ crawl-run-summary:18/35; scheduler `@Cron('0 3 * * 1')`+catch `logger.error('weeklyCrawl failed')` @ :16/27/30; admin controller `@Controller('admin/questions')`+`@UseGuards(AuthGuard,AdminGuard)` @ :29-30 with literal `@Patch('bulk-status')` before `@Patch(':id')` (pattern to follow); `WritingQuestionCrawlerModule` exports service; `@UserId()` returns `request.userId`.
- AdminModule imports `[AuthModule, FeedbackModule]` → add `WritingQuestionCrawlerModule`.
- Contracts: index.ts exports via `.js` suffix → new `admin-crawl-contracts.ts` needs `export * from './admin-crawl-contracts.js'`.
- Web: api-client.ts (admin fns ~605-738+), use-admin-question-mutations.ts, admin-questions-toolbar.tsx, admin-questions-list.tsx, server-state-query-options.ts all exist.

### Decisions (autonomous --ship, documented defaults accepted)
- `triggeredBy` = Clerk userId raw in `crawl_runs` → keep (admin-only read).
- `orphanCandidates` UI → count only (report-only), no drift-handling UI.
- CLI-vs-server cross-process race → accept, 1-line comment, `contentHash` backstop.

### Whole-Plan Consistency Sweep
- Re-read plan.md + 3 phase files. Zero unresolved contradictions. No stale terms/renamed APIs. Contracts draft consistent across plan.md ↔ phase-01. Status codes 202/409 consistent phase-02 ↔ success criteria. Recommendation: proceed.

<!-- slug: admin-manual-crawl-scan-and-concurrency-guard -->
