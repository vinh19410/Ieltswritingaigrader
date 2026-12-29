# Nghiên cứu Nền tảng Cloudflare cho Kế hoạch Migrate Backend WriteBuddy (`apps/api`)

- **Ngày kiểm chứng tài liệu:** 2026-12-18
- **Phạm vi:** Đánh giá 3 phương án triển khai backend `apps/api` (`api.writebuddy.io.vn`) lên Cloudflare (Containers, Native Workers, Hybrid) so với VPS hiện tại (`116.118.9.81`), nhận diện Dealbreakers và ước tính chi phí 2026.
- **Tình trạng hiện tại (`apps/api`):** NestJS 11 + Express + Node 22 + Alpine 3.22 Docker (`EXPOSE 9001`), ImageMagick 7 (`magick` + `imagemagick-jpeg`/`webp` dùng cho YouPass watermark pipeline), `mongodb` v7 driver (MongoDB Atlas), gọi OpenAI (`gpt-6-luna`) / DeepSeek (30–120s+), upload ảnh/PDF/DOCX (`multer`/`mammoth`), `@nestjs/schedule`, `@nestjs/throttler`, `@nestjs/event-emitter`, Clerk (`@clerk/backend` + webhook), SePay webhook, Resend, Sentry, Cloudflare R2. Frontend đã chạy trên Cloudflare Workers Static Assets (`apps/web/wrangler.toml`) và có `deploy/maintenance` Worker.

---

## Kết luận & Khuyến nghị Chính (Executive Summary)

1. **Khuyến nghị triển khai theo lộ trình 2 pha hướng tới Phương án C (Hybrid), khởi đầu bằng Phương án A (Cloudflare Containers — `basic` instance + Workers Edge Gateway):**
   - **Pha 1 (Nhanh, ít rủi ro — 1–2 tuần):** Đưa nguyên container `apps/api/Dockerfile` lên **Cloudflare Containers (đã đạt GA năm 2026)** với `instance_type = "basic"` (0.25 vCPU / 1 GiB RAM / 4 GB disk), giới hạn vùng `regions: ["APAC"]`, đặt sau một Worker Gateway thống nhất (tích hợp logic `deploy/maintenance` hoặc nối qua **Service Binding**). **Bắt buộc** chuyển luồng chấm bài dài (`gpt-6-luna`, 30–120s+) sang **SSE Streaming hoặc Async Job + Cloudflare Workflows** để triệt tiêu rủi ro timeout, và xử lý MongoDB Atlas Network Access trước khi cắt khỏi VPS IP tĩnh.
   - **Pha 2 (Tối ưu chi phí & độ trễ — tùy chọn khi tải tăng):** Tách dần các tác vụ biên (maintenance, rate limiting bằng Workers Rate Limiting API, xác thực webhook Clerk/SePay, grading orchestration bằng **Cloudflare Workflows**, background events bằng **Cloudflare Queues**) ra khỏi NestJS sang Native Workers; giữ Cloudflare Container chỉ cho phần NestJS core hoặc tác vụ cần ImageMagick/crawler.
2. **Không khuyến nghị Phương án B (Full Rewrite sang Native Workers/Hono ngay lập tức)** ở thời điểm hiện tại:
   - Dù Workers 2026 đã nới mạnh giới hạn (64 MiB uncompressed bundle, `nodejs_compat` bật mặc định từ `2026-08-04`, hỗ trợ `mongodb` driver trực tiếp qua `node:net`/`node:tls`/`node:dns`), nhưng việc viết lại toàn bộ NestJS 11 + Express + 20+ module + ImageMagick + `mammoth`/multer tốn 4–8 tuần công sức và rủi ro regression cao. Ngoài ra, Workers không tái sử dụng TCP socket giữa các request nên bắt buộc phải bọc `MongoClient` trong **Durable Object** nếu muốn tránh độ trễ ~300 ms/request.

---

## Phần 1: Phương án A — Cloudflare Containers (Worker + Durable Object + Docker Container)

### 1.1. Trạng thái phát hành (2026), Kích thước Instance & Giới hạn tài khoản
- **Trạng thái:** **General Availability (GA)** trên gói **Workers Paid ($5/tháng)** (tính năng Container Snapshots đang ở Public Beta miễn phí, lưu tối đa 20 GB / retention 30 ngày).
- **API quản lý 2026:** Cloudflare đã chuyển sang **Native Durable Object Container API** (`this.ctx.container.start()`, `setInactivityTimeout()`, `getTcpPort(port).fetch()`), thay thế gói npm `@cloudflare/containers` cũ (deprecated).
- **Các loại Instance định sẵn** (và hỗ trợ Custom Instance Types với `durable_object` policy từ tối thiểu `1/16 vCPU`, `256 MiB RAM`, `2 GB disk`; hoặc `default` policy từ `1–4 vCPU`, tối đa `12 GiB RAM`, `20 GB disk`, tỷ lệ tối thiểu 3 GiB RAM / 1 vCPU):

