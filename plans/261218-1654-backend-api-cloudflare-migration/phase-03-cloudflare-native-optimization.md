# Phase 03: Backlog Tối ưu Cloudflare-Native Hậu Migrate (Sau khi Production Ổn định)

- **Mục tiêu:** Giải quyết triệt để các giới hạn kiến trúc còn lại của mô hình Always-On Single Container (HTTP sync 30–240s dễ đứt trên 4G/rollout, fire-and-forget trong RAM, trạng thái in-memory khóa cứng ở 1 replica, chi phí Always-On $12/tháng) để mở khóa **Scale-to-Zero (~$6/tháng)** hoặc **Horizontal Scaling (Multi-DO)** và tự động hóa YouPass crawler ngoài container production.
- **Trạng thái:** **Backlog tách biệt hậu migrate** — **TUYỆT ĐỐI KHÔNG** gộp vào đợt cutover hạ tầng (Phase 00–02). Chỉ khởi động sau khi Phase 02 chạy ổn định trên production tối thiểu **1–2 tuần**.
- **Thời lượng dự kiến:** 2–3 tuần (chia thành 4 workstream độc lập, có thể làm lần lượt theo mức độ ưu tiên thực tế).

---

## 1. Kiến trúc Mục tiêu Sau Phase 03 (Hybrid Cloudflare-Native)

```mermaid
flowchart LR
  Client["apps/web (CF Static Assets)"] --> Edge["Edge Gateway + Maintenance<br/>Workers Rate Limiting API + Webhook Verify"]

  Edge -- "POST /grading* -> 202 jobId" --> WF["Cloudflare Workflows<br/>(Durable AI Grading & Remove-Watermark<br/>Unlimited Wall-Clock + Auto-Retry)"]
  Edge -- "POST /clerk-webhook & /payment/webhook/sepay" --> Q["Cloudflare Queues<br/>(Webhooks, Auto-Email, TrackingStats)"]
  Edge -- "CRUD APIs" --> Pool["Stateless CF Container Pool<br/>(Scale-to-Zero ~$6/mo OR Multi-DO 2-3x basic)"]

  WF --> OpenAI["OpenAI / DeepSeek"]
  WF --> Atlas["MongoDB Atlas SG"]
  Q --> Atlas
  Q --> Resend["Resend / Discord"]
  Pool --> Atlas
  GH["GitHub Actions (workflow_dispatch / cron)"] --> YouPass["YouPass Crawler + ImageMagick 7"] --> R2["Cloudflare R2 + Atlas"]
```

---

## 2. 4 Workstream Độc lập Hậu Migrate

### Workstream 3A — Async Job (`202 Accepted`) + Cloudflare Workflows cho `/grading*` & `/remove-watermark`
- **Bài toán giải quyết:** Triệt tiêu 100% rủi ro rớt mạng di động 4G, container rollout cắt ngang bài chấm `gpt-6-luna` (30–240s+) hoặc `remove-watermark` GPT Image 2 (180s), và tránh user bấm chấm lại gây trừ đôi quota / tốn đôi chi phí API.
- **Thay đổi dự kiến (cần plan con riêng khi kích hoạt vì chạm `packages/contracts` + `apps/web`):**
  1. `packages/contracts`: bổ sung schema `GradingJobStatusResponse` (`queued | extracting | grading | completed | failed`), giữ tương thích ngược bằng versioning hoặc feature flag.
  2. `apps/api`: `POST /grading`, `POST /grading/from-file`, `POST /grading/full-test`, `POST /admin/questions/:id/remove-watermark` tạo bản ghi job + reserve quota, kích hoạt **Cloudflare Workflow**, trả ngay `202 Accepted` + `jobId` (`< 300ms`). Endpoint `GET /grading/jobs/:jobId` trả tiến trình & kết quả.
  3. **Cloudflare Workflow (`deploy/cloudflare-api`):** chia thành các durable step (`extract-file` → `call-openai` → `persist-result` → `enqueue-post-grade`, failure handler `release-quota`) với retry có kiểm soát cho lỗi 429/5xx OpenAI.
  4. `apps/web`: cập nhật `api-client.ts` và UI chấm bài sang polling `GET /grading/jobs/:jobId` (kèm resume khi user reload trang).
- **Failure Modes cần khóa khi lập plan con:** Double-charge quota khi step retry (bắt buộc idempotency key theo `jobId`); file upload 10 MB cần đẩy tạm lên R2 presigned/ephemeral prefix (TTL 1h) thay vì nhét base64 vào Workflow payload.

### Workstream 3B — Cloudflare Queues cho Background Jobs & Edge Webhooks
- **Bài toán giải quyết:** Loại bỏ hoàn toàn 5 luồng fire-and-forget dễ đứt ngang khi Container ngủ/restart (`TrackingStatsService`, `autoSendSingleReport`/`autoSendFullTestReport`, `sendPaymentReceipt`, `LeaderboardService.refreshCache`, Clerk/SePay webhook ingestion).
- **Thay đổi dự kiến:**
  1. **Cloudflare Queues** (`writebuddy-events-queue` + Dead Letter Queue `writebuddy-events-dlq`):
     - `grading.completed` → consumer cập nhật `user_progress_stats` và gửi email Resend (idempotent theo `submissionId`, giữ nguyên cơ chế chống gửi trùng của `GradingEmailService`).
     - `payment.completed` → consumer gửi biên lai thanh toán Resend.
     - `clerk.user_created` → Edge verify Svix `rawBody` bằng Web Crypto API (`crypto.subtle`) ngay tại Worker → đẩy Queue → gửi Discord (không đánh thức Container).
  2. **Edge Rate Limiting:** chuyển rate-limit thô (60 req/60s theo IP) lên **Cloudflare Workers Rate Limiting API** tại Edge Gateway để chặn bot trước khi chạm Container.
