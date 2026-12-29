---
title: "Kế hoạch Migrate Backend/API WriteBuddy (apps/api) từ VPS lên Cloudflare"
description: "Kế hoạch triển khai 4 pha (Phase 00 -> Phase 03) chuyển toàn bộ apps/api và MongoDB từ VPS 116.118.9.81 sang MongoDB Atlas Singapore + Cloudflare Containers (Always-On 1x basic) + Service Binding Maintenance Gateway, kèm 5 Go/No-Go Hard Gates, ma trận sở hữu file không chồng chéo (<200 LOC/file), ma trận kiểm thử, bảng env/secrets và runbook rollback <30 giây."
status: pending
priority: P1
effort: 3-4w
repo: /data/projects/Ieltswritingaigrader
tags: [writebuddy, cloudflare-containers, durable-objects, mongodb-atlas, nestjs, migration, security, ci-cd]
created: 2026-12-18
---

# Kế hoạch Triển khai: Migrate Backend/API WriteBuddy (`apps/api`) từ VPS lên Cloudflare

- **Repository mục tiêu:** `/data/projects/Ieltswritingaigrader`
- **Thư mục kế hoạch:** `/data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/`
- **Tài liệu đầu vào bắt buộc (đã đối chiếu toàn văn & kiểm chứng trực tiếp mã nguồn):**
  - [backend-api-audit.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/backend-api-audit.md)
  - [cloudflare-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/cloudflare-platform-research.md)
  - [architecture-decision.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/architecture-decision.md)
  - [red-team-review.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/reports/red-team-review.md) *(Section 0 — **5 Phán quyết Trọng tài Bắt buộc** giữ quyền ưu tiên cao nhất nếu có khác biệt giữa các báo cáo)*
