# Quyết định Kiến trúc (ADR): Migrate Backend/API WriteBuddy (`apps/api`) từ VPS lên Cloudflare

- **Ngày lập:** 2026-12-18
- **Tác giả:** Brainstormer (WriteBuddy) — CTO-level Advisor
- **Tài liệu đầu vào đã kiểm chứng:**
  - [backend-api-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/backend-api-audit.md)
  - [cloudflare-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/cloudflare-platform-research.md)
  - Đối chiếu trực tiếp mã nguồn: `deploy/vps-docker-compose.yml`, `deploy/maintenance/src/worker.js`, `deploy/maintenance/wrangler.toml`, `.github/workflows/deploy-api.yml`, `.github/workflows/vps-maintenance.yml`, `apps/api/Dockerfile`, `apps/api/src/payment/sepay-public-webhook.controller.ts`, `apps/api/src/payment/payment.controller.ts`, `apps/api/src/payment/payment-event.service.ts`, `apps/api/src/notification/clerk-webhook.controller.ts`, `apps/api/src/scheduler/subscription-lifecycle.scheduler.ts`, `apps/api/src/grading/grading-openai-runtime.ts`, `apps/api/src/admin/admin-writing-questions.controller.ts`, `apps/web/src/app/api-client.ts`, `docs/deployment-guide.md`.
- **Trạng thái:** Chờ Chủ sở hữu (Anh Vinh) xác nhận 4 quyết định cốt lõi trước khi bàn giao sang `Planner (WriteBuddy)` lập `plan.md`.

---

## 1. Kết luận & Hợp đồng Kiến trúc (Executive Verdict & Contract)

### Kết luận Chốt nhanh
- **Phương án khuyến nghị (đơn giản nhất nhưng đáp ứng đủ yêu cầu an toàn & mở rộng):** **Phương án C — Kiến trúc Hybrid theo lộ trình 3 bước (`Pha 0 → Pha 1 → Pha 2`)**, trong đó:
  - **Pha 0 (Dọn P0 & Cutover DB — 2–4 ngày):** Xóa/khóa lỗ hổng P0 `POST /sepay-payment`, migrate MongoDB từ VPS sang **MongoDB Atlas APAC/Singapore (`ap-southeast-1`)**, chạy soak test 24–48h ngay trên VPS hiện tại.
  - **Pha 1 (Cutover Compute không sửa business logic — 1–1.5 tuần):** Triển khai nguyên `apps/api/Dockerfile` lên **Cloudflare Containers (`1× basic`, Always-On Single Primary Durable Object, `regions: ["APAC"]`)**, nối sau `writebuddy-maintenance` bằng **Service Binding**, giữ nguyên Sync HTTP cho `/grading` (0 breaking change với `apps/web` & `packages/contracts`), chuyển CI/CD sang GitHub-hosted `ubuntu-latest` + `wrangler deploy`. Rollback về VPS Caddy trong **< 30 giây, không mất dữ liệu**.
  - **Pha 2 (Tối ưu Cloudflare-Native — 2–3 tuần, tách riêng sau khi Pha 1 ổn định):** Chuyển `/grading*` sang **Async Job (`202 Accepted`) + Cloudflare Workflows + UI polling**, đẩy Edge Rate Limiting & Webhook verify lên Edge Gateway, tách stateful Payment SSE/cron 1 phút để mở khóa **Scale-to-Zero (~$6/tháng)** hoặc **Horizontal Scaling**, và tách ImageMagick YouPass crawler ra GitHub Actions/local.

### Hợp đồng Brainstorm (Brainstorm Contract)
- **Outcome:** Toàn bộ backend `apps/api` (`api.writebuddy.io.vn`) và cơ sở dữ liệu MongoDB chạy trên hạ tầng managed (MongoDB Atlas Singapore + Cloudflare), loại bỏ single-point-of-failure VPS `116.118.9.81`, đóng lỗ hổng P0 thanh toán, và duy trì 100% tính năng sản phẩm hiện hữu.
- **Constraints:** Zero data loss; đường rollback < 30 giây ở chặng cắt compute; 0 breaking change với `apps/web` và `packages/contracts` trong Pha 1; bảo toàn nguyên vẹn `rawBody` cho Clerk Svix webhook; phù hợp ngân sách MVP → Growth (20k → 200k req/tháng).
- **Non-goals (trong Pha 0 & Pha 1):** Không rewrite NestJS 11 sang Hono/Native Workers; không chuyển MongoDB sang Cloudflare D1 hay Postgres/Hyperdrive; không đổi contract UI chấm bài sang Async Polling cùng lúc với đợt chuyển hạ tầng; không chạy multi-replica API ở Pha 1.
- **Acceptance Criteria:**
  1. **Pha 0 (DB):** VPS `apps/api` chạy ổn định trên MongoDB Atlas Singapore 24–48h, khớp số lượng document & indexes trên ~15 collections, `POST /sepay-payment` không còn public không xác thực.
  2. **Pha 1 (Compute):** `api.writebuddy.io.vn` phục vụ qua `writebuddy-maintenance` (Service Binding) → API Gateway Worker → Always-On `1× basic` Container (`APAC`); vượt qua smoke test đầy đủ (Clerk Auth, `/grading`, `/grading/full-test`, `/grading/from-file`, Payment SePay + SSE, `/clerk-webhook` Svix, Maintenance KV toggle, 4 crons); diễn tập rollback về VPS Caddy thành công trong < 30 giây.
- **Better Approaches (so với đề xuất sơ bộ trong `cloudflare-platform-research.md`):**
  - Báo cáo research trước đó đề xuất làm **Scale-to-Zero (~$6/tháng) + ép chuyển Async Workflows ngay trong Pha 1** và chưa tách chặng migrate MongoDB khỏi VPS. Hướng đi vượt trội hơn là **Tách Cutover DB khỏi Cutover Compute (Pha 0 → Pha 1)**, chạy **Always-On `1× basic` (+$6/tháng)** và **giữ Sync HTTP ở Pha 1**, giúp giảm ~60–70% khối lượng code thay đổi ở đợt cutover đầu tiên, giữ nguyên khả năng rollback 30 giây về VPS, và triệt tiêu rủi ro gãy Payment SSE / cron 1 phút / email nền.

---

## 2. Phản biện Các Giả định Cốt lõi (Challenged Assumptions)

Trước khi chọn giải pháp, 4 giả định ngầm từ đề xuất ban đầu đã bị chất vấn trực diện bằng chứng cứ trong mã nguồn:

