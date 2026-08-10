# Kongming Plan Review — YouPass Crawl Watermark + R2

Ngày: 2026-08-10 | Reviewer: kongming (fable) | Verdict: **GO (có điều kiện — sửa 2 điểm plan trước khi cook)**

## Verdict & Rationale

**GO.** Kiến trúc đúng: hash-source-first giữ contentHash ổn định (verified against
`create-writing-question-content-hash.ts:7-14` — hash input là `{imageUrl, prompt, sourceUrl, task, title, type}`,
swap slot sang `sourceImageUrl ?? imageUrl` là chính xác). Upsert `$set` tự-heal imageUrl
(`writing-question-repository.ts:64-85`). Mutex in-process verified (`crawl-writing-questions.service.ts:60,87-96`).
`crawl_runs` collection + `buildSummary` tồn tại đúng như plan mô tả.

Nhưng có **2 lỗi spec cụ thể trong plan phải sửa trước khi cook** (risk #1, #2) và 1 vấn đề thứ tự deploy (risk #3).

## Verified claims (bằng chứng)

| Claim trong plan | Kết quả | Bằng chứng |
|---|---|---|
| Hash input hiện tại `{imageUrl, prompt, sourceUrl, task, title, type}` | ✅ đúng | `create-writing-question-content-hash.ts:7-14` |
| Zod schema strip field lạ | ✅ đúng — `z.object` default strip mode; phải add `sourceImageUrl` explicit | `writing-question-import-schema.ts:23-36` |
| Cron `0 3 * * 1` + in-process mutex | ✅ đúng | `crawl-writing-questions.service.ts:60`; scheduler `apply: true` |
| `crawl_runs` tồn tại, summary fields khớp | ✅ đúng | `crawl-writing-questions.service.ts:30`, `crawl-run-summary.ts:18-32` |
| Batch script dùng `_id` key + `execSync` + fuzz 3% | ✅ đúng | `remove-youpass-watermarks-batch.ts:28-33,61` |
| `imageUrl` = `https://cms.youpass.vn/assets/{thumbnail}` | ✅ đúng, và **live API xác nhận thumbnail là bare lowercase UUID** (`8be0211a-4cea-...`) — regex 36-char khớp thực tế | `crawl-youpass.ts:149` + curl live endpoint |
| `@aws-sdk/client-s3` "chưa là dep của api" | ❌ SAI (vô hại) — đã có sẵn `apps/api/package.json:31` (`^3.1063.0`). Bỏ bước add dep. | package.json |
| Grading allow R2 host | ✅ đúng — `grading-question-source-identity.ts:35-36` đọc `R2_PUBLIC_URL` + allowlist `cms.youpass.vn` | code |
| Dockerfile Alpine 3.22, prod stage `apk add nodejs` | ✅ đúng; apk `imagemagick` trên 3.22 là IM7 → binary `magick` (phase 4 đã có bước verify, giữ nguyên) | `apps/api/Dockerfile:38-39` |
| `.env.example` đã có R2 vars comment | ✅ một phần — thiếu `R2_BUCKET_NAME` (batch script dùng); phase 4 đã liệt kê đủ | `.env.example:41-44` |

## Top 5 risks

### 1. HIGH — Phase 1 spec sai API: async `execFile` KHÔNG có option `input`
`execFile('magick', ['-',...,'-'], {input: buffer})` chỉ đúng với `execFileSync`. Với async execFile,
`input` bị ignore → magick treo chờ stdin đến khi timeout 10s → **100% ảnh fail ngay run đầu** →
systemic guard abort toàn bộ crawl. Ngoài ra stdout mặc định là utf8 string → corrupt binary PNG;
phải `encoding: 'buffer'` + `maxBuffer`.
**Mitigation (sửa phase 1 trước cook):** hoặc (a) `spawn`/`execFile` rồi tự pipe `child.stdin.end(buffer)` và gom stdout chunks thành Buffer, hoặc (b) giữ pattern temp-file như batch script hiện tại nhưng đổi `execSync` → promisified `execFile('magick', [inPath, '-fuzz','3%','-fill','#FFFBFB','-opaque','#F5F1F1', outPath])`. Option (b) đơn giản hơn, đã proven, KISS — khuyến nghị (b).

### 2. HIGH — Phase 3 "fail-fast trong module provider khi thiếu R2 env" = API không boot được ở dev/CI
R2 vars đang comment-out trong `.env.example` → mọi dev env và CI sẽ thiếu → nếu provider factory throw lúc Nest bootstrap thì **toàn bộ API chết**, không chỉ crawl. Đây là boot-breaker, không phải fail-fast.
**Mitigation (sửa phase 3 trước cook):** validate lazy — provider trả về pipeline "unconfigured" (hoặc null), `runCrawl` check lúc bắt đầu image step: thiếu config → throw error rõ ràng trong run (ghi `crawl_runs` failed) HOẶC skip enrichment + warning. Khuyến nghị: throw trong run (fail-loud cho prod, không giết boot dev).

### 3. HIGH — First-run scale + thứ tự deploy: live API cho thấy total=380 câu task1
Batch script cũ (nếu đã chạy) upload theo key `{ObjectId}` → crawler HEAD theo `{assetId}` → **miss toàn bộ** → run đầu tiên sau deploy phải download + process hàng trăm ảnh từ cms.youpass.vn (concurrency 3, ~8s/ảnh → 20-50 phút giữ mutex, risk Cloudflare throttle — nguồn này từng block endpoint cũ).
**Mitigation:** đổi thứ tự phase 6: chạy batch backfill (phase 5, key mới) NGAY SAU deploy image + TRƯỚC khi trigger manual crawl / trước cron Monday 3am. Khi đó crawl đầu tiên gần như toàn HEAD hit. Soft budget 5 phút trong phase 3 nên ghi rõ là "steady-state, không áp cho first run".

### 4. MEDIUM — Fallback ghi đè ngược doc đã migrate (undefined→null)
`$set: setFields` gồm cả `imageUrl` + (mới) `sourceImageUrl` (`writing-question-repository.ts:67-83`). Mongo driver không set `ignoreUndefined` (`create-mongodb-client.ts`) → undefined serialize thành `null`. Kịch bản: doc đã có R2 URL, tuần sau HEAD R2 lỗi transient (outage) → pipeline trả null → record fallback YouPass URL → upsert revert `imageUrl` về YouPass + wipe `sourceImageUrl` thành null. Tự-heal tuần sau, nhưng là regression window 1 tuần (user thấy lại watermark).
**Mitigation:** chấp nhận + document, HOẶC rẻ hơn: trong `enrichWithR2Images`, khi pipeline fail thì đừng đụng record (đã đúng) — nhưng thêm 1 dòng trong builder/upsert: omit `sourceImageUrl` khỏi `$set` khi undefined (giữ giá trị cũ trên doc). Không đổi behavior các field khác (imageUrl null hiện đã là behavior cũ).

### 5. MEDIUM — Guard 30% bị pha loãng bởi HEAD hits
Phase 3 đếm `imagesAttempted` bao gồm `skippedExisting`. Ở steady-state (~95% cached), 100% ảnh MỚI fail cũng chỉ ~5% ratio → guard không bao giờ trip, mất tác dụng bắt Cloudflare block.
**Mitigation:** tính ratio trên `attempted - skippedExisting` (chỉ ảnh thực sự process), giữ điều kiện `>= 5` mẫu. Sửa công thức trong phase 3 + test phase 6.

## Findings nhỏ (không chặn)

- **Naming inconsistency:** plan.md acceptance nói "3 field mới: imageProcessed, imageFailures, imageSkippedExisting" (flat), phase 3 nói nested `imageStats{attempted, processed, failures, skippedExisting}`. Chọn 1 (khuyến nghị nested `imageStats`) và sửa acceptance.
- **Contracts bị bỏ sót:** `packages/contracts/src/admin-crawl-contracts.ts` có `crawlRunSummaryDtoSchema` (zod, strip mode) → `imageStats` sẽ bị strip khỏi response admin API. Mongo doc vẫn có (acceptance vẫn pass), nhưng nếu muốn admin UI thấy stats thì phải add optional field vào contract. Thêm 1 dòng vào phase 3 hoặc ghi rõ non-goal.
- **Dry-run có side-effect:** enrichment upload R2 cả khi `apply: false`. Scheduler dùng `apply: true` nên không ảnh hưởng hiện tại; ghi chú trong code là đủ (upload idempotent theo key).
- **`ImporterRecord` type** (`crawl-youpass.ts:82-91`) chưa có `sourceImageUrl` — phase 3 mutate record cần extend interface này (thêm vào phase 3 file list: `crawl-youpass.ts`).
- **Parse-fail đếm vào failures → abort run nếu systemic:** đây là fail-loud đúng ý (format thumbnail đổi = schema drift). Giữ nguyên, nhưng log rõ "parse failure" khác "download/magick failure" để debug.
- **Grading visual identity** (`question-visual-content-identity.ts`) hash bytes ảnh lúc chấm — đổi sang R2 (ảnh sạch) làm visual hash đổi. Đây là mục đích của feature; mọi cache key theo visual hash sẽ miss 1 lần. Benign, không cần action.
- **Security OK:** `execFile` array args (không shell) → no injection; regex assetId `[a-f0-9-]{36}` anchored host → no path traversal, SSRF bị giới hạn host cms.youpass.vn; R2 creds chỉ từ env, `.env.example` placeholder rỗng.

## Thứ tự implement khuyến nghị

Giữ 1 → 2 → 3 → 4 → 5 → 6 nhưng:
1. Sửa phase 1 (execFile spec, bỏ bước add aws-sdk dep) + phase 3 (lazy R2 config, guard formula, extend ImporterRecord, contracts) TRƯỚC khi cook.
2. Trong phase 6, chèn bước "chạy batch backfill (key mới) trên prod" trước manual crawl verify, và deploy ngoài cửa sổ Monday 3am (đã có trong risk phase 6 — nâng thành bước bắt buộc).

## Assumptions

- Alpine 3.22 `apk add imagemagick` = IM7 với binary `magick` (confidence: cao — IM7 là default trên Alpine nhiều năm; phase 4 đã có bước verify `magick -version` trong container, đó là chốt chặn).
- Batch script CHƯA từng chạy prod với `_id` key (open question trong plan). Nếu đã chạy: orphan objects chấp nhận được như plan nói; risk #3 vẫn đứng vì key khác nhau. Confidence: trung bình — không đổi verdict.
- YouPass thumbnail luôn là bare UUID không query/extension (confidence: cao — verified 1 page live; nếu drift, parse-fail sẽ trip guard fail-loud).
- Admin manual crawl gọi `runCrawl({apply: true})` như scheduler (confidence: trung bình-cao; nếu có dry-run mode, side-effect upload là chấp nhận được).

## Unresolved questions

1. Batch script đã chạy trên prod chưa? (quyết định có cần dọn orphan `writing-questions/{ObjectId}.png` — không chặn cook)
2. Admin UI có cần hiển thị `imageStats` không? (quyết định có update contracts hay không)
