# Quyết định Kiến trúc: Rewrite Toàn bộ `apps/api` (NestJS 11) sang Hono v4 trên Native Cloudflare Workers

- **Ngày lập báo cáo:** 2026-12-19
- **Tác giả:** Brainstormer (WriteBuddy) — CTO Advisor
- **Người duyệt:** Anh Trần Hữu Vinh (Owner) · **Bàn giao kế tiếp:** `Planner (WriteBuddy)`
- **Cơ sở kiểm chứng:**
  - [hono-portability-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-portability-audit.md)
  - [hono-workers-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-workers-platform-research.md)
  - Kiểm chứng mã nguồn trực tiếp: `admin.module.ts`, `remove-watermark-via-gpt-image-2.ts`, `sepay-public-webhook.controller.ts`, `payment.controller.ts`, `payment.service.ts`, `payment-event.service.ts`, `checkout.tsx`, `file-extraction.service.ts`, `grading.controller.ts`, `quota.service.ts`, `ensure-indexes.service.ts`, `subscription-lifecycle.scheduler.ts`, `expire-orders.scheduler.ts`, `deploy/maintenance/src/worker.js`.

---

## 0. Hợp đồng Brainstorm & Phản biện Giả định (CTO Challenge)

### Hợp đồng Phạm vi
- **Outcome (Kết quả đích):** Toàn bộ online API của `apps/api` (21 controllers, ~19.646 LOC runtime) được rewrite sang **Hono v4 trên 100% Native Cloudflare Workers (0 Cloudflare Container)**, tắt hoàn toàn VPS NestJS sau 5 Wave Strangler Fig không mất dữ liệu và có khả năng rollback từng wave trong vài giây.
- **Constraints (Ràng buộc cứng):**
  - Trần **128 MB RAM / isolate** của Cloudflare Workers Paid ($5/tháng).
  - Không làm gãy hợp đồng `@writebuddy/contracts` (`zod ^4.4.3`), CORS (`credentials: true`), header `X-RateLimit-*`, `X-WriteBuddy-Maintenance: 1`, `Retry-After`, và raw body webhooks (Svix Clerk, SePay).
  - Không làm thất thoát tiền thanh toán (SePay), không trừ đôi quota chấm bài, không bỏ sót nhắc lịch 09:00 giờ Việt Nam.
- **Non-goals (Không làm trong đợt này):**
  - Không port CLI/crawler/evals (`commands/`, `writing-question-crawler/`, `writing-question-importer/`, `scripts/`, `grading-evals/`, 2.630+ LOC) lên Workers — giữ nguyên trên Node CLI / GitHub Actions.
  - Không gộp chuyển đổi cơ sở dữ liệu (MongoDB → SQLite/D1) chung với đợt rewrite HTTP framework trừ khi Anh Vinh đổi mặc định DB-1 sang DB-2 hoặc Phase-0 POC fail.
- **Acceptance Criteria (Tiêu chí nghiệm thu):**
  1. Phase-0 POC Gate PASS (đo thật bundle size, cold-start, DO → Atlas SG RTT, EJSON RPC round-trip).
  2. 100% 5 Wave đi qua `writebuddy-maintenance` → `env.HONO_API` ổn định 7 ngày liên tiếp, 0 lỗi OOM 128 MB, 0 mất sự kiện thanh toán, 0 lệch kết quả chấm bài so với lõi `packages/domain`.
  3. Xóa triệt để lỗ hổng P0 `POST /sepay-payment` không xác thực và tắt hoàn toàn VPS NestJS.

### Phản biện Trực diện 4 Giả định Ban đầu
1. **Giả định bị bác bỏ #1 — *"Đã rewrite sang Cloudflare Workers thì bỏ luôn MongoDB sang D1 cho $0 DB"*:**
   - **Phản biện:** Gộp rewrite framework (NestJS → Hono) với rewrite database (23 collections BSON lồng sâu → SQLite + Drizzle + ETL) biến dự án từ Strangler Fig rủi ro thấp thành **Big-Bang cutover** rủi ro rất cao. Nếu lỗi phát sinh sau 2 giờ có dữ liệu mới trên D1, rollback về MongoDB gần như bất khả thi. Trong khi chi phí Atlas ở quy mô MVP chỉ $0–$10/tháng — không đáng đánh đổi bằng 2–3 tuần ETL và rủi ro downtime.