| # | Giả định ban đầu | Phản biện dựa trên chứng cứ thực tế | Tác động tới quyết định kiến trúc |
| :---: | :--- | :--- | :--- |
| **1** | "`apps/api` đã dùng MongoDB Atlas nên chỉ cần chuyển Docker compute lên Cloudflare và xử lý IP allowlist." | **SAI.** `deploy/vps-docker-compose.yml#L19-L29` và `docs/deployment-guide.md#L107` cho thấy `mongo:7` đang self-hosted ngay trên VPS `116.118.9.81` (`MONGODB_URI=mongodb://mongodb:27017`). | Bắt buộc tách thành **Cutover 2 chặng (DB trước trên VPS → Compute sau)**. Không thể ngắt VPS trước khi migrate MongoDB. |
| **2** | "Chạy Scale-to-Zero (~$6/tháng) ngay ở Pha 1 để tiết kiệm tiền nhất." | **TỐI ƯU HÓA SỚM.** `apps/api` có `@Cron('* * * * *')` (mỗi 1 phút), `@Sse('payment/orders/:id/stream')` in-memory `Map` (16 phút), `EventEmitter2` async (`TrackingStatsService`), và fire-and-forget email (`autoSendAfterGrade`). Dùng Cron Trigger 1 phút sẽ khiến container thức 24/7 (tốn tiền y hệt Always-On); còn tắt nó để ngủ sẽ làm hỏng thanh toán realtime, cron, email và ép chạy lại `EnsureIndexesService` (~15 collections) mỗi lần wake 2–5s. | Chấp nhận **+$6/tháng** (Always-On `1× basic` ≈ **$12/tháng**) ở Pha 1 để đạt **0 sửa code business**, 0 cold start, 0 regression. Chỉ bật Scale-to-Zero ở Pha 2 sau khi đã tách state. |
| **3** | "Bắt buộc phải đổi `POST /grading` sang Async Job + Cloudflare Workflows ngay trong Pha 1 vì sợ Cloudflare Error 524 (125s)." | **NHẦM PHẠM VI 524 & GỘP RỦI RO.** Theo Cloudflare Docs 2026, Error 524 (125s) áp dụng cho Proxy → *external origin*; luồng `Worker → DO → Container` không có giới hạn wall-clock cứng. Ngược lại, ép đổi `POST /grading*` sang `202 Accepted` ngay Pha 1 sẽ buộc sửa đồng loạt `packages/contracts`, `apps/api` (quota reserve/release), và `apps/web/src/app/api-client.ts`, **phá hủy đường rollback 30 giây về VPS** (do lệch API contract). | **Giữ Sync HTTP ở Pha 1**, tách **Async Job + Cloudflare Workflows sang Pha 2**. Pha 1 chỉ làm Infrastructure Migration thuần túy. |
| **4** | "Migrate lên Cloudflare sẽ rẻ hơn VPS ngay và chỉ cần đổi lệnh deploy sang `wrangler`." | **CHƯA TÍNH ĐỦ TCO & RUNNER VPS.** VPS hiện gánh miễn phí cả MongoDB trong cùng gói ($10–$20/tháng). Khi tách lên Atlas Singapore (Flex ~$8–$30 hoặc M10 ~$57) + Cloudflare Always-On (~$12), tổng TCO tháng có thể **tương đương hoặc cao hơn VPS đơn lẻ**, đổi lấy managed DB (replica set, backup) + loại bỏ vận hành OS/Docker/Caddy. Ngoài ra `.github/workflows/deploy-api.yml` đang chạy `runs-on: [self-hosted, Linux, X64]` — nếu runner nằm trên chính VPS thì tắt VPS sẽ **làm chết CI/CD**. | Trình bày minh bạch **TCO đầy đủ (Compute + DB)** cho Anh Vinh; bắt buộc xác minh vị trí runner và chuyển CI sang `ubuntu-latest` trước khi hủy VPS. |

---

## 3. So sánh 3 Phương án Kiến trúc Khác biệt

Ba phương án kiến trúc thực sự khác nhau về mô hình vận hành và mức độ can thiệp mã nguồn:

- **Phương án A (Cloudflare Containers Thuần — Lift-and-Shift):** Đưa nguyên container NestJS (`apps/api/Dockerfile`) lên Cloudflare Containers (`1× basic` Always-On, `APAC`) sau Worker proxy mỏng; giữ nguyên toàn bộ kiến trúc bên trong NestJS dài hạn.
- **Phương án B (Native Cloudflare Workers — Full Rewrite sang Hono):** Viết lại toàn bộ 26 modules / 19 controllers từ NestJS + Express sang Hono chạy trực tiếp trên Workers isolate (`nodejs_compat`), bọc `MongoClient` trong Durable Object, chuyển file upload sang R2 presigned URL, tách ImageMagick ra CI.
- **Phương án C (Hybrid theo Lộ trình Nhiều Pha: Pha 0 → Pha 1 → Pha 2) — KHUYẾN NGHỊ:** Dùng Phương án A làm **Pha 1** (sau khi hoàn tất Pha 0 DB Atlas + P0 Security) để go-live nhanh và an toàn; sau đó ở **Pha 2** tách dần các phần đau điểm nhất sang Cloudflare-native (Cloudflare Workflows cho Async Grading, Edge Rate Limiting, Webhook ingestion → Queues, tách state để mở Scale-to-Zero/Multi-replica).

### 3.1. Bảng Định lượng Trade-offs

| Chiều đánh giá | Phương án A: Containers Thuần (Always-On) | Phương án B: Native Workers Rewrite (Hono) | Phương án C: Hybrid Nhiều Pha *(Khuyến nghị)* |
| :--- | :--- | :--- | :--- |
| **Độ phức tạp & Công sức** | **Thấp** (1–1.5 tuần sau Pha 0 DB; thêm Worker + DO wrapper, 0 sửa business logic) | **Rất cao** (5–8 tuần; rewrite 26 modules, DI, guards, Zod pipes, DO Mongo pool, R2 upload) | **Pha 0+1: Thấp** (1.5–2 tuần)<br>**Pha 2: Trung bình** (+2–3 tuần, làm khi sẵn sàng) |
| **Chi phí Compute / tháng** *(chưa gồm MongoDB Atlas & AI)* | **MVP:** ~$12 (`1× basic` 730h)<br>**Growth:** ~$34 (`1× standard-1` 730h) | **MVP:** $5<br>**Growth:** $5–$8 (Workers Paid) | **Pha 1 (MVP):** ~$12 (`1× basic` Always-On)<br>**Pha 2 (MVP scale-to-zero):** ~$5.5–$6<br>**Pha 2 (Growth):** ~$10–$14 |
| **Tổng TCO dự kiến (Compute + Atlas Flex)** | MVP: ~$20–$42/tháng<br>Growth: ~$54–$64/tháng | MVP: ~$13–$35/tháng<br>Growth: ~$25–$38/tháng | Pha 1 MVP: ~$20–$42/tháng<br>Pha 2 MVP: ~$14–$36/tháng<br>Pha 2 Growth: ~$30–$44/tháng |
| **Độ trễ từ Việt Nam (p50 / worst-case)** | **~35–65 ms** (APAC PoP ↔ Atlas SG), **0 cold start** | **< 20 ms** ở Edge; **+35 ms** khi gọi DO→Atlas warm (~300 ms nếu direct không qua DO) | **Pha 1:** ~35–65 ms, 0 cold start<br>**Pha 2:** < 20 ms cho Edge/Webhook/Auth, ~35–65 ms cho Container |
| **Khả năng bảo trì** | **Cao** (1 codebase NestJS quen thuộc, 1 Dockerfile) | **Trung bình–Thấp ngắn hạn** (phải duy trì DO MongoDB RPC layer tự viết + xử lý giới hạn 128 MB RAM) | **Rất cao** (mỗi công nghệ làm đúng sở trường: NestJS giữ business CRUD, Workflows lo AI dài, Edge lo bảo trì/rate-limit) |
| **Rollback về VPS lúc Cutover** | **< 30 giây, 0 mất dữ liệu** (cùng contract, cùng Atlas) | **Rất khó** (khác contract/upload flow, không dễ đồng bộ song song) | **< 30 giây, 0 mất dữ liệu** ở cả Pha 0 và Pha 1 |
| **Giả định chịu tải chính (Load-bearing Assumption)** | 1 container `basic` (0.25 vCPU, 1 GiB RAM) gánh đủ tải và sync HTTP đủ ổn định cho user | Team chấp nhận đóng băng tính năng 5–8 tuần và không bị OOM 128 MB khi xử lý DOCX/PDF | Chấp nhận chi thêm $6/tháng ở Pha 1 (Always-On) để đổi lấy tốc độ ra mắt và rollback sạch |
| **Điều kiện thất bại đầu tiên (Failure Mode)** | Spike đồng thời upload DOCX/PDF + `magick` gây OOM 1 GiB; hoặc cần scale lên 2 replicas thì vỡ Payment SSE in-memory; rớt mạng 4G làm đứt HTTP grading 120s+ | Trễ kế hoạch sản phẩm, regression ở luồng Payment/Quota, hoặc OOM 128 MB isolate khi parse DOCX nhiều ảnh / DO MongoDB thành bottleneck | Nếu bỏ quên không nâng `standard-1` hoặc không triển khai Pha 2 khi traffic vượt 1 container |

