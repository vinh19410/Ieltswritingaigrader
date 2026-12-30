# Nghiên cứu Kỹ thuật 2026: Rewrite Toàn bộ `apps/api` sang Hono trên Native Cloudflare Workers

- **Ngày kiểm chứng tài liệu:** 2026-12-19
- **Phạm vi:** Đánh giá khả thi kỹ thuật, tương thích SDK thực tế của repo (`apps/api/package.json`, `packages/contracts/package.json`), kiến trúc Database (MongoDB-in-DO vs D1+Drizzle), giới hạn 128 MB RAM cho upload/DOCX, hạ tầng Cloudflare-native và lộ trình Strangler Fig trên `api.writebuddy.io.vn/*`.
- **Phiên bản thực tế trong repo đã đối chiếu:** `@writebuddy/api` `0.0.41` — `zod` `^4.4.3`, `mongodb` `^7.0.0`, `@clerk/backend` `^3.4.13`, `openai` `^5.8.0`, `resend` `^6.12.4`, `mammoth` `^1.12.0`, `@aws-sdk/client-s3` `^3.1063.0`, `@sentry/node` `^10.55.0`, `p-limit` `^7.3.0`.

---

## Kết luận & Khuyến nghị Chính (Executive Summary)

1. **Khả thi 100% về mặt nền tảng (2026), khuyến nghị chọn kiến trúc `Hono v4 + MongoDB Atlas (Durable Object Pool)` (DB-1) thay vì chuyển ngay sang D1 + Drizzle (DB-2):**
   - **Lý do cốt lõi:** Giữ MongoDB Atlas (Singapore) giúp tái sử dụng nguyên vẹn 23 collections, loại bỏ rủi ro migrate dữ liệu production có cấu trúc lồng sâu (`grading_results`, `writing_questions`) và đặc biệt **mở khóa chiến lược Strangler Fig** (chuyển từng cụm route độc lập từ VPS NestJS sang Hono Worker, rollback tức thì qua KV không downtime).
   - **Ngược lại, chọn D1 + Drizzle (DB-2)** tiết kiệm được phí MongoDB Atlas về dài hạn, nhưng buộc phải thiết kế lại toàn bộ schema sang SQLite + JSON, đối mặt giới hạn **2 MB/row** & **100 bound params/query**, và phải **Big-Bang cutover** (hoặc dual-write cực kỳ rủi ro).
2. **Các điểm thay đổi kỹ thuật bắt buộc khi lên Native Workers (128 MB RAM):**
   - **Thay `mammoth` (`^1.12.0`) bằng `fflate`** (chỉ giải nén `word/document.xml`, ~10–30 KB bundle, RAM < 5 MB) hoặc trích xuất phía trình duyệt (`apps/web`) để triệt tiêu nguy cơ OOM.
   - **Không buffer/Base64 file ảnh/PDF 10 MB trong Worker RAM:** Stream thẳng lên **R2 temp prefix** (hoặc presigned PUT từ trình duyệt qua `aws4fetch`) rồi chuyển tiếp sang OpenAI Files API / URL ngắn hạn.
   - **Tách tác vụ dài & nền sang Cloudflare-native:** **Cloudflare Workflows** cho chấm bài dài (`gpt-6-luna` 30–240s+, `full-test`), **Durable Object (WebSocket Hibernation hoặc SSE có alarm 16 phút)** cho Payment realtime, **Cloudflare Queues** cho event sau chấm bài (`grading.completed`, biên lai email), **Cron Triggers (UTC)** cho 4 lịch chạy (lưu ý `09:00 Asia/Ho_Chi_Minh` = `0 2 * * *` UTC).
   - **Tách riêng `ImageMagick` (`remove-watermark`, CLI crawler):** Không thể chạy binary Linux trên Workers; giữ ở GitHub Actions / máy local / Cloudflare Container phụ trợ tách biệt khỏi hot path API.

---

## 1. Hono v4+ trên Cloudflare Workers (2026)

### 1.1. Tương thích `hono` v4 + `@hono/zod-validator` với `zod` `^4.4.3`
- **Tương thích hoàn toàn (Độ tin cậy: Cao — tài liệu chính thức Hono & Zod):** Hono v4 và `@hono/zod-validator` hỗ trợ đầy đủ **Zod v4** (repo đang dùng `zod` `^4.4.3` đồng bộ ở cả `apps/api` và `packages/contracts`), tận dụng parser mới của Zod v4 nhẹ hơn và nhanh hơn rõ rệt trên V8 isolate.
- Ngoài `@hono/zod-validator`, Hono v4 cũng hỗ trợ `@hono/standard-validator` theo chuẩn **Standard Schema** (Zod v4 tuân thủ sẵn), giúp tách biệt middleware khỏi phiên bản validator cụ thể nếu cần.
- Có thể tái sử dụng trực tiếp toàn bộ schema trong `@writebuddy/contracts` (`packages/contracts`) cho `zValidator('json' | 'query' | 'param', schema, customHook)` để trả chuẩn lỗi HTTP 400 thống nhất với frontend hiện tại.