- **Chuẩn định dạng & kỹ thuật:** Tuân thủ [261218-0738-maintenance-mode-page/plan.md](file:///data/projects/Ieltswritingaigrader/plans/261218-0738-maintenance-mode-page/plan.md): tên file `kebab-case`, mọi file code mới **`< 200` LOC**, không ghi trùng file giữa các tác vụ song song, giữ nguyên 100% API contract giữa `apps/web` và `apps/api` trong đợt cutover (Phase 00–02).

---

## 1. Tóm tắt 4 Quyết định Chủ sở hữu (Owner Decisions — Đã chốt Mặc định Sẵn sàng Thực thi)

Toàn bộ 4 quyết định kiến trúc cốt lõi từ `architecture-decision.md` (hợp nhất 5 Phán quyết Trọng tài trong `red-team-review.md#Section-0`) được khóa mặc định để đội ngũ triển khai ngay, không để khoảng trống mơ hồ:

| # | Quyết định | Mặc định đã chốt (Ready to Execute) | Chi phí / Trade-off chính | Điều kiện kích hoạt thay đổi |
| :---: | :--- | :--- | :--- | :--- |
| **OD-1** | **Tier MongoDB Atlas (`ap-southeast-1`, Singapore)** | **Atlas Flex** (~$8–$30/tháng, auto daily backup), **ghim MongoDB 7.0** (tránh lệch phiên bản với VPS `mongo:7` khi reverse-rollback). M0 Free chỉ dùng cho Staging. | Cân bằng TCO MVP–Growth; không phát sinh +$30–$45/tháng cố định của M10 ngay lúc đầu. | Chuyển sang **M10 Dedicated** (~$57/tháng) nếu `db.stats()` ở Pre-flight vượt **4 GB** hoặc yêu cầu PITR / SLA 99.995%. |
| **OD-2** | **Network Access trên MongoDB Atlas** | **`0.0.0.0/0` + 5 Lớp Compensating Controls bắt buộc** (TLS 1.2+, SCRAM-SHA-256 `>= 32` ký tự trong `wrangler secret`, Least Privilege user chỉ `readWrite` trên DB `writebuddy`, Atlas Alerting, `maxPoolSize: 20`). | **$0** chi phí phụ, **0 ms** độ trễ phụ, không thêm SPOF. | Chỉ chuyển Static Egress Proxy (+$19–$29/tháng) nếu có yêu cầu compliance (SOC2/ISO) bắt buộc IP allowlist cứng. |
| **OD-3** | **Chế độ Compute & Phạm vi Grading ở Cutover** | **Cloudflare Containers Always-On `1× basic`** (0.25 vCPU / 1 GiB RAM / 4 GB disk, ~$12/tháng, Primary DO `locationHint: 'apac-se'`, `regions: ["APAC"]`) + **giữ Sync HTTP cho `/grading*`** + **siết cứng runtime có chọn lọc** + **cô lập ImageMagick crawler (`ENABLE_ONLINE_CRAWL=false`, target `production-cf`)**. Tách Async Grading (`202` + Cloudflare Workflows) và Scale-to-Zero (~$6/tháng) sang **Phase 03**. | Trả thêm $6/tháng so với Scale-to-Zero để giữ nguyên 100% API contract, bảo toàn đường **rollback `< 30 giây` về VPS**, 0 cold start sau khi warm, triệt tiêu OOM từ `magick`. | Nâng 1 dòng sang `standard-1` (~$34/tháng) nếu Staging/Prod RAM peak vượt **70% (> 700 MiB)** hoặc p95 CPU throttling tăng. |
| **OD-4** | **Dọn P0 `/sepay-payment`, CI/CD & Giải thể VPS** | **Gỡ bỏ hoàn toàn `POST /sepay-payment`** + **fail-closed `SEPAY_WEBHOOK_KEY`** ở Phase 00; **chuyển `.github/workflows/deploy-api.yml` sang `ubuntu-latest` + `wrangler deploy`** (cùng cập nhật `scripts/validate-api-deploy-workflow.mjs`) ở Phase 02; giữ VPS `116.118.9.81` standby (`api` stopped / `SCHEDULER_ENABLED=false`) **48–72 giờ** (tối đa **7 ngày**) rồi mới giải thể. | Đóng lỗ hổng giả mạo nạp tiền P0 trước khi lên Edge công khai; loại bỏ rủi ro chết CI/CD khi hủy VPS chứa self-hosted runner. | Không có ngoại lệ — đây là yêu cầu an ninh và liên tục vận hành bắt buộc. |

---

## 2. Kiến trúc Mục tiêu & Luồng Cutover 2 Chặng

### 2.1. Kiến trúc Tổng thể sau Phase 02 (Single Public Route Owner + Service Binding + Always-On Primary DO)

```mermaid
flowchart LR
  subgraph Clients["Clients & External Webhooks"]
    Web["apps/web (CF Workers Static Assets)"]
    Clerk["Clerk Webhook (Svix rawBody)"]
    SePay["SePay Webhook (Apikey)"]
  end

  subgraph Edge["Cloudflare Edge (Primary Path)"]
    Maint["writebuddy-maintenance Worker<br/>DUY NHAT so huu api.writebuddy.io.vn/*<br/>KV: MAINTENANCE_MODE + API_BACKEND"]
    APIGW["writebuddy-api-gateway Worker<br/>Service Binding + Cron */5m Keep-Warm"]
    DO["Primary Durable Object ('primary')<br/>locationHint: apac-se | regions: [APAC]<br/>setInactivityTimeout(15m)"]
    CFContainer["CF Container (1x basic Always-On)<br/>target: production-cf (Node 22 + tzdata, NO magick)<br/>0.0.0.0:9001 | ENABLE_ONLINE_CRAWL=false"]
  end

  subgraph Data["Managed Data & Services"]
    Atlas["MongoDB Atlas Singapore (ap-southeast-1)<br/>MongoDB 7.0 | DB: writebuddy | maxPoolSize=20"]
    R2["Cloudflare R2"]
    ExtAI["OpenAI / DeepSeek / Resend / Sentry"]
  end

  subgraph Standby["VPS Standby (48-72h, max 7d)"]
    VPS["VPS 116.118.9.81 (Caddy + api stopped)<br/>SCHEDULER_ENABLED=false | Rollback < 30s"]
  end

  Web --> Maint
  Clerk --> Maint
  SePay --> Maint
  Maint -- "API_BACKEND=cloudflare<br/>env.WRITEBUDDY_API.fetch(req)<br/>(rawBody intact)" --> APIGW
  Maint -. "API_BACKEND=vps<br/>Instant Rollback (<30s)" .-> VPS
  APIGW --> DO
  DO -- "Readiness 200 + mongo:connected<br/>getTcpPort(9001).fetch(req)" --> CFContainer
  CFContainer --> Atlas
  CFContainer --> R2
  CFContainer --> ExtAI
  VPS -. "Cung 1 Atlas DB (0 data loss)" .-> Atlas
```

### 2.2. Trình tự Cutover 2 Chặng (Cô lập Rủi ro DB khỏi Compute)

```mermaid
sequenceDiagram
  autonumber
  participant Ops as Operator
  participant Edge as Maintenance Worker / Caddy
  participant VPS as VPS API + mongo:7
  participant Atlas as MongoDB Atlas SG (7.0)
  participant CF as CF API Gateway + DO Container

  Note over Ops,Atlas: STAGE 1 — DB CUTOVER (Phase 00)
  Ops->>Edge: T-20m: Khoa POST /payment/orders (503) & verify SePay auto-retry ON
  Ops->>VPS: Cho pending orders con han = 0
  Ops->>Edge: T-0: Bat Maintenance scope="all" (cho KV ~60s + active HTTP = 0)
  Ops->>VPS: docker compose stop api (chan moi ghi & cron 1m)
  Ops->>Atlas: mongodump -> mongorestore vao DB writebuddy TRONG + verify counts & indexes
  Ops->>VPS: Doi MONGODB_URI sang Atlas (giu MONGODB_DB_NAME=writebuddy) -> start api
  Ops->>Edge: Ops Bypass smoke test -> Tat Maintenance -> Soak 24-48h + doi soat 0 orphan txns

  Note over Ops,CF: STAGE 2 — COMPUTE CUTOVER (Phase 02, sau khi Phase 01 PASS Staging)
  Ops->>CF: Deploy writebuddy-api-gateway (prod) + verify DO readiness & /version
  Ops->>Edge: T-0: Bat Maintenance scope="all" (cho KV ~60s)
  Ops->>VPS: docker compose stop api (set SCHEDULER_ENABLED=false trong .env standby)
  Ops->>Edge: Chuyen KV API_BACKEND="cloudflare" (Service Binding WRITEBUDDY_API)
  Ops->>CF: Full smoke test qua BYPASS_SECRET (Auth, Grading, SSE, Svix, CORS)
  Ops->>Edge: Tat Maintenance -> Monitor 48-72h (rollback <30s neu su co) -> Giai the VPS
```

### 2.3. Extension Trace (Ranh giới Biến thể Tiếp theo)
Ranh giới mới được đưa vào gồm 2 seam cụ thể:
1. **`writebuddy-maintenance` (`API_BACKEND=vps|cloudflare`)**: Hợp đồng ổn định là `handleMaintenanceRequest(request, env, originFetch)` nhận nguyên `Request` chưa đọc body và không chạm `X-RateLimit-*`. Nếu tương lai có biến thể backend thứ 3 (ví dụ Native Workers cho một nhóm route cụ thể ở Phase 03), chỉ cần thêm nhánh định tuyến trước `originFetch` mà không đổi hợp đồng Maintenance `503` / CORS / bypass.
2. **`writebuddy-api-gateway` → `WriteBuddyApiContainer` (Primary DO)**: Hợp đồng ổn định là HTTP JSON/SSE qua cổng `9001` (`GET /health` trả `200`/`503`). Ở Phase 03 khi mở khóa Multi-DO horizontal scaling (`instance-0..N-1`) hoặc Async Grading Workflows, Worker Gateway thêm route intercept `/grading*` → Workflow mà không thay đổi contract sẵn có của các route CRUD NestJS. Không tạo plugin/registry trừu tượng sớm ở Phase 01.

---

## 3. Lộ trình 4 Pha & Mục lục Tài liệu Chi tiết

| Pha | File chi tiết | Mục tiêu cốt lõi | Thời lượng dự kiến | Hard Gate bắt buộc để qua pha |
| :--- | :--- | :--- | :---: | :--- |
| **Phase 00** | [phase-00-preflight-security-db-cutover.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/phase-00-preflight-security-db-cutover.md) | Kiểm chứng 6 ẩn số vận hành; PR #1 vá P0 Security (`/sepay-payment` 404 + fail-closed `SEPAY_WEBHOOK_KEY`); dựng Atlas SG 7.0 + 5 compensating controls; Stage-1 DB Cutover + soak 24–48h trên VPS. | 2–4 ngày | **Gate 1 (phần P0 & T-20m)** + **Gate 4 (DB Integrity & 0 orphan txns)** |
| **Phase 01** | [phase-01-runtime-hardening-and-staging.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/phase-01-runtime-hardening-and-staging.md) | PR #2 siết cứng runtime (`ThrottlerGuard`, `/health 503`, `0.0.0.0`, `enableShutdownHooks`, `maxPoolSize: 20`, `SCHEDULER_ENABLED`, cold-start `<= 5s`, `checkout.tsx` SSE fallback, SSE `<= 14m`, cô lập `magick` + target `production-cf`, concurrency `/grading/from-file`); dựng `deploy/cloudflare-api` + Service Binding `deploy/maintenance`; soak & tải trên Staging (`api-staging.writebuddy.io.vn`). | 5–7 ngày | **Gate 1 (SSE fallback)** + **Gate 2** + **Gate 3** + **Gate 4 (RTT p95 < 250ms)** + **Gate 5 (Svix & CORS trên Staging)** |
| **Phase 02** | [phase-02-compute-cutover-cicd-decommission.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/phase-02-compute-cutover-cicd-decommission.md) | PR #3 chuyển `.github/workflows/deploy-api.yml` & `scripts/validate-api-deploy-workflow.mjs` sang `ubuntu-latest` + `wrangler deploy`; Stage-2 Compute Cutover (`API_BACKEND=cloudflare`, tắt `api` VPS); diễn tập rollback `< 30s`; soak standby 48–72h (max 7 ngày) và giải thể VPS sạch sẽ. | 3–7 ngày *(gồm cửa sổ soak 48–72h)* | **Gate 5 (Full Prod + CI `ubuntu-latest` + Rollback Drill + Standby Soak)** |
| **Phase 03** | [phase-03-cloudflare-native-optimization.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/phase-03-cloudflare-native-optimization.md) | Backlog tối ưu hậu migrate (chỉ chạy sau khi Prod ổn định): Async Grading (`202` + Cloudflare Workflows + UI polling), Cloudflare Queues (auto-email, `TrackingStats`, webhooks), tách Payment SSE & `ExpireOrdersScheduler` (mở Scale-to-Zero ~$6/mo hoặc Multi-DO), GitHub Actions cho YouPass ImageMagick crawler. | 2–3 tuần *(tách riêng hậu migrate)* | Backlog mở rộng độc lập (tạo plan con riêng khi kích hoạt) |

---

## 4. Ma trận Phân quyền Sở hữu File Độc quyền (Disjoint File Ownership)

Quy tắc cứng: **Không có hai vai trò hay tác vụ song song nào được phép ghi vào cùng một file.** Mọi file code mới đặt tên `kebab-case` và giữ **`< 200` LOC**. Đường dẫn tính từ `/data/projects/Ieltswritingaigrader/`.

| Đợt / Track | Phụ thuộc | Vai trò sở hữu | Danh sách file ĐỘC QUYỀN được tạo / chỉnh sửa | Ràng buộc biên giới |
| :--- | :--- | :--- | :--- | :--- |
| **Planning** *(hiện tại)* | Không | `Planner (WriteBuddy)` | `plans/261218-1654-backend-api-cloudflare-migration/plan.md`<br>`plans/261218-1654-backend-api-cloudflare-migration/phase-00-*.md` .. `phase-03-*.md` | Chỉ lập kế hoạch; không sửa `apps/*`, `deploy/*`, `.github/*`, `docs/*`, `reports/*`. |
| **P0-Dev (PR #1 — P0 Security)** | Planning + Pre-flight #3 | `Fullstack Dev (WriteBuddy)` | • `apps/api/src/payment/sepay-public-webhook.controller.ts` *(xóa)*<br>• `apps/api/src/payment/payment.module.ts` *(gỡ controller)*<br>• `apps/api/src/payment/payment.controller.ts` *(fail-closed `SEPAY_WEBHOOK_KEY`)*<br>• `apps/api/src/payment/payment.controller.test.ts` *(mới, ~130 LOC)* | Không sửa file khác trong `apps/api` hoặc `apps/web`. Merge & deploy lên VPS **trước** Stage-1 DB Cutover. |
| **P1-Dev-A (API Hardening)** *(song song với P1-Dev-B & P1-Dev-C)* | P0-Dev merged | `Fullstack Dev (WriteBuddy)` | • `apps/api/src/common/client-ip-throttler.guard.ts` *(mới, ~60 LOC)*<br>• `apps/api/src/common/client-ip-throttler.guard.test.ts` *(mới, ~95 LOC)*<br>• `apps/api/src/common/runtime-flags.ts` *(mới, ~55 LOC)*<br>• `apps/api/src/common/runtime-flags.test.ts` *(mới, ~80 LOC)*<br>• `apps/api/src/main.ts` *(trust proxy, `0.0.0.0`, `enableShutdownHooks`)*<br>• `apps/api/src/app.module.ts` *(custom throttler + `SCHEDULER_ENABLED`)*<br>• `apps/api/src/app.controller.ts` + `apps/api/src/app.controller.test.ts` *(`@SkipThrottle()`, `503` khi mất Mongo)*<br>• `apps/api/src/database/database.module.ts` *(`maxPoolSize: 20`)*<br>• `apps/api/src/database/ensure-indexes.service.ts` *(index `users.clerkId` + gom/tối ưu boot indexes)*<br>• `apps/api/src/subscription/subscription.service.ts` *(bỏ `onModuleInit`)*<br>• `apps/api/src/payment/payment-event.service.ts` + `payment-event.service.test.ts` *(SSE `<= 14m`)*<br>• `apps/api/src/admin/admin-writing-questions.controller.ts` + `admin-writing-questions.controller.test.ts` *(`ENABLE_ONLINE_CRAWL=false` -> `503`)*<br>• `apps/api/src/grading/grading.controller.ts` + test *(concurrency `p-limit` 3–4 + release `file.buffer`)*<br>• `apps/api/src/feedback/feedback.service.ts`, `quota/quota.service.ts`, `grading/grading-email.service.ts`, `grading/full-test-session.service.ts` *(tránh duplicate `createIndex` lúc boot)*<br>• `apps/api/Dockerfile` *(thêm stage `production-cf` không `imagemagick*`, thêm `tzdata`/`TZ`)*<br>• `apps/api/package.json` *(cập nhật glob `"test"` cho `src/common/*.test.ts`)*<br>• `apps/api/.env.example` | Không chạm `apps/web/*`, `deploy/*`, `.github/*`, `packages/contracts/*`. Mọi file mới `< 200 LOC`. |
| **P1-Dev-B (Web SSE Fix)** *(song song với P1-Dev-A & P1-Dev-C)* | P0-Dev merged | `Fullstack Dev (WriteBuddy)` | • `apps/web/src/app/checkout-order-stream.ts` *(mới, ~130 LOC — SSE parser + polling fallback)*<br>• `apps/web/src/routes/_fullscreen/checkout.tsx` *(dùng helper mới)*<br>• `apps/web/test/checkout-order-stream.test.ts` *(mới, ~150 LOC)* | Không chạm `apps/api/*`, `deploy/*`, `packages/contracts/*`. |
| **P1-Dev-C (CF Edge & Gateway)** *(song song với P1-Dev-A & P1-Dev-B)* | P0-Dev merged | `Fullstack Dev (WriteBuddy)` | • `deploy/cloudflare-api/package.json` *(mới)*<br>• `deploy/cloudflare-api/wrangler.toml` *(mới, prod + `[env.staging]`)*<br>• `deploy/cloudflare-api/src/env-forwarder.js` *(mới, ~85 LOC)*<br>• `deploy/cloudflare-api/src/readiness-probe.js` *(mới, ~85 LOC)*<br>• `deploy/cloudflare-api/src/api-container-do.js` *(mới, ~140 LOC)*<br>• `deploy/cloudflare-api/src/worker.js` *(mới, ~120 LOC)*<br>• `deploy/cloudflare-api/tests/worker.test.mjs` *(mới, ~165 LOC)*<br>• `deploy/maintenance/src/config.js` *(thêm `apiBackend`)*<br>• `deploy/maintenance/src/worker.js` *(chọn `env.WRITEBUDDY_API.fetch` khi `apiBackend === 'cloudflare'`)*<br>• `deploy/maintenance/wrangler.toml` *(Service Binding `WRITEBUDDY_API`, `API_BACKEND`, `[env.staging]`)*<br>• `deploy/maintenance/tests/worker.test.mjs` *(test Service Binding + `rawBody` + CORS)* | Nằm ngoài `pnpm-workspace.yaml` (0 thay đổi `pnpm-lock.yaml`). Mọi file mới `< 200 LOC`. Không chạm `apps/*`. |
| **P2-Dev (CI/CD Migration)** | Phase 01 Gates PASS | `Fullstack Dev (WriteBuddy)` | • `.github/workflows/deploy-api.yml` *(chuyển sang `ubuntu-latest` + `wrangler deploy`)*<br>• `scripts/validate-api-deploy-workflow.mjs` *(cập nhật safety assertions cho Cloudflare deploy)* | Chỉ sửa CI workflow & validator script; giữ nguyên guard `PRODUCTION_MONGODB_DB_NAME`, `/health`, `/version`, Discord notify. |
| **QA Verification** *(mỗi pha)* | Sau Dev mỗi pha | `Tester (WriteBuddy)` | `plans/261218-1654-backend-api-cloudflare-migration/reports/qa-phase-00.md`<br>`.../reports/qa-phase-01.md`<br>`.../reports/qa-phase-02.md` | **Read-only** với mã nguồn; thực thi ma trận test & 5 Go/No-Go Hard Gates. |
| **Code Review** *(mỗi pha)* | Sau Dev mỗi pha | `Code Reviewer (WriteBuddy)` | `plans/261218-1654-backend-api-cloudflare-migration/reports/review-phase-00.md`<br>`.../reports/review-phase-01.md`<br>`.../reports/review-phase-02.md` | **Read-only** với mã nguồn; kiểm soát `< 200 LOC`, `rawBody` integrity, fail-closed auth, CORS & maintenance header contract. |
| **Docs Sync** *(sau Phase 02)* | Phase 02 Go-Live PASS | `Docs Manager (WriteBuddy)` | • `docs/deployment-guide.md`<br>• `docs/cloudflare-migration-maintenance-runbook.md`<br>• `deploy/cloudflare-api/README.md` *(mới)* | **Read-only** với code/test; cập nhật kiến trúc & runbook sau cutover. |
| **Git & Release** *(mỗi PR)* | QA + Review PASS | `Git Manager (WriteBuddy)` | Không sửa nội dung code; quản lý branch, PR, commit hygiene, tag release (`v*-cf-migration`). | Tuân thủ quy trình PR theo từng pha độc lập (PR #1 Phase 00, PR #2 Phase 01, PR #3 Phase 02). |

---

## 5. Bộ 5 Go/No-Go Hard Gates Bắt buộc (Khóa Cứng từ Red-Team Review)

Không được chuyển sang pha tiếp theo nếu **bất kỳ** tiêu chí nào dưới đây ở trạng thái FAIL:

| Gate | Pha áp dụng | Tiêu chí Pass/Fail đo lường được | Lệnh / Cách kiểm chứng bắt buộc |
| :--- | :---: | :--- | :--- |
| **Gate 1 — Payment & Webhook Hardening** | Phase 00 & Phase 01 | 1. `POST /sepay-payment` trả HTTP **`404`**.<br>2. `POST /payment/webhook/sepay` fail-closed **`401`** khi `SEPAY_WEBHOOK_KEY` rỗng/sai.<br>3. Ngắt Container giữa phiên checkout SSE → `checkout.tsx` tự fallback polling **`<= 5s`** và cập nhật `confirmed`/`expired`.<br>4. Trước T-0 Stage 1: `POST /payment/orders` bị khóa từ **T-20m** và số `pending` orders còn hạn **`= 0`**. | `curl -s -o /dev/null -w "%{http_code}" -X POST https://api.writebuddy.io.vn/sepay-payment` (`404`); unit test `payment.controller.test.ts` + `checkout-order-stream.test.ts`; Staging SSE kill drill; `mongosh` query `orders.countDocuments({ status: 'pending', expiresAt: { $gt: new Date() } }) === 0`. |
| **Gate 2 — Container Runtime & Cold-Start** | Phase 01 | 1. Bind `0.0.0.0:9001`, bật `enableShutdownHooks()`, `maxPoolSize: 20`.<br>2. `GET /health` gắn `@SkipThrottle()` và trả HTTP **`503`** (không có `X-WriteBuddy-Maintenance`) khi `mongo !== 'connected'`.<br>3. Có index `users.clerkId`; bỏ `reconcileTierMismatch()` khỏi `onModuleInit()`; `SCHEDULER_ENABLED=false` tắt toàn bộ `@nestjs/schedule`.<br>4. **Pass định lượng:** Cold-start staging → `/health 200 connected` **`<= 5s` (p95)**; 100 req từ 2 IP khác nhau **`0` lỗi `429` chéo**; giả lập ngắt DB → `/health` trả **`503`**. | `pnpm --filter @writebuddy/api test`; Staging cold-start timing (10 mẫu); dual-IP load test (`CF-Connecting-IP` A/B); Staging DB disconnect check. |
| **Gate 3 — Workload & Memory Isolation** | Phase 01 | 1. `ENABLE_ONLINE_CRAWL=false` mặc định trên Cloudflare prod container → `POST /admin/questions/crawl` trả **`503`**.<br>2. Production image dùng Dockerfile target `production-cf` (không chứa `magick`, có `tzdata`/`TZ`).<br>3. `/grading/from-file` giới hạn concurrency 3–4 và giải phóng `file.buffer` trước `await gradeEssay()`.<br>4. **Pass định lượng:** Soak test Staging (**5 upload 10 MB + 2 `full-test` + 1 SSE 14 phút** + grading >100s): peak RAM **`< 75%`** `basic` (`< 768 MiB`), **`0`** OOM-kill (`exit 137`), **`0`** lỗi timeout/reset. | `docker run --rm <cf-image> sh -c "command -v magick"` (phải non-zero); `docker run --rm <cf-image> date +%Z`; Staging soak script + Cloudflare Container metrics. |
| **Gate 4 — 2-Stage DB Integrity & Latency** | Phase 00 & Phase 01 | 1. Atlas Singapore (`ap-southeast-1`) ghim **MongoDB 7.0** + 5 compensating controls (TLS 1.2+, SCRAM `>= 32` ký tự, Least Privilege `writebuddy`, Alerting, `maxPoolSize: 20`).<br>2. Stage 1 bắt buộc `docker compose stop api` trước `mongodump` và restore vào DB `writebuddy` **trống hoàn toàn**.<br>3. **Pass định lượng:** `countDocuments()` & `listIndexes()` khớp **100%** mọi collection; `MONGODB_DB_NAME === 'writebuddy'`; Staging DO `apac-se` đạt RTT VN→API→Atlas **p95 `< 250 ms`**; hậu cutover có **`0`** `transactions` thiếu `orderId`. | Script đối chiếu `countDocuments()` + `listIndexes()` VPS vs Atlas; query `db.transactions.countDocuments({ orderId: { $exists: false } }) === 0`; đo 50 mẫu RTT từ mạng VN tới Staging `GET /health` & `/writing-questions`. |
| **Gate 5 — Edge Contract & Clean Decommission** | Phase 01 & Phase 02 | 1. `writebuddy-maintenance` sở hữu **duy nhất** route `api.writebuddy.io.vn/*` qua Service Binding `WRITEBUDDY_API`.<br>2. Test e2e `POST /clerk-webhook` bằng chữ ký Svix thật (**`200`** đúng / **`401`** sai) qua đủ 4 chặng (`Maintenance → API GW → DO → Container`).<br>3. Preflight `OPTIONS` + `GET /health` kèm `ngrok-skip-browser-warning: 1` trả đủ CORS (`Access-Control-Allow-Headers`, `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, `Vary: Accept, Origin`) và không ghi đè `X-RateLimit-*`; lỗi `503` do Container sập **không** mang `X-WriteBuddy-Maintenance: 1`.<br>4. **1 lượt deploy sạch** qua GitHub Actions `ubuntu-latest` + `pnpm run test:ci` PASS.<br>5. Diễn tập rollback `< 30s` thành công; giữ VPS standby (`SCHEDULER_ENABLED=false` / stopped) soak **48–72 giờ** (tối đa 7 ngày) không sự cố trước khi hủy VPS. | `deploy/maintenance` & `deploy/cloudflare-api` unit tests; Svix webhook CLI/Dashboard replay; `curl -i -X OPTIONS`; GitHub Actions run green; rollback drill timed log. |

---

## 6. Bảng Biến Môi trường & Secrets Đầy đủ (Production & Staging)

> **Quy tắc bảo mật:** Không bao giờ commit giá trị secret vào `wrangler.toml` hoặc git. Toàn bộ secret nạp qua `wrangler secret put <KEY>` (Worker Gateway chuyển tiếp vào Container qua `ctx.container.start({ env })`, tổng env < 640,000 bytes).

| Nhóm | Biến / Secret | Phân loại | Giá trị / Quy tắc Production (Cloudflare) | Ghi chú Migration |
| :--- | :--- | :---: | :--- | :--- |
| **Core Runtime** | `NODE_ENV` | Var | `production` | Đặt trong `wrangler.toml` `[vars]` |
| | `PORT` | Var | `9001` | Container listen `0.0.0.0:9001` |
| | `TZ` | Var | Theo Pre-flight #6 *(mặc định khuyến nghị `Asia/Ho_Chi_Minh` nếu VPS dùng VN, hoặc giữ nguyên `UTC` nếu VPS đang UTC để không lệch lịch gửi email 09:00)* | Cần gói `tzdata` trong `production-cf` |
| | `CORS_ORIGIN` | Var | Danh sách origin production (không dùng `*`) | Khớp VPS hiện tại (`https://writebuddy.io.vn,https://app.writebuddy.vn`) |
| | `WEB_APP_ORIGIN` | Var | `https://writebuddy.io.vn` *(hoặc origin deep-link email hiện tại)* | Bắt buộc cho deep-link email báo điểm |
| | `THROTTLE_TTL` / `THROTTLE_LIMIT` / `DAILY_GRADING_LIMIT` | Var | Giữ nguyên giá trị prod hiện tại (`60000` / `60` / limit) | Đọc theo `CF-Connecting-IP` sau Phase 01 |
| **Migration Flags (Mới)** | `SCHEDULER_ENABLED` | Var | Prod CF: **`true`**; VPS Standby: **`false`** | Chống dual-cron spam email |
| | `ENABLE_ONLINE_CRAWL` | Var | Prod CF: **`false`**; Local/CI CLI: `true` | Chặn `POST /admin/questions/crawl` (`503`) |
| | `FROM_FILE_MAX_CONCURRENCY` | Var | `3` *(tối đa `4`)* | Chống OOM `1 GiB` khi upload 10 MB đồng thời |
| | `MONGODB_MAX_POOL_SIZE` | Var | `20` | Bảo vệ connection pool MongoDB Atlas |
| | `ENSURE_INDEXES_ON_BOOT` | Var | `true` *(với fast-path gom/tối ưu)* | Giữ cold-start `<= 5s` |
| **Database** | `MONGODB_URI` | **Secret** | `mongodb+srv://wb_prod:<32+chars>@<cluster>.mongodb.net/?retryWrites=true&w=majority&tls=true` | Least-privilege user chỉ `readWrite` trên `writebuddy` |
| | `MONGODB_DB_NAME` | Var | **`writebuddy`** *(BẮT BUỘC tường minh)* | Cấm để trống (tránh fallback `ielts_writing_ai_grader`) |
| | `MONGODB_TIMEOUT_MS` | Var | `10000` | Timeout chọn server Atlas |
| **AI Providers** | `OPENAI_API_KEY` | **Secret** | Secret production *(fail-closed lúc boot)* | Bắt buộc có trước khi start container |
| | `OPENAI_BASE_URL` / `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` / `OPENAI_VISION_BASE_URL` | Var | Giữ nguyên prod (`gpt-6-luna`, ...) | Đối chiếu `/opt/writebuddy/.env` |
| | `LEARNING_CONTENT_MODEL` / `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY` | Var / **Secret** | Giữ nguyên prod (`gpt-5.6-luna` theo `deployment-guide.md`) | Cặp URL + Key phải đồng bộ |
| | `SAMPLE_ESSAY_IMAGE_HOSTS` | Var | Giữ nguyên prod | Allowlist host ảnh bài mẫu |
| **Auth & Webhooks** | `CLERK_SECRET_KEY` | **Secret** | Secret production *(fail-closed lúc boot)* | — |
| | `CLERK_PUBLISHABLE_KEY` | Var | Key production | — |
| | `CLERK_WEBHOOK_SECRET` | **Secret** | `whsec_...` (Clerk Dashboard) | Verify `rawBody` Svix |
| | `ADMIN_USER_IDS` / `CONTENT_EDITOR_USER_IDS` | Var / **Secret** | CSV Clerk user IDs | Đọc 1 lần lúc boot (fail-closed nếu rỗng) |
| | `DISCORD_WEBHOOK_URL` | **Secret** | URL kênh thông báo đăng ký + deploy | Dùng chung cho `apps/api` và CI `notify_discord` |
| **Payment & Email** | `SEPAY_BANK_CODE` / `SEPAY_ACCOUNT_NUMBER` | Var | Giữ nguyên prod | — |
| | `SEPAY_API_TOKEN` / `SEPAY_WEBHOOK_KEY` | **Secret** | Giữ nguyên prod (**bắt buộc khác rỗng**) | Fail-closed `401` từ Phase 00 |
| | `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | **Secret** / Var | Giữ nguyên prod (`noreply@writebuddy.vn`) | — |
| **R2 & Observability** | `CLOUDFLARE_ACCOUNT_ID` / `R2_BUCKET_NAME` / `R2_PUBLIC_URL` | Var | Giữ nguyên prod | — |
| | `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | **Secret** | Giữ nguyên prod | — |
| | `SENTRY_DSN` | **Secret** | DSN production | Theo dõi lỗi runtime |
| **Edge Maintenance (`deploy/maintenance`)** | `API_BACKEND` | Var / KV | Mặc định `vps`; chuyển **`cloudflare`** lúc Stage-2 Cutover | Đọc ưu tiên KV → env var |
| | `WRITEBUDDY_API` | Service Binding | `service = "writebuddy-api-gateway"` | Zero-latency internal hop |
| | `MAINTENANCE_KV` / `BYPASS_SECRET` / `BYPASS_IPS` | KV / **Secret** / Var | Giữ cấu hình đã triển khai | `BYPASS_SECRET` tuyệt đối không dùng chung với `VITE_MAINTENANCE_BYPASS_KEY` |
| **GitHub Actions CI/CD** | `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | **GH Secret** / Var | Quyền deploy Workers + Containers | Dùng trên `ubuntu-latest` từ Phase 02 |
| | `PRODUCTION_MONGODB_DB_NAME` | **GH Var** | **`writebuddy`** | Safety guard giữ nguyên trong `deploy-api.yml` |
| | `APP_VERSION` / `GIT_SHA` / `BUILD_AT` | Build Args | Truyền khi build image (`GET /version`) | Đối chiếu `RELEASE_SHA` sau deploy |

---

## 7. Ma trận Kiểm thử Tổng thể (Test & Verification Matrix)

| Tầng kiểm thử | Công cụ / Lệnh | Phạm vi & Pha áp dụng | Tiêu chí Pass |
| :--- | :--- | :--- | :--- |
| **API Unit & Contract Tests** | `pnpm --filter @writebuddy/api test` | Phase 00 (SePay P0), Phase 01 (`ClientIpThrottlerGuard`, `runtime-flags`, `/health 503`, `payment-event 14m`, `crawl 503`, `from-file` limit) | 100% pass, 0 regression trên 26 modules |
| **Web Unit Tests** | `pnpm --filter @writebuddy/web test` | Phase 01 (`checkout-order-stream.test.ts` + toàn bộ `maintenance-*.test.ts`) | 100% pass, SSE fallback `<= 5s` |
| **Edge & Gateway Worker Tests** | `cd deploy/maintenance && npm run verify`<br>`cd deploy/cloudflare-api && npm test` | Phase 01 (`API_BACKEND` switch, Service Binding, `rawBody` intact, CORS headers, readiness probe, `scheduled` keep-warm) | 100% pass, không tiêm `X-WriteBuddy-Maintenance` khi Container lỗi |
| **CI Workflow Safety Contract** | `pnpm run test:ci` *(gồm `test:deploy-workflow` + `typecheck` + `build`)* | Phase 00, Phase 01, Phase 02 (sau khi cập nhật `deploy-api.yml` & `validate-api-deploy-workflow.mjs`) | Exit code `0`, contract deploy Cloudflare hợp lệ |
| **Staging Integration & Soak** | Script tải + Svix replay + SSE kill + `curl` timing trên `api-staging.writebuddy.io.vn` | Phase 01 (Gates 1, 2, 3, 4, 5) | Cold start `<= 5s`; RTT p95 `< 250ms`; RAM `< 75%`; `0` OOM; grading >100s pass; Svix `200`/`401` |
| **Production Cutover & Drill** | Smoke checklist qua `BYPASS_SECRET` + Rollback Drill timed | Phase 00 (Stage 1) & Phase 02 (Stage 2) | 100% endpoints xanh; rollback Stage 2 `< 30s`; 0 orphan `transactions` |

---

## 8. Tóm tắt Chiến lược Rollback & Ranh giới An toàn Dữ liệu

| Chặng | Kịch bản kích hoạt Rollback | Thời gian Rollback | Thủ tục tóm tắt | Ranh giới Dữ liệu (Data Boundary) |
| :--- | :--- | :---: | :--- | :--- |
| **Stage 1: DB Cutover** *(Phase 00)* | Lỗi kết nối Atlas, sai count/index, hoặc lỗi auth **TRƯỚC khi tắt Maintenance** | **~2 phút** | Khôi phục `MONGODB_URI=mongodb://mongodb:27017` trên VPS `.env` → `docker compose up -d api` → verify `/health` → tắt Maintenance. | **0 mất dữ liệu** vì chưa có giao dịch user nào ghi vào Atlas. **CẢNH BÁO:** Sau khi đã mở traffic lên Atlas và phát sinh giao dịch thật, **KHÔNG** rollback thẳng về VPS `mongo:7` (sẽ gây split-brain); buộc xử lý forward trên Atlas hoặc bảo trì reverse-dump (khả thi nhờ ghim MongoDB 7.0). |
| **Stage 2: Compute Cutover** *(Phase 02)* | Lỗi 5xx, RTT cao bất thường, OOM, lỗi Svix/SePay, hoặc lỗi grading sau khi cắt sang Cloudflare | **`< 30 giây`** *(đã diễn tập bắt buộc)* | 1. Đổi KV `API_BACKEND="vps"` trên `writebuddy-maintenance`.<br>2. Trên VPS standby: `docker compose start api` (đã trỏ sẵn vào **cùng MongoDB Atlas**; bật lại `SCHEDULER_ENABLED=true` sau khi chắc chắn CF Container đã dừng cron). | **0% mất dữ liệu** (VPS và Cloudflare dùng chung duy nhất 1 MongoDB Atlas `writebuddy`). |