### 3.2. Hệ quả Bậc hai (Second-Order Effects)
- **Phương án A (Containers thuần mãi mãi):**
  - *Tích cực:* Team ship tính năng sản phẩm liên tục, không bị phân tán bởi rewrite.
  - *Tiêu cực bậc hai:* Mọi request rác/bot/CORS/webhook đều phải đi xuyên qua container NestJS; container bị khóa cứng ở **1 replica duy nhất** chừng nào Payment SSE còn là in-memory `Map`; khi mạng di động VN chập chờn trong 60–120s chấm bài, user nhận lỗi mạng và bấm chấm lại → **tốn gấp đôi quota & tiền API `gpt-6-luna`**.
- **Phương án B (Native Workers Rewrite):**
  - *Tích cực:* Chi phí biên cực thấp, scale toàn cầu không cần nghĩ đến server.
  - *Tiêu cực bậc hai:* Đóng băng roadmap tính năng WriteBuddy 1–2 tháng; mất toàn bộ hệ sinh thái NestJS (guards, interceptors, DI, test suite `pnpm run test:ci` đang chạy tốt); phải tự duy trì lớp RPC proxy `MongoClient` trong Durable Object (tăng phức tạp debugging và tạo nút cổ chai single-threaded khi traffic tăng); rủi ro OOM 128 MB khi người dùng tải lên file DOCX nặng.
- **Phương án C (Hybrid nhiều pha):**
  - *Tích cực:* **Tách bạch hoàn toàn rủi ro hạ tầng (Pha 0–1) khỏi rủi ro thay đổi kiến trúc ứng dụng (Pha 2)**. Ở Pha 1 hưởng ngay lợi ích hạ tầng Cloudflare (auto-TLS, không vá OS, `wrangler deploy`, đồng bộ với `apps/web` và R2). Ở Pha 2 mới đầu tư vào Workflows đúng nơi sinh giá trị cao nhất (chấm bài AI 30–240s).
  - *Tiêu cực bậc hai:* Ở Pha 2 hệ thống sẽ có **2 bề mặt runtime** (Workers/Workflows cho edge + AI orchestration và Container cho NestJS core), đòi hỏi phân chia ranh giới ownership rõ ràng và quan sát log tập trung (Cloudflare Observability + Sentry) để tránh phân mảnh code.

### 3.3. Kiểm chứng Kịch bản Thứ hai (Credible Second Case)
Giả sử trong 6–12 tháng tới WriteBuddy cần **(1) scale ngang lên 2–3 instances khi có chiến dịch marketing**, hoặc **(2) thêm tính năng AI mới chạy 120–240s** (ví dụ: chấm IELTS Speaking audio hoặc chấm lô nhiều bài):
- **Phương án A thuần:** **Vỡ ngay ở cả hai kịch bản** — không thể bật 2 container song song do Payment SSE/Throttler/Cache in-memory; tác vụ audio/batch 180s+ càng dễ rớt kết nối HTTP sync.
- **Phương án B thuần:** Scale ngang tốt cho HTTP stateless, nhưng **kẹt cứng ở giới hạn 128 MB RAM** khi xử lý file audio/DOCX/PDF và vẫn phải thiết kế sharding cho DO MongoDB proxy.
- **Phương án C (Hybrid):** **Ổn định nhất** — Pha 1 giữ đơn giản cho hiện tại; Pha 2 đưa tác vụ AI dài vào **Cloudflare Workflows** (bền bỉ, retry tự động) và đưa trạng thái chia sẻ (Rate Limit, Payment status/SSE) ra ngoài container → NestJS container trở thành stateless hoàn toàn và sẵn sàng nhân bản nhiều instance mà không phải vứt bỏ codebase.

---

## 4. Giải quyết Triệt để 5 Điểm nghẽn / Bẫy Kiến trúc Kỹ thuật

### Bẫy 1: MongoDB Self-Hosted trên VPS → Cutover 2 Chặng & Bảo mật MongoDB Atlas

#### 1.1. Chiến lược Cutover 2 Chặng vs Big-Bang vs Chuyển D1/Postgres
| Phương án DB | Rủi ro mất dữ liệu & Downtime | Thời gian Rollback | Đánh giá & Khuyến nghị |
| :--- | :--- | :--- | :--- |
| **Cutover 2 chặng: VPS `mongo:7` → MongoDB Atlas `ap-southeast-1` (Singapore) trước, rồi mới cutover Compute** | Downtime ngắn 5–15 phút lúc `mongodump`/`mongorestore` (bật trang bảo trì). Soak test 24–48h trên VPS giúp cô lập 100% lỗi DB khỏi lỗi Cloudflare. | Chặng 1 (DB): ~2 phút (trỏ lại `mongodb://mongodb:27017`).<br>Chặng 2 (Compute): **< 30 giây, 0 mất dữ liệu** (vì VPS và Cloudflare cùng ghi 1 Atlas). | **KHUYẾN NGHỊ.** Đường đi an toàn nhất, cô lập hoàn toàn biến số. |
| **Big-bang cutover (chuyển DB + Compute cùng 1 lần)** | Cao: lỗi kết nối/hiệu năng sau cắt không phân biệt được do Atlas hay Cloudflare; nếu rollback về VPS sẽ lệch dữ liệu phát sinh trên Atlas. | Phức tạp (phải dump ngược từ Atlas về VPS). | **LOẠI BỎ.** Rủi ro không cần thiết. |
| **Chuyển sang Cloudflare D1 (SQLite) hoặc Postgres + Hyperdrive** | Rất cao: phải chuyển đổi toàn bộ ~15 collections document lồng sâu (kết quả chấm IELTS, criteria, inline errors) sang SQL, viết lại toàn bộ repository. | Không thể rollback đơn giản. | **LOẠI BỎ** trong đợt migrate hạ tầng (Non-goal). |