- **Failure Modes cần khóa:** Delivery at-least-once của Queues đòi hỏi mọi consumer phải idempotent (dùng unique key trong MongoDB `grading_email_sent_log`, `sepayId`, `submissionId`).

### Workstream 3C — Tách Stateful Payment SSE & `ExpireOrdersScheduler` → Mở khóa Scale-to-Zero (~$6/tháng) hoặc Multi-DO
- **Bài toán giải quyết:** `PaymentEventService` (in-memory `Map`), `LeaderboardCacheService` (in-memory `Map`) và `ExpireOrdersScheduler` (`@Cron('* * * * *')`) hiện khóa cứng Container ở 1 Primary DO Always-On (~$12/tháng).
- **Thay đổi dự kiến:**
  1. **Tách Payment SSE khỏi Container:** Tạo **PaymentRoom Durable Object** nhẹ (1 DO/orderId hoặc 1 DO điều phối nhẹ, miễn phí trong hạn mức Workers Paid) nhận push từ webhook SePay và phát SSE/WebSocket tới `checkout.tsx` — hoàn toàn độc lập với Container NestJS.
  2. **Đổi `ExpireOrdersScheduler` sang Lazy Expiry + Cron thưa:**
     - Mọi truy vấn đọc/webhook trên `orders` kiểm tra trực tiếp `expiresAt > now` (lazy expiry).
     - Dọn rác batch bằng Cloudflare Cron Trigger mỗi 15–60 phút (thay vì 1 phút) hoặc chạy trong Worker nhỏ gọi thẳng Atlas/DO.
  3. **Chuyển `LeaderboardCacheService` sang Cloudflare KV / Cache API** (TTL 300–600s).
  4. **Chuyển 3 cron ngày (`00:05`, `00:30`, `09:00`)** sang Cloudflare Cron Triggers gọi endpoint internal có xác thực secret trên API.
  5. **Lựa chọn chế độ vận hành mới:**
     - *Tối ưu chi phí (MVP):* Tắt keep-warm `*/5m`, giảm `setInactivityTimeout(5m)` → chi phí giảm từ ~$12/tháng xuống **~$5.5–$6/tháng** (chấp nhận cold-start `<= 5s`).
     - *Tối ưu chịu tải (Growth):* Bật pool **2–3 Container DO** (`instance-0 .. instance-(N-1)`) cân bằng tải ngang không sợ mất SSE hay lệch cache.

### Workstream 3D — GitHub Actions Workflow cho YouPass ImageMagick Crawler
- **Bài toán giải quyết:** Phase 01 đã tách `imagemagick*` khỏi production container `production-cf` và tắt `ENABLE_ONLINE_CRAWL=false`. Workstream 3D đưa trải nghiệm vận hành crawl của admin về mức 1-click an toàn.
- **Thay đổi dự kiến:**
  1. Tạo `.github/workflows/crawl-youpass.yml` (`runs-on: ubuntu-latest`, trigger `workflow_dispatch` + tùy chọn `schedule` hàng tuần):
     - Cài `imagemagick` (hoặc chạy target `production` của `apps/api/Dockerfile`).
     - Truyền secrets `MONGODB_URI`, `MONGODB_DB_NAME=writebuddy`, `R2_*`, `OPENAI_API_KEY`.
     - Chạy `pnpm --filter @writebuddy/api run crawl:youpass-task1` / `crawl:youpass-task2` / `crawl:writing-questions` với `-limit memory 512MiB` an toàn trên runner 7 GB RAM của GitHub.
     - Gửi báo cáo kết quả crawl lên Discord.
  2. *(Tùy chọn)* Cho phép Admin UI kích hoạt GitHub Actions `workflow_dispatch` thông qua endpoint proxy nhỏ (không chạy `magick` trong Container).

---

## 3. Tiêu chí Kích hoạt & Đánh giá Phase 03

| Workstream | Tín hiệu kích hoạt từ Production (Data-Driven Trigger) | Ưu tiên khuyến nghị |
| :--- | :--- | :---: |
| **3D — YouPass Crawler Workflow** | Ngay sau khi Phase 02 ổn định và team content cần chạy đợt crawl YouPass mới | **P1 (Nhanh nhất, ~1 ngày)** |
| **3A — Async Grading Workflows** | Ghi nhận > 1% lỗi đứt kết nối/timeout khi user chấm bài trên 4G hoặc muốn deploy không ảnh hưởng bài đang chấm | **P1 (Giá trị UX cao nhất)** |
| **3B — Cloudflare Queues** | Muốn loại bỏ hoàn toàn nguy cơ rớt email báo điểm / stale `user_progress_stats` khi rollout | **P2** |
| **3C — Stateless SSE & Scale-to-Zero / Multi-DO** | Khi muốn giảm hóa đơn xuống ~$6/tháng hoặc traffic Growth vượt năng lực 1 container `basic`/`standard-1` | **P2 / Theo tăng trưởng** |