| Instance Type | vCPU | Memory (RAM) | Disk | Phù hợp cho WriteBuddy |
| :--- | :---: | :---: | :---: | :--- |
| `lite` (alias `dev`) | 1/16 | 256 MiB | 2 GB | Quá nhỏ cho NestJS + ImageMagick |
| **`basic`** | **1/4** | **1 GiB** | **4 GB** | **Tối ưu cho MVP / chạy đơn instance NestJS** |
| **`standard-1`** (alias `standard`) | **1/2** | **4 GiB** | **8 GB** | **Tốt cho giai đoạn Tăng trưởng / xử lý ảnh nặng** |
| `standard-2` | 1 | 6 GiB | 12 GB | Dư tải cho workload hiện tại |
| `standard-3` | 2 | 8 GiB | 16 GB | Không cần thiết |
| `standard-4` | 4 | 12 GiB | 20 GB | Không cần thiết |

- **Giới hạn tài khoản (Account Limits):** Tối đa đồng thời **6 TiB RAM**, **1,500 vCPU**, **30 TB Disk**, tổng dung lượng lưu trữ container image **50 GB/tài khoản**, outbound HTTP request body mặc định **100 MiB**.
- **Lưu ý quan trọng về Disk:** Ổ đĩa Container là **ephemeral** — khi container ngủ (`stopped`) toàn bộ dữ liệu trên disk sẽ mất. WriteBuddy đã lưu file trên Cloudflare R2 nên hoàn toàn tương thích (chỉ cần đảm bảo `/tmp` của `multer` và `magick` không lưu trạng thái lâu dài).

### 1.2. Vùng triển khai (Regions/Placement) & Độ trễ tới Việt Nam
- Cloudflare Containers chạy trên mạng toàn cầu (`Region: Earth`). Với `durable_object` scheduling policy, Cloudflare chọn vị trí dựa trên định tuyến request, năng lực khả dụng và image đã cache.
- **Kiểm soát vùng:** Hỗ trợ ràng buộc theo mã khu vực rộng (`placement: { regions: ["APAC"] }`), **không** cho phép ghim cứng theo từng thành phố (như chỉ chọn Singapore hoặc chỉ chọn Hong Kong). Các vùng hợp lệ: `APAC`, `ENAM`, `WNAM`, `EEUR`, `WEUR`, `SAM`, và các vùng giới hạn năng lực (`ME`, `OC`, `AFR` — không được dùng đơn lẻ).
- **Độ trễ ước tính tới Việt Nam:** Khi cấu hình `regions: ["APAC"]`, container thường được đặt tại các PoP lớn trong khu vực như Singapore hoặc Hong Kong, độ trễ mạng từ VN ước tính **~35–65 ms** (tương đương hoặc tốt hơn nhẹ so với VPS VN đi quốc tế tới OpenAI/Atlas Singapore, nhưng cao hơn ~20–40 ms so với VPS đặt trong nước nếu chỉ xét ping nội địa). Lưu ý: Durable Object và Container không đảm bảo nằm cùng một data center vật lý.

### 1.3. Biểu phí chi tiết (2026)
Yêu cầu gói **Workers Paid ($5/tháng)**. Tính phí theo từng **10 ms** container đang hoạt động (scale-to-zero khi ngủ):

| Hạng mục | Cơ chế đo | Định mức bao gồm (Workers Paid) | Đơn giá vượt định mức |
| :--- | :--- | :--- | :--- |
| **Active CPU** | Chỉ tính CPU thực sự sử dụng | 375 vCPU-phút/tháng (22,500 vCPU-s) | `$0.000020` / vCPU-giây (`$0.072`/vCPU-giờ) |
| **Memory (RAM)** | Tính theo RAM cấp phát khi thức | 25 GiB-giờ/tháng | `$0.0000025` / GiB-giây (`$0.009`/GiB-giờ) |
| **Disk** | Tính theo Disk cấp phát khi thức | 200 GB-giờ/tháng | `$0.00000007` / GB-giây (`$0.000252`/GB-giờ) |
| **Network Egress (NA & EU)** | Lưu lượng ra ngoài | 1 TB/tháng | `$0.025` / GB |
| **Network Egress (OC, KR, TW)** | Lưu lượng ra ngoài | 500 GB/tháng | `$0.05` / GB |
| **Network Egress (Everywhere Else — gồm ĐNÁ/SG/VN)** | Lưu lượng ra ngoài | **500 GB/tháng** | **`$0.04` / GB** |
| **Workers & Durable Objects** | Bắt buộc đi kèm | 10M Worker req, 1M DO req, 400k DO GB-s | `$0.30`/1M Worker req; `$0.15`/1M DO req; `$12.50`/1M DO GB-s |
| **Observability / Logs** | Tích hợp Workers Logs (từ 01/12/2026 tính theo Cloudflare Observability pricing) | Lưu 7 ngày | Theo biểu giá Cloudflare Observability |

> **Lưu ý bẫy chi phí:** Egress từ Container gửi tới **R2 bucket vẫn bị tính vào định mức Network Egress** nêu trên (dù 500 GB/tháng miễn phí đủ dư cho WriteBuddy giai đoạn MVP & Tăng trưởng).

