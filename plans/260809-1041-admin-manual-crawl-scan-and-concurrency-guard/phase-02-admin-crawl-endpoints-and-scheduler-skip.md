---
phase: 2
title: "Admin crawl endpoints and scheduler skip"
status: completed
priority: P1
effort: "0.5d"
dependencies: [1]
---

# Phase 2: Admin crawl endpoints and scheduler skip

## Overview

Lộ HTTP surface cho manual crawl trên controller admin sẵn có: `POST /admin/questions/crawl` (fire-and-forget, `202 {started}` / `409 {running}`) và `GET /admin/questions/crawl-status` (`{running, lastRun}`). Wire `AdminModule` import `WritingQuestionCrawlerModule`. Cho scheduler log rõ khi gặp mutex-held là "skip", không phải "fail".

## Requirements

- Functional:
  - `POST /admin/questions/crawl`: **KHÔNG await** `runCrawl`. Kiểm `service.isRunning` → nếu đang chạy trả `409 { started:false, running:true }`. Nếu rảnh: kick off `runCrawl({apply:true, source:'admin-manual', triggeredBy: userId})` (không await), gắn `.catch()` log theo pattern nuốt lỗi của scheduler, trả `202 { started:true, running:true }`.
  - `GET /admin/questions/crawl-status`: đọc `service.isRunning` + record `crawl_runs` mới nhất (sort `finishedAt` desc, limit 1) → map sang `CrawlRunSummaryDTO` (dates ISO, `orphanCandidatesCount = orphanCandidates.length`, ẩn hashes, **sanitize `error`**: cắt host/URI + cap độ dài, không trả raw `.message` — M2). `lastRun=null` nếu chưa có run.
  - **M4 — index `crawl_runs`**: thêm `this.db.collection('crawl_runs').createIndex({ finishedAt: -1 })` vào `EnsureIndexesService.onModuleInit` (`database/ensure-indexes.service.ts`, boot-time, cùng pattern các collection khác). Tránh COLLSCAN + in-memory sort (giới hạn 32MB → hard error khi collection phình). Làm ngay vì rẻ 1 dòng, đúng convention sẵn có.
  - Route đăng ký TRƯỚC `@Patch(':id')`/`@Get()` params nếu có nguy cơ nuốt segment; `crawl` và `crawl-status` là literal path phía sau `admin/questions` nên đặt cùng controller, khai báo trước các route `:id`.
- Non-functional:
  - Guard `@UseGuards(AuthGuard, AdminGuard)` áp dụng sẵn ở class-level controller — không cần thêm.
  - Đọc `crawl_runs` dùng `MONGO_CLIENT` + dbName qua ConfigService (giống service) hoặc thêm method `getLastRun()` vào service để giữ DB access một chỗ (ưu tiên: method trong service, DRY).

## Architecture

**Service bổ sung** (giữ mọi DB access của crawl trong service — DRY):

```ts
// crawl-writing-questions.service.ts
get isRunning(): boolean { return this.running; }

async getLastRun(): Promise<CrawlRunSummary | null> {
  const cfg = this.buildImportConfig();
  const doc = await this.client.db(cfg.dbName)
    .collection<CrawlRunSummary>(CRAWL_RUNS_COLLECTION)
    .find().sort({ finishedAt: -1 }).limit(1).next();
  return doc ?? null;
}
```

**Controller** — thêm vào `admin/admin-writing-questions.controller.ts` (inject thêm `CrawlWritingQuestionsService`):

```ts
@Post('crawl')
@HttpCode(202) // chỉ áp cho return path; ConflictException tự mang status 409 riêng
async triggerCrawl(@UserId() userId: string): Promise<AdminCrawlTriggerResponse> {
  // Đang chạy → 409 Conflict (đúng ngữ nghĩa REST), body giữ shape contract.
  if (this.crawl.isRunning) {
    throw new ConflictException({ started: false, running: true });
  }
  void this.crawl
    .runCrawl({ apply: true, source: 'admin-manual', triggeredBy: userId })
    .catch((err) => {
      // Phân biệt reject-do-đang-chạy (race hiếm nếu tương lai chèn await giữa
      // check và call) với crawl thật sự hỏng — tránh chẩn đoán nhầm "failed".
      if (err instanceof ConcurrentCrawlError) {
        this.logger.warn('admin manual crawl skipped: crawl already in progress');
      } else {
        this.logger.error('admin manual crawl failed', (err as Error).message);
      }
    });
  return { started: true, running: true }; // 202 Accepted
}

@Get('crawl-status')
async crawlStatus(): Promise<AdminCrawlStatusResponse> {
  const last = await this.crawl.getLastRun();
  return { running: this.crawl.isRunning, lastRun: last ? toCrawlRunDto(last) : null };
}
```

Ghi chú status code (CHỐT): nhánh đang-chạy **throw `ConflictException({started:false,running:true})`** → HTTP **409**; nhánh kick-off return `{started:true,running:true}` với `@HttpCode(202)`. `ConflictException` mang status riêng nên KHÔNG xung đột `@HttpCode(202)` (chỉ áp cho return path). Frontend map 409 → toast "đang chạy".

**Scheduler** — `scheduler/crawl-writing-questions.scheduler.ts`: trong `catch`, phân biệt `ConcurrentCrawlError` → `logger.warn('weeklyCrawl skipped: crawl already in progress')` thay vì `logger.error(... failed ...)`. (import `ConcurrentCrawlError` từ service). **L6 — sửa comment stale** ở `scheduler.ts:28-29` khẳng định "service đã persist crawl_runs failed trước khi rethrow": với `ConcurrentCrawlError` KHÔNG có record failed nào được ghi → cập nhật comment cho khớp nhánh mutex-held.

