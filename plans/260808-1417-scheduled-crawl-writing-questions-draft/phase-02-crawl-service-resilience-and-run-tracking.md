---
phase: 2
title: "Crawl service resilience and run tracking"
status: completed
priority: P1
effort: "1d"
dependencies: [1]
---

# Phase 2: Crawl service resilience and run tracking

## Overview

Xây `CrawlWritingQuestionsService` — orchestrator gọi `crawlYoupass('task1')` + `crawlYoupass('task2')` in-memory → merge → guard → `runWritingQuestionImportRecords(apply)` → ghi run-summary vào collection `crawl_runs`. Thêm resilience đúng liều (retry/backoff, fail-loud Cloudflare, guard schema-drift) và báo cáo cặp mồ côi (cùng `sourceUrl`, khác `contentHash`).

## Requirements

- Functional:
  - 1 hàm `runCrawl({apply, source})` crawl cả 2 task, upsert draft, trả summary hợp nhất (read/valid/invalid/inserted/updated + per-task).
  - Retry per-page: 3 lần, backoff 1s/2s/4s; hết retry → throw (abort run).
  - Detect chặn nguồn: HTTP 403 hoặc response không phải JSON → throw với message rõ ("YouPass có thể đã bật Cloudflare").
  - Guard schema-drift: nếu tổng records = 0 **hoặc** tỉ lệ invalid > 20% → abort (không upsert), ghi run là `failed`.
  - Ghi 1 document vào `crawl_runs`: `startedAt, finishedAt, status('success'|'failed'), perTask summary, error?, orphanCandidates[]`.
  - Báo cáo `orphanCandidates`: cặp `{sourceUrl, publishedHash, newHash}` — question đang `published` có bản mới khác hash cùng `sourceUrl`. Chỉ báo cáo, KHÔNG archive.
- Non-functional:
  - Idempotent: chạy lại không tạo trùng (dựa unique `contentHash`).
  - Import chỉ additive: partial crawl vô hại (thiếu trang → ít record, lần sau bù).
  - `CrawlWritingQuestionsService` là provider Nest inject `MONGO_CLIENT`/`MONGO_DB`; file ≤ 200 dòng (tách helper nếu cần).

## Architecture

**Service** — `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`:

```ts
@Injectable()
export class CrawlWritingQuestionsService {
  private readonly logger = new Logger(CrawlWritingQuestionsService.name);
  constructor(
    @Inject(MONGO_CLIENT) private readonly client: MongoClient,
    private readonly config: ConfigService,
  ) {}

  async runCrawl(opts: { apply: boolean; source: string }): Promise<CrawlRunSummary> {
    const startedAt = new Date();
    try {
      const task1 = await crawlYoupass(youpassTask1Config); // Phase 1
      const task2 = await crawlYoupass(youpassTask2Config);
      const records = [...task1, ...task2];
      this.guard(records);                                  // 0-records / invalid-rate
      const repo = createWritingQuestionRepository(this.client, importConfig);
      const result = await runWritingQuestionImportRecords({
        apply: opts.apply, rawRecords: records, repository: repo, sourceName: opts.source,
      });
      const orphans = await findOrphanCandidates(this.client, records); // published, khác hash cùng sourceUrl
      const summary = buildSummary(startedAt, result, orphans, 'success');
      await this.writeRun(summary);
      return summary;
    } catch (err) {
      const summary = buildSummary(startedAt, undefined, [], 'failed', (err as Error).message);
      await this.writeRun(summary);
      throw err; // caller (CLI exit≠0 / cron log) xử lý
    }
  }
}
```

- **Retry/backoff** đặt trong `crawlYoupass.fetchPage` (Phase 1 module) hoặc bọc tại service — đặt ở crawler module để CLI cũ cũng hưởng lợi. Fail-loud 403/non-JSON ở đây.
- **`findOrphanCandidates`**: với mỗi record có `sourceUrl`, query `writing_questions` các doc `status:'published'` cùng `sourceUrl` nhưng `contentHash != record.contentHash`. Cần index non-unique `sourceUrl` (thêm ở `ensure-writing-question-indexes.ts`).
- **`crawl_runs`**: collection mới, chỉ ghi (append). Không cần schema module riêng — dùng native driver như các scheduler khác.