**Lưu ý vận hành cực kỳ quan trọng khi Cutover Chặng 2 (Tránh bẫy Dual-Cron):**
- Khi `apps/api` trên Cloudflare bắt đầu chạy và trỏ vào cùng MongoDB Atlas, **tuyệt đối không để container `api` trên VPS và container trên Cloudflare cùng thức song song lâu dài**, vì cả hai sẽ cùng chạy 4 `@Cron` jobs (`SubscriptionLifecycleScheduler.handleReminders` có nguy cơ gửi trùng email nhắc gia hạn nếu race condition).
- Quy trình cắt chuẩn: Bật `MAINTENANCE_MODE=true` → dừng `api` trên VPS (`docker compose stop api`, **giữ nguyên image + `.env` sẵn sàng khởi động lại trong 10 giây**) → bật route sang Cloudflare → smoke test bằng `BYPASS_SECRET` → tắt `MAINTENANCE_MODE=false`. Giữ VPS standby **7 ngày** (container `api` ở trạng thái stopped, sẵn sàng `docker compose start api` nếu cần rollback).

#### 1.2. Bảo mật MongoDB Atlas (Egress IP động của Cloudflare)
Cloudflare Containers không có Static Egress IPv4 trên gói Workers Paid.

| Phương án Network Access | Chi phí thêm / tháng | Độ trễ thêm | Rủi ro vận hành | Khuyến nghị |
| :--- | :---: | :---: | :--- | :--- |
| **Mở `0.0.0.0/0` + 5 Lớp Bảo vệ Bù đắp (Compensating Controls)** | **$0** | **0 ms** | Không thêm SPOF; an toàn tương đương chuẩn SaaS serverless (Vercel/Cloudflare/Fly) | **KHUYẾN NGHỊ** cho MVP–Growth |
| **Static Egress Proxy** (QuotaGuard Shield ~$19–$29/tháng hoặc micro-VPS $4–$6/tháng) | **+$4 đến +$29** | **+15–40 ms / query** | Thêm 1 Single Point of Failure; giữ micro-VPS lại đi ngược mục tiêu bỏ VPS; QuotaGuard đắt hơn cả chi phí Cloudflare Container | **LOẠI BỎ** ở giai đoạn hiện tại (chỉ xem xét nếu có yêu cầu compliance SOC2/ISO bắt buộc IP tĩnh) |

**5 Lớp Compensating Controls BẮT BUỘC khi mở `0.0.0.0/0` trên Atlas:**
1. **TLS 1.2+ bắt buộc** (mặc định qua `mongodb+srv://`, không tắt cert verification).
2. **Mật khẩu SCRAM-SHA-256 mạnh >= 32 ký tự ngẫu nhiên**, lưu bằng `wrangler secret put MONGODB_URI` (không commit trong `wrangler.toml`), lịch xoay vòng 90 ngày.
3. **Least Privilege DB User:** Chỉ cấp `readWrite` trên đúng database `writebuddy` (không cấp `atlasAdmin`, không dùng chung user dev/staging/prod).
4. **MongoDB Atlas Alerting:** Bật cảnh báo đăng nhập thất bại bất thường, đột biến connection, và truy cập ngoài ngưỡng gửi về email/Discord.
5. **Giới hạn Connection Pool:** Cấu hình `maxPoolSize` rõ ràng trên `MongoClient` (ví dụ `maxPoolSize=20`) để tránh cạn connection nếu container restart loop.

**Gợi ý Tier MongoDB Atlas (`ap-southeast-1` — Singapore):**
- **M0 Free (512 MB):** Chỉ phù hợp staging/test hoặc tạm thời nếu DB cực nhỏ; **không khuyến nghị lâu dài cho production** vì không có backup tự động và bị giới hạn IOPS/500 connections.
- **Atlas Flex (~$8–$30/tháng pay-as-you-go):** **Khuyến nghị mặc định cho MVP–Growth** (lưu trữ đến 5 GB, có backup ngày tự động).
- **M10 Dedicated (~$57/tháng):** Nâng cấp khi cần Continuous Backup (PITR), SLA 99.995%, hoặc traffic Growth lớn.

---

### Bẫy 2: Always-On (`1× basic` ~$12/tháng) vs Scale-to-Zero (~$6/tháng) & Sizing (`basic` vs `standard-1`)

#### 2.1. Định lượng Xung đột giữa Scale-to-Zero và Trạng thái In-Memory / Cron 1 phút
Kiểm toán mã nguồn `apps/api` chỉ ra **5 thành phần trực tiếp xung đột với Scale-to-Zero**:

1. **`ExpireOrdersScheduler` (`@Cron('* * * * *')`, mỗi 1 phút):** Nếu chỉ chạy `@nestjs/schedule`, container ngủ = đơn hàng `pending` không tự hết hạn. Nếu dùng Cloudflare Cron Trigger gọi vào container mỗi 1 phút để chạy job này, container **không bao giờ ngủ** → phát sinh đúng 730 giờ/tháng (~$12/tháng) y hệt Always-On!
2. **`SubscriptionLifecycleScheduler` (3 cron daily `00:05`, `00:30`, `09:00`):** Nếu ngủ vào thời điểm trigger sẽ bỏ lỡ hạ cấp subscription và email nhắc gia hạn. *(Lưu ý kỹ thuật phụ: `handleReminders` tại `subscription-lifecycle.scheduler.ts#L34-L35` dùng `today.setHours(0, 0, 0, 0)` phụ thuộc biến môi trường `TZ` của container — Alpine mặc định `UTC`. Bắt buộc kiểm chứng `TZ` hiện tại trên VPS và truyền tường minh `TZ` vào container Cloudflare để không lệch giờ gửi email!)*
3. **`PaymentEventService` (`@Sse('payment/orders/:id/stream')`, in-memory `Map`, timeout 16 phút, heartbeat 30s):** Yêu cầu 1 process sống liên tục trong suốt 15–16 phút user quét QR để đẩy event `payment_confirmed` từ `POST /payment/webhook/sepay` sang SSE stream.
4. **Fire-and-forget sau HTTP response:** `EventEmitter2` (`grading.completed` → `TrackingStatsService` cập nhật `user_progress_stats` async) và `autoSendSingleReport`/`autoSendFullTestReport` (gửi email Resend không `await`). Container bị sleep/dừng ngay sau HTTP response sẽ **cắt ngang tác vụ nền**, làm sai số thống kê tiến độ hoặc mất email báo điểm.
5. **Cold-start + `EnsureIndexesService` + Mất cache RAM:** Mỗi lần wake chịu 1–3s khởi động container + 1–2s NestJS boot + `EnsureIndexesService.onModuleInit()` chạy `Promise.all` tạo index trên ~15 collections (**tổng 2–5s latency**), đồng thời xóa trắng `LeaderboardCacheService` (TTL 300–3600s), `ThrottlerModule` in-memory, và `ThrottleConfigService` (60s).