### 1.4. Cold Start, `setInactivityTimeout`, Keep-Warm & Scaling
- **Cold Start:** Thường từ **1–3 giây** (nhờ image được phân phối sẵn trên mạng Cloudflare), cộng thêm thời gian boot của ứng dụng NestJS (~1–2 giây trên `basic`) → tổng cold start thực tế cho WriteBuddy khoảng **2–5 giây** cho request đầu tiên sau khi ngủ.
- **Cơ chế ngủ (thay cho `sleepAfter`):** Dùng `this.ctx.container.setInactivityTimeout(ms)` bên trong Durable Object (ví dụ 5–10 phút). Nếu không set timeout, container sẽ dừng ngay sau khi DO hết hoạt động. Cloudflare **không** có giới hạn thời gian chạy tối đa cố định (max runtime) cho container.
- **Keep-Warm / Min Instances:** Chưa có cờ `min_instances` cấu hình tĩnh kiểu Cloud Run; để giữ ấm 1 instance, có thể đặt `setInactivityTimeout` dài hoặc dùng **Cron Trigger** / **Durable Object Alarm** ping `/health` định kỳ.
- **Scaling ngang:** Mỗi Container instance gắn với 1 Durable Object định danh qua `getByName()`. Để chạy pool nhiều instance stateless (ví dụ 2–3 instance khi tải tăng), Worker định tuyến ngẫu nhiên vào `instance-0 .. instance-(N-1)`.
- **Readiness loop bắt buộc:** `container.getTcpPort(9001).fetch()` có thể treo nếu app chưa kịp lắng nghe cổng; cần vòng lặp retry với `AbortSignal.timeout(1000)` kiểm tra `/health` trước khi forward request.

### 1.5. Outbound TCP tới MongoDB Atlas & Egress IP
- **Mặc định `enableInternet = false`:** Phải bật `enableInternet: true` trong `ctx.container.start()` để Container kết nối ra MongoDB Atlas, OpenAI, DeepSeek, Clerk, Resend, Sentry.
- **Egress IP động:** Cloudflare Containers **không** cung cấp Static Egress IPv4 trên gói Workers Paid (Dedicated Egress IP chỉ thuộc add-on Cloudflare Zero Trust Enterprise). Do đó, không thể giữ cơ chế allowlist 1 IP tĩnh duy nhất như VPS `116.118.9.81` trên MongoDB Atlas (xem chi tiết cách xử lý ở Phần 4.2).

### 1.6. Giới hạn HTTP Timeout (524 vs Worker -> Container)
- **Cloudflare Proxy Error 524:** Theo tài liệu Cloudflare 2026, ngưỡng **Proxy Read Timeout mặc định là 125 giây** (đã tăng từ 100s trước đây; Proxy Write Timeout là 30 giây). Tuy nhiên, lỗi `524` áp dụng khi Cloudflare proxy tới **external origin server**.
- **Worker trực tiếp xử lý HTTP:** Theo tài liệu Workers Limits 2026, **Incoming HTTP Request tới Worker không có giới hạn wall-clock cứng** miễn là client vẫn giữ kết nối và dữ liệu đang được stream. Tương tự, `container.getTcpPort(9001).fetch()` nội bộ không chịu giới hạn 524 của external origin, **nhưng** kết nối HTTP im lặng (không gửi byte nào trong thời gian dài >60–120s) vẫn dễ bị cắt bởi thiết bị mạng trung gian, trình duyệt, hoặc runtime update grace period của Cloudflare. Vì vậy, với tác vụ `gpt-6-luna` 30–120s+, **không được dựa vào sync HTTP giữ im lặng** (xem Phần 4.1).

### 1.7. Cron Triggers, Secrets & CI/CD
- **Cron Triggers:** Khai báo `[triggers] crons = [...]` trong `wrangler.toml`, hàm `scheduled()` trong Worker gọi thẳng vào Durable Object/Container (thay thế hoặc kết hợp `@nestjs/schedule`, tránh việc `@nestjs/schedule` không chạy khi container đang ngủ!).
- **Secrets:** Dùng `wrangler secret put <KEY>` lưu ở Worker, sau đó truyền vào Container thông qua tham số `env` khi gọi `ctx.container.start({ env: { ... } })`. Giới hạn tổng kích thước tất cả biến môi trường: 640,000 bytes.
- **CI/CD:** Dùng `wrangler deploy` (hoặc CLI mới `cf deploy`) trên GitHub Actions / Workers Builds (nhánh production). Lưu ý: Workers Builds cho nhánh preview mặc định chạy `wrangler versions upload` **không** hỗ trợ rollout Container và không tạo Preview URL cho Worker chứa Durable Objects.