### 1.2. Cấu trúc Middleware Chuẩn cho WriteBuddy
1. **Global Error Handler (`app.onError`):** Bắt `HTTPException`, lỗi Zod validation và unhandled error; log/capture qua Sentry và trả JSON thống nhất `{ statusCode, message, error }` tương thích `apps/web`.
2. **CORS với `credentials: true` (`hono/cors`):** Bắt buộc khai báo danh sách origin tường minh (hoặc callback kiểm tra whitelist `https://writebuddy.io.vn`, `https://app.writebuddy.vn`, localhost dev) — trình duyệt cấm `origin: '*'` khi `credentials: true`.
3. **Clerk Bearer Auth Middleware:** Đọc `Authorization: Bearer <token>`, gọi `verifyToken(token, { secretKey: c.env.CLERK_SECRET_KEY, authorizedParties })` từ `@clerk/backend`, gán `userId` vào Hono context (`c.set('userId', payload.sub)`).
4. **Raw Body cho Webhooks (`c.req.text()` / `c.req.raw`):**
   - Hono cache body stream nội bộ khi đọc qua `c.req.text()`, bảo toàn nguyên vẹn byte gốc cho xác thực HMAC của SePay (`crypto.subtle.timingSafeEqual`).
   - Với Clerk webhook, truyền thẳng `c.req.raw` (hoặc `c.req.raw.clone()`) vào `verifyWebhook(request, { signingSecret })` của `@clerk/backend/webhooks` **trước** bất kỳ middleware nào đọc JSON body.

### 1.3. Unit & Integration Test (Cập nhật quan trọng 2026)
- **Đổi tên gói chính thức:** `@cloudflare/vitest-pool-workers` đã được Cloudflare chính thức đổi tên và thay thế bởi **`@cloudflare/vitest-plugin`** (từ v1+).
- Chạy Vitest trực tiếp bên trong runtime **`workerd` (Miniflare)** với đầy đủ binding thật (KV, R2, D1, Durable Objects, Queues, Service Bindings) mà không cần mock tầng HTTP/fetch.
- Cấu hình bằng `defineWorkersConfig` + `cloudflareTest` trong `vitest.config.ts`. Nếu dự án cũ đang dùng `vitest-pool-workers`, Cloudflare cung cấp codemod `npx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`.

### 1.4. Giới hạn Workers Paid ($5/tháng — Kiểm chứng 2026-12-19)
| Thông số | Giới hạn Workers Paid (2026) | Ý nghĩa với Hono Rewrite |
| :--- | :--- | :--- |
| **Bundle Size** | **64 MiB uncompressed** *(đã bỏ trần 10 MB compressed cũ)* | Đủ rộng cho Hono + Zod v4 + `mongodb` v7 + OpenAI + Clerk + Sentry |
| **Startup Time** | **< 1 giây** (global scope init) | Hono khởi tạo < 5 ms (vượt trội hoàn toàn so với NestJS DI bootstrap) |
| **CPU Time / HTTP Request** | Mặc định **30 giây**, cấu hình tối đa **5 phút** (`limits.cpu_ms: 300000`) | Chờ I/O (OpenAI, MongoDB Atlas, R2) **không** tính vào CPU time |
| **Wall-Clock Time (HTTP)** | **Không giới hạn cứng** khi client giữ kết nối | `ctx.waitUntil()` giới hạn **30 giây** sau khi trả response |
| **Memory / Isolate** | **128 MB** (cố định mọi gói) | Ràng buộc cứng lớn nhất — quyết định kiến trúc upload file/DOCX |
| **Subrequests** | **10,000 / request** | Dư dả cho mọi flow tổng hợp |

---

## 2. So sánh Sâu 2 Hướng Database cho Hono Native Workers

### 2.1. DB-1: MongoDB Atlas Singapore + Durable Object `MongoClient` Pool
- **Tương thích `mongodb` `^7.0.0` (2026):**
  - Với `compatibility_date >= 2026-08-04`, Cloudflare Workers **bật mặc định** `nodejs_compat` và `nodejs_compat_v2`, cung cấp sẵn `node:net`, `node:tls` (qua `cloudflare:sockets`) và `node:dns` (`resolveSrv` qua `1.1.1.1` nên hỗ trợ chuỗi kết nối `mongodb+srv://`).
  - **Kích thước bundle:** `mongodb` v7 + BSON + polyfills chiếm khoảng ~2–4 MiB uncompressed — rất nhỏ so với trần 64 MiB, nhưng tăng nhẹ thời gian parse cold-start (~150–300 ms). Cần đo chính xác bằng `npx wrangler deploy --dry-run --outdir dist`.
- **Tại sao bắt buộc bọc trong Durable Object (DO):**
  - Worker thường không giữ TCP/TLS socket qua các request → mỗi request tạo mới `MongoClient` tốn **~300 ms overhead** (DNS + TCP + TLS + SCRAM auth).
  - Bọc `MongoClient` bên trong Durable Object (đặt `locationHint: 'apac'`) giữ connection pool sống liên tục → độ trễ query giảm xuống **~35 ms khi warm** (cold DO lần đầu vẫn ~300 ms).