| Chế độ vận hành | Chi phí Compute / tháng | Công sức refactor code trước Cutover | Trải nghiệm & Rủi ro Pha 1 | Khuyến nghị |
| :--- | :---: | :--- | :--- | :--- |
| **Always-On Single Primary DO (`1× basic`)** | **~$12 / tháng** | **0 giờ** (0 sửa code business) | **0 cold start**, giữ nguyên 100% Payment SSE, 4 crons, email/stats nền, cache RAM | **KHUYẾN NGHỊ PHA 1** |
| **Scale-to-Zero (`basic`)** | **~$6 / tháng** *(chênh tiết kiệm chỉ $6)* | **1–2 tuần** (đổi expireOrders sang lazy expiry + Cron Trigger; chuyển Payment SSE sang polling/DO; `await` hoặc Queue cho email/stats) | Cold start **2–5s**, chạy lại `EnsureIndexesService` liên tục, rủi ro regression thanh toán/email | **HOÃN SANG PHA 2** (chỉ bật sau khi tách state) |

**Thiết kế Always-On chuẩn trên Cloudflare Containers (2026):**
- Định tuyến 100% API traffic vào **1 Durable Object duy nhất** (`env.API_CONTAINER.getByName('primary')`) với `placement: { regions: ["APAC"] }`, `enableInternet: true`.
- Đặt `this.ctx.container.setInactivityTimeout(15 * 60 * 1000)` (15 phút) kết hợp **Cloudflare Cron Trigger mỗi 5 phút** (`*/5 * * * *`) gọi nội bộ vào DO `/health` (kèm readiness loop retry `AbortSignal.timeout(1000)` khi khởi động lại sau deploy/maintenance). Điều này đảm bảo container luôn thức 24/7 và tự phục hồi nhanh nếu Cloudflare bảo trì node.

#### 2.2. Chọn Instance Size: `basic` vs `standard-1`
| Thông số | `basic` (0.25 vCPU / 1 GiB RAM / 4 GB disk) | `standard-1` (0.5 vCPU / 4 GiB RAM / 8 GB disk) |
| :--- | :--- | :--- |
| **Chi phí Always-On (730h)** | **~$12 / tháng** | **~$34 / tháng** *(đắt hơn +$22/tháng)* |
| **Phù hợp với workload `apps/api`** | Node 22 + NestJS idle ~150–250 MB RAM. Chấm bài (`grading`, `full-test` `Promise.all`) chủ yếu là I/O chờ OpenAI (~5–15 MB/req). Upload file max 10 MB + `mammoth` ~30–50 MB peak/req → **đủ headroom ~400–600 MB cho tải MVP (20k req/tháng)** nếu không chạy crawl YouPass nặng cùng lúc với peak traffic. | Dư tải cho Growth (>5–10 upload file hoặc full-test đồng thời) và xử lý `magick` nặng không lo OOM. |
| **Khả năng đảo ngược quyết định** | Đổi sang `standard-1` chỉ tốn **1 dòng trong `wrangler.toml`** + 1 lần `wrangler deploy`. | Dễ hạ xuống `basic` tương tự. |

- **Khuyến nghị:** Bắt đầu Pha 1 bằng **`basic` (1 GiB RAM)** để tiết kiệm $22/tháng. Thiết lập **ngưỡng nâng cấp tự động theo số liệu (data-driven trigger)**: nâng lên `standard-1` ngay nếu giám sát thực tế thấy RAM peak vượt **70% (> 700 MB)**, xuất hiện OOM restart khi `from-file`/`crawl`, hoặc p95 CPU throttling tăng.

---

### Bẫy 3: Ngân sách Timeout AI Dài (`POST /grading`, `full-test`, `remove-watermark`)

Kiểm chứng cấu hình thực tế trong mã nguồn:
- `POST /grading` (`apps/api/src/grading/grading-openai-runtime.ts#L3-L10`): `GRADING_OPENAI_TIMEOUT_MS = 120_000`, `MAX_RETRIES = 1`, `MAX_ATTEMPTS = 2` (worst-case có thể vượt 120–240s nếu attempt 1 timeout và retry).
- `POST /grading/full-test`: `Promise.all` chạy song song Task 1 + Task 2 (`max(T1, T2)`).
- `POST /grading/from-file`: Extract OpenAI (`13_000 ms`) + `gradeEssay` (`120_000 ms` × retry).
- `POST /admin/questions/:id/remove-watermark`: GPT Image 2 `180_000 ms`, `retries = 0`.
- `apps/web/src/app/api-client.ts#L220,#L255,#L282`: Frontend hiện gọi đồng bộ `POST` chờ JSON duy nhất.

| Phương án xử lý Timeout AI | Breaking Change (`apps/web` + `contracts`) | Rủi ro Error 524 / Rớt mạng | Đánh giá & Khuyến nghị |
| :--- | :---: | :--- | :--- |
| **1. Giữ Sync HTTP qua `Worker → Container` ở Pha 1, chuyển Async Job + Cloudflare Workflows ở Pha 2** | **Pha 1: 0%**<br>Pha 2: Có (có kiểm soát, tách biệt với cutover hạ tầng) | **Pha 1:** Không còn bị Error 524 (125s) của external origin proxy; chỉ còn rủi ro rớt mạng di động phía client/rollout giống VPS.<br>**Pha 2:** Triệt tiêu 100%. | **KHUYẾN NGHỊ.** Bảo toàn nguyên vẹn đường rollback 30 giây về VPS ở Pha 1 và giải quyết triệt để ở Pha 2. |
| **2. Ép chuyển Async Job (`202`) + Cloudflare Workflows ngay trong Pha 1** | **Cao** (sửa `contracts`, `apps/api` quota rollback, `apps/web` polling UI) | Triệt tiêu 100% ngay lập tức | **LOẠI BỎ cho Pha 1.** Gộp thay đổi hạ tầng + đổi contract sản phẩm làm tăng gấp 3 lần blast radius và **phá hỏng khả năng rollback về VPS**. |
| **3. Dùng SSE Streaming trung gian cho Grading ở Pha 1** | **Trung bình–Cao** (vẫn phải sửa `apps/web` + `contracts` vì đang `res.json()`) | Vẫn mất luồng nếu user reload/rớt mạng 4G | **LOẠI BỎ.** Phải sửa frontend 2 lần (Pha 1 sang SSE, Pha 2 sang Async Workflows) mà không giải quyết được bài toán reload. |

---

### Bẫy 4: Tích hợp Maintenance Mode (`deploy/maintenance`)

