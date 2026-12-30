# Phase 02: Chuyển CI/CD sang `ubuntu-latest`, Stage-2 Compute Cutover, Rollback Drill & Giải thể VPS

- **Mục tiêu:** Chuyển hoàn toàn pipeline `.github/workflows/deploy-api.yml` khỏi self-hosted runner sang GitHub-hosted `ubuntu-latest` + `wrangler deploy`, thực hiện cắt lưu lượng `api.writebuddy.io.vn` từ VPS Caddy sang Cloudflare Containers qua Service Binding (`API_BACKEND=cloudflare`), diễn tập rollback `< 30 giây` về VPS standby, soak 48–72 giờ (tối đa 7 ngày), rồi giải thể VPS `116.118.9.81` sạch sẽ.
- **Thời lượng dự kiến:** 3–7 ngày *(gồm cửa sổ standby soak 48–72h)*.
- **Phụ thuộc:** Toàn bộ Phase 01 (PR #2 đã merge + toàn bộ STG-01..STG-09 PASS, lưu trong `reports/qa-phase-01.md`).
- **Hard Gate bắt buộc:** **Gate 5 (Edge Contract, Clean `ubuntu-latest` Deploy, Rollback `< 30s` Drill & Standby Soak 48–72h)**.

---

## 1. Phân quyền Sở hữu File Độc quyền (Phase 02 — PR #3 & Docs Sync)

| Đợt | Vai trò | Danh sách file ĐỘC QUYỀN | Ràng buộc |
| :--- | :--- | :--- | :--- |
| **P2-Dev (PR #3 — CI/CD)** | `Fullstack Dev (WriteBuddy)` | • `.github/workflows/deploy-api.yml`<br>• `scripts/validate-api-deploy-workflow.mjs` | Không sửa code ứng dụng `apps/*` hay `deploy/*`. Giữ nguyên toàn bộ chốt an toàn DB, `/health`, `/version`, Discord notify. |
| **P2-QA & P2-Review** | `Tester` / `Code Reviewer` | `plans/261218-1654-backend-api-cloudflare-migration/reports/qa-phase-02.md`<br>`.../reports/review-phase-02.md` | Read-only mã nguồn. |
| **Docs Sync** *(sau Go-Live)* | `Docs Manager (WriteBuddy)` | • `docs/deployment-guide.md`<br>• `docs/cloudflare-migration-maintenance-runbook.md`<br>• `deploy/cloudflare-api/README.md` *(mới)* | Chỉ cập nhật tài liệu sau khi Production ổn định. |

---

## 2. Bước 2.1 — PR #3: Chuyển `.github/workflows/deploy-api.yml` sang `ubuntu-latest` + `wrangler deploy`

> **Phát hiện kiểm chứng từ repo:** `pnpm run test:ci` ([package.json#L19-L20](file:///data/projects/Ieltswritingaigrader/package.json#L19-L20)) chạy `node scripts/validate-api-deploy-workflow.mjs`, hiện đang assert cứng cấu trúc Docker Hub + SSH VPS của `deploy-api.yml`. Vì vậy PR #3 **bắt buộc cập nhật đồng bộ** cả `.github/workflows/deploy-api.yml` và `scripts/validate-api-deploy-workflow.mjs`.

### 2.1. Đặc tả `.github/workflows/deploy-api.yml` mới
1. **Runner:** Đổi **toàn bộ** jobs (`test_and_verify`, `deploy_production`, `notify_discord`) từ `runs-on: [self-hosted, Linux, X64]` sang **`runs-on: ubuntu-latest`**.
2. **Triggers & Concurrency:** Giữ nguyên `push` trên `main` (thêm path `'deploy/cloudflare-api/**'`, `'scripts/validate-api-deploy-workflow.mjs'`), `workflow_dispatch` với 2 input bắt buộc `release_sha` và `confirm_database`, và `concurrency: { group: deploy-api-production, cancel-in-progress: false }`.
3. **Job 1 — `test_and_verify` (`ubuntu-latest`):**
   - `actions/checkout@v4` → `pnpm/action-setup@v4` (`11.2.2`) → `actions/setup-node@v4` (`22`, cache `pnpm`).
   - `pnpm install --frozen-lockfile` → `pnpm run test:ci`.
   - Chạy thêm unit test của 2 Edge Workers:
     ```bash
     (cd deploy/maintenance && npm run verify)
     (cd deploy/cloudflare-api && npm test)
     ```
4. **Job 2 — `deploy_production` (`ubuntu-latest`):**
   - **Giữ nguyên 4 chốt an toàn cốt lõi:**
     1. Validate `RELEASE_SHA` là 40-char lowercase hex SHA và thuộc lịch sử `origin/main` (`git merge-base --is-ancestor "$RELEASE_SHA" FETCH_HEAD`), sau đó `git checkout "$RELEASE_SHA"`.
     2. **Database Safety Guard:** Validate `CONFIRM_DATABASE` (`inputs.confirm_database || vars.PRODUCTION_MONGODB_DB_NAME`) khác rỗng **VÀ** khớp chính xác giá trị `MONGODB_DB_NAME` khai báo trong `deploy/cloudflare-api/wrangler.toml` (parse bằng Node script, fail ngay nếu khác `writebuddy`).
     3. Validate tồn tại `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID`.
     4. Cấm mọi script migrate/prewarm tự động trong deploy job (giữ nguyên negative assertions trong `validate-api-deploy-workflow.mjs#L33-L36`).
   - **Build & Deploy Cloudflare Container + Worker:**
     - Tính `APP_VERSION` từ `apps/api/package.json`, `GIT_SHA=$RELEASE_SHA`, `BUILD_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)`.
     - Truyền build metadata qua `--var APP_VERSION:... --var GIT_SHA:... --var BUILD_AT:...` (và build args Docker `APP_VERSION`/`GIT_SHA`/`BUILD_AT` để Container trả đúng `GET /version`).
     - Chạy `npx wrangler deploy` trong `deploy/cloudflare-api` (Docker daemon sẵn có trên `ubuntu-latest` build target `production-cf` và đẩy thẳng lên Cloudflare Containers Registry — **không còn cần Docker Hub hay SSH VPS**).
   - **Post-deploy Verification (đã tích hợp sẵn với Ops Bypass nếu đang bảo trì):**
     - Vòng lặp tối đa 30 lần × 2s gọi `curl -fsS` tới `https://api.writebuddy.io.vn/health` (kèm `-H "X-Maintenance-Bypass: $MAINTENANCE_BYPASS_SECRET"` nếu secret có cấu hình) kiểm tra HTTP `200` và `"mongo":"connected"`.
     - Gọi `GET /version` xác nhận JSON chứa chính xác `$RELEASE_SHA`.
     - Nếu `/health` hoặc `/version` thất bại → in hướng dẫn/kích hoạt rollback `wrangler rollback` (hoặc redeploy commit trước qua `workflow_dispatch`) và exit non-zero để kích hoạt cảnh báo Discord.
5. **Job 3 — `notify_discord` (`ubuntu-latest`):** giữ nguyên định dạng thông báo tiếng Việt/trạng thái + link Actions Run gửi tới `secrets.DISCORD_WEBHOOK_URL`.

### 2.2. Cập nhật `scripts/validate-api-deploy-workflow.mjs`
Cập nhật các assertion kiểm tra safety contract mới cho Cloudflare deploy:
- Không còn `[self-hosted, Linux, X64]`; mọi job dùng `ubuntu-latest`.
- Tồn tại `workflow_dispatch` với `release_sha` và `confirm_database`.
- Tồn tại `git merge-base --is-ancestor "$RELEASE_SHA" FETCH_HEAD`.
- Tồn tại bước kiểm tra `CONFIRM_DATABASE` khớp `MONGODB_DB_NAME` **trước** lệnh `wrangler deploy`.
- Tồn tại bước kiểm tra `/health` (`mongo.*connected`) và `/version` (`$RELEASE_SHA`) **sau** `wrangler deploy`.
- Giữ nguyên negative assertions cấm `migrate-vocabulary-cache-phonetic`, `prewarm-sample-essay-framework`, `vocabulary/lookup`, `sample-essay`.

---

## 3. Bước 2.2 — Chuẩn bị Production Cloudflare Trước Giờ Cutover (T-24h)

1. **Nạp toàn bộ Secrets Production** vào Worker `writebuddy-api-gateway` (theo bảng `plan.md#Mục-6`, đối chiếu từng key với `/opt/writebuddy/.env`):
   ```bash
   cd deploy/cloudflare-api
   for key in MONGODB_URI OPENAI_API_KEY LEARNING_CONTENT_API_KEY CLERK_SECRET_KEY CLERK_WEBHOOK_SECRET DISCORD_WEBHOOK_URL SEPAY_API_TOKEN SEPAY_WEBHOOK_KEY RESEND_API_KEY R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY SENTRY_DSN; do
     npx wrangler secret put "$key"
   done
   ```
2. **Deploy `writebuddy-api-gateway` (Production) ở chế độ chưa nhận traffic công khai:**
   - Gửi 1 lượt deploy sạch qua GitHub Actions `ubuntu-latest` (hoặc `wrangler deploy` đầu tiên để khởi tạo Service, rồi chạy 1 lượt GitHub Actions `workflow_dispatch` để xác nhận CI xanh 100%).
   - Xác minh Cloudflare Dashboard: `writebuddy-api-gateway` đã active, Cron `*/5 * * * *` đã đăng ký, Container `1× basic` đã ở trạng thái healthy.
   - **LƯU Ý DUAL-CRON:** Trong khoảng thời gian trước T-0 (khi VPS vẫn đang chạy `api`), tạm đặt `SCHEDULER_ENABLED = "false"` trên `writebuddy-api-gateway` (hoặc bật sang `"true"` ngay trong cửa sổ T-0 sau khi `docker compose stop api` trên VPS) để **tuyệt đối không có 2 scheduler chạy song song trên cùng Atlas DB**.
3. **Deploy `deploy/maintenance` (Production) ở trạng thái passthrough về VPS:**
   - Đảm bảo `deploy/maintenance/wrangler.toml` có `API_BACKEND = "vps"`, `MAINTENANCE_MODE = "false"`, `[[services]] binding = "WRITEBUDDY_API" service = "writebuddy-api-gateway"`, `[[kv_namespaces]] binding = "MAINTENANCE_KV"`, và route `api.writebuddy.io.vn/*`.
   - `cd deploy/maintenance && npx wrangler deploy` (xác nhận `api.writebuddy.io.vn` đang đi qua `writebuddy-maintenance` → VPS Caddy bình thường, 0 gián đoạn).
   - Xác minh DNS `api.writebuddy.io.vn` đang bật Orange Cloud (Proxied) + Universal SSL `Active`.
4. **Chuẩn bị sẵn file `.env` Standby trên VPS `116.118.9.81`:**
   - Xác nhận VPS `api` đang chạy image **có sẵn PR #2** (hỗ trợ `SCHEDULER_ENABLED`).

---

## 4. Bước 2.3 — Runbook Stage-2 Compute Cutover (Cửa sổ 10–15 phút)

> **Chọn khung giờ bảo trì:** 01:00–03:00 giờ Việt Nam (UTC+7).

### T-0: Chuyển đổi Lưu lượng & Ngăn Dual-Cron
1. **Bật Maintenance `scope: "all"` trên Cloudflare KV (`MAINTENANCE_KV`):**
   ```bash
   cd deploy/maintenance
   npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
     '{"maintenanceMode":true,"scope":"all","step":2,"apiBackend":"vps","estimatedEndTime":"<ISO_UTC_END>"}'
   ```
2. **Chờ 60 giây** để KV lan truyền toàn bộ Edge PoP và xác nhận `curl -i https://api.writebuddy.io.vn/health` trả `503` kèm `X-WriteBuddy-Maintenance: 1`.
3. **Dừng container `api` trên VPS `116.118.9.81` và chuẩn bị standby an toàn (chống dual-cron):**
   ```bash
   ssh <vps> "cd /opt/writebuddy && docker compose stop api"
   ```
   - Thêm/đặt `SCHEDULER_ENABLED=false` trong `/opt/writebuddy/.env` (giữ nguyên `MONGODB_URI` trỏ Atlas và image docker sẵn sàng để `docker compose start api` trong `< 10 giây` nếu cần rollback).
4. **Kích hoạt `SCHEDULER_ENABLED=true` trên `writebuddy-api-gateway` (nếu tạm tắt ở T-24h) và chuyển `API_BACKEND="cloudflare"` trên KV:**
   ```bash
   cd deploy/maintenance
   npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
     '{"maintenanceMode":true,"scope":"all","step":3,"apiBackend":"cloudflare","estimatedEndTime":"<ISO_UTC_END>"}'
   ```
   *(Chờ ~60 giây cho KV lan truyền.)*

### T+5m: Full Production Smoke Test qua Ops Bypass (`X-Maintenance-Bypass`)
Thực thi trọn bộ kiểm tra sau trước khi mở traffic cho user:
1. **`GET /health` & `GET /version`:**
   ```bash
   curl -fsS -H "X-Maintenance-Bypass: $BYPASS_SECRET" https://api.writebuddy.io.vn/health
   # Kỳ vọng: HTTP 200, {"ok":true,"service":"writebuddy-api","mongo":"connected",...}
   curl -fsS -H "X-Maintenance-Bypass: $BYPASS_SECRET" https://api.writebuddy.io.vn/version
   # Kỳ vọng: HTTP 200, commit khớp RELEASE_SHA
   ```
2. **CORS & Maintenance Header Contract:**
   - Preflight `OPTIONS` với `Origin: https://writebuddy.io.vn` + `ngrok-skip-browser-warning, X-Maintenance-Bypass` trả `204` đủ headers.
   - Request không có bypass nhận `503` + `X-WriteBuddy-Maintenance: 1` + `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`.
3. **Auth & Core Reads:** Đăng nhập tài khoản Ops trên `https://writebuddy.io.vn` (bật bypass) → mở danh sách đề, lịch sử nộp bài, quota, leaderboard.
4. **Grading Sync:** Nộp 1 bài Writing Task 2 thật (`POST /grading`) và 1 file upload (`POST /grading/from-file`) → nhận kết quả đầy đủ, kiểm tra email báo điểm + `user_progress_stats` cập nhật.
5. **Security & Isolation:**
   - `POST /sepay-payment` → **`404`**.
   - `POST /admin/questions/crawl` (với token admin) → **`503`** (online crawl disabled).
6. **Clerk Webhook (`rawBody` Svix):** Kích hoạt 1 test delivery từ Clerk Dashboard (khi mở bypass hoặc sau mở bảo trì) → nhận **`200`** (và payload sửa 1 byte nhận **`401`**).

### T+10m: Diễn tập Rollback `< 30 giây` (Bắt buộc — Gate 5)
Thực hiện **ngay trong cửa sổ bảo trì** (trước khi mở traffic cho user) để đo thời gian rollback thực tế:
1. Ghi mốc thời gian `t0`.
2. Trên VPS: `docker compose start api` (đã có `SCHEDULER_ENABLED=false` để không đụng cron).
3. Cập nhật KV `apiBackend: "vps"` (`wrangler kv key put ...`).
4. Verify qua `X-Maintenance-Bypass` rằng traffic trả về từ VPS Caddy (`GET /health` `200`). Ghi mốc `t1` — **yêu cầu `t1 - t0 < 30 giây`** (lưu ý KV propagation kiểm ngay tại PoP gần nhất; nếu cần tức thì không chờ KV 60s, chuẩn bị lệnh `wrangler deploy` nhanh hoặc giữ cửa sổ kiểm chứng).
5. Chuyển ngược về `apiBackend: "cloudflare"` và `docker compose stop api` trên VPS.

### T+15m: Go-Live Mở Traffic Production
```bash
cd deploy/maintenance
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":false,"scope":"all","step":4,"apiBackend":"cloudflare","estimatedEndTime":null}'
```
Theo dõi trực tiếp Cloudflare Workers Logs, Container CPU/RAM metrics, Sentry và MongoDB Atlas Connections trong 60 phút đầu.

---

## 5. Bước 2.4 — Cửa sổ Standby Soak (48–72 giờ, tối đa 7 ngày) & Giải thể VPS Sạch sẽ

### 5.1. Giám sát trong Cửa sổ 48–72 giờ (VPS Standby)
- VPS `116.118.9.81` giữ nguyên trạng thái **`api` stopped (`SCHEDULER_ENABLED=false`)**, **`mongodb` stopped** (volume & backup `.archive.gz` giữ nguyên).
- Theo dõi 5 chỉ số mỗi 12 giờ:
  1. **Error rate 5xx** trên Cloudflare Logs & Sentry: `0` lỗi đột biến / `0` OOM (`exit 137`).
  2. **Container RAM peak**: `< 70%` (`< 700 MiB`). Nếu vượt 70%, nâng `instance_type = "standard-1"` ngay.
  3. **MongoDB Atlas Connections & RTT**: ổn định `<= 20` connections, p95 latency bình thường.
  4. **4 Cron Jobs** (xác nhận qua log sau 24h đầu): `ExpireOrdersScheduler` chạy đều, `handleExpiry` (`00:05`), `handleReconcile` (`00:30`), `handleReminders` (`09:00` đúng giờ, **0 email trùng**).
  5. **Webhooks & Payments**: SePay thanh toán thật thành công, SSE/polling cập nhật mượt, `0` orphan `transactions`, Clerk `user.created` gửi Discord đều đặn.
- Chạy **1 lượt deploy thực tế qua GitHub Actions `ubuntu-latest`** (PR #3 hoặc bump patch) để chứng minh CI/CD hoàn toàn không còn phụ thuộc VPS.

### 5.2. Checklist Giải thể VPS `116.118.9.81` (Chỉ chạy sau 48–72h ổn định, tối đa ngày thứ 7)
1. **Chuyển `API_BACKEND = "cloudflare"` làm mặc định trong `deploy/maintenance/wrangler.toml`** và deploy lại (không chỉ phụ thuộc KV).
2. **Xác nhận GitHub Actions không còn job nào dùng `[self-hosted, Linux, X64]`:**
   - Kiểm tra toàn bộ `.github/workflows/*.yml`.
   - Gỡ đăng ký self-hosted runner trong `GitHub Repo → Settings → Actions → Runners` (nếu nằm trên VPS).
3. **Lưu trữ bản backup cuối cùng off-site:** tải `/opt/writebuddy/backup-pre-atlas-*.archive.gz` (nếu cần lưu trữ dài hạn) ra kho lưu trữ an toàn / R2 private bucket.
4. **Cập nhật DNS `api.writebuddy.io.vn`:**
   - Do route `api.writebuddy.io.vn/*` chạy hoàn toàn qua Cloudflare Worker + Service Binding `WRITEBUDDY_API`, thay bản ghi A trỏ IP VPS `116.118.9.81` thành bản ghi placeholder Proxied chuẩn Cloudflare Workers (`AAAA 100::` Proxied — không còn trỏ tới IP VPS cũ).
5. **Dọn secrets & workflow cũ không còn dùng:**
   - Xóa các GitHub Secrets/Vars chỉ dành cho VPS (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`) sau khi xác nhận không workflow nào khác (như `vps-maintenance.yml`) còn cần dùng; đánh dấu deprecated hoặc gỡ `.github/workflows/vps-maintenance.yml` nếu không còn VPS.
6. **Tắt & Hủy VPS `116.118.9.81`** tại nhà cung cấp VPS; cập nhật `docs/deployment-guide.md` và `docs/cloudflare-migration-maintenance-runbook.md` (Docs Manager).

---

## 6. Phân tích Failure Modes & Rollback Runbook Stage 2 (`< 30 giây`)

| Failure Mode | Dấu hiệu nhận biết | Xử lý / Rollback |
| :--- | :--- | :--- |
| **Container Cloudflare 5xx / OOM / RTT tăng vọt sau Go-Live** | Cloudflare Logs báo `503`/`exit 137`, Sentry tăng đột biến | Kích hoạt ngay **Rollback Runbook Stage 2** bên dưới (`< 30s`, `0%` mất dữ liệu). |
| **Dual-Cron spam email gia hạn sau khi rollback về VPS** | User nhận 2 email nhắc gia hạn | Khi rollback về VPS: giữ `SCHEDULER_ENABLED=false` trên VPS cho đến khi tắt hẳn Cron `*/5m` / dừng `writebuddy-api-gateway` trên Cloudflare, sau đó mới đổi VPS `.env` về `SCHEDULER_ENABLED=true`. |
| **GitHub Actions `ubuntu-latest` fail `validate-api-deploy-workflow.mjs`** | `pnpm run test:ci` đỏ | Luôn sửa đồng bộ `.github/workflows/deploy-api.yml` và `scripts/validate-api-deploy-workflow.mjs` trong cùng PR #3. |
| **Đổi DNS `api.writebuddy.io.vn` sang `100::` quá sớm** | Mất đường rollback về VPS Caddy | Chỉ đổi DNS sang `100::` ở bước giải thể cuối cùng (sau 48–72h soak thành công). |

### Rollback Runbook Stage 2 (Khẩn cấp — `< 30 giây`, `0%` Mất Dữ liệu)
1. **Bước 1 (T+0s — Khởi động VPS API):**
   ```bash
   ssh <vps> "cd /opt/writebuddy && docker compose start api && curl -fsS http://localhost:9001/health"
   ```
2. **Bước 2 (T+10s — Chuyển Edge Routing về VPS):**
   ```bash
   cd deploy/maintenance
   npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
     '{"maintenanceMode":false,"scope":"all","apiBackend":"vps"}'
   ```
3. **Bước 3 (T+25s — Xác minh):**
   - Kiểm `curl -fsS https://api.writebuddy.io.vn/health` trả `200` + `mongo: "connected"`.
   - Kiểm tra log VPS `docker compose logs --tail=30 api` thấy request production đang vào bình thường.
4. **Bước 4 (Hậu xử lý Cron):** Nếu quyết định ở lại VPS lâu hơn 1 giờ, vô hiệu hóa Cron `*/5m` trên Cloudflare Worker `writebuddy-api-gateway`, xác nhận container CF đã dừng, rồi mới bật lại `SCHEDULER_ENABLED=true` + `docker compose up -d api` trên VPS.