### 1.8. Phối hợp với `deploy/maintenance` Worker trên `api.writebuddy.io.vn/*`
- Hiện tại `deploy/maintenance/wrangler.toml` ghi chú rất rõ: cơ chế passthrough `fetch(request)` qua Worker Route chỉ hoạt động khi hostname trỏ về **external origin server** (VPS).
- Khi API chuyển lên Cloudflare Worker/Container, **2 Worker không thể cùng gắn 1 route `api.writebuddy.io.vn/*`** (route cụ thể hơn sẽ đè route rộng hơn). Có 2 cách chuẩn:
  1. **Service Binding (Khuyến nghị nếu muốn tách repo/deploy độc lập):** `writebuddy-maintenance` giữ route `api.writebuddy.io.vn/*`; khi `MAINTENANCE_MODE=false` (hoặc bypass), nó gọi `env.API_SERVICE.fetch(request)` qua **Service Binding** (zero-latency nội bộ, không tốn thêm network hop) sang API Worker.
  2. **Tích hợp trực tiếp vào Edge Gateway Worker:** Gộp logic kiểm tra KV `MAINTENANCE_MODE` vào ngay đầu hàm `fetch()` của API Gateway Worker (đơn giản nhất, giảm 1 Worker cần quản lý).

---

## Phần 2: Phương án B — Native Cloudflare Workers (Hono / Workers + `nodejs_compat`)

### 2.1. Giới hạn Workers Paid (2026)
| Thông số | Giới hạn Workers Paid (2026) | Ghi chú kiểm chứng |
| :--- | :--- | :--- |
| **Bundle Size** | **64 MiB uncompressed** (bỏ giới hạn 10 MB compressed cũ) | Chỉ tính dung lượng `Total Upload` chưa nén |
| **Memory / Isolate** | **128 MB** (cố định cả Free & Paid) | Vượt quá sẽ OOM; không được buffer file upload lớn vào RAM |
| **CPU Time / HTTP Request** | Mặc định **30 giây**, cấu hình tối đa **5 phút** (300,000 ms) | Chỉ tính CPU thực thi; chờ I/O (`fetch`, DB) không tính CPU time |
| **Wall-Clock Time (HTTP)** | **Không giới hạn cứng** khi client còn kết nối | `ctx.waitUntil()` tối đa **30 giây** sau khi response xong |
| **Wall-Clock Time (Cron / Queue / DO Alarm)** | **15 phút** / invocation | Cron CPU time tối đa 15 phút (nếu chu kỳ >= 1 giờ) |
| **Subrequests** | **10,000 / request** (mở rộng tối đa 10M) | Đủ lớn cho mọi API thông thường |
| **Startup Time** | Global scope phải khởi tạo **< 1 giây** | Framework nặng (NestJS DI bootstrap) dễ vượt ngưỡng này |
| **`nodejs_compat`** | **Bật mặc định** từ `compatibility_date >= 2026-08-04` | Bao gồm `node:net`, `node:tls`, `node:dns`, `node:crypto` |

### 2.2. Kết nối MongoDB Atlas từ Native Workers
- **Trạng thái MongoDB Atlas Data API:** Đã chính thức **ngừng hoạt động (Sunset/EOL ngày 30/09/2025)**. Không thể sử dụng.
- **Trạng thái `mongodb` Node driver trên Workers (2026):**
  - **Hoạt động chính thức** nhờ `node:net`, `node:tls` (qua `cloudflare:sockets`) và `node:dns` (`resolveSrv` ánh xạ qua Cloudflare DNS-over-HTTPS `1.1.1.1` nên hỗ trợ chuỗi kết nối `mongodb+srv://`).
  - **Nhược điểm chí mạng của Direct Connection:** Workers **không thể tái sử dụng I/O object (TCP/TLS socket) giữa các request**. Mỗi request mở mới TCP + TLS + SCRAM auth tới MongoDB Atlas tốn **~300 ms overhead** (theo chính tài liệu Cloudflare).
  - **Giải pháp chính thức của Cloudflare:** Bọc `MongoClient` trong một **Durable Object** để giữ kết nối sống xuyên suốt nhiều request, giảm độ trễ query từ **~300 ms xuống ~35 ms** khi warm. Tuy nhiên, kiến trúc này buộc mọi truy vấn DB phải đi qua RPC tới Durable Object (tăng độ phức tạp code và dễ thành điểm nghẽn single-threaded nếu không shard DO theo vùng/tenant).

