# Runbook Bảo Trì Chuyển Đổi Hạ Tầng VPS → Cloudflare (WriteBuddy)

Tài liệu vận hành thực chiến cho operator WriteBuddy khi migrate hệ thống từ VPS (`116.118.9.81`) sang Cloudflare, đảm bảo người dùng nhận thông báo bảo trì rõ ràng khi đăng nhập/truy cập và không mất dữ liệu bài viết.

---

## 1. Tổng Quan Kiến Trúc Bảo Trì 2 Lớp

Hệ thống WriteBuddy hiện tại gồm:
- **Frontend (`apps/web`)**: Static Vite SPA triển khai trên **Cloudflare Workers Static Assets** (`apps/web/wrangler.toml`: `name = "writebuddy"`, `directory = "dist"`, `not_found_handling = "single-page-application"`).
- **Backend (`apps/api`)**: NestJS API chạy trong Docker Compose tại `/opt/writebuddy` trên **VPS `116.118.9.81`** (`127.0.0.1:9001`), đứng sau **Caddy v2** (`api.writebuddy.io.vn`) và đang chuyển dần sang Cloudflare.

Cơ chế bảo trì hoạt động phối hợp qua **2 lớp**:

1. **Lớp Edge / Gateway (`deploy/maintenance`)**:
   - **Cloudflare Worker (`deploy/maintenance/src/worker.js`, `src/http-headers.js`)**: Chặn request tại edge theo `scope` (`"login"` hoặc `"all"`). Tự động trả HTML song ngữ (VI/EN) cho trình duyệt hoặc JSON `503` cho `api.writebuddy.io.vn`, `/api/*`, `Accept: application/json`, `Sec-Fetch-Dest: empty` và các method khác `GET`/`HEAD`. Luôn mở endpoint `GET`/`HEAD /_maintenance/status` (`200`, `no-store`). Các request `OPTIONS` preflight từ `BYPASS_IPS` hoặc tới route ngoài `LOGIN_PATHS` (khi `MAINTENANCE_SCOPE="login"`) được pass-through thẳng tới origin.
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
Đảm bảo `check:sync` và toàn bộ 14 unit tests đều PASS.

#### Bước 2: Deploy `apps/web` ở trạng thái bình thường (`VITE_MAINTENANCE_MODE=false`)
Kiểm tra `apps/web/.env` (tham chiếu `apps/web/.env.example`) đảm bảo `VITE_MAINTENANCE_MODE=false`, sau đó build & deploy `apps/web` như bình thường.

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
Nếu chưa bật `routes` trong `wrangler.toml`, chuẩn bị sẵn phần `routes` cho `writebuddy.io.vn/*`, `api.writebuddy.io.vn/*`, `app.writebuddy.vn/*` để kích hoạt khi cutover.

---

### Giai đoạn T-15m: Khóa đăng nhập trước cutover (`scope: "login"`)

Mục tiêu: Ngăn user mới đăng nhập trước khi đóng toàn hệ thống, hạn chế user bị ngắt giữa chừng khi đang làm bài.

**Cách 1 — Qua Cloudflare KV (khuyến nghị, không cần redeploy):**
```bash
cd deploy/maintenance
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"login","step":1,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
*(Chờ ~60s để KV lan truyền. Các đường dẫn trong `DEFAULT_LOGIN_PATHS` như `/sign-in`, `/sign-up`, `/sso-callback`, `/login`, `/signin`, `/register`, `/forgot-password`, `/auth/*`, `/oauth/*`, `/api/auth/*` sẽ trả `503`.)*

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
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"all","step":2,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
Trong quá trình thực hiện migration (DB, DNS, Worker routes), cập nhật `step` tương ứng để thanh tiến trình trên giao diện bảo trì phản ánh đúng trạng thái:
```bash
# Step 3: Kiểm tra & đồng bộ sau migrate
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":true,"scope":"all","step":3,"estimatedEndTime":"2026-12-18T10:00:00Z"}'
```
*(Nếu cần gia hạn thời gian dự kiến, cập nhật lại `estimatedEndTime` theo chuẩn ISO-8601 UTC.)*

---

### Giai đoạn Kiểm tra qua Ops Bypass & Go-Live

Trước khi mở lại hệ thống cho người dùng, kiểm tra toàn bộ luồng bằng Ops Bypass:

#### 1. Smoke test API qua `X-Maintenance-Bypass` (hoặc Ops IP)
```bash
# Kiểm tra /health của API (bắt buộc ok: true và mongo: "connected")
curl -fsS https://api.writebuddy.io.vn/health \
  -H "X-Maintenance-Bypass: <BYPASS_SECRET>"
# Kỳ vọng: {"ok":true,...,"mongo":"connected",...}
```
> Lưu ý: `checkMaintenanceRecovery()` trong `apps/web/src/app/maintenance-recovery.ts` chỉ xác nhận hệ thống đã khôi phục (`status: 'restored'`) khi `GET /health` trả HTTP `200`, `ok === true`, và `mongo === 'connected'`.

#### 2. Smoke test Web qua `?maintenance_bypass=`
Mở trình duyệt và truy cập:
```text
https://writebuddy.io.vn/?maintenance_bypass=<BYPASS_SECRET>
```
- Worker xác thực secret (constant-time), cấp cookie `wb_maintenance_bypass` (`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`) và `302` redirect về URL sạch (`https://writebuddy.io.vn/`).
- Kiểm tra đăng nhập, tải danh sách đề thi, và chấm thử một bài trên môi trường mới.
- *(Nếu đang dùng build-time gate của `apps/web`, sử dụng `?maintenance_bypass=<VITE_MAINTENANCE_BYPASS_KEY>` — lưu ý dùng key riêng, **không** dùng `BYPASS_SECRET` của Worker; để xóa bypass trên trình duyệt dùng `?maintenance_bypass=clear`.)*

#### 3. Tắt bảo trì & Go-Live
```bash
# 1. Xóa maintenance.flag trên VPS (nếu vẫn còn route qua VPS)
sudo rm -f /var/www/maintenance/maintenance.flag

# 2. Tắt bảo trì trên Cloudflare KV (step 4 -> maintenanceMode: false)
cd deploy/maintenance
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":false,"scope":"all","step":4,"estimatedEndTime":null}'
```
Chờ tối đa ~60 giây cho KV đồng bộ, sau đó xác nhận công khai:
```bash
curl -fsS https://api.writebuddy.io.vn/_maintenance/status
# Kỳ vọng: {"maintenance":false,...}

curl -fsS https://api.writebuddy.io.vn/health
# Kỳ vọng: HTTP 200, {"ok":true,...,"mongo":"connected",...}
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
npx wrangler kv key put --binding=MAINTENANCE_KV "maintenance_config" \
  '{"maintenanceMode":false,"scope":"all","step":4,"estimatedEndTime":null}'
```
Nếu KV bị trễ hoặc lỗi, tắt trực tiếp trong `deploy/maintenance/wrangler.toml` (`MAINTENANCE_MODE = "false"`) và chạy `npx wrangler deploy`.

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
   - Trỏ lại bản ghi DNS / origin về `116.118.9.81` (hoặc gỡ route Worker tạm thời trên Cloudflare Dashboard).
4. **Xóa cờ bảo trì & kiểm tra lại**:
   ```bash
   sudo rm -f /var/www/maintenance/maintenance.flag
   curl -fsS https://api.writebuddy.io.vn/health
   ```
   Nếu `apps/web` đã build với `VITE_MAINTENANCE_MODE=true`, redeploy lại `apps/web` với `VITE_MAINTENANCE_MODE=false`.