- **Truyền `ObjectId` / BSON qua Workers RPC vs DO HTTP `fetch`:**
  - Workers RPC dùng thuật toán **Structured Clone mở rộng** (payload tối đa **32 MiB**), hỗ trợ primitives, plain objects, `Uint8Array`, `Date`, `Map`, `Set`, `ReadableStream`, `RpcTarget`.
  - **Cạm bẫy quan trọng:** Instance `ObjectId` / `Decimal128` của thư viện `bson` **không** giữ được prototype/methods khi đi qua Structured Clone (hoặc gây lỗi clone nếu chứa symbol/method không serializable).
  - **Giải pháp chuẩn:** Tại biên giới DO RPC, luôn chuẩn hóa `ObjectId` thành **chuỗi hex 24 ký tự (`string`)** (hoặc dùng `EJSON.serialize`/`EJSON.deserialize` cho truy vấn phức tạp) và ép kiểu `new ObjectId(id)` bên trong DO. Dùng **Workers RPC** (method trực tiếp trên `DurableObject` class) nhanh hơn, ít boilerplate và type-safe hơn DO HTTP `fetch`.
- **Throughput & Concurrency (1 DO vs Shard DO):**
  - 1 Durable Object chạy **single-threaded** (yield tại các điểm `await` I/O nên vẫn xử lý đồng thời nhiều query MongoDB đang chờ mạng), giới hạn mềm **~1,000 req/giây / DO instance**.
  - Ở quy mô MVP–Growth (20k–200k req/tháng ≈ < 1 req/s trung bình, peak ~10–30 req/s), **1–4 DO shard** (ví dụ `mongo-pool-0..3`, định tuyến theo `userId` hoặc ngẫu nhiên cho read) dư sức gánh tải mà không tạo nút thắt cổ chai, đồng thời giới hạn tổng số kết nối mở tới MongoDB Atlas (tránh chạm trần 500 connections của Atlas M0/Flex).
- **Lợi thế chiến lược số 1:** Dùng chung đúng 1 database production với VPS NestJS → **hỗ trợ Strangler Fig 100%**, không cần ETL, không downtime.
- **Rủi ro & Lưu ý bảo mật:** Workers/DO không có Static Egress IP trên gói Paid → cần cấu hình MongoDB Atlas IP Access List `0.0.0.0/0` kết hợp bắt buộc TLS 1.2+, SCRAM-SHA-256 secret mạnh (>= 32 ký tự), Least Privilege DB User và Atlas Alerting (tương tự đánh giá ngày 2026-12-18).

### 2.2. DB-2: Cloudflare D1 (SQLite) + Drizzle ORM
- **Giới hạn chính thức D1 (Workers Paid, kiểm chứng 2026-12-19):**
  - **Dung lượng tối đa:** **10 GB / database** (500 MB ở Free).
  - **Kích thước 1 row / string / BLOB:** Tối đa **2 MB** (`2,000,000 bytes`).
  - **Bound parameters:** Tối đa **100 tham số / câu SQL** (bẫy lớn với Drizzle bulk `insert().values([...])` — ví dụ bảng 10 cột chỉ insert tối đa 10 dòng/câu, phải chunk!).
  - **Giới hạn khác:** 100 cột/bảng, 100 KB độ dài câu SQL, timeout 30s/query, tối đa 1,000 queries/Worker invocation.
  - **Single-writer:** Mỗi D1 DB chỉ có 1 primary writer tuần tự (nhanh ở mức vài trăm–vài nghìn writes/s nếu truy vấn ngắn, nhưng dễ nghẽn nếu ghi heavy JSON lớn đồng thời).
- **Read Replicas, Sessions API & `db.batch()`:**
  - **Global Read Replicas:** Không tính phí nền bổ sung, giúp giảm độ trễ đọc xuống mức vài ms tại Edge.
  - **Sessions API (`env.DB.withSession()`):** Dùng bookmark để đảm bảo **read-after-write / causal consistency** khi có Read Replicas (bắt buộc dùng sau khi user submit bài hoặc nạp tiền để tránh đọc dữ liệu cũ từ replica).
  - **Atomic `db.batch()`:** D1 không hỗ trợ interactive transaction dài kiểu `BEGIN ... await ... COMMIT` qua nhiều round-trip; Drizzle ánh xạ `db.batch([...])` sang D1 Batch API — thực thi nguyên tử trong 1 round-trip duy nhất.
- **Biểu phí D1 (gồm trong Workers Paid $5/tháng):**
  - Miễn phí: **25 tỷ rows read/tháng**, **50 triệu rows written/tháng**, **5 GB storage**, 100,000 DBs.
  - Vượt định mức: `$0.001 / 1M rows read`, `$1.00 / 1M rows written`, `$0.75 / GB-tháng`. Không tính phí egress hay idle.