### 2.3. Thay thế các thành phần đặc thù của `apps/api` trên Native Workers
| Thành phần hiện tại (`apps/api`) | Giải pháp trên Native Workers | Mức độ khó & Rủi ro |
| :--- | :--- | :--- |
| **NestJS 11 + Express** | Viết lại sang **Hono** (nhẹ, chuẩn Web Fetch API, hỗ trợ RPC/Zod) | **Rất cao** (rewrite 20+ modules, guards, pipes, DI) |
| **ImageMagick 7 (`magick`) + YouPass Crawler** | **Không chạy được trên Workers** (không có binary Linux/OS). Phải offload sang **GitHub Actions scheduled job**, Cloudflare Container riêng, hoặc Cloudflare Images / dịch vụ ngoài | **Trung bình** (vì đây là CLI/crawler job, không nằm trong hot path của user) |
| **Upload DOCX/PDF/Ảnh (`multer`, `mammoth`)** | Thay `multer` bằng Web `request.formData()` / stream trực tiếp lên R2 (presigned URL). `mammoth` chạy thuần JS (dùng JSZip) nhưng cần kiểm tra tương thích `Buffer`/stream và giới hạn **128 MB RAM** của isolate | **Trung bình–Cao** (rủi ro OOM với file DOCX/PDF lớn chứa nhiều ảnh) |
| **`@nestjs/throttler`** | **Cloudflare Workers Rate Limiting API** (binding native tại edge) hoặc Durable Objects | **Thấp** (tốt hơn giải pháp in-memory hiện tại) |
| **`@nestjs/event-emitter`** | `ctx.waitUntil()` (tác vụ < 30s), **Cloudflare Queues** (bất đồng bộ, retry, 15 phút), hoặc **Cloudflare Workflows** (multi-step durable) | **Trung bình** (kiến trúc bền vững hơn in-memory event) |
| **`@nestjs/schedule`** | **Cloudflare Cron Triggers** (`scheduled()` handler) | **Thấp** |
| **Sentry (`@sentry/node`)** | Chuyển sang `@sentry/cloudflare` | **Thấp** |

### 2.4. Đánh giá nhanh: Giữ MongoDB Atlas vs Chuyển DB (D1 / Postgres + Hyperdrive)
- **Giữ MongoDB Atlas (Khuyến nghị):** Không phải viết lại schema, truy vấn aggregation, hay migrate dữ liệu production đang chạy.
- **Chuyển sang Cloudflare D1 (SQLite):** Chi phí cực rẻ (25B rows read, 50M rows write, 5 GB storage miễn phí trong Workers Paid), độ trễ đọc cực thấp. **Rủi ro:** Phải thiết kế lại toàn bộ document schema (các bài chấm IELTS lồng nhiều tầng JSON/feedback/criteria) sang mô hình quan hệ SQLite, viết lại toàn bộ tầng repository/ORM (Drizzle), migrate dữ liệu — **không nên gộp chung vào đợt migrate hạ tầng**.
- **Chuyển sang Postgres (Neon/Supabase) + Cloudflare Hyperdrive:** Hyperdrive cung cấp global connection pooling & query caching rất tốt cho Workers (Hyperdrive **không** hỗ trợ MongoDB), nhưng cũng đòi hỏi chuyển đổi toàn bộ từ NoSQL sang SQL tương tự D1.

---

## Phần 3: Phương án C — Kiến trúc Hybrid (Workers Edge Gateway + Workflows/Queues + Cloudflare Containers)

Mô hình kết hợp thế mạnh của cả hai thế giới, phù hợp nhất với lộ trình tiến hóa của WriteBuddy:

```text
Client (apps/web)
   │
   ▼
[Cloudflare Edge Gateway Worker] (api.writebuddy.io.vn/*)
   ├── 1. Maintenance check (KV / tích hợp logic deploy/maintenance)
   ├── 2. Edge Rate Limiting (Workers Rate Limiting API)
   ├── 3. Webhook Ingestion (Clerk Svix / SePay — verify raw body ngay tại Edge -> đẩy vào Queue)
   ├── 4. Grading Submit -> Kích hoạt [Cloudflare Workflows] (chạy gọi OpenAI/DeepSeek 30-120s+ không lo timeout, auto-retry, lưu kết quả vào DB/Container)
   └── 5. Proxy các API NestJS còn lại -> [Durable Object] -> [Cloudflare Container: apps/api (NestJS + ImageMagick + MongoDB pool bền vững)]
```

- **Ưu điểm nổi bật:**
  - **Không phải rewrite NestJS** ngay lập tức: 100% business logic, `mongodb` connection pool, `mammoth`, `ImageMagick` tiếp tục chạy ổn định trong Container.
  - **Giải quyết triệt để điểm yếu của Container:** Các endpoint nhẹ (health, maintenance, rate-limit, webhook verify) không đánh thức container khi container đang ngủ; các tác vụ AI dài (`gpt-6-luna`) được **Cloudflare Workflows** điều phối bền bỉ (unlimited wall-clock per step, không mất trạng thái khi container restart/rollout).
  - **Tối ưu chi phí:** Container chỉ cần cấu hình `basic` (1 GiB RAM) và có thể scale-to-zero hoặc chạy 1 instance gọn nhẹ, trong khi Edge Gateway, Workflows và Queues gần như nằm trọn trong định mức miễn phí của gói $5/tháng.

---

## Phần 4: Danh sách Dealbreakers & Cách xử lý Bắt buộc