Kiểm chứng trực tiếp `deploy/maintenance/src/worker.js#L121`:
- Hàm `handleMaintenanceRequest(request, env = {}, originFetch = fetch)` **đã hỗ trợ sẵn dependency injection `originFetch`**, xử lý `/_maintenance/status`, bypass IP (`CF-Connecting-IP`), bypass cookie/header/query (`BYPASS_SECRET`), CORS `OPTIONS`, và trả `503` kèm `X-WriteBuddy-Maintenance: 1` + `body.maintenance: true` (tương thích `<MaintenanceGate>` trên `apps/web` mà không nhầm với `503` nghiệp vụ của `sample-essay`).
- Hai Worker không thể gắn chung route `api.writebuddy.io.vn/*`.

| Tiêu chí | Cách 1: Service Binding (`writebuddy-maintenance` giữ route `api.writebuddy.io.vn/*`, gọi `env.WRITEBUDDY_API.fetch(request)`) | Cách 2: Gộp logic KV `MAINTENANCE_MODE` vào thẳng Edge Gateway Worker mới |
| :--- | :--- | :--- |
| **An toàn trong cửa sổ Cutover 2 chặng** | **Xuất sắc.** Chỉ cần bật `MAINTENANCE_MODE=true` trên KV, đổi `originFetch` từ VPS sang `env.WRITEBUDDY_API.fetch(request)` (hoặc chuyển bằng cờ KV `API_BACKEND=cloudflare|vps`), test qua `BYPASS_SECRET`, rồi mở lại. **Rollback về VPS trong < 10–30 giây không phụ thuộc DNS TTL.** | **Thấp hơn.** Phải chuyển DNS/route giữa 2 hệ thống khác nhau; nếu lỗi deploy API Worker mới có thể đánh sập luôn cả `/_maintenance/status` và trang bảo trì. |
| **Chi phí & Độ trễ** | **0 latency hop, $0 thêm** (Service Binding gọi nội bộ trong Cloudflare runtime). | 0 latency hop, $0 thêm. |
| **Bảo trì code** | Tái sử dụng 100% code, template HTML, CSP nonce và test suite đã có của `deploy/maintenance` (chỉ thêm ~10 dòng hỗ trợ `env.WRITEBUDDY_API` binding). | Phải copy ~5 file (`worker.js`, `config.js`, `http-headers.js`, `security.js`, `template.js`) vào repo API Gateway; giảm 1 Worker cần quản lý về dài hạn. |

- **Khuyến nghị:** Dùng **Cách 1 (Service Binding)** cho toàn bộ Pha 1 và cửa sổ cutover (và có thể giữ nguyên lâu dài ở Pha 2 vì tách bạch hoàn toàn vòng đời deploy của Maintenance vs API, gần như 0 chi phí vận hành thêm). Khi thực thi, cần bảo đảm `writebuddy-maintenance` **chỉ inspect URL/method/headers** và truyền nguyên `request` chưa đọc body sang `env.WRITEBUDDY_API.fetch(request)` (code hiện tại đã thỏa mãn).

---

### Bẫy 5: Dọn dẹp Bảo mật P0 & Ops (4 Hạng mục Bắt buộc)

1. **Lỗ hổng Bảo mật P0 — `POST /sepay-payment` (`apps/api/src/payment/sepay-public-webhook.controller.ts#L6-L20`):**
   - **Vấn đề:** Endpoint public `@SkipThrottle()` gọi thẳng `paymentService.handleWebhook(...)` mà **không kiểm tra chữ ký hay API key** — bất kỳ kẻ tấn công nào đều có thể giả mạo webhook nạp tiền thành công.
   - **Phát hiện bổ sung khi kiểm tra `apps/api/src/payment/payment.controller.ts#L88`:** Endpoint có auth `POST /payment/webhook/sepay` so sánh `Buffer.from('Apikey ' + this.webhookKey)` nhưng **không fail-closed rõ ràng khi `SEPAY_WEBHOOK_KEY` bị cấu hình rỗng (`''`)** (lúc đó header `Authorization: Apikey ` sẽ khớp!).
   - **Quyết định bắt buộc (Pha 0 — trước khi cutover Cloudflare):**
     - Kiểm tra SePay Dashboard production xem webhook đang trỏ vào `/payment/webhook/sepay` hay `/sepay-payment`.
     - Chuyển SePay sang `/payment/webhook/sepay` (có `Apikey`) nếu chưa chuyển, rồi **gỡ bỏ hoàn toàn `SepayPublicWebhookController` (`POST /sepay-payment`)**.
     - Bổ sung guard fail-closed (`if (!this.webhookKey.trim()) throw new UnauthorizedException()`) cho `POST /payment/webhook/sepay`.

2. **Bảo toàn `rawBody` cho `POST /clerk-webhook` (Svix):**
   - `apps/api/src/main.ts#L19` bật `{ rawBody: true }` và `ClerkWebhookController` dùng `req.rawBody` + headers `svix-id`, `svix-timestamp`, `svix-signature`.
   - **Quy tắc bắt buộc trên mọi Worker đứng trước Container (`writebuddy-maintenance` và API Gateway Worker):**
     - **Tuyệt đối không** gọi `request.json()`, `request.text()`, hoặc tái tạo JSON body trước khi forward.
     - Forward nguyên `request` stream byte-for-byte qua `env.WRITEBUDDY_API.fetch(request)` → `container.getTcpPort(9001).fetch(request)`.
     - Đưa **Svix signature end-to-end test** qua chuỗi `Maintenance Worker → API Gateway Worker → DO → Container` vào checklist nghiệm thu bắt buộc của Pha 1.
     - *Ghi chú vận hành khi bật bảo trì:* Khi `MAINTENANCE_MODE=true`, webhook Clerk/SePay nhận `503` (cả Svix và SePay đều tự động retry khi gặp `5xx`, an toàn cho bảo trì ngắn < 15 phút).

3. **ImageMagick (`magick`) & YouPass Crawl (`POST /admin/questions/crawl` / CLI):**
   - Kiểm chứng mã nguồn: `apps/web/src/` **không gọi** `POST /admin/questions/crawl` hay `GET /admin/questions/crawl-status`; nút xóa watermark trên Admin UI gọi `POST /admin/questions/:id/remove-watermark` (dùng GPT Image 2 qua HTTP, không gọi `magick`).
   - **Quyết định theo pha:**
     - **Pha 1:** **Giữ nguyên** `imagemagick imagemagick-jpeg imagemagick-webp` trong `apps/api/Dockerfile` để giữ 0 thay đổi Dockerfile và không làm gián đoạn thao tác crawl thủ công nếu admin cần.
     - **Pha 2:** Tách tác vụ crawl YouPass sang **GitHub Actions `workflow_dispatch` / local CLI**, gỡ `imagemagick*` khỏi production Docker image để giảm dung lượng image, giảm bề mặt tấn công CVE của ImageMagick, và tránh `magick` làm spike RAM 1 GiB trên container production.