- **Thách thức mô hình hóa 23 collections của WriteBuddy sang SQLite + Drizzle:**
  - Các collection phẳng (`users`, `payments`, `quotas`, `notifications`, `ai_usage_logs`) chuyển sang bảng quan hệ rất đẹp.
  - Các collection document lồng sâu (`grading_results`, `writing_questions`, `ielts_writing_framework`) phải dùng mô hình **Hybrid Relational + JSON**: tách các cột filter/index (`id`, `user_id`, `task_type`, `band_score`, `created_at`) ra cột thường, phần feedback/criteria lồng sâu lưu trong cột `TEXT` với Drizzle `text('result_json', { mode: 'json' }).$type<GradingResult>()` (có thể đánh index qua SQLite generated columns nếu cần).
  - **Cảnh báo:** Phải kiểm tra kích thước bản ghi lớn nhất của `grading_results` và `writing_questions` (nếu chứa base64 hoặc HTML dài > 2 MB sẽ vi phạm trần 2 MB/row của D1). Phải viết toàn bộ script ETL migrate 23 collections và **không thể chạy Strangler Fig** song song với VPS NestJS (phải Big-Bang cutover).

### 2.3. Bảng So sánh Nhanh DB-1 vs DB-2

| Tiêu chí | DB-1: MongoDB Atlas + DO Pool | DB-2: Cloudflare D1 + Drizzle ORM |
| :--- | :--- | :--- |
| **Migrate dữ liệu 23 collections** | **Không cần** (0 ngày) | **Bắt buộc thiết kế lại schema + ETL** (2–3 tuần) |
| **Hỗ trợ Strangler Fig với VPS** | **Có (100%)** — rollback từng cụm route tức thì | **Không** — bắt buộc Big-Bang cutover hoặc dual-write |
| **Độ trễ truy vấn từ VN** | ~35 ms (warm DO APAC → Atlas SG); ~300 ms cold | **~5–20 ms** (Read Replica tại Edge) |
| **Document lồng sâu (`grading_results`)** | Tự nhiên (BSON 16 MB/doc) | Phải bọc JSON text (trần **2 MB/row**, **100 params/query**) |
| **Chi phí hạ tầng DB** | Trả thêm Atlas (M0 Free / Flex ~$8–$30 / M10 ~$57) | **$0 thêm** (nằm trọn trong gói Workers Paid $5) |
| **Khuyến nghị cho đợt Rewrite này** | **KHUYẾN NGHỊ (Pha 1)** | Cân nhắc ở Pha 2 sau khi Hono đã ổn định 100% |

---

## 3. Ma trận Tương thích SDK của `apps/api` trên Workers (`nodejs_compat` 2026)

| Gói hiện tại (`apps/api/package.json`) | Trạng thái trên Workers (2026) | Thay thế / Cấu hình chuẩn trên Hono Workers | Rủi ro & Lưu ý |
| :--- | :---: | :--- | :--- |
| **`zod` `^4.4.3`** | Tương thích 100% | Dùng trực tiếp với `@hono/zod-validator` (hoặc `@hono/standard-validator`) | Giữ nguyên `@writebuddy/contracts` |
| **`@clerk/backend` `^3.4.13`** | Tương thích 100% | `createClerkClient({ secretKey })`, `verifyToken(token, { secretKey, authorizedParties })`, `verifyWebhook(c.req.raw, { signingSecret })` từ `@clerk/backend/webhooks` | Truyền biến từ `c.env`, không dùng `process.env` toàn cục; **không** parse body trước `verifyWebhook` |
| **`openai` `^5.8.0`** | Tương thích 100% | Dùng trực tiếp (dựa trên Web `fetch` chuẩn); streaming dùng `stream.toReadableStream()` | Khởi tạo `new OpenAI({ apiKey: c.env.OPENAI_API_KEY })` |
| **`resend` `^6.12.4`** | Tương thích 100% | Dùng trực tiếp (`new Resend(c.env.RESEND_API_KEY)`) | Hoạt động thuần Web `fetch` |
| **`@sentry/node` `^10.55.0`** | **Không dùng** | Thay bằng **`@sentry/cloudflare`** + **`@sentry/hono`** (`withSentry` hoặc `sentry()` middleware) | Tự động đặt tên transaction theo Hono route, cô lập scope giữa các isolate |
| **`@aws-sdk/client-s3` `^3.1063.0`** | Chạy được nhưng **rất nặng** | Thay bằng **Cloudflare R2 native binding (`c.env.R2_BUCKET`)**; nếu cần tạo Presigned URL dùng **`aws4fetch`** (~5 KB) | `R2Bucket.put()` yêu cầu stream có độ dài xác định (`Content-Length` hoặc `FixedLengthStream`) |
| **`timingSafeEqual`** | Tương thích 100% | Ưu tiên **`crypto.subtle.timingSafeEqual(a, b)`** (Web Crypto chuẩn, không cần flag); `node:crypto` cũng có sẵn khi bật `nodejs_compat` | `crypto.subtle.timingSafeEqual` ném lỗi nếu độ dài 2 buffer khác nhau — cần kiểm tra độ dài hoặc hash SHA-256 cả 2 chuỗi trước khi so sánh |
| **`mongodb` `^7.0.0`** | Tương thích (với `compatibility_date >= 2026-08-04`) | Bọc `MongoClient` trong **Durable Object** để giữ TCP/TLS pool | Không dùng trực tiếp trong stateless Worker (tránh ~300 ms/req) |
| **`mammoth` `^1.12.0`** | Chạy được nhưng **rủi ro OOM 128 MB** | Thay bằng **`fflate`** (giải nén riêng `word/document.xml`) hoặc extract phía `apps/web` | Xem chi tiết Mục 4 |
| **`p-limit` `^7.3.0`** | Tương thích 100% | Giữ nguyên (thuần ESM JS) | Kiểm soát concurrency subrequest |
| **`@nestjs/*`, `reflect-metadata`, `rxjs`, `nest-commander`** | **Loại bỏ** | Thay bằng Hono v4, Cron Triggers, Queues, Workflows; CLI scripts tách sang package/script Node chạy ở GitHub Actions hoặc local | Giảm mạnh bundle size & startup time (< 5 ms) |

