# `@writebuddy/api-worker` — Hono v4 + Cloudflare D1 API

Cloudflare Workers API runtime cho WriteBuddy, thay thế backend NestJS + MongoDB trên VPS theo kiến trúc serverless thuần edge.

---

## 1. Tổng Quan Kiến Trúc

- **Framework & Runtime:** Hono v4 (`hono`) chạy trên Cloudflare Workers (`nodejs_compat`, `compatibility_date = "2026-08-04"`).
- **Cơ sở dữ liệu:** Cloudflare D1 (`@writebuddy/db-d1`, Drizzle ORM) với **32 bảng `STRICT`** (định nghĩa tại `packages/db-d1/src/schema/{auth,core,payment,grading,ops,questions,engagement}.ts`), cấu hình primary region `apac` khi provision.
- **Read Replication & Consistency (`apps/api-worker/src/middleware/d1-mode.ts`):**
  - Mặc định **`first-primary`** trên toàn bộ route.
  - Chỉ cho phép **`first-unconstrained`** trên đúng **3 nhóm public read**:
    1. `GET /writing-questions` và `GET /writing-questions/*`
    2. `GET /leaderboard`
    3. `POST /vocabulary/lookup`
  - **0** header `x-d1-bookmark` (không đọc, không phát ra response).
- **Đăng nhập:** Better Auth chạy ngay trong Worker, dữ liệu nằm ở năm bảng `auth_*` của D1. API chỉ nhận `Authorization: Bearer <token>`, không đọc cookie phiên ở route ứng dụng. Xem [mục Đăng nhập](#đăng-nhập-better-auth).
- **Không Container, Không Cron:**
  - **0** Cloudflare Container.
  - **0** Cron Triggers và **0** `scheduled()` handler (`src/index.ts` chỉ export `fetch` và `queue`).
  - Hết hạn subscription/order và ân hạn SePay 24h xử lý bằng **pure-read lazy expiry** ngay trong luồng đọc/ghi.

---

## 2. Bindings, Biến Môi Trường & Secrets

Đối chiếu 1-1 với [`apps/api-worker/cloudflare.config.ts`](./cloudflare.config.ts) và [`apps/api-worker/src/env.ts`](./src/env.ts):

> [!IMPORTANT]
> Trong `apps/api-worker/cloudflare.config.ts`, `mode === 'local' | 'development' | 'test'` dùng ID placeholder cục bộ (`11111111-1111-4111-8111-111111111111` cho D1 vì `cf` từ chối nil UUID `00000000-...`, và `0000...` cho KV) để chạy dev/test local. Khi deploy qua `scripts/deploy-api-worker.mjs` (`--mode staging` hoặc `--mode production`), cấu hình đọc trực tiếp `D1_DATABASE_ID`, `LEADERBOARD_KV_ID` và tên resource từ biến môi trường và fail-closed nếu thiếu.
> **Lưu ý về biến Dashboard khi dùng `cf deploy`:** `cf deploy` luôn giữ **Secret** (`cf workers secrets update <NAME> --worker <WORKER> --type secret_text --text "<value>"`), nhưng **không giữ** biến **Plaintext** chỉ đặt trên Cloudflare Dashboard (`keepVars: false`). Mọi biến runtime theo môi trường cần đặt dưới dạng **Secret** (encrypted) trên Cloudflare Dashboard hoặc khai báo trong `cloudflare.config.ts`.

### Cloudflare Bindings (`cloudflare.config.ts` & `WorkerEnv`)

| Binding | Loại | Cấu hình trong `cloudflare.config.ts` (Staging / local defaults) |
| --- | --- | --- |
| `DB` | `D1Database` | `database_name = "writebuddy-db-staging"`, `migrations_dir = "../../packages/db-d1/drizzle"` |
| `LEADERBOARD_KV` | `KVNamespace` | `id = "00000000000000000000000000000000"` (placeholder) |
| `R2_BUCKET` | `R2Bucket` | `bucket_name = "writebuddy-media-staging"` |
| `GRADING_WORKFLOW` | `Workflow<GradingWorkflowParams>` | `name = "grading-workflow"`, `class_name = "GradingWorkflow"` |
| `REMOVE_WATERMARK_WORKFLOW` | `Workflow<RemoveWatermarkWorkflowParams>` | `name = "remove-watermark-workflow"`, `class_name = "RemoveWatermarkWorkflow"` |
| `PAYMENT_SESSION_DO` | `DurableObjectNamespace<PaymentSessionDO>` | `class_name = "PaymentSessionDO"`, migration `v1` (`new_sqlite_classes`) |
| `EVENTS_QUEUE` | `Queue<EventsQueueMessage>` | Producer + Consumer `writebuddy-events-staging`, `max_batch_size = 20`, `max_batch_timeout = 5`, `max_retries = 5`, `dead_letter_queue = "writebuddy-events-dlq-staging"` |
| `EMAIL` | `SendEmail` | `[[send_email]]`, `allowed_sender_addresses = ["noreply@writebuddy.io.vn"]`. Đổi địa chỉ gửi thì sửa cả danh sách này lẫn `EMAIL_FROM` |
| `INTERNAL_RATE_LIMITER` | `RateLimiterBinding` | `namespace_id = "1001"`, `simple = { limit = 60, period = 60 }` |

### Environment Variables & Secrets (`WorkerEnv` trong `src/env.ts`)

| Nhóm | Tên biến | Phân loại | Ghi chú |
| --- | --- | --- | --- |
| Build metadata | `APP_VERSION`, `GIT_SHA`, `BUILD_AT` | Var (`[vars]`) | Mặc định local: `0.0.1`, `local`, `1970-01-01T00:00:00.000Z` |
| Auth (Better Auth) | `BETTER_AUTH_SECRET` | Secret | **Bắt buộc**, ít nhất 32 ký tự ngẫu nhiên. Thiếu hoặc ngắn hơn thì mọi yêu cầu auth lỗi |
| Auth (Better Auth) | `BETTER_AUTH_URL` | Var | Origin công khai của API. **Bắt buộc** ngoài localhost |
| Auth (Google) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Var / Secret | Tùy chọn. Thiếu thì `GET /auth/google/start` trả `503`. Redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google` |
| Auth (email) | `AUTH_REQUIRE_EMAIL_VERIFICATION` | Var | Chỉ giá trị `true` mới bắt xác minh email; mặc định tắt |
| Auth (CAPTCHA) | `TURNSTILE_SECRET_KEY` | Secret | Có thì bật Turnstile cho đăng ký và quên mật khẩu. Phải đặt cùng `VITE_TURNSTILE_SITE_KEY` của web |
| Admin / Roles | `ADMIN_USER_IDS`, `CONTENT_EDITOR_USER_IDS` | Var / Secret | CSV `auth_users.id` của Better Auth (rỗng = không ai có quyền). Đọc ở mỗi request |
| Quota & Origin | `DAILY_GRADING_LIMIT`, `WEB_APP_ORIGIN` | Var | `WEB_APP_ORIGIN` dùng cho deep-link email, trang web nhận kết quả đăng nhập Google, trang `/reset-password` duy nhất được nhận link đặt lại mật khẩu & fallback origin CORS |
| CORS & Local Dev | `CORS_ORIGIN` | Var | CSV origin được phép (bỏ qua `*` khi dùng credentials). Better Auth dùng chung danh sách này làm `trustedOrigins`. **Bắt buộc** đặt đúng origin web của từng môi trường (Production: `https://writebuddy.io.vn`) khi deploy Staging/Production (request non-loopback sẽ fail-closed nếu thiếu biến này) |
| CORS & Local Dev | `LOCAL_DEV_MODE` | Var (local-only) | Chỉ dùng trong `.dev.vars` kèm loopback host; tuyệt đối không đặt trong `cloudflare.config.ts`/staging/prod |
| AI Grading & Vision | `OPENAI_API_KEY`, `OPENAI_VISION_API_KEY` | Secret | Key cho grading & Task 1 vision |
| AI Grading & Vision | `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_MODEL_TASK1`, `OPENAI_VISION_MODEL`, `OPENAI_VISION_BASE_URL` | Secret | Model & endpoint override. Không bí mật, nhưng biến thường đặt trên Dashboard bị xóa ở lần `cf deploy` sau. Mất `OPENAI_BASE_URL` thì `OPENAI_API_KEY` bị gửi tới OpenAI chính thức |
| AI Learning Surfaces | `LEARNING_CONTENT_API_KEY`, `LEARNING_CONTENT_BASE_URL` | Secret | Key và địa chỉ cho guide/collocations/sample và viết lại bài không có ảnh. Đặt cả hai hoặc bỏ cả hai. Chỉ có một nửa thì viết lại bài không có ảnh báo lỗi và không gửi gì; ba nội dung kia vẫn ghép với `OPENAI_*`, có thể sai nhà cung cấp (trừ `api.deepseek.com` thiếu key: báo lỗi). Địa chỉ không bí mật, nhưng biến thường đặt trên Dashboard bị xóa ở lần `cf deploy` sau |
| AI Learning Surfaces | `LEARNING_CONTENT_MODEL` | Secret | Model mà địa chỉ trên phục vụ. Thiếu thì guide/collocations/sample dùng `deepseek-v4-flash`, còn viết lại bài không có ảnh dùng `OPENAI_MODEL`. Cũng bị xóa nếu đặt là biến thường trên Dashboard |
| Media & R2 | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Secret | Presigned URL (`aws4fetch`) |
| Media & R2 | `R2_PUBLIC_URL`, `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `SAMPLE_ESSAY_IMAGE_HOSTS` | Var | Public base URL & allowlist ảnh Task 1 |
| Payment (SePay) | `SEPAY_WEBHOOK_KEY` | Secret | Xác thực webhook `/payment/webhook/sepay` |
| Payment (SePay) | `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER` | Var | Thông tin tài khoản nhận thanh toán |
| Notifications | `EMAIL_FROM` | Secret | Địa chỉ gửi, dạng trần: `noreply@writebuddy.io.vn`. **Không có mặc định:** thiếu biến này thì mọi email (gồm email đặt lại mật khẩu) bị bỏ qua, chỉ ghi cảnh báo. Giá trị không bí mật, nhưng phải đặt bằng `cf workers secrets update EMAIL_FROM --worker <worker> --type secret_text --text "noreply@writebuddy.io.vn"`: biến thường đặt trên Dashboard bị xóa ở lần `cf deploy` sau. Không thêm vào `env` của `cloudflare.config.ts`, vì như vậy mọi môi trường đều gửi mail thật |
| Notifications | `DISCORD_WEBHOOK_URL` | Secret | Thông báo Discord khi có người đăng ký |
| Internal & CI | `INTERNAL_SERVICE_TOKEN`, `GITHUB_WORKFLOW_DISPATCH_TOKEN` | Secret | Auth `/internal/*` & dispatch workflow |
| Internal & CI | `GITHUB_REPO`, `GITHUB_WORKFLOW_REF` | Var | Repo & ref cho workflow dispatch |
| Cloudflare Access | `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` | Secret | Service Token nếu `/internal/*` đứng sau Access |
| Cloudflare Access | `CF_ACCESS_AUD`, `CF_ACCESS_TEAM_DOMAIN` | Var | Xác thực Access JWT |

**Gọi AI trong Worker:** tạo client OpenAI bằng `createWorkerOpenAi` (`src/utils/openai-client.ts`), không dùng `new OpenAI` trực tiếp. Hàm này lọc khóa khỏi phản hồi lỗi, nên lỗi ghi ra log hoặc D1 không chứa khóa mà nhà cung cấp nhắc lại nguyên văn.

---

## 3. Route Groups (`src/index.ts`)

Toàn bộ route được mount trong `createApp()` tại [`apps/api-worker/src/index.ts`](./src/index.ts):

| Nhóm | D1 Mode | Routes chính |
| --- | --- | --- |
| **Public & Read** | `first-primary` (`/health`, `/version`, `/email-leads`), `first-unconstrained` (3 nhóm read) | `GET /health`, `GET /version`, `GET /writing-questions`, `GET /writing-questions/:id`, `GET /writing-questions/:id/{writing-guide,collocations,sample-essay}`, `GET /leaderboard`, `POST /vocabulary/lookup`, `POST /email-leads` |
| **Auth** | `first-primary` (kết nối D1 riêng) | `GET /api/auth/{ok,get-session,callback/google,reset-password/:token,verify-email}`, `POST /api/auth/{sign-up/email,sign-in/email,sign-out,update-user,request-password-reset,reset-password,one-time-token/verify}`, `GET /auth/google/start`, `GET /auth/google/finish` |
| **Authenticated User CRUD** | `first-primary` | `POST /user/avatar`, `GET /quota`, `GET/PATCH /user-settings`, `GET /onboarding/status`, `POST /onboarding/{complete,skip,entry-test}`, `GET /submissions`, `GET /submissions/question/:questionId`, `GET /submissions/:id`, `GET/PUT /submissions/:submissionId/share`, `GET /shared-submissions/:shareToken`, `GET/POST/PATCH/DELETE /shared-submissions/:shareToken/comments*`, `POST /feedback`, `GET /tracking/progress`, `POST /telemetry/wait-event` |
| **Payment, Subscription & Webhooks** | `first-primary` | `POST /payment/orders`, `GET /payment/orders/:id`, `POST /payment/orders/:id/cancel`, `GET /payment/orders/:id/stream`, `GET/PATCH /subscription`, `POST /subscription/cancel`, `GET /subscription/transactions`, `POST /payment/webhook/sepay` |
| **Uploads & Async Grading** | `first-primary` | `POST /uploads/presign`, `POST /grading`, `POST /grading/from-file`, `POST /grading/full-test`, `POST /grading/:submissionId/rewrite`, `GET /grading/jobs/:id` |
| **Admin** | `first-primary` | `GET /admin/me`, `GET/PATCH /admin/feedback*`, `GET /admin/users*`, `GET /admin/usage-stats`, CRUD & bulk-status `/admin/questions*`, `GET /admin/questions/crawl-status`, `POST /admin/questions/crawl`, `POST /admin/questions/:id/remove-watermark`, `GET /admin/questions/remove-watermark-jobs/:jobId`, `GET/PATCH/POST /admin/questions/:id/{writing-guide,collocations,sample-essay,generate-*}` |
| **Internal (`/internal`)** | `first-primary` (0 CORS) | `POST /internal/writing-questions/:id/surfaces`, `POST /internal/uploads/presign`, `POST /internal/writing-questions/batch-upsert`, `POST /internal/writing-questions/lookup-hashes`, `POST /internal/writing-questions/orphan-candidates`, `POST /internal/crawl-runs` |

### Hướng dẫn, collocations và bài mẫu của đề Task 1

- Ba nội dung này dựa trên bản mô tả hình của đề, lưu ở `writing_questions.visual_inventory_json`. Đề chưa có bản mô tả, hoặc bản cũ không còn khớp ảnh, thì Worker đọc ảnh bằng model vision ở lần mở đầu tiên rồi lưu lại. Các lần sau không tải ảnh và không gọi AI cho bước này. Khi quản trị viên tạo lại với `force=true`, Worker kiểm tra lại ảnh, vì ảnh có thể đã được thay ở cùng địa chỉ. Nếu CDN còn giữ ảnh cũ thì kết quả vẫn theo ảnh cũ; hãy dùng địa chỉ mới cho ảnh thay thế.
- Nhiều request mở cùng một đề lần đầu có thể cùng gọi model, nhưng tất cả dùng chung một bản được lưu.
- Ảnh phải là `https` và thuộc `cms.youpass.vn`, host của `R2_PUBLIC_URL` hoặc `SAMPLE_ESSAY_IMAGE_HOSTS`. Ảnh tối đa 5 MB. Đề không có ảnh, ảnh ở host khác, quá lớn hoặc không tải được thì trả `503` và không gọi AI.
- **Model:** `OPENAI_VISION_MODEL`, rồi `OPENAI_MODEL_TASK1`, rồi `OPENAI_MODEL`.
- **Key và endpoint:** `OPENAI_VISION_API_KEY` chỉ đi với `OPENAI_VISION_BASE_URL` hoặc endpoint OpenAI chính thức. Không có key riêng thì dùng `OPENAI_API_KEY` với `OPENAI_VISION_BASE_URL`, rồi `OPENAI_BASE_URL`. Model ở địa chỉ được dùng phải đọc được ảnh.
- Viết lại bài Task 1 có ảnh (`POST /grading/:submissionId/rewrite`) dùng cùng quy tắc model, key và endpoint.

### Đăng nhập (Better Auth)

- **Đường dẫn:** chỉ các cặp method + path trong hàng **Auth** ở trên được chuyển vào Better Auth; mọi `/api/auth/*` khác trả `404`. `verify-email` chỉ mở khi `AUTH_REQUIRE_EMAIL_VERIFICATION=true`.
- **Giới hạn theo IP** (đếm trong bảng `auth_rate_limits`, khoá theo `cf-connecting-ip`): đăng nhập 60 lần/5 phút, đăng ký 60 lần/giờ, yêu cầu đặt lại mật khẩu 5 lần/5 phút, bắt đầu Google 60 lần/5 phút, đổi mã một lần 60 lần/5 phút.
- **Email** đi qua `EVENTS_QUEUE` (`auth.email`); link sống 60 phút. Đặt lại mật khẩu thành công sẽ thu hồi mọi phiên cũ và đánh dấu email đã xác minh.
- **Gửi email** (`src/services/email-client.ts`): mọi email đi qua Cloudflare Email Service bằng binding `EMAIL`, không cần API key.
  - Domain gửi phải được bật Email Sending; gửi tới người nhận bất kỳ cần Workers Paid.
  - Lỗi của riêng một email (sai địa chỉ, người nhận bị chặn) được ghi log rồi bỏ. Lỗi hạn mức, sự cố và lỗi cấu hình được queue thử lại rồi chuyển vào DLQ: cách 60 giây, riêng `E_DAILY_LIMIT_EXCEEDED` cách 6 giờ.
  - Dịch vụ không có idempotency key, nên một message bị queue giao lại có thể gửi trùng.
  - Khi `LOCAL_DEV_MODE=true`, link đặt lại mật khẩu trỏ về localhost được in ra console thay vì gửi. Các email khác được `cf dev` giả lập nếu đã đặt `EMAIL_FROM`.
- **Google:** lần liên kết đầu tiên với tài khoản có sẵn sẽ xoá mật khẩu và mọi phiên cũ của tài khoản đó. Token Google không được lưu.
- **Ảnh đại diện:** đổi qua `POST /user/avatar` (multipart `file`, tối đa 10 MB), không đổi được qua `update-user`.
- **Cấp quyền admin:** người cần quyền đăng nhập, mở trang Hồ sơ, sao chép "Mã tài khoản" rồi đưa cho người vận hành đặt vào `ADMIN_USER_IDS`. Không tra mã theo email trong D1 và không lấy từ tin Discord: khi email chưa xác minh, tài khoản mang email đó có thể do người khác tạo.
- **Migration:** `0001_better_auth.sql` đổi tên `users.clerk_id` thành `users.auth_user_id` và xoá bảng `leaderboard_user_identities`, nên bản Worker cũ lỗi từ lúc migrate tới lúc deploy bản mới. Thứ tự chuyển production ở [runbook mục 5.3](../../docs/cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

---

## 4. Hướng Dẫn Chạy Localhost (`:9001` API + `:9000` Web)

### Thiết lập lần đầu

```bash
# 1. Tạo file biến môi trường local (đã gitignore, KHÔNG commit)
cp apps/api-worker/.dev.vars.example apps/api-worker/.dev.vars

# 2. Áp dụng migration D1 local & seed dữ liệu mẫu (idempotent, chạy lại an toàn)
pnpm run db:local:setup

# 3. Chạy đồng thời apps/web (http://localhost:9000) và apps/api-worker (http://localhost:9001)
pnpm dev
```

> [!NOTE]
> - `LOCAL_DEV_MODE=true` **chỉ** đặt trong `apps/api-worker/.dev.vars` (không thêm vào `cloudflare.config.ts`). Khi bật kèm request loopback (`localhost` / `127.0.0.1` / `::1`), Worker cho phép fallback upload qua `PUT /uploads/local-put`, phục vụ ảnh đề bài qua `GET /media/writing-questions/*`, đọc R2 local trực tiếp cho visual-hash & remove-watermark, mã hoá ảnh grading sang `data:` URL khi thiếu R2 S3 credentials, và gửi ảnh Task 1 trên localhost cho model vision dưới dạng `data:` URL.
> - Để chạy thêm blog: `pnpm run dev:all`. Để chạy legacy NestJS API: `pnpm run dev:legacy` (không đăng nhập được từ web hiện tại, vì API đó chỉ nhận token Clerk).

### Tùy chọn: Nạp bộ đề `writing_questions.json` vào D1 local

```bash
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts run \
  --input ./writing_questions.json \
  --out-dir ./etl-out \
  --database DB \
  --local
```

### Tùy chọn: Kiểm thử SePay Webhook local

```bash
curl -i -X POST http://localhost:9001/payment/webhook/sepay \
  -H "Authorization: Apikey local-sepay-dev-secret" \
  -H "Content-Type: application/json" \
  -d '{
    "id": 990001,
    "gateway": "MBBank",
    "transactionDate": "2026-12-20 12:00:00",
    "accountNumber": "0000000000",
    "content": "WBORDER1234",
    "transferType": "in",
    "transferAmount": 59000,
    "referenceCode": "FT2635400001"
  }'
```

### Lệnh Phát Triển & Kiểm Thử

```bash
# Local dev riêng api-worker (port 9001, D1/R2/KV local)
pnpm --filter @writebuddy/api-worker dev

# Setup D1 local (migrate + seed)
pnpm run db:local:setup

# Typecheck
pnpm exec turbo run typecheck --filter=@writebuddy/api-worker

# Unit & integration tests (@cloudflare/vitest-plugin chạy trên workerd)
pnpm exec turbo run test --filter=@writebuddy/api-worker

# Build Worker bundle (cf build --mode development)
pnpm exec turbo run build --filter=@writebuddy/api-worker

# Toàn bộ CI check từ repo root
pnpm run test:ci
```

---

## 5. Hướng Dẫn Nhanh ETL Questions-Only (`scripts/etl-mongo-to-d1/cli.ts`)

CLI `scripts/etl-mongo-to-d1/cli.ts` hỗ trợ 5 lệnh: `preflight`, `emit`, `load`, `reconcile`, `run`.

### Các cờ CLI thực tế

| Cờ | Mô tả |
| --- | --- |
| `--input <path>` | File JSON/NDJSON export từ MongoDB (không dùng chung với `--mongo-uri`) |
| `--mongo-uri <uri>` | Kết nối trực tiếp MongoDB (bắt buộc kèm `--db`) |
| `--db <name>` | Tên database MongoDB khi dùng `--mongo-uri` |
| `--collection <name>` | Tên collection nguồn (mặc định: `writing_questions`) |
| `--out-dir <dir>` | Thư mục chứa file SQL chunk sinh ra (mặc định: `./etl-out`) |
| `--offload-dir <dir>` | Thư mục ghi file R2 offload khi payload vượt ngưỡng |
| `--chunk-cap <bytes>` | Giới hạn byte mỗi chunk SQL (số nguyên dương) |
| `--database <d1-db>` | Tên/ID D1 database cho `load` và `reconcile` |
| `--remote` / `--local` | Chạy Wrangler trên D1 remote hoặc local (mặc định: `--local`) |
| `--resume-from <chunk>` | Tiếp tục `load` từ chunk chỉ định |
| `--dry-run` | Chạy `load` ở chế độ dry-run (không thực thi ghi D1) |
| `--seed-iso <iso>` | Timestamp ISO cố định cho seed `throttle_config` |
| `--bucket-size <n>` | Kích thước bucket khi đối soát 3 tầng (mặc định từ `BUCKET_SIZE`) |
| `--sqlite-file <path>` | Đối soát trực tiếp với file SQLite local (read-only) |
| `--wrangler-bin <path>` | Đường dẫn binary `wrangler` tùy chỉnh |
| `--wrangler-config <path>` | Đường dẫn `wrangler.toml` cho Wrangler |
| `--wrangler-env <env>` | Tên môi trường Wrangler (`--env`) |

### Luồng chạy chuẩn

> [!NOTE]
> Bắt buộc chạy qua `pnpm exec tsx`: Node không tự chạy được CLI này (lỗi `ERR_MODULE_NOT_FOUND`) vì mã nguồn `packages/domain` import nội bộ bằng đuôi `.js`. Trước khi `load`, và để chạy test ETL, xem cảnh báo và lệnh ở [runbook mục 5.2](../../docs/cloudflare-migration-maintenance-runbook.md#52-quy-trình-clean-slate-questions-only-etl).

```bash
# 1. Preflight (có thể ghi file offload nếu truyền --offload-dir)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts preflight \
  --input ./writing_questions.ndjson \
  --offload-dir ./etl-offload

# 2. Emit SQL chunks (truyền --offload-dir nếu có payload vượt ngưỡng R2 offload)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts emit \
  --input ./writing_questions.ndjson \
  --out-dir ./etl-out \
  --offload-dir ./etl-offload

# 3. Load lên D1 remote
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts load \
  --out-dir ./etl-out \
  --database writebuddy-db-staging \
  --remote

# 4. Reconcile 3 tầng (read-only)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts reconcile \
  --input ./writing_questions.ndjson \
  --database writebuddy-db-staging \
  --remote
```

> [!NOTE]
> `reconcile` là chế độ **read-only hoàn toàn** (`writeOffloadFiles: args.command !== 'reconcile'`): không ghi file offload và **không cần `--offload-dir`**. Ngược lại, `preflight` (và `emit`/`run`) sẽ ghi file offload nếu truyền `--offload-dir`.