4. **CI/CD `.github/workflows/deploy-api.yml` & Runner `[self-hosted, Linux, X64]`:**
   - **Rủi ro Ops nghiêm trọng:** Cả 3 job trong `deploy-api.yml` (`build_and_push`, `deploy_production`, `notify_discord`) đang chạy trên `[self-hosted, Linux, X64]`, trong khi `.github/workflows/vps-maintenance.yml` đã chạy `ubuntu-latest`. Nếu self-hosted runner đang nằm ngay trên VPS `116.118.9.81`, việc tắt VPS sau migrate sẽ làm chết toàn bộ CI/CD.
   - **Quyết định bắt buộc:**
     - Kiểm tra GitHub Repository Settings → Actions → Runners để xác định host vật lý của runner.
     - Ở Pha 1, xây dựng/chuyển đổi pipeline deploy API Cloudflare sang **GitHub-hosted `ubuntu-latest`** (chạy `pnpm install --frozen-lockfile`, `pnpm run test:ci`, `wrangler deploy` — Docker build & đẩy trực tiếp lên Cloudflare Containers Registry, không còn cần Docker Hub hay SSH VPS).
     - Giữ nguyên các chốt an toàn đã có của `deploy-api.yml`: xác nhận `PRODUCTION_MONGODB_DB_NAME`, truyền `APP_VERSION`/`GIT_SHA`/`BUILD_AT`, smoke-check `GET /health` (`"mongo": "connected"`) & `GET /version` khớp `RELEASE_SHA`, và thông báo Discord (`notify_discord`).

---

## 5. Kiến trúc Mục tiêu Theo Pha (Phased Target Architecture)

```mermaid
flowchart LR
  subgraph Client["Client & External Webhooks"]
    Web["apps/web (CF Workers Static Assets)"]
    Hooks["Clerk (Svix) / SePay Webhooks"]
  end

  subgraph CF["Cloudflare Edge (Pha 1)"]
    Maint["writebuddy-maintenance Worker<br/>route: api.writebuddy.io.vn/*<br/>KV: MAINTENANCE_MODE + API_BACKEND"]
    APIGW["writebuddy-api-gateway Worker<br/>(Service Binding + Cron */5m Keep-Warm)"]
    DO["Primary Durable Object ('primary')<br/>placement: regions=['APAC']<br/>inactivityTimeout: 15m"]
    Container["Cloudflare Container (1x basic)<br/>NestJS 11 + Express + Node 22 + magick<br/>Always-On (~$12/mo)"]
  end

  subgraph Managed["Managed Data & AI"]
    Atlas["MongoDB Atlas<br/>APAC / Singapore (ap-southeast-1)<br/>TLS 1.2+ & SCRAM-SHA-256"]
    R2["Cloudflare R2"]
    AI["OpenAI / DeepSeek / Resend / Sentry"]
  end

  subgraph Fallback["Standby Fallback (7 ngay sau Cutover)"]
    VPS["VPS 116.118.9.81 (Caddy + api stopped)<br/>Rollback < 30s khong mat du lieu"]
  end

  Web --> Maint
  Hooks --> Maint
  Maint -- "Service Binding (rawBody intact)" --> APIGW
  Maint -. "Instant Rollback (API_BACKEND=vps)" .-> VPS
  APIGW --> DO --> Container
  Container --> Atlas
  Container --> R2
  Container --> AI
  VPS -. "Cung 1 Atlas DB" .-> Atlas
```

### Lộ trình 3 Pha Tóm tắt
| Pha | Thời gian ước tính | Phạm vi cốt lõi | Điều kiện hoàn thành (Exit Gate) |
| :--- | :---: | :--- | :--- |
| **Pha 0: Security P0 & DB Cutover** | **2–4 ngày** | 1. Xác minh 6 ẩn số vận hành (xem Mục 7).<br>2. Xóa `POST /sepay-payment` + fail-closed `SEPAY_WEBHOOK_KEY`.<br>3. Migrate VPS `mongo:7` → **MongoDB Atlas `ap-southeast-1`**, giữ `apps/api` chạy trên VPS. | VPS `apps/api` chạy ổn định trên Atlas **24–48h**, khớp dữ liệu & indexes, 0 lỗi kết nối/auth. |
| **Pha 1: Compute Cutover (Always-On Container)** | **1–1.5 tuần** | 1. Tạo API Gateway Worker + Primary DO + `1× basic` Container (`APAC`, Always-On, `TZ` chuẩn).<br>2. Nối `writebuddy-maintenance` qua **Service Binding** + cờ chuyển `API_BACKEND`.<br>3. Chuyển CI/CD sang `ubuntu-latest` + `wrangler deploy`.<br>4. Cắt traffic `api.writebuddy.io.vn` → Cloudflare; dừng `api` trên VPS (tránh dual-cron), giữ VPS standby 7 ngày. | Vượt qua full smoke test (Auth, Grading Sync, File Upload, SePay SSE, Clerk Svix `rawBody`, Maintenance KV, 4 Crons) + diễn tập rollback < 30s thành công. |
| **Pha 2: Cloudflare-Native Optimization** *(Tùy chọn / Theo đà tăng trưởng)* | **2–3 tuần** | 1. Chuyển `/grading*` & `/remove-watermark` sang **Async Job (`202`) + Cloudflare Workflows + UI polling**.<br>2. Chuyển Rate Limit (Edge API), Webhook verify → **Cloudflare Queues**, `TrackingStats`/auto-email → Queue/await.<br>3. Tách Payment SSE sang DO/polling + đổi `ExpireOrdersScheduler` → mở khóa **Scale-to-Zero (~$6/tháng)** hoặc **Multi-replica**.<br>4. Tách YouPass crawler + bỏ ImageMagick khỏi Docker prod. | Không còn lỗi đứt kết nối khi chấm bài dài; container stateless hoàn toàn, sẵn sàng scale ngang hoặc scale-to-zero. |

---

## 6. Danh sách 4 Quyết định Chủ sở hữu (Owner Decisions — Anh Vinh Xác nhận)

Trước khi `Planner (WriteBuddy)` viết `plan.md` chi tiết, chỉ cần Anh Vinh chốt **4 quyết định** sau (đều đã có lựa chọn mặc định tối ưu):