---

## 4. Giải bài toán Upload 10 MB & Extract DOCX / PDF / Ảnh trong Trần 128 MB RAM

Trần **128 MB RAM / isolate** là giới hạn cứng cho cả heap V8, GC overhead và mọi `ArrayBuffer` đang xử lý đồng thời trong cùng isolate.

### 4.1. Trích xuất văn bản DOCX: `mammoth` vs `fflate` vs Trình duyệt (`apps/web`)
| Phương án | Bundle Size (Minified) | Đỉnh RAM với DOCX 10 MB | Đánh giá & Khuyến nghị |
| :--- | :---: | :---: | :--- |
| **`mammoth` (`^1.12.0`)** | ~500 KB – 1+ MB | **Cao (40–90+ MB)** — giải nén cả archive + dựng toàn bộ XML DOM tree | **Không khuyến nghị trên Workers:** 2 request 10 MB song song trong cùng isolate rất dễ dính `Error: exceeded memory limit` |
| **`fflate` + Strip XML (~50 LOC)** | **~10–30 KB** (~8–10 KB gzip) | **Rất thấp (< 5 MB)** — chỉ lọc và giải nén duy nhất file `word/document.xml`, bỏ qua toàn bộ `word/media/*` | **KHUYẾN NGHỊ cho Backend Worker:** Nhanh, nhẹ, giữ nguyên đoạn văn (`</w:p>` → `\n`), giải mã XML entities (`&amp;`, `&lt;`, `&quot;`) |
| **Extract phía trình duyệt (`apps/web`)** | 0 KB trên Worker | **0 MB trên Worker** | **Tối ưu nhất cho UX:** Trình duyệt chạy `fflate`/`mammoth` trích xuất text gửi JSON lên API; backend chỉ giữ `fflate` làm fallback hoặc xác thực |

### 4.2. Xử lý Ảnh / PDF 10 MB gửi OpenAI không nhân 3× RAM trên Worker
Nếu Worker đọc file 10 MB vào `ArrayBuffer` (10 MB) → chuyển sang chuỗi Base64 (~13.3 MB) → ghép vào chuỗi JSON body gửi OpenAI (~13.5 MB) → tổng đỉnh RAM **~37–45 MB cho 1 request** (chỉ cần 3 user tải ảnh cùng lúc là sập isolate!).

**Hai mẫu kiến trúc an toàn (tránh nhân 3× RAM):**
1. **Mẫu A — Direct-to-R2 Presigned PUT (Tối ưu nhất, 0 MB RAM Worker):**
   - `apps/web` gọi `POST /uploads/presign` → Hono Worker dùng `aws4fetch` (~5 KB) ký Presigned PUT URL trỏ thẳng vào R2 prefix `tmp/uploads/{uuid}` (có R2 Lifecycle Rule tự xóa sau 1 ngày + Queue/Workflow chủ động `R2_BUCKET.delete(key)` sau khi chấm xong hoặc sau 1 giờ).
   - Trình duyệt upload thẳng 10 MB lên R2; sau đó gửi `objectKey` lên Hono Worker.
   - Worker/Workflow đọc stream từ `env.R2_BUCKET.get(key)` (stream `obj.body` trực tiếp sang OpenAI Files API `POST /v1/files`, hoặc cấp URL ngắn hạn có chữ ký cho OpenAI Vision) mà **không bao giờ nạp Base64 vào RAM**.
2. **Mẫu B — Worker Stream Passthrough lên R2 (Nếu không muốn sửa luồng upload frontend):**
   - Frontend gửi binary trực tiếp kèm header `Content-Length` (hoặc `multipart/form-data` giới hạn kích thước).
   - Worker stream trực tiếp `request.body` vào `await env.R2_BUCKET.put(tmpKey, request.body, { httpMetadata })` (lưu ý: `put()` đòi hỏi stream có độ dài xác định; nếu đọc từ `request.formData()`, chỉ lấy `file.stream()` bọc qua `FixedLengthStream(file.size)` để ghi thẳng xuống R2). Sau đó xử lý tương tự Mẫu A.

---

## 5. Thay thế Chuẩn Cloudflare-Native cho Hạ tầng NestJS

