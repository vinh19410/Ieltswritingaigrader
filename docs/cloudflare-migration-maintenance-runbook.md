# Runbook Bảo Trì Chuyển Đổi Hạ Tầng VPS → Cloudflare (WriteBuddy)

Tài liệu vận hành thực chiến cho operator WriteBuddy khi migrate hệ thống từ VPS (`116.118.9.81`) sang Cloudflare, đảm bảo người dùng nhận thông báo bảo trì rõ ràng khi đăng nhập/truy cập và không mất dữ liệu bài viết.

---

## 1. Tổng Quan Kiến Trúc Bảo Trì 2 Lớp

Hệ thống WriteBuddy hiện tại gồm:
- **Frontend (`apps/web`)**: Static Vite SPA triển khai trên **Cloudflare Workers Static Assets** (`apps/web/cloudflare.config.ts`: `name = "write-buddy"`, `notFoundHandling = "404-page"`; các route nằm trong `apps/web/public/_redirects`). Đây là Worker đang phục vụ `writebuddy.io.vn`; xem cổng 3 ở [mục 5.1](#51-cổng-tiền-điều-kiện-pre-cutover-gates). Các mục dưới còn ghi tên Worker cũ `writebuddy` và file cũ `apps/web/wrangler.toml`; hiểu là `write-buddy` và `cloudflare.config.ts`.
- **Backend (`apps/api`)**: NestJS API chạy trong Docker Compose tại `/opt/writebuddy` trên **VPS `116.118.9.81`** (`127.0.0.1:9001`), đứng sau **Caddy v2** (`api.writebuddy.io.vn`) và đang chuyển dần sang Cloudflare. API này xác thực bằng **Clerk**.
- **Backend mới (`apps/api-worker`)**: Hono + Cloudflare D1, xác thực bằng **Better Auth**, chưa phục vụ production. Web trên nhánh hiện tại chỉ đăng nhập được với API này.

Cơ chế bảo trì hoạt động phối hợp qua **2 lớp**:

1. **Lớp Edge / Gateway (`deploy/maintenance`)**:
   - **Cloudflare Worker (`deploy/maintenance/src/worker.js`, `src/http-headers.js`)**: Chặn request tại edge theo `scope` (`"login"` hoặc `"all"`). Tự động trả HTML song ngữ (VI/EN) cho trình duyệt hoặc JSON `503` cho `api.writebuddy.io.vn`, `/api/*`, `Accept: application/json`, `Sec-Fetch-Dest: empty` và các method khác `GET`/`HEAD`. Luôn mở endpoint `GET`/`HEAD /_maintenance/status` (`200`, `no-store`). Các request `OPTIONS` preflight từ `BYPASS_IPS` hoặc tới route ngoài `LOGIN_PATHS` (khi `MAINTENANCE_SCOPE="login"`) được pass-through thẳng tới origin.
   - **Ranh giới Worker Route (`originFetch`) vs Workers Static Assets:** `worker.js` pass-through bằng `originFetch(request)` (`fetch(request)`). Cơ chế này hoạt động chuẩn cho hostname có origin server như `api.writebuddy.io.vn/*` (trỏ tới VPS Caddy). Ngược lại, `writebuddy.io.vn` đang gắn Custom Domain trên **Cloudflare Workers Static Assets** (`apps/web/wrangler.toml`, `name = "writebuddy"`): một Worker Route riêng trên cùng hostname sẽ không tự gọi sang Worker `writebuddy` qua `fetch(request)` thông thường (hoặc có thể bị Custom Domain ưu tiên bỏ qua). Vì vậy, frontend Static Assets dùng `VITE_MAINTENANCE_MODE` (hoặc cần cấu hình **Service Binding** sang Worker `writebuddy` nếu muốn `deploy/maintenance` chặn trực tiếp ở Edge).
   - **Caddy Fallback trên VPS (`deploy/maintenance/Caddyfile.maintenance.example`)**: Dùng matcher cấp site block tương thích **Caddy v2.0+**. Khi tồn tại file cờ `/var/www/maintenance/maintenance.flag`, Caddy trả ngay `503` JSON kèm header `X-WriteBuddy-Maintenance: 1` cho `api.writebuddy.io.vn` (khối tùy chọn `writebuddy.io.vn` cũng đã có sẵn `handle /_maintenance/status` và đầy đủ security headers). Lưu ý: `not remote_ip` chỉ khớp IP thật của Ops khi VPS nhận traffic trực tiếp (DNS-only / grey cloud); nếu bật **Cloudflare Proxy (orange cloud)**, phải cấu hình `servers { trusted_proxies static <cloudflare-cidrs> }` và chuyển sang `not client_ip`.
2. **Lớp Client SPA (`apps/web`)**:
   - **Build-time Gate (`MaintenanceGate` + `apps/web/src/app/maintenance-config.ts`)**: Khóa route khi build với `VITE_MAINTENANCE_MODE=true`. Có route xem trước `/maintenance` (`apps/web/src/routes/maintenance.tsx`).
   - **Runtime 503 Interceptor (`detectMaintenanceResponse` trong `apps/web/src/app/api-client.ts`)**: Tự động chuyển sang màn hình bảo trì khi API trả `503` đúng chuẩn bảo trì, và tự động kiểm tra khôi phục (`checkMaintenanceRecovery` trong `apps/web/src/app/maintenance-recovery.ts`) qua `GET <VITE_API_URL>/health`.

> [!IMPORTANT]
> **Bảo vệ lỗi `503` nghiệp vụ (Task 2) & Độ trễ Cloudflare KV:**
> - Client `apps/web` (`detectMaintenanceResponse`) **CHỈ** kích hoạt chế độ bảo trì runtime khi response `503` có header `X-WriteBuddy-Maintenance: 1` **hoặc** body JSON chứa `"maintenance": true`. Các lỗi `503` nghiệp vụ thông thường (rate limit, lỗi upstream AI) sẽ không kích hoạt nhầm màn hình bảo trì.
> - **Độ trễ lan truyền KV (~60 giây):** Cloudflare KV (`MAINTENANCE_KV`, key `maintenance_config`) có tính chất *eventual consistency*. Sau khi ghi KV, có thể mất tối đa ~60 giây để mọi edge POP cập nhật cấu hình mới. Hãy tính trước khoảng trễ này trong các mốc T-15m, T-0 và Go-Live.
> - **KV không ghi đè secret:** `BYPASS_SECRET` và `BYPASS_IPS` trong KV bị bỏ qua (`resolveConfig` truyền `allowSecrets = false`). Luôn cài `BYPASS_SECRET` bằng `wrangler secret put BYPASS_SECRET`.
> - **Ranh giới tin cậy (Trust boundary) của Bypass Key:** `VITE_MAINTENANCE_BYPASS_KEY` được Vite nhúng dạng plaintext trong JS bundle phía client — **tuyệt đối KHÔNG dùng chung giá trị với `BYPASS_SECRET` của Cloudflare Worker**. Tham số `?maintenance_bypass=` đã được lọc khỏi GA4 (`apps/web/index.html`) và Facebook Pixel (`apps/web/src/main.tsx`) để tránh rò rỉ token sang analytics.

---

## 2. Lộ Trình Chuyển Đổi Từng Bước

### Giai đoạn T-24h: Chuẩn bị không downtime

Thực hiện trước giờ bảo trì ít nhất 24h; toàn bộ hệ thống vẫn phục vụ bình thường.

#### Bước 1: Kiểm tra & verify `deploy/maintenance`
```bash
cd deploy/maintenance
npm run verify
```
Đảm bảo `check:sync` và toàn bộ bộ test tự động trong `deploy/maintenance` (worker, template & VPS workflow) đều PASS.

#### Bước 2: Deploy `apps/web` ở trạng thái bình thường (`VITE_MAINTENANCE_MODE=false`)
Kiểm tra `apps/web/.env` (tham chiếu `apps/web/.env.example`) đảm bảo `VITE_MAINTENANCE_MODE=false`, sau đó build & deploy `apps/web` như bình thường. **Với cutover sang Better Auth, bỏ qua việc deploy ở bước này:** web mới chỉ được lên production ở bước 6 của [mục 5.3](#53-chuyển-mạch-active_backend--hono--rollback), và chốt chặn sẽ dừng nếu làm sớm.

#### Bước 3: Cài sẵn Caddy maintenance block trên VPS (`116.118.9.81`) — **CHƯA tạo flag**
```bash
# Trên VPS 116.118.9.81
sudo mkdir -p /var/www/maintenance
sudo cp /path/to/repo/deploy/maintenance/public/maintenance.html /var/www/maintenance/maintenance.html
```
Cập nhật `/etc/caddy/Caddyfile` theo mẫu `deploy/maintenance/Caddyfile.maintenance.example` (tương thích Caddy v2.0+; thay Ops IP tĩnh vào `not remote_ip 127.0.0.1 ::1 <OPS_IP>` nếu VPS nhận traffic trực tiếp, hoặc cấu hình `trusted_proxies` + `not client_ip` nếu đi qua Cloudflare Proxy), sau đó validate và reload:
```bash
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy

# Xác nhận chưa bật bảo trì (phải trả maintenance: false)
curl -fsS https://api.writebuddy.io.vn/_maintenance/status
```

#### Bước 4: Deploy Cloudflare Worker ở trạng thái tắt (`MAINTENANCE_MODE="false"`)
Trong `deploy/maintenance/wrangler.toml`, giữ `MAINTENANCE_MODE = "false"`, cấu hình `[[kv_namespaces]]` (`binding = "MAINTENANCE_KV"`) và `BYPASS_IPS` (nếu có Ops IP tĩnh). Sau đó deploy và cài secret:
```bash
cd deploy/maintenance
npx wrangler deploy
npx wrangler secret put BYPASS_SECRET
```
Nếu chưa bật `routes` trong `wrangler.toml`, chuẩn bị sẵn route cho các hostname có origin server (như `api.writebuddy.io.vn/*` trỏ về VPS Caddy) để kích hoạt khi cutover. Với `writebuddy.io.vn` (đang chạy bằng Cloudflare Workers Static Assets Custom Domain trên Worker `writebuddy` trong `apps/web/wrangler.toml`), không dùng Worker Route `originFetch` thuần túy mà dùng `VITE_MAINTENANCE_MODE` (hoặc cấu hình Service Binding sang `writebuddy` nếu muốn chặn trực tiếp ở Edge).

---

### Giai đoạn T-15m: Khóa đăng nhập trước cutover (`scope: "login"`)

Mục tiêu: Ngăn user mới đăng nhập trước khi đóng toàn hệ thống, hạn chế user bị ngắt giữa chừng khi đang làm bài.

**Cách 1 — Qua Cloudflare KV (khuyến nghị, không cần redeploy):**
```bash
cd deploy/maintenance
npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"login","step":1,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
*(Chờ ~60s để KV lan truyền. Các đường dẫn trong `DEFAULT_LOGIN_PATHS` như `/sign-in`, `/sign-up`, `/sso-callback`, `/login`, `/signin`, `/register`, `/forgot-password`, `/auth/*`, `/oauth/*`, `/api/auth/*` sẽ trả `503` khi có HTTP request đi thẳng qua Edge.)*

> [!WARNING]
> **Giới hạn của `MAINTENANCE_SCOPE="login"` với SPA client-side:**
> Khi `apps/web` vẫn chạy `VITE_MAINTENANCE_MODE=false`, Worker `scope: "login"` chỉ chặn các HTTP request đi thẳng tới `/sign-in`, `/sign-up`, `/sso-callback`, `/api/auth/*`... Nút đăng nhập trên trang chủ `/` dùng TanStack Router `<Link to="/sign-in">` (`apps/web/src/app/components/landing-page.tsx`), điều hướng phía client nên không tạo HTTP request qua Edge. Form đăng nhập thì tùy bản web đang chạy:
> - **Web Clerk** (bản production trước cutover): form gọi thẳng Clerk, nên `scope: "login"` **không** khóa được đăng nhập.
> - **Web Better Auth** (sau cutover): form gọi `/api/auth/*` của API, nên `scope: "login"` khóa được khi request đi qua Worker bảo trì. Nó cũng chặn `GET /api/auth/get-session`, vì vậy **người đang đăng nhập cũng thấy màn hình bảo trì**, không chỉ người mới.
>
> Nếu cần **khóa đăng nhập tuyệt đối ở T-15m** mà vẫn giữ trang chủ `/` mở, hãy dùng **Cách 2** (build & deploy lại `apps/web` với `VITE_MAINTENANCE_MODE=true`) hoặc chuyển Worker KV sang `scope: "all"`.

**Cách 2 — Nếu chưa gắn Worker route cho Web:**
Build & deploy lại `apps/web` với `VITE_MAINTENANCE_MODE=true`, `VITE_MAINTENANCE_STEP=1`, `VITE_MAINTENANCE_END_TIME="2026-12-18T10:00:00Z"`, và `VITE_MAINTENANCE_BYPASS_KEY="<key>"` (nếu cần Ops bypass ở tầng build-time).

---

### Giai đoạn T-0: Cutover toàn phần (`scope: "all"` + `maintenance.flag`)

#### Bước 1: Bật Caddy maintenance flag trên VPS (`116.118.9.81`)
```bash
sudo touch /var/www/maintenance/maintenance.flag
```
Kiểm tra ngay VPS API đã chặn traffic thường và trả `503`:
```bash
curl -i https://api.writebuddy.io.vn/health
# Kỳ vọng: HTTP/2 503, header X-WriteBuddy-Maintenance: 1, JSON {"maintenance":true,...}
```

#### Bước 2: Chuyển Cloudflare Worker/KV sang `scope: "all"` và cập nhật tiến độ (`step: 1 → 2 → 3 → 4`)
```bash
cd deploy/maintenance

# Step 2: Đang migrate dữ liệu / hạ tầng
npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"all","step":2,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
Trong quá trình thực hiện migration (DB, DNS, Worker routes), cập nhật `step` tương ứng để thanh tiến trình trên giao diện bảo trì phản ánh đúng trạng thái:
```bash
# Step 3: Kiểm tra & đồng bộ sau migrate
npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"all","step":3,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
*(Nếu cần gia hạn thời gian dự kiến, cập nhật lại `estimatedEndTime` theo chuẩn ISO-8601 UTC.)*

---

### Giai đoạn Kiểm tra qua Ops Bypass & Go-Live

Trước khi mở lại hệ thống cho người dùng, kiểm tra toàn bộ luồng bằng Ops Bypass:

#### 1. Smoke test API qua `X-Maintenance-Bypass` (hoặc Ops IP)
```bash
# Kiểm tra /health của API:
# - Hono + D1 (mới): {"status":"ok","db":"d1"}
# - VPS legacy (rollback): {"ok":true,...,"mongo":"connected",...}
curl -fsS https://api.writebuddy.io.vn/health \
  -H "X-Maintenance-Bypass: <BYPASS_SECRET>"
```
> Lưu ý: `checkMaintenanceRecovery()` trong `apps/web/src/app/maintenance-recovery.ts` (từ PR #304 trên `develop`) chấp nhận cả hai định dạng `/health`: Hono+D1 (`status === 'ok'` & `db === 'd1'`) và VPS legacy (`ok === true` & `mongo === 'connected'`).

#### 2. Smoke test Web qua `?maintenance_bypass=`
Mở trình duyệt và truy cập:
```text
https://writebuddy.io.vn/?maintenance_bypass=<BYPASS_SECRET>
```
- Worker xác thực secret (constant-time), cấp cookie `wb_maintenance_bypass` (`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`) và `302` redirect về URL sạch (`https://writebuddy.io.vn/`).
- Kiểm tra trang tải được. **Cookie này không đủ để thử đăng nhập hay chấm bài bằng web Better Auth:** web gọi API với `credentials: 'omit'` và preflight bị trả lời trước khi xét bypass. Việc đó phải làm từ một IP trong `BYPASS_IPS`, theo bước 7 của [mục 5.3](#53-chuyển-mạch-active_backend--hono--rollback).
- *(Nếu đang dùng build-time gate của `apps/web`, sử dụng `?maintenance_bypass=<VITE_MAINTENANCE_BYPASS_KEY>` — lưu ý dùng key riêng, **không** dùng `BYPASS_SECRET` của Worker; để xóa bypass trên trình duyệt dùng `?maintenance_bypass=clear`.)*

#### 3. Tắt bảo trì & Go-Live
```bash
# 1. Xóa maintenance.flag trên VPS (nếu vẫn còn route qua VPS)
sudo rm -f /var/www/maintenance/maintenance.flag

# 2. Tắt bảo trì trên Cloudflare KV (step 4 -> maintenanceMode: false)
cd deploy/maintenance
npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":false,"scope":"all","step":4,"estimatedEndTime":null}'
```
Chờ tối đa ~60 giây cho KV đồng bộ, sau đó xác nhận công khai:
```bash
curl -fsS https://api.writebuddy.io.vn/_maintenance/status
# Kỳ vọng: {"maintenance":false,...}

curl -fsS https://api.writebuddy.io.vn/health
# Kỳ vọng: HTTP 200
# - Hono + D1: {"status":"ok","db":"d1"}
# - VPS legacy: {"ok":true,...,"mongo":"connected",...}
```

---

## 3. Kế Hoạch Rollback Khẩn Cấp

Nếu phát hiện lỗi nghiêm trọng sau cutover (API lỗi, DB không kết nối, DNS/Worker route sự cố):

### Tình huống A: Tắt nhanh màn hình bảo trì (khi hạ tầng đích đã ổn nhưng còn kẹt cờ)
```bash
# Trên VPS
sudo rm -f /var/www/maintenance/maintenance.flag

# Trên Cloudflare KV
cd deploy/maintenance
npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":false,"scope":"all","step":4,"estimatedEndTime":null}'
```
Nếu KV bị trễ hoặc kẹt JSON cũ `{"maintenanceMode": true}` (không ném lỗi), việc chỉ sửa `MAINTENANCE_MODE = "false"` trong `deploy/maintenance/wrangler.toml` rồi `npx wrangler deploy` **sẽ vẫn trả `503`** vì `resolveConfig()` (`deploy/maintenance/src/config.js`) luôn overlay `MAINTENANCE_KV` lên trên biến môi trường `wrangler.toml`. Để rollback khẩn cấp chắc chắn có hiệu lực, phải **xóa key `maintenance_config` trong KV HOẶC comment/gỡ `[[kv_namespaces]]` trong `deploy/maintenance/wrangler.toml`** trước khi deploy:
```bash
cd deploy/maintenance
# Cách 1: Xóa key trong KV
npx wrangler kv key delete --remote --binding=MAINTENANCE_KV maintenance_config

# Cách 2: Comment/gỡ block [[kv_namespaces]] trong deploy/maintenance/wrangler.toml,
# đặt MAINTENANCE_MODE = "false", rồi deploy lại Worker:
npx wrangler deploy
```

### Tình huống B: Quay về VPS `116.118.9.81` an toàn
1. **Giữ hoặc bật lại thông báo bảo trì** trong lúc chuyển DNS/route về VPS để tránh request lỗi lọt vào hệ thống chưa sẵn sàng.
2. **Đảm bảo API trên VPS đang chạy bình thường**:
   ```bash
   # Trên VPS 116.118.9.81
   cd /opt/writebuddy
   docker compose ps
   # Nếu container chưa chạy:
   docker compose up -d
   curl -fsS http://127.0.0.1:9001/health
   ```
3. **Trả DNS / Worker route về VPS `116.118.9.81`**:
   - **Nếu web Better Auth đã lên production, phải deploy lại cả web Clerk.** Làm theo phần "Rollback: lùi cả API lẫn web" ở [mục 5.3](#53-chuyển-mạch-active_backend--hono--rollback); chỉ trả API về VPS thì không ai đăng nhập được.
   - Trỏ lại bản ghi DNS / origin về `116.118.9.81` (hoặc gỡ route Worker tạm thời trên Cloudflare Dashboard).
4. **Xóa cờ bảo trì & kiểm tra lại**:
   ```bash
   sudo rm -f /var/www/maintenance/maintenance.flag
   curl -fsS https://api.writebuddy.io.vn/health
   ```
   Nếu `apps/web` đã build với `VITE_MAINTENANCE_MODE=true`, redeploy lại `apps/web` với `VITE_MAINTENANCE_MODE=false`.

---

## 4. Vận Hành Bảo Trì VPS Qua GitHub Actions (`.github/workflows/vps-maintenance.yml`)

Ngoài thao tác SSH trực tiếp, operator có thể vận hành bước chuẩn bị và bật/tắt `maintenance.flag` trên VPS thông qua workflow `.github/workflows/vps-maintenance.yml`.

- **Cơ chế & Runner:** Chỉ chạy thủ công (`workflow_dispatch`) trên runner `ubuntu-latest`, tận dụng trực tiếp các secret sẵn có của repo (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, và tùy chọn `DISCORD_WEBHOOK_URL`) — **không** cần cấu hình thêm secret mới.
- **Input tùy chọn `vps_maintenance_dir`** (mặc định `/var/www/maintenance`): đường dẫn tuyệt đối tới thư mục chứa `maintenance.html` và `maintenance.flag` trên VPS.
- **Điều kiện tiên quyết:** File `.github/workflows/vps-maintenance.yml` phải được merge lên nhánh mặc định **`main`** thì mới kích hoạt được trên GitHub Actions UI hoặc qua `gh workflow run`.

> [!IMPORTANT]
> **Quy trình vận hành chuẩn & Bảo vệ cấu hình Caddy live:**
> Thực hiện theo thứ tự: `preflight` → `stage` (`STAGE`) → `apply-caddy` (`APPLY_CADDY`) → `enable` (`ENABLE_MAINTENANCE`) → `disable` (`DISABLE_MAINTENANCE`).
> Action `apply-caddy` yêu cầu đã chạy `stage` trước (`maintenance.html` tồn tại trong `vps_maintenance_dir`), tự động tạo bản sao lưu `/etc/caddy/Caddyfile.bak.<YYYYMMDD-HHMMSS>.<pid>`, chỉ thay thế block `api.writebuddy.io.vn` (giữ nguyên `:80` và các block khác, thay đúng `vps_maintenance_dir`), chạy `caddy validate` + `caddy adapt` rồi mới reload Caddy; nếu reload lỗi sẽ tự động rollback từ file backup. Action này hỗ trợ chạy lại idempotent và không tạo, không xóa hay tác động tới `maintenance.flag` (giữ nguyên trạng thái hiện có).

### Các `action` được hỗ trợ

| `action` | `confirm_phrase` | Phạm vi & hành vi |
| --- | --- | --- |
| `preflight` | *(để trống)* | **READ-ONLY:** kiểm tra quyền `user`/`sudo`, phiên bản Caddy, tóm tắt `/etc/caddy/Caddyfile` (tự động lọc bỏ dòng chứa bí mật), chạy `caddy validate` trên Caddyfile đang chạy và `Caddyfile.maintenance.example`, kiểm tra `/health`. |
| `stage` | `STAGE` | **T-24h an toàn:** đẩy `maintenance.html` và `Caddyfile.maintenance.example` lên `vps_maintenance_dir` (mặc định `/var/www/maintenance`, có kiểm tra SHA-256) và `caddy validate`; **tuyệt đối không** ghi đè `/etc/caddy/Caddyfile` live và **không** tạo `maintenance.flag`. |
| `apply-caddy` | `APPLY_CADDY` | **T-24h tích hợp Caddy:** yêu cầu đã chạy `stage` (`maintenance.html` tồn tại), backup `/etc/caddy/Caddyfile.bak.<YYYYMMDD-HHMMSS>.<pid>`, chỉ thay block `api.writebuddy.io.vn` (giữ nguyên `:80` và block khác, thay đúng `vps_maintenance_dir`), chạy `caddy validate` + `caddy adapt` và reload Caddy (tự động rollback nếu reload lỗi); idempotent và không tạo, không xóa hay tác động tới `maintenance.flag` (giữ nguyên trạng thái hiện có). |
| `status` | *(để trống)* | **READ-ONLY:** kiểm tra trạng thái `maintenance.flag`, `caddy`, `/health` và `/_maintenance/status`. |
| `enable` | `ENABLE_MAINTENANCE` | **T-0:** fail-closed trừ khi `maintenance.html` đã sẵn sàng trong `vps_maintenance_dir` và `caddy adapt` xác nhận cấu hình `/etc/caddy/Caddyfile` đang chạy tham chiếu cả `maintenance.flag` lẫn `vps_maintenance_dir`; sau đó mới tạo `maintenance.flag`. |
| `disable` | `DISABLE_MAINTENANCE` | **T+0 / Rollback:** xóa `maintenance.flag` trong `vps_maintenance_dir`, kiểm tra lại `/health` và `/_maintenance/status`. |

### Chạy nhanh qua GitHub CLI

```bash
gh workflow run vps-maintenance.yml --ref main -f action=preflight
```

---

## 5. Lộ Trình Clean-Slate Cutover lên Hono v4 + Cloudflare D1 (`writing_questions` Only)

Sau quyết định kiến trúc clean-slate (chỉ giữ lại dữ liệu `writing_questions` cùng ảnh R2 đi kèm, **bỏ qua 22 collection dữ liệu cũ** từ MongoDB), quá trình cutover từ VPS sang `apps/api-worker` (Hono v4 + Cloudflare D1, 0 Container, 0 Cron) thực hiện theo các cổng và bước sau.

### 5.1. Cổng Tiền Điều Kiện (Pre-cutover Gates)

1. **Provision tài nguyên Cloudflare thật (Staging & Prod):** Tạo D1 (`apac` primary), KV (`LEADERBOARD_KV`), R2 (`R2_BUCKET`), Queues (`writebuddy-events-*` & `writebuddy-events-dlq-*`), Durable Objects (`PaymentSessionDO`), Workflows (`GradingWorkflow`, `RemoveWatermarkWorkflow`), thay thế toàn bộ placeholder `00000000-...` trong `apps/api-worker/wrangler.toml` và nạp đầy đủ secrets qua `wrangler secret put` (đối chiếu [`apps/api-worker/README.md`](../apps/api-worker/README.md)).
2. **KHÔNG deploy web mới trước khi chuyển API, và không merge `develop` → `main` sớm.** Khóa merge bắt đầu từ lúc Better Auth vào `develop` và kéo dài tới bước 6 của [mục 5.3](#53-chuyển-mạch-active_backend--hono--rollback). Lý do: web production có vẻ tự deploy sau khi merge vào `main` (3/3 lần có đổi `apps/web` được deploy sau 1–3 phút), còn API production vẫn là Clerk. Không workflow nào trong repo tự deploy web khi merge (`Deploy production` chạy tay), còn Workers Builds của Cloudflare thì đã từng (xem ý 3). Chưa đọc được cấu hình build trên Cloudflare, nên phải coi là có tự deploy.
3. **Đích deploy web đã chốt (2026-12-26): Worker `write-buddy`**, đúng Worker đang phục vụ `writebuddy.io.vn`. `apps/web/cloudflare.config.ts` và workflow `Deploy production` cùng nhắm đích này. `pnpm deploy:web` cũng đưa thẳng lên Worker này nhưng bỏ qua bước duyệt và bước kiểm tra bản build, nên không dùng. Nếu Worker `write-buddy` đang nối Git trên Cloudflare (Workers Builds), phải ngắt trước cutover; nếu không, mỗi lần merge vào `main` sẽ deploy đè lên bản đã duyệt. Lần build gần nhất thấy được là ngày 18/12/2026 (check `Workers Builds: write-buddy` ở commit `2e7be4c`). Nếu chưa ngắt được, lệnh build trên Cloudflare phải là `pnpm --filter @writebuddy/web... build` hoặc `pnpm build`, chạy từ thư mục gốc; thiếu `...` thì build lỗi vì chưa có `contracts`.
4. **Chuẩn bị xong phần đăng nhập** (chỉ tên biến; giá trị nằm trong kho secret, không ghi vào repo):

   | Nơi đặt | Bắt buộc | Tùy lựa chọn |
   | --- | --- | --- |
   | `apps/api-worker` | `BETTER_AUTH_SECRET` (từ 32 ký tự, khác Staging), `BETTER_AUTH_URL`, `WEB_APP_ORIGIN`, `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `EMAIL_FROM`, `TURNSTILE_SECRET_KEY`, `ADMIN_USER_IDS` (đặt ở bước 7) | `AUTH_REQUIRE_EMAIL_VERIFICATION`, `CONTENT_EDITOR_USER_IDS`, `DISCORD_WEBHOOK_URL` |
   | Build `apps/web` | `VITE_API_URL`, `VITE_GOOGLE_SIGN_IN_ENABLED=true`, `VITE_TURNSTILE_SITE_KEY` | |
   | Chỉ lúc chạy chốt khi đang bảo trì | `WEB_AUTH_GUARD_API_URL` | |
   | `deploy/maintenance` | `BYPASS_IPS` có IP của người vận hành | |

   Code vẫn chạy khi thiếu Google, `EMAIL_FROM` hoặc Turnstile, nhưng production cần đủ. Các việc phải xong trước:
   - **Google OAuth:** tạo client với redirect URI `https://api.writebuddy.io.vn/api/auth/callback/google`. Thiếu `VITE_GOOGLE_SIGN_IN_ENABLED=true` thì web ẩn nút Google.
   - **Cloudflare Email Service:** làm đủ các bước ở [deployment guide](./deployment-guide.md#email-cloudflare-email-service). Thiếu `EMAIL_FROM` thì email đặt lại mật khẩu bị bỏ qua, chỉ có cảnh báo trong log. Có `EMAIL_FROM` mà domain chưa bật thì email nằm trong DLQ.
   - **Turnstile:** site key ở web và secret ở API phải bật cùng lúc. Chỉ đặt secret thì đăng ký và quên mật khẩu bị từ chối.
   - **`WEB_APP_ORIGIN`** phải đúng origin mà người dùng mở web. API gửi kết quả đăng nhập Google về đó và từ chối yêu cầu đặt lại mật khẩu đến từ origin khác.
   - **Xác minh email:** chủ dự án quyết có bật `AUTH_REQUIRE_EMAIL_VERIFICATION=true` hay không. Mặc định tắt, khi đó ai cũng đăng ký được bằng email của người khác.
   - **Bản vá đăng nhập đồng thời** (yêu cầu đăng nhập đang chạy dở lúc liên kết Google hoặc đặt lại mật khẩu) phải có mặt trong bản phát hành: commit `29de421`, đã review.
5. **Xác nhận cổng `PF-2` (SePay Webhook):** SePay Dashboard trỏ đúng `POST https://api.writebuddy.io.vn/payment/webhook/sepay`. Route cũ `POST /sepay-payment` đã bị chặn trả `410 GONE` tại edge (`deploy/maintenance/src/block-legacy-webhook.js`).
6. **Cập nhật workflow crawl bởi Owner:** `plans/261219-1531-backend-api-hono-d1-rewrite/artifacts/crawl-youpass.yml` là **artifact local untracked** trên workspace của Owner (không được track trong Git do `.github/workflows/*` yêu cầu quyền `workflow` scope); Owner copy/commit trực tiếp từ máy local vào `.github/workflows/crawl-youpass.yml`.
7. **Kiểm tra Cloudflare WAF Rate Limits bổ trợ `deploy/maintenance/src/edge-rate-limit.js`:**
   - Ngưỡng hiện có trong `deploy/maintenance/wrangler.toml` & `edge-rate-limit.js`:
     - `API_RATE_LIMITER`: `60` req / `60s` cho route API thông thường.
     - `AUTH_STRICT_LIMITER`: `15` req / `60s` cho `POST /email-leads*` và `POST|PATCH|DELETE /shared-submissions/:shareToken/comments*`.
     - Miễn trừ rate limit tại edge: `/health`, `/version`, `/_maintenance/status`, `/payment/webhook/sepay`, `/clerk-webhook` (chỉ API VPS còn dùng; `apps/api-worker` không có route này), `/internal/*`.
     - `/api/auth/*` và `/auth/*` tính vào `API_RATE_LIMITER`; `apps/api-worker` còn đếm riêng theo từng thao tác trong bảng `auth_rate_limits`.
   - Cấu hình bổ sung Cloudflare WAF rate limiting rules cho:
     - `POST /telemetry/wait-event`: `30` req/phút (30 rpm).
     - Admin surface generation (`POST /admin/questions/:id/generate-*`): `2` req/phút (2 rpm).
8. **Đối chiếu cấu hình Worker production** (ba mục đầu từng sai trên Staging ngày 2026-12-24):
   - **R2:** bucket gắn với `R2_BUCKET` phải đúng là bucket mà `cms.writebuddy.io.vn` phục vụ, và `R2_PUBLIC_URL` trỏ về đó. Sai thì tải ảnh lên báo thành công nhưng ảnh trả 404.
   - **SePay:** đã đặt `SEPAY_BANK_CODE` và `SEPAY_ACCOUNT_NUMBER`. Thiếu thì API không báo lỗi nhưng QR thanh toán không hiện.
   - **AI:** khóa đang dùng gọi được model `deepseek-v4-flash` (mặc định khi không đặt `LEARNING_CONTENT_MODEL`). Không gọi được thì hướng dẫn viết, collocation và bài mẫu trả 503.
   - **Khóa AI cho học liệu và viết lại bài:** `LEARNING_CONTENT_API_KEY` và `LEARNING_CONTENT_BASE_URL` phải cùng có hoặc cùng không. Nếu có, đặt thêm `LEARNING_CONTENT_MODEL` là model mà địa chỉ đó phục vụ, và đặt cả ba dưới dạng Secret, vì `cf deploy` xóa biến thường chỉ đặt trên Dashboard. Chỉ có khóa hoặc chỉ có địa chỉ thì viết lại bài không có ảnh luôn lỗi. Kiểm tra lại tên biến sau khi deploy.
   - **Paywall:** kiểm tra bản web production hiện tại có build với `VITE_PAYWALL_DISABLED=true` không, rồi build bản mới cùng giá trị. Biến này chỉ có tác dụng lúc build.

### 5.2. Quy Trình Clean-Slate Questions-Only ETL

> [!IMPORTANT]
> Diễn tập đủ **2 pass liên tiếp trên Staging** trước khi chạy trên Prod để xác nhận idempotency (giữ nguyên cấu hình `throttle_config` qua `ON CONFLICT(plan) DO NOTHING`) và đạt `0` mismatch ở cả 3 tầng đối soát. Bắt buộc chạy ETL qua `pnpm exec tsx`: Node không tự chạy được CLI này (lỗi `ERR_MODULE_NOT_FOUND`) vì mã nguồn `packages/domain` import nội bộ bằng đuôi `.js`.

```bash
# 1. Export duy nhất collection writing_questions từ MongoDB
mongoexport --uri="$MONGODB_URI" --db="$MONGODB_DB_NAME" \
  --collection=writing_questions --out=./writing_questions.ndjson

# 2. Preflight (sinh file R2 offload nếu payload vượt ngưỡng)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts preflight \
  --input ./writing_questions.ndjson \
  --offload-dir ./etl-offload

# 3. Upload R2 offload (nếu thư mục ./etl-offload có file sinh ra)
# (Upload các object trong ./etl-offload lên bucket R2 tương ứng)

# 4. Emit SQL chunks (truyền --offload-dir nếu có payload vượt ngưỡng R2 offload)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts emit \
  --input ./writing_questions.ndjson \
  --out-dir ./etl-out \
  --offload-dir ./etl-offload

# 5. Load lên D1 remote (Pass 1, và lặp lại Pass 2 để kiểm chứng idempotency)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts load \
  --out-dir ./etl-out \
  --database <D1_DATABASE_NAME> \
  --wrangler-config apps/api-worker/wrangler.toml \
  --remote

# 6. Reconcile 3 tầng (read-only, KHÔNG cần --offload-dir, kỳ vọng mismatchCount === 0)
pnpm exec tsx scripts/etl-mongo-to-d1/cli.ts reconcile \
  --input ./writing_questions.ndjson \
  --database <D1_DATABASE_NAME> \
  --wrangler-config apps/api-worker/wrangler.toml \
  --remote

# 7. Lưu POST_ETL_BOOKMARK và snapshot D1 ngay sau khi reconcile đạt 0 mismatch
# (time-travel info mặc định thao tác remote, không dùng cờ --remote)
npx wrangler d1 time-travel info <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml
npx wrangler d1 export <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml --remote --output=./d1-post-etl-backup.sql
```

> [!NOTE]
> `source_hash` của `sample_essay` (phiên bản framework hiện hành) được ETL tính lại theo payload D1 mà Worker đọc, **chỉ khi** hash trong Mongo còn khớp doc gốc. Bài đã cũ và bài của phiên bản khác giữ nguyên hash Mongo, nên Worker vẫn coi là cache miss.

> [!WARNING]
> File SQL đã `emit` trước PR #312 chứa `source_hash` cũ của `sample_essay`. `load` lại các file đó sẽ ghi đè 29 dòng đã sửa trên D1 `writebuddy` và làm bài mẫu thành cache miss trở lại. Phải `emit` lại bằng mã hiện tại trước khi `load`; không dùng lại `--out-dir` cũ.

**Test ETL (chạy tay):** CI không chạy test hay typecheck của `scripts/etl-mongo-to-d1` vì thư mục này nằm ngoài workspace pnpm. Chạy các lệnh sau từ thư mục gốc của repo trước khi merge thay đổi ở ETL, hoặc thay đổi cách Worker tính hash bài mẫu:

```bash
# Bản cài mới: build các package mà test và typecheck cần (dist/ không có trong Git)
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter=@writebuddy/contracts --filter=@writebuddy/domain --filter=@writebuddy/db-d1

# Test và typecheck ETL
pnpm exec tsx --test scripts/etl-mongo-to-d1/test/*.test.ts
pnpm exec tsc -p scripts/etl-mongo-to-d1/tsconfig.json --noEmit
```

### 5.3. Chuyển Mạch (`ACTIVE_BACKEND = "hono"`) & Rollback

Web hiện tại đăng nhập bằng Better Auth của `apps/api-worker`; API trên VPS chỉ nhận token Clerk. Hai bên không dùng chung phiên, nên **API và web phải chuyển cùng một cửa sổ bảo trì, và lùi cũng phải lùi cả đôi**.

> [!WARNING]
> Theo `deploy/maintenance/src/config.js`, key `maintenance_config` (`activeBackend` / `ACTIVE_BACKEND`) trong `MAINTENANCE_KV` **ghi đè** giá trị trong `wrangler.toml`. Khi cutover hoặc rollback, phải kiểm tra và xóa hoặc cập nhật đồng bộ `activeBackend` trong `MAINTENANCE_KV` để tránh cấu hình cũ giữ traffic sai backend.
>
> - **Chỉ xóa trường `activeBackend`, không xóa cả key `maintenance_config`.** Key này cũng đang giữ `maintenanceMode: true`; xóa cả key là mất trạng thái bảo trì. `kv key put` ghi đè toàn bộ giá trị, nên hãy ghi lại JSON đầy đủ không có `activeBackend`, như lệnh ở bước 3 của phần Rollback.
> - KV chỉ có tác dụng khi khối `[[kv_namespaces]]` trong `deploy/maintenance/wrangler.toml` đã bật với ID thật; trong repo khối này đang bị comment.
> - Lệnh `wrangler kv key` phải có `--remote`. Thiếu cờ này, Wrangler 4 ghi vào bộ nhớ local, vẫn báo thành công, còn production không đổi.

#### Thứ tự chuyển

Chỉ bắt đầu khi mọi cổng ở [mục 5.1](#51-cổng-tiền-điều-kiện-pre-cutover-gates) đã đạt.

> [!TIP]
> **Bước 3, 4 và 6 có thể chạy bằng một lần [`Deploy production`](./deployment-guide.md#staging-and-production-releases)** thay cho lệnh tay. Sau bước 1 và 2, đặt biến repo `PRODUCTION_CLOUDFLARE_ENABLED=true`, chạy workflow với tag đã qua Staging rồi duyệt.
>
> Trong lúc bảo trì, địa chỉ công khai trả header `X-WriteBuddy-Maintenance: 1`, nên chốt Better Auth hỏi thẳng host riêng của API mới và web được deploy luôn, **trước** bước 5. Vì vậy phải làm xong bước 5 rồi mới tắt bảo trì; nếu không, web mới sẽ gọi vào API Clerk và không ai đăng nhập được. Nếu chạy workflow khi chưa bật bảo trì, chốt dừng trước bước web: khi đó API mới đã được deploy nhưng chưa nhận traffic.

1. **Bật bảo trì** `scope: "all"` theo giai đoạn T-0 ở mục 2, và giữ nguyên tới bước 8.
2. **Sao lưu D1** ra file ngoài repo, đồng thời ghi lại bookmark:
   ```bash
   npx wrangler d1 export <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml --remote --output=<file ngoài repo>
   npx wrangler d1 time-travel info <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml
   ```
3. **Migrate D1:**
   ```bash
   npx wrangler d1 migrations apply <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml --remote
   ```
   `0001_better_auth.sql` đổi tên `users.clerk_id` thành `users.auth_user_id`, thêm năm bảng `auth_*` và xóa bảng `leaderboard_user_identities`. Bản `apps/api-worker` cũ sẽ lỗi từ lúc này, nên làm bước 4 ngay.
4. **Deploy `apps/api-worker`** (`wrangler deploy`), rồi gọi thẳng host riêng của Worker: `GET /health` trả `{"status":"ok","db":"d1"}` và `GET /api/auth/ok` trả `{"ok":true}`.
5. **Chuyển backend, vẫn giữ bảo trì.** Trong `deploy/maintenance/wrangler.toml`:
   - Mở comment block `[[services]]` trỏ `binding = "HONO_API"` tới `service = "writebuddy-api-worker"`. Thiếu binding này thì `dispatchToBackend` vẫn gửi traffic về VPS dù `ACTIVE_BACKEND` là `hono`.
   - Đổi `ACTIVE_BACKEND = "hono"` trong `[vars]`, kiểm tra `activeBackend` trong KV.
   - Bật route `api.writebuddy.io.vn/*`. Trong khối `# routes = [` ở cuối file chỉ lấy dòng này; **giữ comment** dòng `app.writebuddy.vn/*` (route web). Không bỏ comment tại chỗ: `routes` nằm sau một khối `[[...]]` sẽ thành trường của khối đó, nên route không được bật. Đặt nó **phía trên `[vars]`**:
     ```toml
     routes = [
       { pattern = "api.writebuddy.io.vn/*", zone_name = "writebuddy.io.vn" },
     ]
     ```
   - Chạy `npx wrangler deploy` trong `deploy/maintenance`. File này đang để `MAINTENANCE_MODE = "false"`: nếu không dùng KV để bật bảo trì, đổi thành `"true"` trước khi deploy, nếu không lệnh này mở hệ thống sớm.
   - Kiểm tra route: `GET https://api.writebuddy.io.vn/_maintenance/status` phải trả JSON có `"maintenance":true`. Đường dẫn này do Worker bảo trì trả lời.
   - Từ một IP trong `BYPASS_IPS`, `GET https://api.writebuddy.io.vn/api/auth/ok` phải trả `{"ok":true}`.
6. **Deploy web qua chốt chặn**, tới Worker `write-buddy`. Chạy từ thư mục gốc của repo, trong **cùng một shell**, để chốt và bản build dùng chung bộ biến:
   ```bash
   export VITE_API_URL="https://api.writebuddy.io.vn"
   export WEB_AUTH_GUARD_API_URL="<origin riêng của API Worker>"
   export VITE_GOOGLE_SIGN_IN_ENABLED="true"
   export VITE_TURNSTILE_SITE_KEY="<site key production>"
   export VITE_FB_PIXEL_ID="<giá trị production đang dùng>"
   export VITE_SENTRY_DSN="<giá trị production đang dùng>"
   export VITE_MAINTENANCE_MODE="false"

   # Chốt đạt mới build
   node scripts/check-web-auth-backend.mjs && pnpm --filter @writebuddy/web... build
   ```
   Cả hai lệnh đạt mới deploy `apps/web/dist`. **Lệnh dưới đây đã cũ:** `apps/web/wrangler.toml` không còn, phải thay trước khi chuyển (issue #360).
   ```bash
   (cd apps/web && npx wrangler deploy --name write-buddy)
   ```
   - **Không dùng `pnpm deploy:web`:** lệnh đó deploy ngay lên Worker `write-buddy` đang phục vụ `writebuddy.io.vn` mà không kiểm tra bản build gọi API nào.

   Nếu xác nhận được web tự deploy sau khi merge vào `main` thì chính lần merge `develop` → `main` là bước này, thay cho các lệnh trên: chỉ merge ở đây, khai báo trước cả bộ biến trên trong biến build của Cloudflare, và kiểm tra lệnh build ở đó theo mục 5.1. Thiếu `WEB_AUTH_GUARD_API_URL` thì chốt sẽ dừng bản build vì API đang bảo trì.
7. **Thử trên trình duyệt thật từ một IP trong `BYPASS_IPS`:** đăng ký, đăng nhập, đăng xuất, quên mật khẩu tới hộp thư thật, Google, chấm một bài.
   - Cookie và header bypass **không** dùng được cho việc này: web gọi API với `credentials: 'omit'`, và Worker bảo trì trả lời preflight `OPTIONS` trước khi xét hai cách bypass đó.
   - `BYPASS_IPS` chỉ đọc từ `wrangler.toml`; đặt trong KV không có tác dụng.
   - Mở bảng `auth_rate_limits` và kiểm tra khóa chứa IP thật. Chưa kiểm chứng được `cf-connecting-ip` còn nguyên khi đi qua Service Binding; nếu mất, mọi người dùng sẽ chung một giới hạn.
   - Cấp quyền admin theo mục bên dưới.
8. **Tắt bảo trì** theo phần "Tắt bảo trì & Go-Live" ở mục 2, rồi thử lại đăng nhập từ một mạng bình thường.

#### Tài khoản và quyền admin sau khi chuyển

- **Tài khoản Clerk không được chuyển sang.** Mọi người phải đăng ký lại, kể cả admin. Nên báo trước cho người dùng.
- **Cấp admin:** người cần quyền đăng nhập, mở trang Hồ sơ, bấm sao chép "Mã tài khoản". Người vận hành đặt mã đó vào `ADMIN_USER_IDS` (hoặc `CONTENT_EDITOR_USER_IDS`) của `apps/api-worker`. Clerk ID cũ trong hai biến này không còn tác dụng với API mới. Danh sách rỗng thì không ai vào được `/admin`.
- **Không** tra mã theo email trong D1 và **không** lấy từ tin Discord. Khi email chưa được xác minh, tài khoản mang email đó có thể do người khác tạo.

#### Chốt chặn `scripts/check-web-auth-backend.mjs`

Chốt gọi `GET <VITE_API_URL>/api/auth/ok` và chỉ cho qua khi nhận HTTP `200` với JSON `{"ok":true}`. Lỗi mạng, `429` và `5xx` được thử tối đa 3 lần, mỗi lần chờ tối đa 10 giây. `404` hoặc nội dung khác bị chặn ngay. Thiếu `VITE_API_URL` cũng bị chặn. Ngày 2026-12-24, chạy với `https://api.writebuddy.io.vn` bị chặn đúng vì API trả `404`.

| Lệnh | Chốt chạy khi nào |
| --- | --- |
| `pnpm deploy:web` | Luôn luôn, trước khi build |
| `pnpm build` ở thư mục gốc | Khi `CF_PAGES_BRANCH` hoặc `WORKERS_CI_BRANCH` là `main` |
| `pnpm --filter @writebuddy/web... build` | Khi `CF_PAGES_BRANCH` hoặc `WORKERS_CI_BRANCH` là `main` |
| `turbo run build --filter=@writebuddy/web` | Khi `CF_PAGES_BRANCH` hoặc `WORKERS_CI_BRANCH` là `main`, nhờ task `@writebuddy/web#build` trong `turbo.json` khai báo hai biến này và `WEB_AUTH_GUARD_API_URL`. Bỏ khai báo thì Turbo lọc mất biến và chốt không chạy. Nếu Turbo lấy lại bản build từ cache, chốt cũng không chạy lại |
| `vite build` hoặc `wrangler deploy` chạy tay trong `apps/web` | **Không chạy.** Hai lệnh này đi vòng qua chốt |

- `WEB_AUTH_GUARD_API_URL` là origin riêng của API Worker. Chốt **chỉ** dùng nó khi địa chỉ công khai đang trả trang bảo trì (header `X-WriteBuddy-Maintenance: 1`); lúc khác biến này bị bỏ qua. Đang bảo trì mà không đặt biến thì bị chặn.
- Khi đạt bằng `WEB_AUTH_GUARD_API_URL`, chốt chỉ chứng minh API mới đang chạy, **không** chứng minh địa chỉ công khai đã trỏ tới nó. Vì vậy phải xong bước 5 trước.

#### Rollback: lùi cả API lẫn web

Giữ VPS `116.118.9.81` ở trạng thái **standby trong 14 ngày** sau cutover, kèm tài khoản Clerk và các biến `CLERK_*` trên VPS.

1. Bật lại bảo trì `scope: "all"`.
2. Kiểm tra API trên VPS đang chạy (mục 3, tình huống B, bước 2) và đã xóa `maintenance.flag`.
3. **Chuyển API về VPS, vẫn giữ bảo trì:**
   - Nếu dùng KV, ghi lại cả giá trị, giữ `maintenanceMode: true` và bỏ trường `activeBackend`. **Không xóa cả key `maintenance_config`:**
     ```bash
     cd deploy/maintenance
     npx wrangler kv key put --remote --binding=MAINTENANCE_KV "maintenance_config" \
       '{"maintenanceMode":true,"scope":"all","step":3}'
     ```
   - Đổi `ACTIVE_BACKEND = "vps"` trong `deploy/maintenance/wrangler.toml`. File này đang để `MAINTENANCE_MODE = "false"`: nếu không dùng KV để giữ bảo trì, đổi thành `"true"` trước khi deploy, nếu không lệnh deploy mở hệ thống trước khi web Clerk về lại.
   - Chạy `npx wrangler deploy`, rồi kiểm tra `GET https://api.writebuddy.io.vn/_maintenance/status` vẫn trả `"maintenance":true`.
4. Deploy lại **web Clerk cuối cùng** của `main` (ngày 2026-12-24 là commit `c803ccd`; gắn tag trước cutover), build với `VITE_CLERK_PUBLISHABLE_KEY` và `VITE_API_URL` production. Bản đó chưa có chốt chặn nên không bị chặn.
5. Thử đăng nhập bằng một tài khoản Clerk cũ, rồi tắt bảo trì.

Chỉ lùi API thì web Better Auth không đăng nhập được vào VPS; chỉ lùi web thì ngược lại.

> [!CAUTION]
> **Tài khoản tạo sau khi chuyển sẽ mất khi rollback:** chúng không có bên Clerk, và bài viết, đơn thanh toán ghi vào D1 trong thời gian đó không có đường chép ngược về MongoDB. Không cần lùi migration D1 để quay về VPS.

Hết 14 ngày và không rollback thì mới gỡ `apps/api`, các biến `CLERK_*` trên VPS và miễn trừ `/clerk-webhook` trong `deploy/maintenance`.

### 5.4. Vận Hành Day-2 (0 Cron)

- **Theo dõi `EVENTS_DLQ`:** Kiểm tra định kỳ queue `writebuddy-events-dlq-*` (`writebuddy-events-dlq-staging` / prod) trên Cloudflare Dashboard để xử lý các message sự kiện thất bại quá `max_retries = 5`.
- **Dọn dẹp thủ công `telemetry_wait_events` theo batch `LIMIT 1000`:** Do kiến trúc không dùng Cron (`0` `scheduled()`), chạy xóa định kỳ theo lô nhỏ qua Wrangler D1 bằng cột `created_at` (ISO-8601 UTC 24 ký tự, bảng `telemetry_wait_events` trong `packages/db-d1/src/schema/ops.ts`):
  ```bash
  npx wrangler d1 execute <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml --remote --command \
    "DELETE FROM telemetry_wait_events WHERE id IN (SELECT id FROM telemetry_wait_events WHERE created_at < '<CUTOFF_ISO_UTC>' ORDER BY created_at ASC LIMIT 1000);"
  ```
- **Backup & Time Travel D1:** Thực hiện `npx wrangler d1 export <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml --remote --output ./backup-d1-YYYYMMDD.sql` định kỳ và lưu bookmark mốc ổn định bằng `npx wrangler d1 time-travel info <D1_DATABASE_NAME> -c apps/api-worker/wrangler.toml` để có thể khôi phục tức thì khi cần.