**Backup trước ghi DB:** đây là bulk upsert vào `writing_questions` (prod-shaped). Tuân thủ rule DB: trước lần chạy `--apply` đầu trên môi trường có dữ liệu thật, snapshot collection (`mongodump --collection writing_questions`). Ghi rõ trong docs Phase 3.

## Related Code Files

- Create: `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`
- Create: `apps/api/src/writing-question-crawler/crawl-writing-questions.service.test.ts` (mock crawlYoupass + repository: guard, orphan report, failed-run ghi crawl_runs)
- Create: `apps/api/src/writing-question-crawler/find-orphan-candidates.ts` (+ test) — nếu tách để giữ service < 200 dòng
- Create: `apps/api/src/writing-question-crawler/crawl-run-summary.ts` (type `CrawlRunSummary` + `buildSummary`)
- Modify: `apps/api/src/writing-question-crawler/crawl-youpass.ts` (thêm retry/backoff + fail-loud 403/non-JSON trong `fetchPage`)
- Modify: `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts` (thêm index non-unique `sourceUrl`)
- Reference: `writing-question-repository.ts`, `run-writing-question-import.ts` (core từ Phase 1), `database/database.constants.ts`

## Implementation Steps

1. Thêm retry/backoff + detect 403/non-JSON vào `fetchPage` trong `crawl-youpass.ts`.
2. Tạo `CrawlRunSummary` type + `buildSummary` (hợp nhất per-task + orphan + status/error).
3. Viết `findOrphanCandidates` (query published cùng sourceUrl khác hash); thêm index `sourceUrl`.
4. Viết `CrawlWritingQuestionsService.runCrawl` (crawl → guard → import apply → orphan → writeRun); guard 0-records/invalid>20%.
5. Ghi `crawl_runs` document cả nhánh success lẫn failed.
6. Unit test service với `crawlYoupass` + repository mock; test guard + orphan + failed path.

## Success Criteria

- [ ] `runCrawl({apply:true})` insert draft mới, giữ status published cũ, trả summary đúng số liệu.
- [ ] Mock nguồn trả 403 → throw message Cloudflare; `crawl_runs` có doc `status:'failed'` kèm error.
- [ ] Mock 0 records / invalid>20% → abort, không upsert, run `failed`.
- [ ] Fixture: 1 published question + bản mới khác hash cùng sourceUrl → `orphanCandidates` liệt kê cặp đó; bản published KHÔNG bị đụng status.
- [ ] Index `sourceUrl` được tạo idempotent.
- [ ] Test mới xanh; typecheck xanh; không file > 200 dòng.

## Risk Assessment

- **Rủi ro:** YouPass bật Cloudflare → toàn bộ crawl fail. **Signal:** 403/non-JSON. **Phản ứng:** fail-loud + ghi `crawl_runs.failed`; KHÔNG bypass (chi phí bảo trì vô hạn cho nguồn phụ); chờ admin xử lý nguồn.
- **Rủi ro:** schema-drift YouPass → mapping gãy im lặng (junk drafts). **Signal:** invalid-rate cao / 0 records (normalizer đã reject prompt rỗng). **Phản ứng:** guard abort >20% invalid; admin review log.
- **Rủi ro:** draft mồ côi tích tụ khi nguồn sửa title/prompt. **Signal:** `orphanCandidates` tăng dần. **Phản ứng:** báo cáo cho admin archive tay (quyết định product, không auto).
- **Rủi ro (giả định có thể sai):** admin sửa `tags` tay trên published → bị `$set` đè. **Signal:** admin phản hồi mất tag chỉnh tay. **Phản ứng đã định:** chuyển `tags` sang `$setOnInsert` (fix 1 dòng `writing-question-repository.ts`). Mặc định: chấp nhận `$set`.