| # | Quyết định cần Anh Vinh xác nhận | Các lựa chọn | Khuyến nghị mặc định (Default) | Ảnh hưởng nếu đổi lựa chọn |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Tier MongoDB Atlas (`ap-southeast-1` — Singapore) cho Pha 0** | **(a) Atlas Flex** (~$8–$30/tháng, auto daily backup)<br>**(b) M10 Dedicated** (~$57/tháng, PITR + SLA 99.995%)<br>*(M0 Free chỉ nên dùng staging)* | **(a) Atlas Flex** *(sau khi kiểm tra dung lượng DB trên VPS < 5 GB)* | Chọn M10 tăng chi phí cố định +$30–$45/tháng nhưng có Continuous Backup ngay. |
| **2** | **Chính sách Network Access cho MongoDB Atlas** | **(a) `0.0.0.0/0` + 5 compensating controls** ($0 thêm, 0 ms thêm)<br>**(b) Static Egress Proxy** (+$19–$29/tháng hoặc giữ micro-VPS $4–$6/tháng) | **(a) `0.0.0.0/0` + 5 compensating controls** | Chọn (b) tăng chi phí, tăng độ trễ query +15–40 ms và thêm 1 điểm lỗi (SPOF). |
| **3** | **Chế độ Compute & Phạm vi Grading ở Pha 1** | **(a) Always-On `1× basic` (~$12/tháng) + giữ Sync HTTP ở Pha 1**, tách Async Workflows & Scale-to-Zero sang Pha 2<br>**(b) Ép làm Async Workflows + Scale-to-Zero (~$6/tháng) ngay ở Pha 1** | **(a) Always-On `1× basic` + Sync HTTP ở Pha 1; Async Workflows ở Pha 2** | Chọn (b) kéo dài thời gian cutover thêm 2–3 tuần, sửa cả `apps/web` + `contracts`, và **mất đường rollback 30 giây về VPS**. |
| **4** | **Dọn P0 `/sepay-payment` & Lịch trình Giải thể VPS `116.118.9.81`** | **(a) Xóa `POST /sepay-payment` ở Pha 0** (sau khi xác minh SePay Dashboard đã dùng `/payment/webhook/sepay`) + **chuyển CI sang `ubuntu-latest`** + **giữ VPS standby 7 ngày** sau cutover rồi hủy | **(a) Thực hiện trọn bộ** | Bỏ qua dọn `/sepay-payment` giữ nguyên lỗ hổng giả mạo thanh toán P0; tắt VPS ngay mà không kiểm tra self-hosted runner có thể làm hỏng CI/CD. |

---

## 7. Các Điểm Chưa Kiểm chứng (Unverified Assumptions) & Kiểm tra Rẻ nhất

Những thông số runtime trên hạ tầng production hiện tại chưa có trong git repo — cần Ops/Planner kiểm tra trong **30 phút đầu của Pha 0** trước khi chốt thông số cấu hình:

| # | Điểm chưa kiểm chứng | Vì sao quan trọng | Cách kiểm chứng rẻ nhất (1 lệnh / 1 màn hình) |
| :---: | :--- | :--- | :--- |
| **1** | **Dung lượng & số lượng document MongoDB thực tế trên VPS** | Quyết định chính xác giữa Atlas Flex (< 5 GB) hay M10 và ước lượng thời gian downtime `mongodump`/`mongorestore`. | SSH VPS chạy: `docker compose exec mongodb mongosh writebuddy --eval "db.stats()"` |
| **2** | **Vị trí vật lý của GitHub Actions runner `[self-hosted, Linux, X64]`** | Nếu runner cài trên chính VPS `116.118.9.81`, không được hủy VPS trước khi chuyển workflow sang `ubuntu-latest`. | Mở GitHub Repo → Settings → Actions → Runners (hoặc kiểm tra `systemctl status actions.runner*` trên VPS). |
| **3** | **Cấu hình Webhook URL đang active trên SePay Dashboard production** | Xác định có thể xóa thẳng `POST /sepay-payment` hay phải đổi URL trên SePay sang `/payment/webhook/sepay` trước. | Mở SePay Dashboard → Tích hợp Webhook → đối chiếu URL & API Key đang bật. |
| **4** | **Trạng thái Cloudflare DNS Proxy (Orange vs Grey cloud) của `api.writebuddy.io.vn`** | Xác định `writebuddy-maintenance` đã được kích hoạt trên zone chưa và lưu lượng hiện tại có đang đi qua CF Proxy 125s không. | Mở Cloudflare Dashboard → DNS Records (`writebuddy.io.vn`) + Workers Routes. |
| **5** | **Mức RAM/CPU peak thực tế của `apps/api` trên VPS** | Xác nhận `basic` (1 GiB RAM) có đủ headroom khi xử lý `from-file` + `full-test` hay cần khởi điểm từ `standard-1`. | SSH VPS chạy `docker stats --no-stream` trong giờ cao điểm và khi test 1 lượt `from-file` + `full-test`. |
| **6** | **Timezone (`TZ`) đang cấu hình trong container `api` trên VPS** | Đảm bảo `SubscriptionLifecycleScheduler.handleReminders` (`09:00`) giữ đúng khung giờ gửi email cho người dùng VN sau khi lên Cloudflare. | SSH VPS chạy `docker compose exec api date` và kiểm tra `TZ` trong `/opt/writebuddy/.env`. |

---

## 8. Tóm tắt Bàn giao sang `Planner (WriteBuddy)`

Sau khi Anh Vinh xác nhận 4 quyết định ở Mục 6, `Planner (WriteBuddy)` triển khai `plan.md` theo đúng khung sau:
1. **Pha 0 (Pre-flight, P0 Security & MongoDB Atlas Cutover):**
   - Thực thi bảng kiểm chứng 6 mục (Mục 7).
   - Xóa `POST /sepay-payment`, thêm guard fail-closed cho `SEPAY_WEBHOOK_KEY` trên `POST /payment/webhook/sepay`.
   - Khởi tạo MongoDB Atlas (`ap-southeast-1`), cấu hình 5 compensating controls, dump/restore dữ liệu từ VPS trong cửa sổ bảo trì ngắn, đối chiếu counts/indexes, soak test 24–48h trên VPS.
2. **Pha 1 (Cloudflare Containers Cutover + Service Binding Maintenance + CI/CD):**
   - Tạo package/thư mục Worker Gateway (`apps/api-edge` hoặc `deploy/cloudflare-api`) dùng Native Durable Object Container API (`1× basic`, Always-On Primary DO, `regions: ["APAC"]`, `enableInternet: true`, `setInactivityTimeout`, Cron Trigger `*/5 * * * *` keep-warm, readiness retry loop `AbortSignal.timeout(1000)`).
   - Cập nhật `deploy/maintenance` hỗ trợ Service Binding `WRITEBUDDY_API` + switch `API_BACKEND` (`vps` | `cloudflare`) bảo toàn `rawBody`.
   - Nạp toàn bộ env/secrets từ danh sách kiểm kê trong `backend-api-audit.md` (giữ đủ `CORS_ORIGIN`, `WEB_APP_ORIGIN`, `LEARNING_CONTENT_MODEL`, `TZ`, `ADMIN_USER_IDS`, `CONTENT_EDITOR_USER_IDS`, v.v.).
   - Cập nhật `.github/workflows/deploy-api.yml` sang `ubuntu-latest` + `wrangler deploy` + health/version check + Discord notify.
   - Thực hiện cutover dưới `MAINTENANCE_MODE=true`, dừng `api` trên VPS để chống dual-cron, chạy full smoke test (gồm Svix `rawBody`, SePay SSE, Grading sync, Maintenance toggle) và diễn tập rollback < 30 giây. Giữ VPS standby 7 ngày rồi giải thể.
3. **Pha 2 (Backlog riêng sau khi Pha 1 ổn định 1–2 tuần):**
   - Lập kế hoạch riêng cho **Async Grading (`202` + Cloudflare Workflows + UI polling)**, tách stateful Payment SSE/cron/queues để mở Scale-to-Zero/Horizontal Scaling, và tách YouPass ImageMagick crawler ra CI/local.