### 4.1. Dealbreaker #1: Timeout 100s–125s khi chấm bài IELTS (`gpt-6-luna`, 30–120s+)
- **Bản chất:** Cloudflare Proxy Read Timeout mặc định là **125s** (lỗi `524` với origin ngoài); dù Worker trực tiếp không có giới hạn wall-clock cứng khi stream, kết nối HTTP đồng bộ giữ im lặng >60–120s vẫn dễ đứt do mạng di động/ISP VN, trình duyệt, hoặc container rollout.
- **So sánh 3 hướng xử lý:**
  1. **Giữ Sync HTTP chờ 1 cục JSON (LOẠI BỎ):** Rủi ro cao gặp lỗi `524`/connection reset, giữ chặt container + memory, trải nghiệm kém.
  2. **SSE Streaming (`text/event-stream`):** Gửi heartbeat/progress chunk mỗi 5–10s giữ kết nối sống; Worker hỗ trợ streaming không giới hạn wall-clock. **Nhược điểm:** Nếu user rớt mạng giữa chừng hoặc reload trang, mất luồng nhận kết quả nếu không có cơ chế lưu DB + resume.
  3. **Async Job Polling / SSE kết hợp Cloudflare Workflows (KHUYẾN NGHỊ):**
     - `POST /grading/submit` trả về `202 Accepted` + `jobId` trong < 300 ms.
     - **Cloudflare Workflows** (mỗi step không giới hạn wall-clock, tự động retry khi OpenAI/DeepSeek rate-limit hoặc timeout, trạng thái lưu bền bỉ) gọi AI và cập nhật kết quả vào MongoDB.
     - Frontend `apps/web` poll `GET /grading/:id/status` (hoặc mở SSE nhẹ) để hiển thị tiến trình và kết quả. Triệt tiêu 100% lỗi `524` và lỗi mất bài khi user chuyển tab/mất mạng.

### 4.2. Dealbreaker #2: MongoDB Atlas Network Access khi bỏ VPS IP tĩnh `116.118.9.81`
- **Bản chất:** Cloudflare Containers và Workers dùng dải IP egress động toàn cầu, không có IP tĩnh ở gói Workers Paid.
- **Các phương án xử lý theo mức độ ưu tiên cho WriteBuddy:**
  1. **Ngắn hạn / Thực tế cho MVP–Growth:** Mở IP Access List `0.0.0.0/0` trên MongoDB Atlas **kết hợp bắt buộc** các lớp bảo vệ bù đắp:
     - Mật khẩu SCRAM-SHA-256 độ dài >= 32 ký tự lưu trong `wrangler secret` (xoay vòng định kỳ).
     - Bắt buộc **TLS 1.2+** (`tls=true` trong URI).
     - Nguyên tắc tối thiểu đặc quyền (**Least Privilege DB User**): chỉ cấp quyền `readWrite` trên đúng database của WriteBuddy, tách biệt hoàn toàn user dev/staging/prod.
     - Bật **MongoDB Atlas Alerting** cảnh báo đăng nhập bất thường.
  2. **Nếu yêu cầu bảo mật chặt (không mở `0.0.0.0/0`):** Định tuyến outbound TCP qua một **Static Egress Proxy** (ví dụ: QuotaGuard Shield ~$19–$29/tháng hoặc giữ một micro-VPS $4/tháng làm WireGuard/SOCKS5 relay). Tuy nhiên cách này thêm single point of failure và tăng độ trễ — cần cân nhắc kỹ với bài toán bảo mật thực tế.

### 4.3. Dealbreaker #3: Raw Body Verification cho Clerk (`svix`) & SePay Webhook
- **Bản chất:** Xác thực chữ ký HMAC (`svix` của Clerk và header/body signature của SePay) đòi hỏi **chính xác chuỗi bytes gốc (`rawBody`)** trước khi JSON parse.
- **Lưu ý khi chuyển qua Cloudflare Worker -> Container:**
  - Nếu Worker đọc `await request.json()` trước khi forward, stream body sẽ bị tiêu thụ (`Body already used`) hoặc JSON bị re-serialize làm sai chữ ký!
  - **Cách xử lý chuẩn:**
    - *Nếu verify tại Container (Phương án A):* Worker forward nguyên `request` (hoặc `request.clone()`) nguyên trạng byte-for-byte sang `container.getTcpPort(9001).fetch(request)`, giữ nguyên header `svix-id`, `svix-timestamp`, `svix-signature`, `Authorization`.
    - *Nếu verify tại Edge Gateway Worker (Phương án C):* Dùng `const rawBody = await request.text()` để verify chữ ký bằng Web Crypto API (`crypto.subtle`) hoặc `@clerk/backend` ngay tại Edge, sau đó đẩy payload đã xác thực vào Cloudflare Queue hoặc forward với `new Request(url, { method, headers, body: rawBody })`.

### 4.4. Dealbreaker #4: Phối hợp `deploy/maintenance` Worker khi API nằm trên Cloudflare
- Không thể gắn cùng lúc `writebuddy-maintenance` và `writebuddy-api` lên cùng route `api.writebuddy.io.vn/*`.
- **Cách xử lý chuẩn:**
  - **Cách 1 (Khuyến nghị — gọn nhất):** Gộp logic maintenance (~100 dòng JS) đọc cờ `MAINTENANCE_MODE` từ **Cloudflare KV** trực tiếp vào đầu Edge Gateway Worker của `api.writebuddy.io.vn/*` (chỉnh bật/tắt tức thì qua KV không cần redeploy).
  - **Cách 2 (Giữ tách repo `deploy/maintenance`):** Giữ `writebuddy-maintenance` gắn route `api.writebuddy.io.vn/*`, thay dòng `fetch(request)` (origin passthrough) bằng **Service Binding** `env.WRITEBUDDY_API.fetch(request)` trỏ tới Worker của API.