### 5.1. Payment SSE 14–16 phút → Durable Object (WebSocket Hibernation vs SSE)
- **Kiến trúc chung:** Mỗi phiên thanh toán (`orderCode`) ánh xạ tới 1 Durable Object `PaymentSessionDO` (`idFromName(orderCode)`). Khi SePay webhook gọi vào Hono Worker → Worker verify chữ ký → cập nhật DB → gọi RPC `stub.markPaid(payload)` lên đúng `PaymentSessionDO` → DO đẩy sự kiện tức thì tới `checkout.tsx`.
- **So sánh 2 giao thức trên DO:**
  - **DO WebSocket Hibernation API (`ctx.acceptWebSocket(ws)`) — Khuyến nghị tối ưu chi phí:** Khi client ngồi chờ 14–16 phút không có tin nhắn, DO tự ngủ và **phí duration = $0**. Chỉ thức dậy vài mili-giây khi SePay webhook gọi tới để gửi message `paid` và đóng socket. *(Đòi hỏi đổi nhỏ ở `checkout.tsx` từ `EventSource` sang `WebSocket`).*
  - **DO SSE Stream (`text/event-stream`) — Giữ nguyên 100% `checkout.tsx`:** Không có WebSocket Hibernation nên DO phải giữ thức trong suốt 14–16 phút (~960s × 0.125 GB = 120 GB-s / phiên). Với định mức miễn phí **400,000 GB-s/tháng** của Workers Paid, vẫn miễn phí tới **~3,300 phiên thanh toán/tháng** (~$0.0015/phiên nếu vượt). **Bắt buộc** đặt `ctx.storage.setAlarm(Date.now() + 16 * 60_000)` để tự động đóng stream tránh rò rỉ duration.

### 5.2. Long AI Grading (`gpt-6-luna` 30–240s+, `full-test`, `remove-watermark` 180s)
| Phương án | Giới hạn Wall-Clock & CPU | Khi client rớt mạng / đóng tab | Chi phí (Workers Paid $5) | Khuyến nghị |
| :--- | :--- | :--- | :--- | :--- |
| **Cloudflare Workflows (`202 Accepted` + Polling / WS)** | **Không giới hạn wall-clock/step**; active CPU 30s–5 phút/step | **An toàn tuyệt đối** — chạy tiếp bền bỉ, tự động retry khi OpenAI 429/5xx, lưu checkpoint từng bước | **500,000 steps/tháng miễn phí** (`$0.80`/100k steps vượt); chờ I/O = $0 | **KHUYẾN NGHỊ BẮT BUỘC** cho `gpt-6-luna` & `full-test` |
| **Streaming Keep-Alive trực tiếp trên Worker** | Không giới hạn wall-clock khi socket mở | **Mất luồng** (chỉ còn tối đa 30s `waitUntil` sau khi client ngắt), không có durable retry | Nằm trong 10M req / 30M CPU ms | Chỉ dùng cho tác vụ chat/streaming ngắn < 30s |

- **Lưu ý riêng cho `remove-watermark` (180s):** Nếu tác vụ này gọi binary **ImageMagick (`magick`)**, Native Workers **không** thể chạy binary OS. Cần giữ riêng tác vụ này ở một Cloudflare Container nhỏ (scale-to-zero) hoặc dịch vụ xử lý ảnh ngoài / GitHub Actions, và điều phối gọi nó như 1 step bên trong Cloudflare Workflow.

### 5.3. Fire-and-Forget (`grading.completed` → `TrackingStats`, `autoSendAfterGrade`, `sendPaymentReceipt`)
- **`ctx.waitUntil()` (30 giây cứng, không retry, không DLQ):** Chỉ phù hợp cho tác vụ nhẹ không quan trọng sống còn (ví dụ: ghi log analytics phụ, xóa cache).
- **Cloudflare Queues (Khuyến nghị):** Bền vững, có retry theo backoff + Dead Letter Queue (DLQ), batch tối đa 100 messages, tối đa 128 KB/message, thời gian chạy consumer tới 15 phút. Định mức Workers Paid gồm **1,000,000 operations/tháng** (`$0.40`/1M ops vượt; 1 message tiêu chuẩn tốn 3 ops = write + read + delete → **~333,000 events/tháng miễn phí**). Dùng Queues cho toàn bộ `grading.completed`, `sendPaymentReceipt`, `TrackingStats`, `autoSendAfterGrade`.

### 5.4. `ThrottlerGuard`, `LeaderboardCache` & 4 Crons
- **`ThrottlerGuard` → Workers Rate Limiting API:** Binding native tại Edge (`[[ratelimits]]`, `period` là `10` hoặc `60` giây), miễn phí trong hạn mức Workers request/CPU. Lưu ý cơ chế đếm là **eventually consistent theo từng PoP** (rất tốt cho chống spam/DDoS API; còn hạn mức quota chấm bài theo gói của user vẫn kiểm tra chặt trong DB).
- **`LeaderboardCache` → Workers KV hoặc Cache API:**
  - `caches.default` (Cache API): **Miễn phí 100%**, phạm vi per-PoP, phù hợp cache ngắn hạn 1–5 phút.
  - **Workers KV:** Phân phối toàn cầu (10M reads, 1M writes, 1 GB miễn phí trong Paid; giới hạn 1 write/giây/key — hoàn toàn phù hợp cho leaderboard cập nhật định kỳ mỗi 5–15 phút).
