---
phase: 1
title: "Service concurrency guard and contracts"
status: completed
priority: P1
effort: "0.5d"
dependencies: []
---

# Phase 1: Service concurrency guard and contracts

## Overview

Thêm **in-process mutex** vào `CrawlWritingQuestionsService.runCrawl` để cron + manual + CLI-in-process không chạy đè nhau, và thêm `triggeredBy?` xuyên suốt run summary. Định nghĩa contracts chia sẻ cho endpoint trigger + status ở Phase 2. Đây là lớp logic/dữ liệu API, chưa lộ HTTP.

## Requirements

- Functional:
  - `runCrawl` reject ngay đầu hàm nếu đang có một run khác chạy, bằng một lỗi phân biệt được (vd class `ConcurrentCrawlError`). Reject **KHÔNG** ghi `crawl_runs` record `failed` và KHÔNG chạm mutex-release của run đang chạy.
  - `finally` luôn nhả mutex kể cả khi crawl throw.
  - `RunCrawlOptions` thêm `triggeredBy?: string`; `CrawlRunSummary` thêm `triggeredBy?: string`.
  - **H2 — đổi `buildSummary` sang options-object** thay vì thêm positional arg thứ 8. Hiện `buildSummary` có 7 positional args kết thúc `error?, perTask?` (`crawl-run-summary.ts:35-42`); success call truyền 7 args, failed call truyền 6 (`service.ts:85-93` vs `:101-108`). Thêm `triggeredBy` positional dễ rơi nhầm slot / mất field trên nhánh failed. Refactor: `buildSummary(args: { startedAt, result?, orphanCandidates, status, source, error?, perTask?, triggeredBy? })`, cập nhật cả 2 call site. `triggeredBy` PHẢI xuất hiện trên cả success lẫn failed summary.
  - Contracts mới trong `packages/contracts` cho: (a) trigger response `{ started: boolean }` / `{ running: true }`; (b) status response `{ running: boolean, lastRun: CrawlRunSummaryDTO | null }` với dates dạ ISO string, chỉ các field an toàn (source, status, read/valid/invalid/inserted/updated, startedAt, finishedAt, orphanCandidatesCount, triggeredBy?, error?). KHÔNG lộ `contentHash`/`rawPayload`/orphan hashes chi tiết (theo nguyên tắc admin response ở `admin-writing-questions-contracts.ts:26-28`).
- Non-functional:
  - Mutex là state instance của service (Nest singleton provider) — an toàn với single-instance.
  - Không đổi công thức `contentHash`; không đổi hành vi upsert.

## Architecture

**Mutex trong service** — `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`:

```ts
export class ConcurrentCrawlError extends Error {
  constructor() { super('A crawl run is already in progress'); this.name = 'ConcurrentCrawlError'; }
}

@Injectable()
export class CrawlWritingQuestionsService {
  private running = false;

  async runCrawl(options: RunCrawlOptions): Promise<CrawlRunSummary> {
    if (this.running) throw new ConcurrentCrawlError(); // reject TRƯỚC try-ghi-failed
    this.running = true;
    try {
      // TẤT CẢ thân hàm hiện có PHẢI nằm trong try này, kể cả
      // `const startedAt = new Date()` và `const importConfig = this.buildImportConfig()`
      // (hiện đang ở service.ts:51-52 NGOÀI try). buildImportConfig gọi
      // configService.getOrThrow(...) nên CÓ THỂ throw — nếu để ngoài try sau khi
      // đã set running=true thì finally không chạy → running kẹt true → mọi crawl
      // sau 409 vĩnh viễn. Quy tắc: `this.running = true` phải LIỀN KỀ `try {`.
      // ... crawl → import → orphan → buildSummary({ ..., triggeredBy: options.triggeredBy }) ...
    } finally {
      this.running = false; // luôn nhả, kể cả throw
    }
  }
}
```

Lưu ý mutex-release (H1, đã verify `service.ts:51-52` nằm ngoài try):
- `this.running = true` phải đứng ngay trước `try {`; `startedAt` + `buildImportConfig()` chuyển VÀO trong try. Test bắt buộc: cho `buildImportConfig`/config throw → `runCrawl` kế tiếp vẫn chạy được (mutex đã nhả).
- Upstream treo (fetch không settle): Node 22/undici có `headersTimeout`/`bodyTimeout` mặc định ~300s nên fetch tự abort và `finally` vẫn nhả — KHÔNG deadlock vĩnh viễn. Watchdog rút ngắn thời gian này là việc tương lai, không làm trong scope này.
- Nhánh `catch` ghi `failed` summary nằm TRONG try — `ConcurrentCrawlError` ném TRƯỚC try nên reject không sinh record failed.
- Comment 1 dòng: mutex chỉ chặn caller in-process; CLI ở process khác không bị chặn (chấp nhận — `contentHash` backstop).

**Contracts** — `packages/contracts/src/admin-crawl-contracts.ts` (file mới, export qua `packages/contracts/src/index.ts`):

```ts
export const adminCrawlTriggerResponseSchema = z.object({
  started: z.boolean(),   // true khi kick off; false khi đã đang chạy
  running: z.boolean(),   // true nếu có run đang chạy tại thời điểm gọi
})
export const crawlRunSummaryDtoSchema = z.object({
  source: z.string(),
  status: z.enum(['success', 'failed']),
  read: z.number(), valid: z.number(), invalid: z.number(),
  inserted: z.number(), updated: z.number(),
  orphanCandidatesCount: z.number(),
  triggeredBy: z.string().optional(),
  startedAt: z.string(), finishedAt: z.string(), // ISO
  error: z.string().optional(),
})
export const adminCrawlStatusResponseSchema = z.object({
  running: z.boolean(),
  lastRun: crawlRunSummaryDtoSchema.nullable(),
})
```

Contract notes (từ red-team):
- **M1 — 409 body bị bọc**: global exception filter trả `{ ok: false, ...exceptionResponse }` (`global-exception-filter.ts:32-39`), nên body thực của `ConflictException({started:false,running:true})` là `{ ok:false, started:false, running:true }`. Đường 202 (return thường) KHÔNG bị bọc. Client Phase 3 hardcode kết quả 409 nên không đọc body — vẫn đúng; ghi nhận wrapper để không hiểu nhầm contract.
- **M2/M3 — `error` + orphan hashes**: `crawlRunSummaryDtoSchema.error` KHÔNG được là raw `(error as Error).message` (có thể lộ host/URI). `toCrawlRunDto` (Phase 2) phải cắt ngắn + strip URI, chỉ để lý do ngắn. DTO chỉ có `orphanCandidatesCount` — KHÔNG lộ `orphanCandidates[]` (chứa `sourceUrl/publishedHash/newHash`, `crawl-run-summary.ts:7-11`).

## Related Code Files

- Modify: `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts` (mutex + `ConcurrentCrawlError` export + expose `isRunning` getter cho status endpoint + truyền `triggeredBy`)
- Modify: `apps/api/src/writing-question-crawler/crawl-run-summary.ts` (`triggeredBy?` trong `CrawlRunSummary`; refactor `buildSummary` → options-object)
- Modify: `apps/api/src/writing-question-crawler/crawl-writing-questions.service.test.ts` (test mutex; test triggeredBy ghi vào summary)
- Create: `packages/contracts/src/admin-crawl-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (export contracts mới)
- Reference: `packages/contracts/src/admin-writing-questions-contracts.ts` (mẫu zod + nguyên tắc không lộ field nội bộ)

## Implementation Steps

1. Thêm `ConcurrentCrawlError` + `private running` + guard reject + `try/finally` nhả mutex trong service. `this.running = true` LIỀN KỀ `try {`; chuyển `startedAt` + `buildImportConfig()` VÀO trong try (H1). Thêm getter `get isRunning(): boolean`.
2. Refactor `buildSummary` sang options-object + thêm `triggeredBy?`; thêm `triggeredBy?` vào `RunCrawlOptions`, `CrawlRunSummary`; truyền `triggeredBy` vào CẢ success lẫn failed summary (cập nhật 2 call site).
3. Tạo `admin-crawl-contracts.ts` + export ở `index.ts` (dùng suffix `.js`: `export * from './admin-crawl-contracts.js'`).
4. Viết unit test: (a) hai `runCrawl` đồng thời → 1 resolve, 1 reject `ConcurrentCrawlError`, chỉ 1 lần gọi import; (b) reject không ghi `crawl_runs`; (c) `triggeredBy` xuất hiện trong summary trên CẢ nhánh success VÀ nhánh failed; (d) `buildImportConfig`/config throw → `runCrawl` kế tiếp vẫn chạy (mutex đã nhả). Mock crawl/import theo pattern test hiện có.
5. `pnpm --filter @writebuddy/contracts build` (nếu cần) + `pnpm run typecheck` + `pnpm --filter @writebuddy/api test:writing-questions-importer` + test file service.

## Success Criteria

- [ ] Hai `runCrawl` đồng thời → đúng 1 chạy, 1 reject `ConcurrentCrawlError`; import core chỉ gọi 1 lần.
- [ ] Reject KHÔNG tạo `crawl_runs` record; run bình thường vẫn ghi đủ.
- [ ] `crawl_runs` record có `triggeredBy` khi được truyền — trên CẢ nhánh success VÀ failed.
- [ ] Config/`buildImportConfig` throw sau khi set running → `runCrawl` kế tiếp vẫn chạy (mutex đã nhả).
- [ ] Contracts mới typecheck + export được từ `@writebuddy/contracts`.
- [ ] Test service + importer suite xanh; typecheck xanh.

## Risk Assessment

- **Rủi ro:** đặt guard reject SAI vị trí (sau khi vào try) → reject bị ghi thành `failed` run. **Signal:** test (b) đỏ / `crawl_runs` có record failed với error "already in progress". **Phản ứng:** đảm bảo `if (this.running) throw` là dòng đầu tiên, trước `try`.
- **Rủi ro:** quên `finally` → sau 1 lần throw, `running` kẹt `true`, mọi run sau bị 409 vĩnh viễn. **Signal:** sau 1 crawl lỗi, mọi trigger đều 409 tới khi restart. **Phản ứng:** `try/finally` bắt buộc; test crawl-throw rồi gọi lại phải chạy được.
- **Rủi ro:** assumption "single-instance" đổi (scale replica) → mutex in-process không còn đủ. **Signal:** deployment-guide đổi, hoặc >1 API instance. **Phản ứng:** replan sang Mongo lock + sửa cron cùng lúc (ghi ở plan Unresolved).