---

## Phần 5: Bảng So sánh Tổng hợp & Ước tính Chi phí Hàng tháng (USD)

### 5.1. Bảng So sánh Phương án A, B, C và VPS Hiện tại

| Tiêu chí | VPS Hiện tại (`116.118.9.81` + Caddy) | Phương án A: Cloudflare Containers (Full NestJS) | Phương án B: Native Cloudflare Workers (Rewrite Hono) | Phương án C: Hybrid (Edge Gateway + Workflows + Containers) |
| :--- | :--- | :--- | :--- | :--- |
| **Giữ nguyên NestJS + ImageMagick** | 100% | **100%** (dùng lại `apps/api/Dockerfile` gần như nguyên vẹn) | **0%** (phải rewrite toàn bộ + tách ImageMagick ra ngoài) | **95–100%** (giữ NestJS trong Container, tách dần biên ra Workers) |
| **Độ phức tạp Code / Migrate** | Không đổi | **Thấp–Trung bình** (thêm Worker + DO wrapper + sửa async grading) | **Rất cao** (rewrite 20+ modules, DO pool cho MongoDB, đổi upload/PDF) | **Trung bình** (Pha 1 giống A, Pha 2 thêm Workflows/Queues/Edge GW) |
| **Rủi ro kỹ thuật** | Thấp (đã chạy ổn định, nhưng single point of failure VPS) | **Thấp–Trung bình** (cold start 2–5s, MongoDB `0.0.0.0/0`, ephemeral disk) | **Cao** (128 MB RAM OOM với DOCX/PDF, MongoDB DO bottleneck, regression lớn) | **Thấp–Trung bình** (kiểm soát tốt timeout 125s & bảo vệ container khỏi traffic rác) |
| **Thời gian triển khai ước tính** | 0 ngày | **1–2 tuần** | **5–8 tuần** | **Pha 1: 1–2 tuần**; **Pha 2: +2–3 tuần** |
| **Hiệu năng & Độ trễ tại VN** | Rất thấp (~10–25 ms nội địa) | Trung bình–Tốt (~35–65 ms từ APAC PoP; cold start 2–5s nếu scale-to-zero) | **Rất tốt tại Edge** (<20 ms Edge; +35 ms DO->Atlas warm) | **Tốt** (Edge <20 ms cho auth/limit/maintenance; ~35–65 ms cho API Container) |
| **Vận hành & CI/CD** | Thủ công (SSH, Docker, Caddy, tự vá OS, tự scale) | **Rất tốt** (1 hệ sinh thái Cloudflare, `wrangler deploy`, auto-TLS, scale-to-zero) | **Xuất sắc** (Zero server, instant deploy, global scale) | **Rất tốt** (Đồng nhất toàn bộ Web + API + R2 + Maintenance trên Cloudflare) |
| **Xử lý chấm bài AI dài (30–120s+)** | Dễ đứt nếu qua CF Proxy 125s (`524`) | Vẫn cần đổi sang SSE / Async Job | Bắt buộc dùng Workflows / SSE | **Giải quyết triệt để** nhờ Cloudflare Workflows (unlimited wall-clock/step) |

### 5.2. Ước tính Chi phí Hàng tháng (USD) — Không bao gồm MongoDB Atlas & OpenAI/DeepSeek

**Giả định tải:**
- **Mức MVP (20,000 req/tháng):** ~670 req/ngày, ~600 lượt chấm AI/tháng (60s I/O wait + 0.5s CPU/lượt), egress ~5 GB/tháng. Container scale-to-zero (`inactivityTimeout = 5 phút`) ước tính thức ~4 giờ/ngày = **120 giờ/tháng**; kịch bản Always-On = **730 giờ/tháng**.
- **Mức Tăng trưởng (200,000 req/tháng):** ~6,700 req/ngày, ~6,000 lượt chấm AI/tháng, egress ~50 GB/tháng. Container chạy 2× `basic` tổng **1,000 instance-giờ/tháng** (hoặc 1× `standard-1` always-on 730 giờ/tháng).