2. **Giả định bị bác bỏ #2 — *"Vẫn phải giữ 1 Cloudflare Container vì `remove-watermark` cần ImageMagick (`magick`)"*:**
   - **Phản biện (đã xác minh trực tiếp trong mã nguồn):** [admin.module.ts#L38-L40](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/admin.module.ts#L38-L40) và [remove-watermark-via-gpt-image-2.ts#L1-L149](file:///data/projects/Ieltswritingaigrader/apps/api/src/admin/remove-watermark-via-gpt-image-2.ts#L1-L149) chứng minh `POST /admin/questions/:id/remove-watermark` gọi **OpenAI GPT Image 2 HTTP API** (`gpt-image-2`, `180s`, `maxRetries = 0`), **hoàn toàn không gọi `magick`**. Nó chỉ dùng chung pipeline R2 với crawler. Tách YouPass CLI crawler sang GitHub Actions/local + thay `@aws-sdk/client-s3` bằng R2 binding → **100% Native Workers, 0 Container**.
3. **Giả định bị chất vấn #3 — *"Đổi luôn sang Direct-to-R2 Presigned PUT và WebSocket Hibernation ngay lập tức"*:**
   - **Phản biện (KISS):** Cả 2 đều tăng mạnh diện thay đổi ở `apps/web` và thêm điểm gãy bảo mật/auth (browser `new WebSocket()` không gửi được `Authorization: Bearer` header như `fetch` trong `checkout.tsx`; Presigned PUT phá contract multipart của `/grading/from-file` & `/admin/questions/upload-image` và cần xử lý file mồ côi). Ở quy mô MVP–Growth (20k–200k req/tháng), stream R2 passthrough + `fflate` và `PaymentSessionDO` SSE + `setAlarm(16m)` đều tốn **$0 phí phát sinh** trong định mức Workers Paid $5.
4. **Giả định bị chất vấn #4 — *"Mặc nhiên tin `mongodb@7.0.0` chạy mượt trong DO mà không cần đo thực tế"*:**
   - **Phản biện:** Dù `compatibility_date >= 2026-08-04` bật `nodejs_compat_v2` hỗ trợ TCP/TLS/SRV, chưa có số đo thực tế trên `workerd` cho bundle size, độ trễ cold-start parse BSON, độ ổn định socket sau idle và EJSON RPC throughput của repo này. **Bắt buộc cổng Phase-0 POC Gate (1–2 ngày) trước khi viết Wave 1.**

---

## Tóm tắt 7 Quyết định Kiến trúc (Executive Decision Matrix)

| # | Hạng mục | Quyết định Mặc định (Đơn giản & An toàn nhất) | Phương án Thay thế Chính | Đòi hỏi sửa `apps/web`? |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **Monorepo & `packages/domain`** | Tạo `packages/domain` (76 file pure TS, ~4.428+ LOC) + `apps/api-worker` song song `apps/api`; CLI/crawler giữ Node/GH Actions; gỡ NestJS sau Wave 5 | Copy-paste sang `apps/api-worker` hoặc in-place rewrite | Không |
| **2** | **Chiến lược Database** | **DB-1:** MongoDB Atlas SG (`mongodb@^7.0.0`) + Durable Object Pool + 5-Wave Strangler Fig | **DB-2:** Cloudflare D1 + Drizzle + Big-Bang Cutover | Không |
| **3** | **MongoDB-in-DO & POC Gate** | **4 DO Shards** (`locationHint: 'apac'`, `maxPoolSize: 12`), chuẩn hóa ID hex 24 ký tự + `EJSON` qua Workers RPC, **bắt buộc Phase-0 POC Gate** | 1 DO global hoặc Per-user DO (loại) | Không |
| **4** | **Upload 10 MB & Extract (<128 MB RAM)** | **Option 4A:** Giữ multipart contract → `fflate` (`word/document.xml`, <5 MB RAM, chặn ZIP-bomb) cho DOCX; stream `FixedLengthStream` → R2 temp + OpenAI Files API/URL cho PDF/ảnh (0 Base64 RAM) | **Option 4B:** Direct-to-R2 Presigned PUT (`aws4fetch`) | Không *(Option 4A)* |
| **5** | **Long AI Grading & `remove-watermark`** | **Option 5A:** **Cloudflare Workflows (`202 Accepted` + polling)** + `Idempotency-Key` chống trừ đôi quota; áp dụng cho 4 route grading (Wave 4) & `remove-watermark` (Wave 5) | **Option 5B:** Sync HTTP giữ kết nối mở | **Có** (nhỏ, khoanh vùng `api-client.ts` + `packages/contracts`) |
| **6** | **Payment Realtime (`checkout.tsx`)** | **Option 6A:** `PaymentSessionDO` (`idFromName(orderId)`) **SSE + `setAlarm(16m)`** + vá 3 bug fallback/decode trong `checkout.tsx` ($0 tới ~3.300+ phiên/tháng) | **Option 6B:** DO WebSocket Hibernation ($0 vô hạn) | **Có** (chỉ vá 15 dòng bug ở `checkout.tsx`) |
| **7** | **Strangler Fig 5 Wave & Dual-State** | Mở rộng `writebuddy-maintenance` đọc KV `ROUTE_MIGRATION_MAP` → Service Binding `env.HONO_API`; xóa P0 `POST /sepay-payment`; cắt **atomic** Wave 3 (Payment + SePay + 4 Crons, `0 2 * * *` UTC = 09:00 VN) | Cắt Big-Bang 1 lần bằng maintenance mode | Wave 4 triển khai FE tương thích `200`/`202` trước khi bật KV |

---

## Quyết định 1: Cấu trúc Monorepo & Tách `packages/domain`

### Các phương án đánh giá
| Phương án | Kiến trúc | Giả định cốt lõi & Điểm gãy đầu tiên | Hệ quả bậc hai (Second-Order Effects) |
| :--- | :--- | :--- | :--- |
| **1A (Khuyến nghị — Đơn giản nhất)** | Thêm `packages/domain` (`@writebuddy/domain`) + `apps/api-worker` (`@writebuddy/api-worker`) trong `pnpm` + Turborepo hiện có (`workspaces: ["apps/*", "packages/*"]`). Cả `apps/api` (NestJS) và `apps/api-worker` (Hono) import chung `@writebuddy/domain` & `@writebuddy/contracts`. CLI/crawler/evals giữ trên Node CLI / GitHub Actions. Sau Wave 5, gỡ NestJS HTTP layer khỏi `apps/api` (chỉ giữ `apps/cli` nếu cần). | Giả định 76 file pure TS không dính ẩn API Node/NestJS. Điểm gãy: cấu hình ESM/CJS mismatch giữa NestJS (`apps/api`) và Workers (`apps/api-worker`) nếu không build ESM chuẩn như `packages/contracts`. | **Tích cực:** 0 lệch prompt IELTS/validator/taxonomy trong 4–6 tuần Strangler Fig; unit test domain chạy 1 lần ở `turbo test`. **Chi phí:** Thêm 1 bước build `^build` trong Turborepo (~1–2s). |
| **1B (Copy-paste)** | Tạo `apps/api-worker`, copy 4.428 LOC domain sang và chỉnh dần. | Giả định không có bugfix/tinh chỉnh prompt IELTS trong suốt thời gian rewrite. Điểm gãy: sửa prompt ở NestJS mà quên đồng bộ sang Hono (hoặc ngược lại) gây chấm điểm lệch band giữa 2 nhánh. | Sinh nợ kỹ thuật dual-maintenance, mất lòng tin vào grading consistency khi test A/B. |
| **1C (Rewrite tại chỗ `apps/api`)** | Xóa NestJS và thay bằng Hono ngay trong `apps/api`. | Giả định chấp nhận đóng băng hoàn toàn deploy VPS NestJS trong suốt 1–2 tháng rewrite. Điểm gãy: có hotfix production trên VPS trong lúc đang rewrite → xung đột branch nghiêm trọng, triệt tiêu Strangler Fig. | Bắt buộc duy trì 2 git branch dài hạn; rủi ro merge conflict cực lớn. |

### Thiết kế chi tiết cho Quyết định 1A
- **Phạm vi di chuyển vào `packages/domain`** (từ [hono-portability-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-portability-audit.md)):
  - `ielts-writing-framework/` (7/8 file, ~863 LOC) + chuyển `sample-source-identity.ts` (50 LOC) từ `node:crypto` sang Web Crypto (`crypto.subtle.digest('SHA-256', ...)`).
  - `grading/` (13/26 file pure, ~2.189 LOC): toàn bộ prompt builders, response validators, script sanitizers, error normalization, band scores, rewrite cache logic, report breakdown.
  - `writing-questions/` (14/26 file pure, ~1.376 LOC): writing guide / sample essay prompt builders, echo detector, visual inventory, language/script checks.
  - Pure helpers từ `notification/`, `payment/` (vd `extractOrderCode`, `calculateAmount`), `quota/`, `submissions/`, `telemetry/`, `vocabulary/`, `leaderboard/leaderboard-aggregation-builder.ts` (bỏ import type `mongodb` bằng plain TypeScript record).
  - **Quy tắc lint cứng của `packages/domain`:** Cấm tuyệt đối import `@nestjs/*`, `express`, `mongodb`, `node:*`, `Buffer`, `process.env`. Xuất ESM chuẩn (`"type": "module"`, `"moduleResolution": "NodeNext"`) khớp 100% với `packages/contracts`.
- **Gỡ 4 điểm coupling Admin ↔ Crawler** (`admin-writing-questions.controller.ts#L47-L50`, `admin-writing-questions.service.ts#L35-L47`, `admin-crawl-run-mapper.ts#L10`, `admin.module.ts#L5-L14,#L32-L51`):
  - Tách `admin-crawl-run-mapper` (chỉ là mapper đọc collection `crawl_runs`) sang pure helper.
  - `POST /admin/questions/crawl` trên Hono chỉ trigger GitHub Actions (`workflow_dispatch` qua GitHub REST API) hoặc trả `501`/hướng dẫn chạy CLI local (nếu Admin không cần trigger từ web).
  - `removeWatermark` dùng `env.R2_BUCKET` (native R2 binding) + `remove-watermark-via-gpt-image-2` (chuyển `Buffer` sang `Uint8Array` + Web API) → loại bỏ hoàn toàn `@aws-sdk/client-s3` và `magick` khỏi runtime API.

---

## Quyết định 2: Chiến lược Database (DB-1 vs DB-2 vs DB-3)

### Kiểm chứng thực tế trên `apps/api/src/`
- **23 collections** (gồm document lồng sâu `grading_results`, `writing_questions`, `ielts_writing_framework`).
- **0 lời gọi** `withTransaction` / `startSession` trong toàn bộ runtime API — tính nguyên tử dựa vào single-doc `findOneAndUpdate`, `$inc`, unique index (`sepayId`, `{ userId, date }`) và pipeline update (`quota.service.ts#L94-L103`).
- **6 lời gọi `.aggregate()`** ở 4 file (`leaderboard.service.ts` ×2 có `$facet`, `admin-users.service.ts` ×2, `ai-usage-stats.service.ts`, `submission-query-helpers.ts`).

### Bảng Định lượng So sánh 3 Phương án
| Chiều đánh giá | **DB-1 (MẶC ĐỊNH KHUYẾN NGHỊ):** MongoDB Atlas SG 7.0 + DO Pool | **DB-2:** Cloudflare D1 (SQLite) + Drizzle ORM | **DB-3 (Loại):** Neon/Supabase Postgres + Hyperdrive |
| :--- | :--- | :--- | :--- |
| **Chi phí hạ tầng (MVP 20k req/th)** | **$5 CF + $0–$10 Atlas** = **$5–$15/th** | **$5 CF + $0 DB** = **$5/th** | **$5 CF + $0–$25 PG** = **$5–$30/th** |
| **Chi phí hạ tầng (Growth 200k req/th)** | **$5.30–$6.80 CF + $15–$57 Atlas** = **$20–$64/th** | **$5.30 CF + $0 DB** = **$5.30/th** | **$5.30 CF + $25–$69 PG** = **$30–$75/th** |
| **Độ trễ truy vấn từ VN** | **~35–55 ms** (warm DO `apac` → Atlas SG); ~300–500 ms cold | **~5–20 ms** (Global Read Replicas + Sessions API) | ~40–70 ms (Hyperdrive → SG PG) |
| **Effort & Thời gian triển khai** | **Thấp (3–5 tuần tổng rewrite)** — 0 ngày thiết kế lại schema/ETL | **Rất cao (+2–3 tuần)** — viết lại 23 collections, 6 aggregate SQL, ETL & kiểm chứng | **Rất cao (+3 tuần)** — vừa tốn ETL vừa tốn tiền DB |
| **Chiến lược Cutover & Rollback** | **5-Wave Strangler Fig** — rollback từng route trong **< 5 giây** qua KV | **Big-Bang Cutover** (hoặc dual-write cực rủi ro) — rollback sau khi có write mới rất nguy hiểm | Big-Bang Cutover |
| **Giới hạn nền tảng đáng gờm** | BSON **16 MB/doc**; Atlas M0/Flex trần **500 connections**; cần allowlist `0.0.0.0/0` + TLS + SCRAM-SHA-256 | Trần **2 MB/row**, **100 bound params/SQL** (bẫy bulk insert Drizzle), **10 GB/DB**, single-writer | Trần connection PG (Hyperdrive giảm nhẹ), mất tính linh hoạt schema JSON |
| **Giả định cốt lõi & Điểm gãy đầu tiên** | Giả định `mongodb@7.0.0` chạy ổn định trong `workerd` DO. **Gãy đầu tiên:** nếu Phase-0 POC phát hiện socket drop/TLS bug hoặc cold-start > 1s. | Giả định không có document `grading_results`/`writing_questions` vượt 2 MB và chấp nhận downtime cutover + rủi ro rollback. **Gãy đầu tiên:** lỗi logic ẩn trong 1 trong 23 bảng sau cutover khi đã phát sinh đơn thanh toán mới trên D1. | Không vượt trội DB-1 (về tốc độ/an toàn) lẫn DB-2 (về TCO). |
| **Hệ quả bậc hai (Second-Order Effects)** | Tiếp tục trả phí Atlas theo tăng trưởng; cần duy trì lớp DO RPC Proxy; **nhưng** mở khóa tách bạch hoàn toàn dự án Rewrite API (Pha 1) và Dự án Đổi DB (Pha 2, tùy chọn). | Tiết kiệm $15–$57/tháng từ ngày đầu, **nhưng** làm trễ thời điểm ra production 3 tuần, tăng 2× diện lỗi đồng thời (vừa lỗi Hono vừa lỗi SQL/ETL), và phải viết lại toàn bộ CLI/crawler/evals (2.630+ LOC) sang D1 REST API nếu bỏ MongoDB. | Gánh đồng thời nhược điểm của cả DB-1 (chi phí ngoài CF) và DB-2 (ETL + Big-Bang). |

### Kết luận Quyết định 2
- **Chốt mặc định: DB-1 (MongoDB Atlas SG 7.0 + DO Pool + 5-Wave Strangler Fig).** Đây là phương án đơn giản nhất, giảm thiểu rủi ro kinh doanh nhất, giữ nguyên 100% CLI/crawler/evals và cho phép cắt VPS sớm hơn 2–3 tuần.
- **Lộ trình linh hoạt cho Anh Vinh:** Nếu ưu tiên tuyệt đối việc xóa hẳn hóa đơn MongoDB Atlas về $0 ngay trong 1 lần đại phẫu và chấp nhận Big-Bang cutover (có cửa sổ bảo trì 1–2 giờ + dừng CLI cũ), có thể chọn **DB-2** tại mục Owner Decisions cuối báo cáo — kiến trúc `packages/domain`, Workflows, R2 và Payment DO giữ nguyên không bị lãng phí.

---

## Quyết định 3: Kiến trúc Biên giới MongoDB-in-DO & Cổng Phase-0 POC Gate

### 3.1. Topology Durable Object: 1 DO vs 4 DO Shards vs Per-User DO
| Topology | Tổng Connections tới Atlas | Concurrency & Contention | Độ phức tạp | Đánh giá |
| :--- | :---: | :--- | :---: | :--- |
| **1 DO Global** (`mongo-pool-0`) | 10–15 | Single-threaded event loop (~1.000 req/s mềm); 1 lần DO bị Cloudflare evict/migrate sẽ làm **100% traffic** chịu cold-start ~300 ms cùng lúc | Thấp nhất | Viable cho MVP, nhưng không cô lập blast radius khi DO restart |
| **4 DO Shards (Khuyến nghị)** (`mongo-pool-0..3`) | `4 × 12 = 48` *(+~30 từ VPS trong Strangler Fig = ~78 << 500 trần Atlas M0/Flex)* | Gấp 4× thông lượng; khi 1 shard cold-start hoặc reconnect, 75% traffic vẫn warm (~35 ms); định tuyến theo `hash(userId) % 4` cho user routes và random/round-robin `% 4` cho public reads | Rất thấp (~15 dòng router helper) | **Tối ưu giữa sự đơn giản, độ sẵn sàng và an toàn connection limit** |
| **Per-User DO** (Loại) | Có thể vọt > 500–2.000 connections khi có 500 user online | Thừa thãi | Cao | **Cấm dùng:** Sẽ đánh sập trần 500 connections của Atlas M0/Flex và tăng chi phí DO duration vô ích |

### 3.2. Cấu hình Chuẩn của `MongoPoolDO`
- **Location Hint:** Bắt buộc dùng **`{ locationHint: 'apac' }`** (giá trị chuẩn hợp lệ được Cloudflare hỗ trợ để neo DO gần vùng Singapore — **không** dùng `'apac-se'` vì không nằm trong danh sách hint hợp lệ của Cloudflare và sẽ bị bỏ qua).
- **Cấu hình `MongoClient` trong DO:**
  - `maxPoolSize: 12`, `minPoolSize: 0`, `maxIdleTimeMS: 60_000`, `serverSelectionTimeoutMS: 5_000`, `connectTimeoutMS: 5_000`, `socketTimeoutMS: 20_000`, `appName: 'writebuddy-api-worker'`.
  - Lazy singleton bên trong instance DO; bắt lỗi `MongoNetworkError` / `MongoServerSelectionError` → reset client & reconnect 1 lần cho read idempotent.
  - **KHÔNG chạy `ensureIndexes()`** (`ensure-indexes.service.ts`) trong DO cold-start: tách thành 1 script `pnpm db:ensure-indexes` chạy trong CI/CD trước khi deploy Worker.
- **Chuẩn hóa Biên giới Workers RPC (xử lý 112 chỗ dùng `ObjectId` & 6 `.aggregate()` pipelines):**
  - **Cấm** truyền raw `ObjectId` / `BSON` class instance qua Workers RPC (Structured Clone làm mất prototype/method hoặc ném `DataCloneError`).
  - **Quy tắc kép rõ ràng:**
    1. **Tầng Domain / Service (Hono Worker):** Toàn bộ ID là `string` hex 24 ký tự; ngày tháng là `Date` hoặc ISO string. Repository ở Worker không import `mongodb` driver (giảm mạnh bundle & giữ DI sạch).
    2. **Biên giới `MongoPoolDO` RPC:** Dùng **`EJSON.serialize(arg, { relaxed: false })`** ở phía gửi và **`EJSON.deserialize(res)`** ở phía nhận (hoặc truyền chuỗi EJSON string cho filter/update/pipeline có `ObjectId`/`Date`). Các phương thức RPC gọn nhẹ: `findOne`, `find`, `insertOne`, `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `countDocuments`, `aggregate` (hỗ trợ đầy đủ `maxTimeMS`, `$facet` của `leaderboard`, pipeline update `[$set]` của `quota.service.ts`).
  - **Ràng buộc payload:** Workers RPC Structured Clone trần 32 MiB; luôn dùng `projection` & `limit` (khớp trần 16 MiB của BSON doc).

### 3.3. Cổng Phase-0 POC Gate (BẮT BUỘC trước khi viết Wave 1 — 1 đến 2 ngày)
> **Nguyên tắc CTO:** Không viết một dòng code Wave 1 nào khi giả định tải trọng nhất (`mongodb@^7.0.0` chạy bền bỉ trong DO kết nối Atlas SG) chưa được đo thực tế trên `workerd`.

| # | Bài kiểm tra thực tế (Staging Cloudflare + Atlas SG) | Tiêu chí PASS (Go) | Hành động nếu FAIL (No-Go) |
| :-: | :--- | :--- | :--- |
| **G1** | Build skeleton `apps/api-worker` (Hono + Zod v4 + `mongodb@7.0.0` + `@clerk/backend` + `openai` + `@sentry/cloudflare` + `fflate`), chạy `wrangler deploy --dry-run --outdir dist` | Bundle uncompressed **< 25 MiB** (trần 64 MiB); startup time **< 400 ms** (trần 1.000 ms) | Kiểm tra tree-shaking / tách `MongoPoolDO` sang Worker riêng qua Service Binding |
| **G2** | Deploy POC DO (`locationHint: 'apac'`, `compatibility_date >= 2026-08-04`) kết nối `mongodb+srv://` Atlas SG thật; bắn 100 requests từ VN | Cold DO connect **< 800 ms**; Warm `findOne` **p50 < 60 ms, p95 < 150 ms**; 0 lỗi TLS/DNS SRV | Thử standard seedlist URI (`mongodb://`) bỏ SRV; nếu vẫn lỗi socket/TLS trên `workerd` → **kích hoạt phương án dự phòng DB-2 (D1 + Drizzle)** ngay ngày thứ 2 |
| **G3** | Chạy round-trip EJSON RPC thật với: `ObjectId`, `Date`, `leaderboard` `$facet` aggregate, và `QuotaService.releaseSlots` pipeline update | 100% pass tích hợp, kết quả khớp byte-for-byte với NestJS | Tinh chỉnh EJSON wrapper hoặc bổ sung typed RPC method riêng cho pipeline đặc thù |
| **G4** | Kiểm tra 20 phút idle + spike 30 concurrent requests vào 4 shards | Tự phục hồi kết nối sau idle với 0 lỗi 500; tổng connections trên Atlas metrics **< 60** | Điều chỉnh `maxIdleTimeMS` / `maxPoolSize` / retry logic |

---

## Quyết định 4: Upload File 10 MB & Extract DOCX/PDF/Ảnh trong Trần 128 MB RAM

### Bằng chứng nguy cơ OOM trong mã nguồn hiện tại
Kiểm chứng [file-extraction.service.ts#L159,#L173](file:///data/projects/Ieltswritingaigrader/apps/api/src/grading/file-extraction.service.ts#L159-L177) cho thấy code NestJS hiện đang nhúng `file.buffer.toString('base64')` trực tiếp vào JSON gửi OpenAI (`data:application/pdf;base64,...` và `data:image/...;base64,...`). Với file 10 MB, 1 request ngốn **~37–45 MB RAM** (10 MB raw + 13.3 MB Base64 + 13.5 MB JSON body) — chỉ cần 3 user tải file đồng thời là đánh sập isolate **128 MB**! Tương tự, `mammoth` giải nén toàn bộ ZIP và dựng DOM XML tiêu tốn 40–90+ MB RAM.

### So sánh 2 Phương án Khả thi
| Tiêu chí | **Option 4A (MẶC ĐỊNH KHUYẾN NGHỊ):** Stream Multipart → R2 Temp + `fflate` + OpenAI Files API/URL | **Option 4B:** Direct-to-R2 Presigned PUT (`aws4fetch`) |
| :--- | :--- | :--- |
| **Thay đổi `apps/web` & `packages/contracts`** | **0 thay đổi upload flow** (giữ nguyên `POST /grading/from-file` & `POST /admin/questions/upload-image` multipart) | Phải thêm `POST /uploads/presign`, sửa 2 luồng upload frontend, cấu hình CORS trên R2 bucket |
| **Đỉnh RAM Worker với file 10 MB** | **DOCX:** < 5 MB (`fflate` lọc riêng `word/document.xml`). **PDF/Ảnh:** ~10–12 MB lúc parse `FormData` (stream ngay qua `FixedLengthStream` xuống R2, giải phóng ngay, **0 Base64**). | **~0 MB RAM** trên Worker (browser đẩy thẳng R2) |
| **Điểm gãy đầu tiên (Worst Case)** | Nếu có > 8–10 user cùng gửi đúng lúc 1 file 10 MB vào cùng 1 isolate (trung bình tải MVP/Growth là < 0.1 upload/giây → biên an toàn rất lớn). | File mồ côi nếu user bỏ giữa chừng; khó kiểm tra magic bytes/content-type trước khi file lên R2; tăng độ phức tạp CORS + presigned error UX. |
| **Hệ quả bậc hai** | Triển khai nhanh, không phá mobile/client cũ; dễ dàng nâng cấp lên Option 4B sau này mà không bỏ phí phần R2 + OpenAI Files API đã xây. | Giảm tải băng thông Worker tối đa nhưng tốn thêm ~2–3 ngày dev & test E2E cho cả web + R2 CORS. |

### Thiết kế Bắt buộc cho 3 Endpoint (Option 4A)
1. **Chặn sớm kích thước:** Kiểm tra `Content-Length > 11 * 1024 * 1024` → trả `413 Payload Too Large` trước khi đọc body.
2. **`POST /grading/from-file` (10 MB):**
   - **`.docx`:** Dùng **`fflate`** (~10–30 KB bundle) với filter chỉ giải nén duy nhất entry `word/document.xml` (bỏ qua toàn bộ `word/media/*`). **Chống ZIP-bomb bắt buộc:** giới hạn kích thước nén ≤ 10 MB, kích thước giải nén `word/document.xml` ≤ **2 MB**, strip XML tags bảo toàn ngắt đoạn (`</w:p>` → `\n`) và giải mã XML entities → cắt `MAX_EXTRACTED_CONTENT_CHARS = 8000` (y hệt `file-extraction.service.ts#L26`).
   - **`.pdf` & Ảnh (`.jpg`, `.jpeg`, `.png`, `.webp`, `.heic`):**
     - Stream `file.stream()` bọc `new FixedLengthStream(file.size)` ghi thẳng xuống R2 prefix `tmp/grading-uploads/{jobId}/{uuid}.{ext}` (cấu hình R2 Lifecycle Rule tự xóa sau 24 giờ làm lưới an toàn).
     - Bên trong Cloudflare Workflow (step extraction):
       - **PDF:** Đọc `obj.body` từ `env.R2_BUCKET.get(key)` → stream thẳng lên **OpenAI Files API (`POST /v1/files`, `purpose: 'user_data'`)** → gọi `chat.completions` tham chiếu `{ type: 'file', file: { file_id } }` → xóa OpenAI file + R2 temp object trong `finally`.
       - **Ảnh:** Cấp **short-lived signed R2 GET URL (TTL 5 phút, ký bằng `aws4fetch` ~5 KB)** truyền vào `image_url: { url, detail: 'high' }` (nếu không bật R2 public/custom domain thì đẩy qua OpenAI Files API tương tự PDF). **Tuyệt đối không dùng `data:...;base64,...`.**
3. **`POST /admin/questions/upload-image` (10 MB):** Đọc 12 bytes đầu kiểm tra magic bytes (JPEG/PNG/WebP), stream thẳng lên `env.R2_BUCKET.put(...)` bằng native R2 binding (bỏ hẳn `@aws-sdk/client-s3`).
4. **`POST /admin/questions/:id/remove-watermark` (GPT Image 2):** Chạy trong Workflow isolate riêng; đọc ảnh đề thi từ `env.R2_BUCKET.get(key)` (ảnh đề thi thực tế < 2–3 MB), gọi `openai.images.edit({ model: 'gpt-image-2', ... })`, giải mã `b64_json` theo chunk sang `Uint8Array` (không dùng `Buffer`) và ghi thẳng ra `env.R2_BUCKET.put(cleanKey, bytes)`.

---

## Quyết định 5: Long AI Grading & Admin GPT Image 2 (`POST /grading*`, `remove-watermark` 180s)

### So sánh 3 Phương án
| Tiêu chí | **Option 5A (MẶC ĐỊNH KHUYẾN NGHỊ):** Cloudflare Workflows (`202 Accepted` + Polling) | **Option 5B:** Sync HTTP giữ kết nối mở | **Option 5C:** Hybrid (Sync cho single, Workflows cho full-test/admin) |
| :--- | :--- | :--- | :--- |
| **Thời gian chạy (`gpt-6-luna` 30–240s+, `remove-watermark` 180s)** | **Không giới hạn wall-clock/step**; CPU tới 5 phút/step | Dễ bị mạng di động / Cloudflare idle timeout cắt ngang ~100s | Vẫn dính rủi ro timeout cho `POST /grading` single (hay vượt 90s) |
| **Khi user rớt mạng / F5 trình duyệt** | **An toàn 100%** — Workflow chạy tiếp bền bỉ, lưu kết quả DB, UI khôi phục được qua `jobId` | **Mất luồng** (chỉ còn 30s `waitUntil`), đốt tiền OpenAI mà user không nhận kết quả, dễ leak quota | Nửa an toàn, nửa dễ mất bài |
| **Retry & Partial Failure (`full-test`)** | Tự retry 429/5xx có backoff; chạy Task 1 & Task 2 thành 2 step độc lập → bảo toàn nguyên vẹn chế độ `status: 'partial'` | Không có durable retry; mất kết nối giữa chừng hỏng cả phiên | 2 cơ chế xử lý lỗi khác nhau |
| **Chi phí (Workers Paid $5)** | **$0 thêm** (30k steps/tháng ở Growth << 500k miễn phí; chờ I/O = $0) | $0 thêm | $0 thêm |
| **Phạm vi sửa `apps/web` + `packages/contracts`** | **Trung bình-Nhỏ** (1 helper `submitAndPollJob` ở `api-client.ts` + schema `GradingJobStatusResponse`) | 0 | Gần tương đương 5A nhưng phức tạp gấp đôi |
| **Hệ quả bậc hai** | Cải thiện lớn UX (không sợ rớt mạng khi chờ chấm 2 phút, thêm được progress step thực tế); buộc phải thiết kế idempotency chặt ngay từ đầu. | Tạo tỷ lệ lỗi 524/disconnect cao trên 4G VN; phản hồi người dùng kém. | Phình code & test matrix gấp 2 lần mà không giải quyết tận gốc bài đơn lẻ. |

### Thiết kế Idempotency & Chống Trừ Đôi Quota (Bắt buộc cho Option 5A)
1. **Header `Idempotency-Key`:** `apps/web` sinh 1 UUID v4 cho mỗi lần user bấm Submit (giữ nguyên key nếu client tự retry do mất mạng).
2. **Collection `grading_jobs`** (unique index `{ userId: 1, idempotencyKey: 1 }`, TTL `expireAfterSeconds: 604800` = 7 ngày):
   - Lưu `{ _id: jobId, userId, idempotencyKey, type: 'single' | 'from_file' | 'full_test' | 'rewrite', status: 'queued' | 'processing' | 'completed' | 'partial' | 'failed', quotaSlots, reservedDateKey, committedSlots, result, error, createdAt, updatedAt }`.
3. **Trình tự nguyên tử khi nhận `POST /grading*`:**
   1. Validate request bằng Zod (`@writebuddy/contracts`) → lỗi trả `400` **trước** khi đụng quota.
   2. `findOneAndUpdate` upsert `grading_jobs` theo `{ userId, idempotencyKey }` với `$setOnInsert`. Nếu đã tồn tại job → trả thẳng `202 { jobId, status }` (0 trừ thêm quota, 0 tạo thêm Workflow).
   3. Nếu mới tạo: gọi `QuotaService.reserveSlots(userId, slotCount)` (giữ nguyên atomic `findOneAndUpdate` và header `X-RateLimit-*`). Hết quota → đánh dấu job `rejected` + trả `429`.
   4. Khởi tạo `env.GRADING_WORKFLOW.create({ id: jobId, params })` (Workflow `id === jobId` chặn trùng ở tầng Cloudflare).
   5. Trả `202 Accepted` với `{ status: 'queued', jobId, pollUrl: '/grading/jobs/' + jobId, pollAfterMs: 2000 }`.
4. **Cơ chế Bù trừ (Compensation) & Side-Effects trong Workflow:**
   - **Chống trừ oan qua nửa đêm UTC:** Workflow nhận `reservedDateKey` từ bước 3. Nếu thất bại hoàn toàn (sau khi hết retry), step bù trừ gọi `QuotaService.releaseSlots(userId, quotaSlots - committedSlots, reservedDateKey)` — tránh bug trừ nhầm sang ngày hôm sau.
   - **`gpt-image-2` (`remove-watermark`):** Đặt cấu hình step **`retries: { limit: 0 }`** (giữ nguyên nguyên tắc chống double-bill của `remove-watermark-via-gpt-image-2.ts#L5`).
   - **Side-effects sau chấm bài (`grading.completed` → `TrackingStats`, `autoSendAfterGrade`):** Đẩy message vào **Cloudflare Queues** (`env.EVENTS_QUEUE.send(...)`) thay vì `@nestjs/event-emitter` — có retry backoff + Dead Letter Queue (DLQ), miễn phí tới ~333.000 events/tháng.
5. **Phạm vi cập nhật Frontend (`apps/web/src/app/api-client.ts`) & `packages/contracts`:**
   - `packages/contracts`: bổ sung `gradingJobAcceptedSchema`, `gradingJobStatusSchema`, `adminJobStatusSchema`.
   - `apps/web/src/app/api-client.ts`: bọc `submitAndPollJob()` tại 4 điểm gọi (`:220`, `:255`, `:282`, `:668`) + `removeWatermark` ở admin client. **Mẹo zero-downtime cho Wave 4:** `submitAndPollJob()` xử lý cả HTTP `200` (trả ngay kết quả từ VPS NestJS) lẫn HTTP `202` (poll `GET /grading/jobs/:id` mỗi 2s với backoff tới 5s) → deploy `apps/web` **trước** khi bật KV route Wave 4!

---

## Quyết định 6: Payment Realtime (`checkout.tsx`)

### Phát hiện thực tế từ Mã nguồn
Kiểm chứng [checkout.tsx#L62-L109](file:///data/projects/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/checkout.tsx#L62-L109) và [payment.service.ts#L143-L146](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.service.ts#L143-L146):
1. **Khóa định danh DO bắt buộc là `orderId` (`idFromName(orderId)`), KHÔNG phải `orderCode`:** Route `GET /payment/orders/:id/stream` nhận `orderId` (`orders._id.toHexString()`), và `PaymentService.handleWebhook()` cũng publish theo `order._id.toHexString()`.
2. **`checkout.tsx` dùng `fetch()` với header `Authorization: Bearer` (không dùng `EventSource`)** và đang tồn tại **3 bug ẩn**:
   - Không kiểm tra `if (!res.ok) throw new Error(...)` → khi nhận 503/500/401, đọc hết body rồi thoát vòng lặp mà **không** rơi vào `catch` để bật polling!
   - Khi stream đóng sớm (`done: true` do timeout/mạng chập chờn mà chưa nhận `payment_confirmed` hay `expired`), vòng lặp `break` êm ái và màn hình QR **đứng im mãi mãi** (không fallback polling)!
   - `decoder.decode(value)` thiếu `{ stream: true }` và không đệm phần dư giữa các chunk TCP → có thể rớt event nếu 1 dòng JSON bị cắt đôi.

### So sánh 2 Phương án
| Tiêu chí | **Option 6A (MẶC ĐỊNH KHUYẾN NGHỊ):** `PaymentSessionDO` SSE + `setAlarm(16m)` + Vá bug `checkout.tsx` | **Option 6B:** `PaymentSessionDO` WebSocket Hibernation |
| :--- | :--- | :--- |
| **Chi phí ở MVP (100 phiên/th) & Growth (1.000 phiên/th)** | **$0.00 / tháng** *(Worst-case 16p = 120 GB-s/phiên → miễn phí tới ~3.300 phiên/tháng trong 400k GB-s Paid; thực tế user quét QR 2–3p → miễn phí tới ~16.000 phiên/tháng)* | **$0.00 / tháng** *(không giới hạn số phiên idle)* |
| **Xác thực Clerk JWT** | **Giữ nguyên 100%** header `Authorization: Bearer` trên `GET /payment/orders/:id/stream` | Browser `new WebSocket()` **không gửi được `Authorization` header** → phải xây thêm endpoint cấp one-time WS ticket (`POST /payment/orders/:id/ws-ticket`) hoặc dùng `Sec-WebSocket-Protocol` |
| **Phạm vi sửa `checkout.tsx`** | **Rất nhỏ (~15 dòng)** — chỉ vá 3 bug (`!res.ok`, premature `done` → start polling, line-buffer) | Viết lại toàn bộ luồng kết nối + xử lý ticket expiry + close codes |
| **Giả định cốt lõi & Điểm gãy đầu tiên** | Giả định số phiên checkout < 3.300/tháng (worst-case). **Gãy đầu tiên:** nếu bỏ quên `setAlarm(16m)` dẫn tới rò rỉ DO duration, hoặc lưu lượng vượt > 5.000 checkout/tháng bắt đầu tốn ~$1.5/1.000 phiên. | Giả định lưu lượng thanh toán rất lớn ngay từ đầu cần tiết kiệm vài USD/tháng. **Gãy đầu tiên:** bug xoay vòng auth ticket hoặc tường lửa công ty chặn WS upgrade. |
| **Hệ quả bậc hai** | Cắt Wave 3 siêu gọn, giữ nguyên protocol đã kiểm chứng; nếu sau này vượt 3.000 checkout/tháng, nâng cấp lên 6B chỉ chạm đúng 1 DO + 1 file `checkout.tsx`. | Tăng độ phức tạp Wave 3 (vốn đã là wave rủi ro cao về tiền) để tiết kiệm **$0** ở quy mô hiện tại. |

### Thiết kế Chuẩn cho `PaymentSessionDO` (Option 6A)
- Khởi tạo `const stub = env.PAYMENT_SESSION_DO.get(env.PAYMENT_SESSION_DO.idFromName(orderId))`.
- Khi client kết nối `GET /payment/orders/:id/stream`: Hono xác thực Clerk JWT + kiểm tra ownership đơn hàng trên MongoDB → nếu đơn đã terminal (`completed`/`expired`/`cancelled`), trả ngay 1 SSE event rồi đóng (0 chạm DO); nếu `pending`, forward sang `stub.subscribe()` kèm:
  - Re-check trạng thái DB 1 lần ngay sau khi gắn listener (đóng kín race window như `PaymentEventService#L80-L88`).
  - Heartbeat `: keepalive\n\n` mỗi 25s để giữ kết nối qua proxy.
  - **`await this.ctx.storage.setAlarm(Date.now() + 16 * 60_000)`** (order TTL 15 phút + 1 phút đệm) → khi alarm nổ, đẩy `data: {"event":"timeout"}\n\n` và đóng toàn bộ writers.
- Khi `POST /payment/webhook/sepay` xác nhận thanh toán thành công → gọi RPC `stub.publishCompleted({ orderId, userId })` (best-effort `try/catch` để không fail webhook nếu user đã đóng tab) → DO đẩy `data: {"event":"payment_confirmed","orderId":...,"userId":...}\n\n`, xóa alarm và đóng stream. Email biên lai (`sendPaymentReceipt`) đẩy qua **Cloudflare Queues** (bền bỉ hơn `.catch(() => {})` hiện tại!).

---

## Quyết định 7: Định tuyến Strangler Fig 5 Wave & An toàn Dual-State

### 7.1. Mở rộng `writebuddy-maintenance` làm Edge Strangler Router
Kiểm chứng [deploy/maintenance/src/worker.js](file:///data/projects/Ieltswritingaigrader/deploy/maintenance/src/worker.js) cho thấy gateway này đang xử lý: `/_maintenance/status`, `MAINTENANCE_MODE`, IP/token bypass, CORS preflight bảo trì và `originFetch(request)` về VPS Caddy.

**Luồng xử lý mới trên `api.writebuddy.io.vn/*`:**
```text
Client (apps/web) ──▶ api.writebuddy.io.vn/*
                         │
                         ▼
               [writebuddy-maintenance]
                 ├── 1. GET /_maintenance/status ──▶ 200 JSON (giữ nguyên)
                 ├── 2. POST /sepay-payment      ──▶ 410 Gone (CHẶN P0 NGAY TẠI EDGE)
                 ├── 3. MAINTENANCE_MODE == true ──▶ 503 + X-WriteBuddy-Maintenance: 1 + Retry-After (trừ bypass)
                 └── 4. Đọc KV `ROUTE_MIGRATION_MAP` (schema: { version, routes: [{ method?, prefix, target: 'hono'|'vps' }] })
                         ├── target === 'hono' ──▶ env.HONO_API.fetch(request)  [Service Binding: 0 ms hop]
                         └── mặc định / lỗi KV ──▶ fetch(request)               [VPS Caddy passthrough]
```

**Các bất biến (Invariants) bắt buộc bảo toàn 100%:**
1. **`rawBody` nguyên vẹn:** `writebuddy-maintenance` **không bao giờ** đọc `request.text()` hay `request.json()` khi route đi tiếp → `env.HONO_API.fetch(request)` nhận nguyên vẹn byte stream gốc cho Svix (`verifyWebhook(c.req.raw)`) và SePay (`c.req.text()` + `crypto.subtle.timingSafeEqual`).
2. **CORS & Exposed Headers (trên Hono Worker):**
   - Whitelist tường minh từ `c.env.CORS_ORIGIN` (tuyệt đối không dùng `*` khi `credentials: true`).
   - `allowHeaders`: `Authorization`, `Content-Type`, `ngrok-skip-browser-warning`, `X-Maintenance-Bypass`.
   - `exposeHeaders`: `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Limit`, `X-WriteBuddy-Maintenance`, `Retry-After`.
3. **Thứ tự khớp route (Longest-Prefix / Exact First):** Để tránh xung đột khi cắt từng phần (ví dụ `/admin/questions/upload-image` vs `/admin/questions/:id`), `ROUTE_MIGRATION_MAP` so khớp theo mảng rule có thứ tự ưu tiên hoặc exact/prefix dài nhất trước, hỗ trợ **Rollback tức thì < 5 giây** bằng cách xóa rule khỏi KV (không cần redeploy Worker).
4. **Fail-safe:** Nếu đọc KV `ROUTE_MIGRATION_MAP` lỗi/timeout → fallback về `vps` (khi VPS còn sống) hoặc `hono` (sau khi hoàn tất Wave 5).

### 7.2. Lộ trình 5 Wave & Quy tắc An toàn Dual-State (Chống Split-Brain)

| Wave | Cụm Routes & Controllers | LOC ước lượng | Rủi ro Dual-State & Quy tắc An toàn Bắt buộc |
| :---: | :--- | :---: | :--- |
| **Pre-Wave (Phase 0)** | `packages/domain` + `apps/api-worker` skeleton + `MongoPoolDO` POC + **Chặn P0 `POST /sepay-payment`** | ~4.428 pure (tái sử dụng) | **Chặn cứng `POST /sepay-payment` ngay sau khi xác minh SePay dashboard đã trỏ `/payment/webhook/sepay`.** Chạy đủ 4 bài test Phase-0 POC Gate (G1–G4) trước khi mở Wave 1. |
| **Wave 1: Public / Read** | `/version`, `/health`, `/writing-questions*`, `/leaderboard`, `/vocabulary/lookup`, `/email-leads` | ~2.716 | **Thấp nhất.** Cache leaderboard dùng KV/Cache API (TTL 5 phút); không có rủi ro ghi trùng giữa VPS và Hono. |
| **Wave 2: User CRUD & Auth** | Clerk Auth middleware, `/user-settings*`, `/onboarding*`, `/submissions*`, `/shared-submissions*`, `/feedback*`, `/tracking*`, `/telemetry*`, `/quota*` | ~2.537 | **Thấp–TB.** Cùng đọc/ghi Atlas dùng chung (kể cả `user_daily_quotas` khi Grading vẫn ở VPS). Port throttle sang Workers Rate Limiting (`[[ratelimits]]`) + giữ đủ header `X-RateLimit-*`. |
| **Wave 3: Payment, Sub, Webhooks & 4 Crons** | `/payment/*` (orders, cancel, `SSE /stream`, `/webhook/sepay`), `/subscription/*`, `/clerk-webhook`, **4 Cron Triggers**, **Cloudflare Queues** (`sendPaymentReceipt`) | ~1.419 | **CẮT ATOMIC BẮT BUỘC (Split-Brain Hazard):** `PaymentEventService` (VPS RAM) và `PaymentSessionDO` không dùng chung bộ nhớ! **Bắt buộc chuyển toàn bộ `/payment/*` + `/subscription/*` + `/clerk-webhook` trong CÙNG 1 lần cập nhật KV**, đồng thời **tắt 4 `@Cron` trên VPS** trước khi bật 4 Cron Triggers trên Worker để tránh double-firing email/downgrade. Chú ý múi giờ Cron: Cloudflare Cron 100% UTC → `handleReminders` (09:00 VN) **bắt buộc là `0 2 * * *` UTC** và sửa `today.setHours(0,0,0,0)` trong [subscription-lifecycle.scheduler.ts#L34-L35](file:///data/projects/Ieltswritingaigrader/apps/api/src/scheduler/subscription-lifecycle.scheduler.ts#L34-L35) thành mốc 00:00 UTC+7 tường minh! |
| **Wave 4: Grading Workflows & File Upload** | `POST /grading`, `/grading/from-file`, `/grading/full-test`, `/grading/:submissionId/rewrite`, `GET /grading/jobs/:jobId` | ~4.109 *(~2.189 pure)* | **Deploy `apps/web` tương thích `200`/`202` TRƯỚC khi bật KV Wave 4.** Mọi bài đang chấm dở trên VPS tiếp tục xong; bài mới vào Hono Workflows có `Idempotency-Key` + `fflate` + R2 temp stream + Queue `grading.completed`. Rollback 1 click về VPS vẫn hoạt động 100% nhờ FE nhận cả `200`. |
| **Wave 5: Admin & Decommission VPS** | `/admin/me`, `/admin/feedback*`, `/admin/users*`, `/admin/questions*`, `/admin/usage-stats` | ~2.670 | Gỡ coupling crawler; `upload-image` dùng R2 binding; `remove-watermark` dùng Workflow GPT Image 2 (0 retry); `crawl` chạy GitHub Actions/local. Theo dõi 7 ngày ổn định 100% traffic trên Hono → tắt VPS NestJS, dọn `ROUTE_MIGRATION_MAP`, gỡ NestJS runtime khỏi repo. |

### 7.3. Quy trình Cắt Atomic cho Wave 3 (Playbook 5 Bước — ~2 Phút Maintenance)
1. Chọn khung thấp điểm (vd 03:00 VN), kiểm tra DB không có đơn `status: 'pending'` tạo trong 15 phút gần nhất.
2. Bật `MAINTENANCE_MODE=true` trên `writebuddy-maintenance` (hoặc scope payment/API trong 2 phút).
3. Tắt 4 `@Cron` trên VPS (`DISABLE_CRONS=true` + reload NestJS) và deploy Worker Wave 3 có đủ 4 Cron Triggers + `PaymentSessionDO` + Queue consumer.
4. Cập nhật 1 lần duy nhất KV `ROUTE_MIGRATION_MAP` chuyển đồng thời `/payment/*`, `/subscription/*`, `/clerk-webhook` → `hono` (và xác nhận `/sepay-payment` trả `410`).
5. Tắt `MAINTENANCE_MODE=false`, thực hiện 1 giao dịch QR thật kiểm chứng nhận `payment_confirmed` qua SSE + nhận email biên lai qua Queue + xác nhận logs cron `expireOrders` chạy đúng mỗi phút.

---

## Các Điểm Chưa Kiểm Chứng (Unverified — Cần Khép Kín ở Phase 0 / Trước Wave 3)

1. **Hiệu năng & Độ ổn định thực tế của `mongodb@^7.0.0` trong `workerd` DO kết nối Atlas SG:** Chưa có benchmark đo thật → **Bắt buộc kiểm chứng tại Phase-0 POC Gate (G1–G4)**.
2. **Múi giờ hệ thống hiện tại trên VPS cho 2 cron `5 0 * * *` (`handleExpiry`) & `30 0 * * *` (`handleReconcile`):** Trong [subscription-lifecycle.scheduler.ts](file:///data/projects/Ieltswritingaigrader/apps/api/src/scheduler/subscription-lifecycle.scheduler.ts), `@Cron(...)` không truyền option `timeZone`, nên lịch thực tế phụ thuộc biến `TZ` của container/VPS (UTC hay `Asia/Ho_Chi_Minh`). Cần kiểm tra `TZ` thực tế trên VPS trước Wave 3 để map chính xác sang UTC (`00:05`/`00:30 UTC` hay `17:05`/`17:30 UTC`).
3. **Cấu hình Webhook URL thực tế trên Dashboard SePay & Clerk:** Cần xác nhận SePay production đã trỏ `/payment/webhook/sepay` kèm `Authorization: Apikey <key>` (không còn gọi `/sepay-payment`) trước khi chặn `410`.
4. **Kích thước bản ghi lớn nhất trong `grading_results` & `writing_questions` trên production:** Chỉ cần đo nếu Anh Vinh quyết định đổi sang **DB-2 (D1)** (để kiểm tra trần 2 MB/row của D1).

---

## 4 Quyết định Chủ sở hữu (Owner Decisions) cần Anh Vinh Duyệt

> **Cơ chế duyệt nhanh:** Nếu Anh Vinh đồng ý toàn bộ các lựa chọn **(Mặc định khuyến nghị)** bên dưới, chỉ cần phản hồi **"Duyệt mặc định"** để `Planner (WriteBuddy)` lập kế hoạch chi tiết Phase 0 → Wave 5 ngay lập tức.

1. **OD-1 — Chiến lược Database:**
   - **(Mặc định khuyến nghị) DB-1:** Giữ MongoDB Atlas SG 7.0 + **4 DO Shards** (`locationHint: 'apac'`) + **5-Wave Strangler Fig** + bắt buộc **Phase-0 POC Gate** (1–2 ngày). *(Chi phí $5–$15/tháng ở MVP, 0 ngày ETL, rollback < 5 giây).*
   - *Phương án đổi:* **DB-2 (Cloudflare D1 + Drizzle + Big-Bang Cutover)** nếu muốn $0 DB ngay lập tức và chấp nhận +2–3 tuần ETL + cửa sổ bảo trì cutover 1 lần.
2. **OD-2 — Long AI Grading & File Upload 10 MB:**
   - **(Mặc định khuyến nghị) Option 5A + 4A:** Chuyển 4 endpoint grading & `remove-watermark` sang **Cloudflare Workflows (`202` + polling + `Idempotency-Key`)**, đồng thời **giữ nguyên contract multipart** cho upload (dùng `fflate` cho DOCX + stream R2 temp + OpenAI Files API/URL, 0 Base64 trong RAM).
   - *Phương án đổi:* Nâng cấp luôn lên **Direct-to-R2 Presigned PUT (Option 4B)** cùng đợt sửa `apps/web` (+2–3 ngày effort để đạt 0 MB RAM tuyệt đối ở Worker).
3. **OD-3 — Payment Realtime (`checkout.tsx`):**
   - **(Mặc định khuyến nghị) Option 6A:** **`PaymentSessionDO` SSE + `setAlarm(16m)`** + vá 3 bug fallback polling/decode trong `checkout.tsx`. *(Giữ nguyên Bearer auth, $0 trong định mức 400k GB-s tới ~3.300+ phiên/tháng).*
   - *Phương án đổi:* **Option 6B (WebSocket Hibernation)** — $0 idle vô hạn nhưng cần thêm cơ chế cấp WS auth ticket và viết lại stream client ở `checkout.tsx`.
4. **OD-4 — Vận hành Bảo mật, Crawler & Múi giờ Cron:**
   - **(Mặc định khuyến nghị):**
     - (a) Chặn/xóa ngay lỗ hổng P0 **`POST /sepay-payment`** sau khi xác nhận SePay dashboard trỏ `/payment/webhook/sepay`.
     - (b) Tách YouPass CLI crawler (`magick`) chạy trên **GitHub Actions / local CLI** → **0 Cloudflare Container** cho toàn bộ API online.
     - (c) Chốt `handleReminders` = **`0 2 * * *` UTC (09:00 giờ VN)**; còn `handleExpiry` (`00:05`) và `handleReconcile` (`00:30`) giữ theo múi giờ thực tế đang chạy trên VPS (ưu tiên chuyển chuẩn `17:05`/`17:30 UTC` = `00:05`/`00:30 VN`).

---

## Bàn giao cho `Planner (WriteBuddy)`

Sau khi Anh Vinh duyệt 4 Owner Decisions (hoặc duyệt mặc định), `Planner (WriteBuddy)` lập kế hoạch triển khai chi tiết theo trình tự cứng:
1. **Phase 0 (1–2 ngày — Hard Gate):** Dựng `packages/domain`, skeleton `apps/api-worker`, `MongoPoolDO` (4 shards + EJSON RPC), chạy 4 bài kiểm chứng G1–G4 trên staging Cloudflare + Atlas SG, chặn P0 `POST /sepay-payment`.
2. **Phase 1 (Wave 1 — Public/Read):** Mở rộng `writebuddy-maintenance` với KV `ROUTE_MIGRATION_MAP` + Service Binding `HONO_API`, migrate 5 public controllers + KV cache leaderboard.
3. **Phase 2 (Wave 2 — User CRUD & Auth):** Clerk JWT middleware, Edge Rate Limiting (`[[ratelimits]]`), 8 user controllers.
4. **Phase 3 (Wave 3 — Atomic Payment/Webhooks/Crons):** `PaymentSessionDO` (`idFromName(orderId)`), vá `checkout.tsx`, Cloudflare Queues (`sendPaymentReceipt`), 4 Cron Triggers (UTC), cắt atomic qua playbook 5 bước.
5. **Phase 4 (Wave 4 — Grading Workflows & File Upload):** Deploy `apps/web` hỗ trợ `200`/`202` + `Idempotency-Key` trước, sau đó cắt 4 grading routes sang Workflows + `fflate` + R2 temp stream + Queues (`grading.completed`).
6. **Phase 5 (Wave 5 — Admin & Decommission):** Gỡ coupling crawler, R2 native binding cho `upload-image`, Workflow GPT Image 2 (0 retry) cho `remove-watermark`, chạy ổn định 7 ngày rồi tắt VPS & gỡ NestJS.