- **4 Crons → Cloudflare Cron Triggers (`scheduled()` handler):**
  - **Ràng buộc múi giờ cực kỳ quan trọng:** Cloudflare Cron Triggers chạy **100% theo giờ UTC**, không hỗ trợ khai báo timezone.
  - Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7) không áp dụng DST → lịch nhắc học **09:00 giờ Việt Nam** bắt buộc khai báo là **`0 2 * * *` (02:00 UTC)**.
  - Tối đa 5 cron triggers khuyến nghị/Worker (1,000/tài khoản Paid), CPU tối đa 15 phút cho cron có chu kỳ >= 1 giờ.

---

## 6. Kiến trúc Strangler Fig trên `api.writebuddy.io.vn/*` & Ước tính Chi phí

### 6.1. Phối hợp `writebuddy-maintenance` + Hono Worker + VPS Caddy
Theo kiểm tra `deploy/maintenance/wrangler.toml`, `writebuddy-maintenance` hiện giữ vai trò Edge Gateway trước `api.writebuddy.io.vn/*` (khi không bảo trì sẽ passthrough `fetch(request)` về VPS origin). Để chuyển đổi **không downtime** theo mô hình Strangler Fig (với điều kiện chọn **DB-1: MongoDB Atlas dùng chung**):

```text
Client (apps/web) -> api.writebuddy.io.vn/*
   │
   ▼
[Edge Router / writebuddy-maintenance Worker]
   ├── 1. Kiểm tra KV MAINTENANCE_MODE -> trả 503 nếu bật bảo trì
   ├── 2. Đọc KV ROUTE_MIGRATION_MAP (ví dụ: ["/health", "/v1/leaderboard", "/v1/webhooks/clerk", ...])
   │      ├── Khớp cụm route đã migrate -> env.HONO_API.fetch(request)  [Service Binding: 0 ms hop]
   │      └── Chưa migrate              -> fetch(request)               [Passthrough tới VPS Caddy]
   └── Rollback tức thì: Xóa prefix khỏi KV ROUTE_MIGRATION_MAP (có hiệu lực sau vài giây, không cần redeploy)
```

- **Tại sao DB-1 bắt buộc cho Strangler Fig:** Cả Hono Worker (qua DO Pool) và VPS NestJS đọc/ghi cùng 1 cụm MongoDB Atlas → có thể cắt từng module (ví dụ: Tuần 1: Health/Leaderboard/Onboarding → Tuần 2: Webhooks/Payment → Tuần 3: Submissions/Questions → Tuần 4: Grading Workflows) và tắt VPS chỉ khi 100% route đã ổn định.
- **Đối chiếu với DB-2 (D1 + Drizzle):** VPS NestJS không kết nối trực tiếp được D1 (trừ qua REST API chậm & bất đồng bộ schema) → không thể cắt từng route độc lập mà phải **Big-Bang cutover** (bật maintenance mode, chạy ETL dump MongoDB → D1, đổi toàn bộ traffic sang Hono+D1 một lần). Nếu gặp lỗi nghiêm trọng sau 2 giờ có dữ liệu mới trên D1, việc rollback về MongoDB cực kỳ phức tạp.

### 6.2. Bảng Ước tính Chi phí Hàng tháng (USD/tháng — 2026)

**Giả định tải:**
- **MVP (20,000 req/tháng):** ~600 lượt chấm AI (Workflows ~3,000 steps), ~2,000 Queue events (6,000 ops), ~100 phiên Payment DO, ~5 GB R2 storage.
- **Growth (200,000 req/tháng):** ~6,000 lượt chấm AI (Workflows ~30,000 steps), ~20,000 Queue events (60,000 ops), ~1,000 phiên Payment DO, ~30 GB R2 storage.

| Thành phần chi phí | Hono + Atlas DO (MVP 20k) | Hono + Atlas DO (Growth 200k) | Hono + D1 Drizzle (MVP 20k) | Hono + D1 Drizzle (Growth 200k) | Ghi chú định mức (Workers Paid $5) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Workers Paid Base** | **$5.00** | **$5.00** | **$5.00** | **$5.00** | Gồm 10M req, 30M CPU ms, 1M DO req, 400k DO GB-s, 500k Workflow steps, 1M Queue ops, 10M KV reads |
| **Durable Objects (Mongo Pool + Payment)** | $0.00 | $0.00 – $1.50 | $0.00 | $0.00 | MVP/Growth nằm gọn trong 1M DO req & 400k GB-s (dùng WebSocket Hibernation cho Payment) |
| **Workflows + Queues + KV + Rate Limit** | $0.00 | $0.00 | $0.00 | $0.00 | 30k Workflow steps << 500k; 60k Queue ops << 1M |
| **Cloudflare R2** | $0.00 | ~$0.30 | $0.00 | ~$0.30 | 10 GB miễn phí, sau đó `$0.015`/GB-tháng, egress $0 |
| **Cloudflare D1** | — | — | $0.00 | $0.00 | 25B rows read, 50M rows write, 5 GB storage miễn phí |
| **MongoDB Atlas (SG)** *(ngoài CF)* | $0 – $10 *(M0/Flex)* | $15 – $57 *(Flex/M10)* | **$0.00** | **$0.00** | Phụ thuộc tier Atlas hiện tại của WriteBuddy |
| **TỔNG PHÍ CLOUDFLARE** | **$5.00 / tháng** | **$5.30 – $6.80 / tháng** | **$5.00 / tháng** | **$5.30 / tháng** | Không gồm OpenAI / DeepSeek / Resend / Clerk |
| **TỔNG GỒM DATABASE** | **$5 – $15 / tháng** | **$20 – $64 / tháng** | **$5.00 / tháng** | **$5.30 / tháng** | DB-2 rẻ hơn phần Atlas nhưng chi phí rewrite + rủi ro cutover cao hơn nhiều |