| Phương án | Chi phí MVP (5k–20k req/tháng) | Chi phí Tăng trưởng (~200k req/tháng) | Chi tiết cấu thành chi phí chính |
| :--- | :---: | :---: | :--- |
| **VPS Hiện tại** *(ước tính tham chiếu)* | ~$10 – $20 / tháng | ~$15 – $30 / tháng | Cố định theo gói VPS (chưa có hóa đơn thực tế trong repo) |
| **Phương án A — Containers (`basic` scale-to-zero)** | **~$6 / tháng** | **~$17 / tháng** *(2× `basic`, 1,000h)* | Base $5 + RAM vượt 25 GiB-h ($0.86 MVP / $8.78 Growth) + Disk ($0.07 / $0.96) + CPU ($0 / $1.55) + DO ($0 / $0.63). Egress 5–50 GB < 500 GB miễn phí. |
| **Phương án A — Containers (Always-On)** | **~$12 / tháng** *(1× `basic`, 730h)* | **~$34 / tháng** *(1× `standard-1`, 730h)* | Base $5 + RAM 730h (`basic`: $6.35; `standard-1` 4 GiB: $26.06) + Disk ($0.69 / $1.42) + CPU ($0 / $1.55). Không bị cold start. |
| **Phương án B — Native Workers** | **$5 / tháng** | **$5 – $8 / tháng** | Nằm trọn trong định mức Workers Paid $5 (10M req, 30M CPU ms, 1M DO req, 400k DO GB-s, 500k Workflow steps, 1M Queue ops). |
| **Phương án C — Hybrid** | **~$5.5 – $6 / tháng** *(scale-to-zero)* | **~$10 – $14 / tháng** *(Workers + 1× `basic` ~500h)* | Base $5 (Workers/Workflows/Queues trong định mức) + Container `basic` giảm thời gian thức nhờ offload Edge Gateway & AI Workflows. |

---

## Câu hỏi mở cần Planner / Chief quyết định trước khi thiết kế chi tiết

1. **Ngân sách & Cold Start:** Ở giai đoạn MVP, team chấp nhận cold start **2–5 giây** để trả ~$6/tháng (scale-to-zero) hay muốn giữ 1 container `basic` **always-on** (~$12/tháng) để triệt tiêu cold start?
2. **Bảo mật MongoDB Atlas:** Team chấp nhận mở `0.0.0.0/0` kèm TLS + SCRAM-SHA-256 mạnh + Least Privilege User + Atlas Alerting, hay bắt buộc phải giữ static egress IP (tốn thêm proxy ~$19–$29/tháng hoặc micro-VPS relay)?
3. **Phạm vi Pha 1 cho luồng chấm bài (`gpt-6-luna`):** Team muốn chuyển sang **Async Job + Cloudflare Workflows** ngay trong Pha 1 (đòi hỏi cập nhật nhẹ UI polling trên `apps/web`), hay tạm dùng **SSE Streaming** để hạn chế sửa frontend?
4. **ImageMagick & YouPass Crawler:** Có tách các lệnh CLI crawl (`crawl:youpass-*`, `crawl:writing-questions`) ra khỏi container production (chạy bằng GitHub Actions / máy local) để làm gọn Docker image không, hay giữ nguyên trong container Cloudflare?

---

## Tài liệu Nguồn Chính thức (Kiểm chứng ngày 2026-12-18)

1. **Cloudflare Containers Overview & Architecture:**
   - https://developers.cloudflare.com/containers/
   - https://developers.cloudflare.com/containers/concepts/architecture/
   - https://developers.cloudflare.com/containers/faq/
2. **Cloudflare Containers Pricing, Limits, Placement & Scaling:**
   - https://developers.cloudflare.com/containers/platform/pricing/
   - https://developers.cloudflare.com/containers/platform/limits/
   - https://developers.cloudflare.com/containers/concepts/placement/
   - https://developers.cloudflare.com/containers/configuration/scaling-and-routing/
   - https://developers.cloudflare.com/containers/configuration/outbound-traffic/
   - https://developers.cloudflare.com/containers/examples/cron/
   - https://developers.cloudflare.com/containers/examples/env-vars-and-secrets/
3. **Cloudflare Workers Limits, Pricing, Node.js Compat & Bindings:**
   - https://developers.cloudflare.com/workers/platform/limits/
   - https://developers.cloudflare.com/workers/platform/pricing/
   - https://developers.cloudflare.com/workers/runtime-apis/nodejs/
   - https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
   - https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
   - https://developers.cloudflare.com/workers/configuration/routing/routes/
   - https://developers.cloudflare.com/workers/configuration/cron-triggers/
   - https://developers.cloudflare.com/workers/configuration/secrets/
4. **Databases (MongoDB, Hyperdrive, D1), Durable Objects, Workflows & Queues:**
   - https://developers.cloudflare.com/workers/databases/connecting-to-databases/
   - https://developers.cloudflare.com/workers/databases/third-party-integrations/mongodb/
   - https://developers.cloudflare.com/durable-objects/platform/pricing/
   - https://developers.cloudflare.com/workflows/reference/limits/
   - https://developers.cloudflare.com/workflows/reference/pricing/
   - https://developers.cloudflare.com/queues/platform/limits/
   - https://developers.cloudflare.com/queues/platform/pricing/
   - https://developers.cloudflare.com/d1/platform/pricing/
   - https://developers.cloudflare.com/hyperdrive/
5. **Cloudflare Error 524 (Proxy Read Timeout):**
   - https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/
6. **MongoDB Atlas Data API Deprecation / EOL (30/09/2025):**
   - https://www.mongodb.com/docs/atlas/app-services/data-api/
