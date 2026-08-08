---
phase: 3
title: "Weekly scheduler manual trigger and docs"
status: completed
priority: P1
effort: "0.5d"
dependencies: [2]
---

# Phase 3: Weekly scheduler manual trigger and docs

## Overview

Bọc `CrawlWritingQuestionsService.runCrawl` bằng (a) `@Cron` in-process hàng tuần trong `SchedulerModule` (khớp pattern hiện có, KHÔNG lock), và (b) CLI command `crawl-writing-questions` để chạy tay / dùng cho debug. Cập nhật docs.

## Requirements

- Functional:
  - Scheduler `@Cron` chạy **hàng tuần**, gọi `runCrawl({apply:true, source:'youpass-scheduled'})`, try/catch + Logger (không throw ra ngoài cron).
  - CLI `crawl-writing-questions`: `--apply` (mặc định dry-run), `--source <name>`, `--output <file>` (optional dump JSON để audit). Dry-run: exit 0, in summary; apply lỗi: exit ≠ 0.
  - Đăng ký service + scheduler đúng module DI (service cần `MONGO_CLIENT`/`ConfigService`).
- Non-functional:
  - Cron expression rõ ràng (vd `0 3 * * 1` — 03:00 thứ Hai, giờ server); ghi comment lý do.
  - Không auto-publish; source name phân biệt được (`youpass-scheduled` vs `cli-import`).

## Architecture

**Scheduler** — `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts` (khớp `expire-orders.scheduler.ts`):

```ts
@Injectable()
export class CrawlWritingQuestionsScheduler {
  private readonly logger = new Logger(CrawlWritingQuestionsScheduler.name);
  constructor(private readonly crawlService: CrawlWritingQuestionsService) {}

  @Cron('0 3 * * 1') // 03:00 thứ Hai hàng tuần (giờ server VPS)
  async weeklyCrawl(): Promise<void> {
    try {
      const s = await this.crawlService.runCrawl({ apply: true, source: 'youpass-scheduled' });
      this.logger.log(`crawl done: inserted=${s.inserted} updated=${s.updated} orphans=${s.orphanCandidates.length}`);
    } catch (err) {
      this.logger.error('weeklyCrawl failed', (err as Error).message); // đã ghi crawl_runs.failed trong service
    }
  }
}
```

**DI wiring:**
- `CrawlWritingQuestionsService` cần được provide ở nơi cả `CommandsModule` và `SchedulerModule` dùng được. Lựa chọn: tạo `WritingQuestionCrawlerModule` export service, rồi `SchedulerModule` + `CommandsModule` import. Giữ `SchedulerModule.providers` thêm `CrawlWritingQuestionsScheduler`.
- Kiểm tra `database.module` có export `MONGO_CLIENT` global chưa (các scheduler khác inject `MONGO_DB` OK) — nếu chưa global, import DatabaseModule vào module mới.

**CLI** — `apps/api/src/commands/crawl-writing-questions.command.ts` (khớp `import-writing-questions.command.ts`): inject `CrawlWritingQuestionsService`, parse `--apply/--source/--output`, in summary giống importer command; đăng ký trong `commands.module.ts`.

## Related Code Files

- Create: `apps/api/src/writing-question-crawler/writing-question-crawler.module.ts` (provide+export `CrawlWritingQuestionsService`)
- Create: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts`
- Create: `apps/api/src/commands/crawl-writing-questions.command.ts`
- Modify: `apps/api/src/scheduler/scheduler.module.ts` (import crawler module + add scheduler provider)
- Modify: `apps/api/src/commands/commands.module.ts` (register command + import crawler module)
- Modify: `docs/deployment-guide.md` (mục crawl định kỳ: cron chạy trong API, backup `writing_questions` trước apply lần đầu, cách chạy tay `pnpm --filter @writebuddy/api ...`)
- Modify: `README.md` (bỏ dòng "No live YouPass crawler ... auto-publish flow" ở Current Prototype Limits; mô tả pipeline crawl→draft định kỳ; giữ note "không auto-publish")
- Reference: `app.module.ts` (`ScheduleModule.forRoot()` đã có), `subscription-lifecycle.scheduler.ts`

## Implementation Steps

1. Tạo `WritingQuestionCrawlerModule` export `CrawlWritingQuestionsService`.
2. Tạo `CrawlWritingQuestionsScheduler` `@Cron('0 3 * * 1')`; thêm vào `SchedulerModule` (import crawler module).
3. Tạo command `crawl-writing-questions` (`--apply/--source/--output`); đăng ký `commands.module.ts`.
4. Verify DI: `pnpm --filter @writebuddy/api build` + boot dry-run command.
5. Chạy tay dry-run trên DB dev (đã restore dump) → kiểm summary; rồi `--apply` → xác nhận draft.
6. Cập nhật `deployment-guide.md` + `README.md`.

## Success Criteria

- [ ] Command `crawl-writing-questions` (dry-run) in summary hợp lệ, exit 0; `--apply` insert draft.
- [ ] API boot không lỗi DI; `@Cron` đăng ký (log khởi động scheduler).
- [ ] Chạy tay 2 lần: lần 2 inserted=0, updated=n.
- [ ] `docs/deployment-guide.md` có mục crawl định kỳ + backup step; `README.md` cập nhật limits.
- [ ] `pnpm run typecheck` + `pnpm --filter @writebuddy/api test:writing-questions-importer` + build xanh.

## Risk Assessment

- **Rủi ro:** DI sai (service không inject được `MONGO_CLIENT` ở SchedulerModule). **Signal:** boot API throw Nest DI error. **Phản ứng:** đóng gói service trong module export rõ ràng; import vào cả Scheduler + Commands module.
- **Rủi ro:** cron chạy đúng lúc deploy/restart → run dở. **Signal:** `crawl_runs` có run failed lúc restart. **Phản ứng:** import additive + idempotent nên lần sau bù; không cần xử lý đặc biệt.
- **Rủi ro:** giờ server VPS lệch kỳ vọng (UTC vs local). **Signal:** cron chạy sai giờ. **Phản ứng:** xác nhận TZ container trong deployment-guide; chọn giờ thấp điểm, không nhạy cảm phút.