---

## Câu hỏi Mở cần `Planner (WriteBuddy)` / `WriteBuddy Chief` Quyết định trước khi Thiết kế

1. **Quyết định Database (DB-1 vs DB-2):** Chốt hướng **DB-1 (MongoDB Atlas + DO Pool + Strangler Fig)** để giảm thiểu rủi ro và giữ nguyên dữ liệu 23 collections, hay chấp nhận **Big-Bang cutover sang DB-2 (D1 + Drizzle)** để cắt hẳn chi phí MongoDB Atlas về $0?
2. **Payment Realtime (`checkout.tsx`):** Team có chấp nhận sửa nhẹ `apps/web` sang **WebSocket** để tận dụng **DO WebSocket Hibernation ($0 duration)**, hay muốn giữ nguyên `EventSource` (SSE trên DO + alarm 16 phút, miễn phí tới ~3,300 checkouts/tháng)?
3. **Luồng chấm bài dài (`gpt-6-luna`, `full-test`):** Chốt chuyển sang **Cloudflare Workflows (`202 Accepted` + polling/WS)** ngay trong đợt rewrite Hono (yêu cầu cập nhật frontend)?
4. **Tác vụ ImageMagick (`remove-watermark`, CLI crawler):** Tách hẳn các lệnh CLI crawler sang GitHub Actions/local, và đặt `remove-watermark` (nếu có gọi từ API) lên 1 Cloudflare Container phụ trợ hay dịch vụ ngoài?
5. **Trích xuất DOCX:** Thực hiện chính trên **trình duyệt (`apps/web`)** + fallback **`fflate`** ở Hono Worker, hay giữ toàn bộ ở Hono Worker bằng `fflate`?

---

## Tài liệu Nguồn Chính thức (Kiểm chứng ngày 2026-12-19)

1. **Hono v4, Zod Validator & Middleware:**
   - https://hono.dev/docs/getting-started/cloudflare-workers
   - https://hono.dev/docs/guides/validation
   - https://hono.dev/docs/middleware/builtin/cors
   - https://hono.dev/docs/api/hono#error-handling
   - https://zod.dev/v4
2. **Cloudflare Workers Limits, Node.js Compat, Testing & Rate Limiting:**
   - https://developers.cloudflare.com/workers/platform/limits/
   - https://developers.cloudflare.com/workers/platform/pricing/
   - https://developers.cloudflare.com/workers/runtime-apis/nodejs/
   - https://developers.cloudflare.com/workers/testing/vitest-integration/
   - https://developers.cloudflare.com/workers/runtime-apis/rpc/
   - https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
   - https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
   - https://developers.cloudflare.com/workers/configuration/cron-triggers/
   - https://developers.cloudflare.com/workers/runtime-apis/web-crypto/
3. **Databases (MongoDB-in-DO & D1 + Drizzle):**
   - https://developers.cloudflare.com/workers/databases/native-integrations/mongodb/
   - https://developers.cloudflare.com/d1/platform/limits/
   - https://developers.cloudflare.com/d1/platform/pricing/
   - https://developers.cloudflare.com/d1/best-practices/read-replication/
   - https://orm.drizzle.team/docs/connect-cloudflare-d1
   - https://orm.drizzle.team/docs/batch-api
4. **Durable Objects, Workflows, Queues, R2 & KV:**
   - https://developers.cloudflare.com/durable-objects/platform/limits/
   - https://developers.cloudflare.com/durable-objects/platform/pricing/
   - https://developers.cloudflare.com/durable-objects/best-practices/websockets/
   - https://developers.cloudflare.com/workflows/reference/limits/
   - https://developers.cloudflare.com/workflows/reference/pricing/
   - https://developers.cloudflare.com/queues/platform/limits/
   - https://developers.cloudflare.com/queues/platform/pricing/
   - https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
   - https://developers.cloudflare.com/kv/platform/pricing/
5. **SDKs (Clerk & Sentry):**
   - https://clerk.com/docs/references/backend/overview
   - https://clerk.com/docs/webhooks/sync-data
   - https://docs.sentry.io/platforms/javascript/guides/cloudflare/
   - https://docs.sentry.io/platforms/javascript/guides/hono/