**TOCTOU (M3, non-issue hiện tại nhưng giữ an toàn)** — trong `triggerCrawl`, KHÔNG chèn `await` nào giữa `if (this.crawl.isRunning)` và `void this.crawl.runCrawl(...)`; thêm comment khẳng định điều đó. Guard thẩm quyền nằm trong `runCrawl` (reject-if-running); check `isRunning` ở controller chỉ mang tính advisory để trả 409 sớm.

**DI wiring** — `admin/admin.module.ts`: thêm `WritingQuestionCrawlerModule` vào `imports` (module này export `CrawlWritingQuestionsService`; `DatabaseModule` đã `@Global`).

## Related Code Files

- Modify: `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts` (`isRunning` getter + `getLastRun()`)
- Modify: `apps/api/src/admin/admin-writing-questions.controller.ts` (inject service + 2 route + `@UserId()` + `ConflictException`/`@HttpCode(202)`; import `ConcurrentCrawlError` từ service cho nhánh `.catch()`; thêm `private readonly logger`; helper `toCrawlRunDto` — đặt cạnh controller hoặc trong contracts như pure mapper)
- Modify: `apps/api/src/admin/admin.module.ts` (import `WritingQuestionCrawlerModule`)
- Modify: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts` (catch phân biệt `ConcurrentCrawlError` → warn skip; sửa comment stale `:28-29`)
- Modify: `apps/api/src/database/ensure-indexes.service.ts` (thêm index `crawl_runs.{finishedAt:-1}`)
- Create (optional): `apps/api/src/admin/admin-writing-questions.controller.test.ts` hoặc mở rộng test controller nếu có
- Reference: `auth/user-id.decorator.ts`, `writing-question-crawler/writing-question-crawler.module.ts`

## Implementation Steps

1. Thêm `isRunning` getter + `getLastRun()` vào service.
2. Viết pure mapper `toCrawlRunDto(summary): CrawlRunSummaryDTO` (dates → ISO, count orphan, ẩn field nội bộ, sanitize `error`: strip host/URI + cap length).
2b. Thêm index `crawl_runs.{finishedAt:-1}` vào `EnsureIndexesService.onModuleInit`.
3. Thêm 2 route vào controller admin; inject `CrawlWritingQuestionsService`; dùng `@UserId()`; nhánh đang-chạy `throw new ConflictException({started:false,running:true})`, nhánh mới `@HttpCode(202)`.
4. `AdminModule.imports += WritingQuestionCrawlerModule`.
5. Scheduler: phân biệt `ConcurrentCrawlError` trong catch → warn "skipped".
6. Verify DI boot: `pnpm --filter @writebuddy/api build` + boot API; gọi thử `GET crawl-status` (chưa auth → 401/403 đúng), `POST crawl` với admin token trên DB dev → 202 rồi 409 khi bấm lại nhanh.

## Success Criteria

- [ ] `POST /admin/questions/crawl` (admin) rảnh → 202 `{started:true}`; bấm lại khi đang chạy → 409 `{started:false,running:true}`; non-admin → 403.
- [ ] `GET /admin/questions/crawl-status` trả `{running, lastRun}` đúng shape; `lastRun=null` khi chưa có run; response KHÔNG chứa `publishedHash`/`newHash`/`sourceUrl` (orphan hashes) và `error` đã sanitize (test khẳng định).
- [ ] Index `crawl_runs.{finishedAt:-1}` được ensure lúc boot.
- [ ] Request POST trả ngay (không chờ crawl xong).
- [ ] Cron gặp mutex-held → log `warn` "skipped", không `error`, không crash.
- [ ] `crawl_runs` của manual có `source:'admin-manual'` + `triggeredBy`.
- [ ] API boot không lỗi DI; typecheck + build xanh.

## Risk Assessment

- **Rủi ro:** route `crawl`/`crawl-status` bị `@Patch(':id')`/param route nuốt. **Signal:** gọi trả 400/404 sai. **Phản ứng:** khai báo 2 route literal trước các route `:id` (giống cách `bulk-status` đặt trước `:id` tại controller hiện tại).
- **Rủi ro:** fire-and-forget nuốt lỗi → admin không biết crawl fail. **Signal:** UI báo "đã bắt đầu" nhưng lastRun mãi cũ / status='failed'. **Phản ứng:** service vẫn ghi `crawl_runs` failed (trừ concurrency), UI đọc `lastRun.status='failed'` + `error` để hiện; đủ để nhận biết.
- **Rủi ro:** unbounded scan `crawl_runs` khi collection lớn. **Signal:** getLastRun chậm. **Phản ứng:** sort+limit(1) trên `finishedAt`; nếu cần thêm index `{finishedAt:-1}` (rẻ) — ghi vào deployment note nếu collection phình.
- **Rủi ro:** crawl chết mà KHÔNG ghi được `crawl_runs` (Mongo down giữa chừng, hoặc process restart giữa run) → UI thấy `running=false` + lastRun cũ, admin tưởng chưa từng chạy. **Signal:** run biến mất, lastRun không đổi sau khi bấm. **Phản ứng:** chấp nhận trên single-VPS cadence này (durable-state/lock tạo bài toán stale tệ hơn); admin bấm lại là chạy lượt mới. KHÔNG build state bền cho case hiếm này.
