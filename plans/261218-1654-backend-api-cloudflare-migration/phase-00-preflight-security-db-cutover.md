# Phase 00: Pre-flight 6 Ẩn số, Vá Bảo mật P0 SePay & Stage-1 DB Cutover (VPS `mongo:7` → MongoDB Atlas Singapore)

- **Mục tiêu:** Đóng dứt điểm lỗ hổng bảo mật P0 thanh toán (`POST /sepay-payment` & `SEPAY_WEBHOOK_KEY` fail-open), xác minh toàn bộ 6 ẩn số hạ tầng production, và tách toàn bộ cơ sở dữ liệu MongoDB từ VPS `116.118.9.81` lên **MongoDB Atlas Singapore (`ap-southeast-1`, MongoDB 7.0)** với 24–48 giờ soak test trên VPS để cô lập hoàn toàn rủi ro DB khỏi rủi ro Compute.
- **Thời lượng dự kiến:** 2–4 ngày *(bao gồm 24–48h soak test trên VPS)*.
- **Phụ thuộc:** Kế hoạch tổng thể [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261218-1654-backend-api-cloudflare-migration/plan.md) được duyệt.
- **Hard Gates bắt buộc vượt qua trước khi sang Phase 01/02:** **Gate 1 (P0 Security & T-20m)** và **Gate 4 (Stage-1 DB Integrity & 0 orphan transactions)**.

---

## 1. Phân quyền Sở hữu File Độc quyền (Phase 00 — PR #1)

| Vai trò | File được phép sửa / tạo / xóa | Ràng buộc |
| :--- | :--- | :--- |
| `Fullstack Dev (WriteBuddy)` | • **XÓA:** `apps/api/src/payment/sepay-public-webhook.controller.ts`<br>• **SỬA:** `apps/api/src/payment/payment.module.ts`<br>• **SỬA:** `apps/api/src/payment/payment.controller.ts`<br>• **TẠO MỚI:** `apps/api/src/payment/payment.controller.test.ts` *(~130 LOC, `< 200 LOC`)* | Không sửa file nào ngoài `apps/api/src/payment/*`. |
| `Tester (WriteBuddy)` | `plans/261218-1654-backend-api-cloudflare-migration/reports/qa-phase-00.md` | Read-only mã nguồn. |
| `Code Reviewer (WriteBuddy)` | `plans/261218-1654-backend-api-cloudflare-migration/reports/review-phase-00.md` | Read-only mã nguồn. |

---

## 2. Bước 0.1 — Pre-flight Kiểm chứng 6 Ẩn số Vận hành (30 phút đầu, 1 lệnh / 1 màn hình)

Thực thi trọn bộ 6 kiểm tra dưới đây trước khi tạo cluster Atlas hoặc xóa endpoint SePay, ghi kết quả vào log vận hành:

| # | Ẩn số cần xác minh | Lệnh / Màn hình kiểm chứng | Hành động rẽ nhánh theo kết quả |
| :---: | :--- | :--- | :--- |
| **1** | **Dung lượng & số document MongoDB thực tế trên VPS** | `ssh <vps> "cd /opt/writebuddy && docker compose exec -T mongodb mongosh writebuddy --eval 'db.stats()'"` | Nếu `dataSize + indexSize < 4 GB` → chốt **Atlas Flex** (~$8–$30/tháng). Nếu `>= 4 GB` → chọn **M10 Dedicated** (~$57/tháng). |
| **2** | **Vị trí vật lý GitHub Actions runner `[self-hosted, Linux, X64]`** | Mở `GitHub Repo → Settings → Actions → Runners` **và** chạy trên VPS: `systemctl list-units 'actions.runner*'` | Ghi nhận host runner. Dù nằm trên VPS hay máy khác, Phase 02 bắt buộc chuyển `.github/workflows/deploy-api.yml` sang `ubuntu-latest` trước khi giải thể VPS. |
| **3** | **Webhook URL & Auto-Retry trên SePay Dashboard production** | Mở `SePay Dashboard → Tích hợp Webhook` kiểm tra: (a) URL đích, (b) Header `Authorization: Apikey <KEY>`, (c) công tắc **"Auto retry on server error" (`non_2xx_status_code`)**. | Nếu vẫn trỏ `POST /sepay-payment` → đổi ngay sang `https://api.writebuddy.io.vn/payment/webhook/sepay` kèm `SEPAY_WEBHOOK_KEY` khớp VPS `.env`. **BẮT BUỘC bật "Auto retry on server error"** trước Stage 1. |
| **4** | **Trạng thái DNS Proxy (Orange vs Grey) & SSL của `api.writebuddy.io.vn`** | Mở `Cloudflare Dashboard → DNS Records (writebuddy.io.vn)` + `SSL/TLS → Edge Certificates` + `Workers Routes`. | Hạ TTL bản ghi `api.writebuddy.io.vn` xuống **`60s`** từ T-24h; xác nhận Universal SSL Edge Certificate ở trạng thái **`Active`**. |
| **5** | **Mức RAM/CPU peak thực tế của `apps/api` trên VPS** | `ssh <vps> "docker stats --no-stream"` lúc giờ cao điểm và khi chạy thử 1 lượt `from-file` + `full-test`. | Xác nhận baseline RSS; nếu idle đã > 500 MiB thì cân nhắc sẵn ngưỡng nâng `standard-1` ở Phase 01 Staging. |
| **6** | **Timezone (`TZ`) thực tế của container `api` trên VPS** | `ssh <vps> "cd /opt/writebuddy && docker compose exec -T api date && grep -E '^TZ=' .env \|\| echo 'TZ_UNSET'"` | Khóa đúng giá trị `TZ` (ví dụ `UTC` hay `Asia/Ho_Chi_Minh`) để truyền đồng nhất vào `apps/api/Dockerfile` (`production-cf`) và `wrangler.toml`, tránh lệch giờ cron `09:00` (`SubscriptionLifecycleScheduler.handleReminders`). |

---

## 3. Bước 0.2 — PR #1: Vá Lỗ hổng Bảo mật P0 SePay

> **Điều kiện tiên quyết:** Đã hoàn tất Pre-flight #3 (SePay Dashboard trỏ về `/payment/webhook/sepay` kèm `Apikey` hợp lệ và có `SEPAY_WEBHOOK_KEY` non-empty trong `/opt/writebuddy/.env`).

### 3.1. Chi tiết Thay đổi Mã nguồn
1. **Xóa bỏ hoàn toàn `apps/api/src/payment/sepay-public-webhook.controller.ts`:**
   - Gỡ import và gỡ `SepayPublicWebhookController` khỏi mảng `controllers` trong [payment.module.ts#L8,#L19](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.module.ts#L8-L19) (`controllers: [PaymentController]`).
   - Kết quả: mọi request tới `POST /sepay-payment` trả HTTP **`404 Not Found`**.
2. **Sửa fail-closed cho `POST /payment/webhook/sepay` trong [payment.controller.ts#L38,#L82-L95](file:///data/projects/Ieltswritingaigrader/apps/api/src/payment/payment.controller.ts#L82-L95):**
   - Chuẩn hóa `this.webhookKey = this.configService.get<string>('payment.sepay.webhookKey', '').trim()`.
   - Ngay đầu `handleSepayWebhook()`:
     ```ts
     if (!this.webhookKey) {
       throw new UnauthorizedException();
     }
     ```
   - Giữ nguyên so sánh `timingSafeEqual(expected, received)` với `expected = Buffer.from(\`Apikey ${this.webhookKey}\`)` và `received = Buffer.from((auth ?? '').trim())` (kiểm tra `expected.length !== received.length` trước khi gọi `timingSafeEqual`).
3. **Bổ sung unit test `apps/api/src/payment/payment.controller.test.ts` (`~130 LOC`):**
   - Test case 1: `SEPAY_WEBHOOK_KEY = ''` hoặc `'   '` kèm header `'Apikey '` → **MUST throw `UnauthorizedException` (401)** (fail-closed).
   - Test case 2: Header thiếu hoặc sai key / sai độ dài → **401**.
   - Test case 3: Header `Apikey <valid-key>` + payload hợp lệ → gọi `paymentService.handleWebhook()` thành công.
   - Test case 4: Kiểm tra metadata `PaymentModule` (`Reflect.getMetadata('controllers', PaymentModule)`) chỉ chứa `PaymentController`, **không** chứa `SepayPublicWebhookController`.

### 3.2. Kiểm chứng & Deploy PR #1 lên VPS
```bash
pnpm --filter @writebuddy/api test
pnpm run test:ci
```
Sau khi merge vào `main` và workflow deploy lên VPS hoàn tất:
```bash
# 1. Xác nhận /sepay-payment trả 404
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.writebuddy.io.vn/sepay-payment \
  -H "Content-Type: application/json" -d '{}'
# Kỳ vọng: 404

# 2. Xác nhận /payment/webhook/sepay từ chối Apikey rỗng (401)
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.writebuddy.io.vn/payment/webhook/sepay \
  -H "Authorization: Apikey " -H "Content-Type: application/json" -d '{}'
# Kỳ vọng: 401
```

---

## 4. Bước 0.3 — Khởi tạo MongoDB Atlas Singapore (`ap-southeast-1`) & 5 Lớp Bảo vệ Bù đắp

1. **Khởi tạo Cluster Production:**
   - Cloud Provider & Region: **AWS Singapore (`ap-southeast-1`)**.
   - Tier: **Atlas Flex** (~$8–$30/tháng, auto daily backup) — hoặc M10 nếu Pre-flight #1 `>= 4 GB`.
   - **Phiên bản MongoDB (BẮT BUỘC):** Ghim cứng **MongoDB 7.0** (trùng `image: mongo:7` trên VPS để tương thích 100% BSON/index và giữ khả năng reverse-restore khẩn cấp nếu cần).
   - **Database đích:** Để **TRỐNG HOÀN TOÀN** (không boot API trỏ vào DB `writebuddy` trước khi `mongorestore` để tránh `IndexOptionsConflict`).
2. **Triển khai bắt buộc 5 Lớp Compensating Controls cho `0.0.0.0/0`:**
   - **Lớp 1 — TLS 1.2+ bắt buộc:** Dùng `mongodb+srv://.../?retryWrites=true&w=majority&tls=true` (tuyệt đối không bật `tlsInsecure` / `tlsAllowInvalidCertificates`).
   - **Lớp 2 — Mật khẩu SCRAM-SHA-256 mạnh:** Sinh mật khẩu ngẫu nhiên `>= 32` ký tự (`openssl rand -base64 36 | tr -dc 'A-Za-z0-9' | head -c 36`), thiết lập lịch xoay vòng 90 ngày.
   - **Lớp 3 — Least Privilege DB User:** Tạo user riêng `wb_prod_api` **chỉ có quyền `readWrite` trên database `writebuddy`** (cấm `atlasAdmin`, tách biệt hoàn toàn với user `wb_staging_api` cho staging DB).
   - **Lớp 4 — Atlas Alerting:** Bật cảnh báo Atlas gửi email/Discord khi có: (a) đăng nhập thất bại đột biến, (b) connections > 70% giới hạn, (c) CPU/IOPS cao bất thường, (d) sự cố backup.
   - **Lớp 5 — Connection Pool Cap:** Truyền `maxPoolSize=20` ngay trong query string của `MONGODB_URI` (và khóa cứng thêm trong `DatabaseModule` ở Phase 01).
3. **Khởi tạo luôn Database Staging (M0 Free hoặc DB tách biệt `writebuddy_staging` trên cluster staging riêng):** chuẩn bị sẵn cho Phase 01.

---

## 5. Bước 0.4 — Runbook Stage-1 DB Cutover (VPS `mongo:7` → Atlas Singapore)

> **Chọn khung giờ bảo trì:** 01:00–03:00 giờ Việt Nam (UTC+7), lưu lượng thấp nhất trong ngày. Tổng downtime dự kiến: **10–20 phút**.

### T-24h: Chuẩn bị Không Downtime
1. Hạ TTL DNS `api.writebuddy.io.vn` xuống `60s`.
2. Cài sẵn bộ `mongodb-database-tools` (`mongodump` / `mongorestore` phiên bản tương thích Mongo 7) trên VPS hoặc verify chạy trực tiếp bên trong container `mongo:7`.
3. Kiểm tra kết nối mạng từ VPS tới Atlas (chỉ `ping`, **không tạo collection trong `writebuddy`**):
   ```bash
   docker compose exec -T mongodb mongosh "$ATLAS_MONGODB_URI" --eval "db.adminCommand({ ping: 1 })"
   ```
4. Đảm bảo `deploy/maintenance` (`MAINTENANCE_KV` + Caddy fallback `/var/www/maintenance/maintenance.flag`) đã sẵn sàng theo [cloudflare-migration-maintenance-runbook.md](file:///data/projects/Ieltswritingaigrader/docs/cloudflare-migration-maintenance-runbook.md).

### T-20m: Khóa Tạo Đơn Hàng Mới (`POST /payment/orders`) — Chống Race Condition Mất Tiền
1. Xác nhận lần cuối trên SePay Dashboard: **"Auto retry on server error"** đang **BẬT** và URL đang trỏ `https://api.writebuddy.io.vn/payment/webhook/sepay`.
2. Khóa `POST /payment/orders` bằng block tạm trên Caddy VPS (không cần restart container `api`, chỉ `caddy reload` — không chặn các endpoint khác và không chặn webhook SePay đang xử lý đơn cũ):
   ```caddyfile
   @freeze_orders {
     method POST
     path /payment/orders
   }
   handle @freeze_orders {
     header Content-Type "application/json; charset=utf-8"
     respond `{"ok":false,"code":"MAINTENANCE_PAYMENT_PAUSED","message":"He thong thanh toan tam dung chuan bi bao tri. Vui long thu lai sau it phut."}` 503
   }
   ```
   Reload Caddy và xác minh `curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.writebuddy.io.vn/payment/orders` trả `503`.
3. Theo dõi liên tục đến khi **số đơn `pending` còn hạn về `0`** (Order TTL = 15 phút trong `payment.service.ts#L45`):
   ```bash
   docker compose exec -T mongodb mongosh writebuddy --quiet --eval \
     "print('ACTIVE_PENDING_ORDERS=' + db.orders.countDocuments({ status: 'pending', expiresAt: { \$gt: new Date() } }))"
   ```
   > **HARD STOP:** Chỉ được bước sang T-0 khi `ACTIVE_PENDING_ORDERS=0`!

### T-0: Đóng băng Ghi, Dump & Restore sang Atlas
1. **Bật Maintenance `scope: "all"`** (cả Cloudflare KV `MAINTENANCE_KV` nếu đã gắn route lẫn `sudo touch /var/www/maintenance/maintenance.flag` trên VPS Caddy) với `step: 2`.
2. **Chờ đủ thời gian lan truyền KV (~60 giây) và đợi các request HTTP đang chạy (đặc biệt grading AI) về `0`:**
   - Theo dõi log container `api` (`docker compose logs -f --tail=50 api`) tối đa 3–5 phút đến khi không còn request đang xử lý.
3. **BẮT BUỘC dừng container `api` TRƯỚC khi `mongodump`** (ngăn `ExpireOrdersScheduler` 1 phút và mọi tác vụ nền ghi vào standalone `mongo:7` không có `--oplog`):
   ```bash
   cd /opt/writebuddy
   docker compose stop api
   ```
4. **Chụp baseline `countDocuments()` + `listIndexes()` trên VPS `mongo:7`:**
   ```bash
   docker compose exec -T mongodb mongosh writebuddy --quiet --eval '
     const names = db.getCollectionNames().sort();
     const report = names.map(n => ({
       collection: n,
       count: db.getCollection(n).countDocuments({}),
       indexes: db.getCollection(n).getIndexes().map(i => ({ name: i.name, key: i.key, unique: !!i.unique, sparse: !!i.sparse, expireAfterSeconds: i.expireAfterSeconds }))
     }));
     print(JSON.stringify(report, null, 2));
   ' > /tmp/vps-db-baseline.json
   ```
5. **Chạy `mongodump` (nén gzip archive) và `mongorestore` vào DB `writebuddy` TRỐNG trên Atlas:**
   ```bash
   # Backup cục bộ an toàn (giữ lại 7 ngày)
   docker compose exec -T mongodb mongodump --db=writebuddy --gzip --archive > /opt/writebuddy/backup-pre-atlas-$(date -u +%Y%m%dT%H%M%SZ).archive.gz

   # Restore vào Atlas (dùng user có quyền readWrite + tạo index trên writebuddy)
   docker compose exec -T mongodb mongorestore \
     --uri="$ATLAS_MONGODB_URI" \
     --nsInclude="writebuddy.*" \
     --gzip --archive < /opt/writebuddy/backup-pre-atlas-*.archive.gz
   ```
6. **Đối chiếu 100% `countDocuments()` và `listIndexes()` giữa VPS và Atlas:**
   ```bash
   docker compose exec -T mongodb mongosh "$ATLAS_MONGODB_URI" --quiet --eval '
     const d = db.getSiblingDB("writebuddy");
     const names = d.getCollectionNames().sort();
     const report = names.map(n => ({
       collection: n,
       count: d.getCollection(n).countDocuments({}),
       indexes: d.getCollection(n).getIndexes().map(i => ({ name: i.name, key: i.key, unique: !!i.unique, sparse: !!i.sparse, expireAfterSeconds: i.expireAfterSeconds }))
     }));
     print(JSON.stringify(report, null, 2));
   ' > /tmp/atlas-db-verify.json

   diff -u /tmp/vps-db-baseline.json /tmp/atlas-db-verify.json
   ```
   > **HARD STOP:** `diff` phải khớp 100% số collection, `countDocuments()` và các index định nghĩa.

### T+10m: Trỏ VPS `api` sang MongoDB Atlas & Kiểm chứng Ops Bypass
1. Backup `/opt/writebuddy/.env` → `/opt/writebuddy/.env.pre-atlas`.
2. Cập nhật `MONGODB_URI` trong `/opt/writebuddy/.env` sang URI MongoDB Atlas (`tls=true&maxPoolSize=20`), và **xác minh tường minh** dòng `MONGODB_DB_NAME=writebuddy` tồn tại và chính xác (tránh bẫy fallback im lặng về `ielts_writing_ai_grader` tại [database-config.ts#L5](file:///data/projects/Ieltswritingaigrader/apps/api/src/config/database-config.ts#L5)).
3. Khởi động lại **chỉ** service `api`:
   ```bash
   docker compose up -d api
   docker compose logs --tail=80 api
   ```
   Kiểm tra log có `"MongoDB connected"` và `"Database indexes ensured"`, **không** có lỗi `IndexOptionsConflict` hoặc auth error.
4. **Verify `MONGODB_DB_NAME === 'writebuddy'` trên container đang chạy:**
   ```bash
   docker compose exec -T api sh -c 'printf "%s\n" "$MONGODB_DB_NAME"'
   # Phải in chính xác: writebuddy
   ```
5. **Smoke test qua Ops Bypass (`X-Maintenance-Bypass` / IP bypass):**
   - `GET /health` → `200`, `mongo: "connected"`.
   - `GET /writing-questions` → trả đủ danh sách đề thực tế (không rỗng!).
   - Đăng nhập Clerk + `GET /submissions` → trả đúng lịch sử bài viết cũ.
   - Chạy thử 1 lần `GET /subscription` & `GET /quota`.
6. **Gỡ block Caddy `@freeze_orders`, tắt Maintenance (`rm -f /var/www/maintenance/maintenance.flag` + KV `maintenanceMode: false`)**.
7. **Dừng container `mongodb` cục bộ trên VPS sau khi xác nhận `api` đã chạy ổn trên Atlas 1 giờ** (`docker compose stop mongodb` — **KHÔNG** xóa volume `mongodb_data` cho đến khi giải thể VPS).

### T+1h đến T+48h: Soak Test & Đối soát SePay
1. Theo dõi Sentry, Atlas metrics (connections, latency, slow queries), và log `api` trong **24–48 giờ**.
2. Chạy đối soát SePay API + query kiểm tra **`0` giao dịch mồ côi (`transactions` thiếu `orderId`)**:
   ```bash
   mongosh "$ATLAS_MONGODB_URI" --quiet --eval '
     const d = db.getSiblingDB("writebuddy");
     print("ORPHAN_TRANSACTIONS=" + d.transactions.countDocuments({ orderId: { $exists: false } }));
   '
   # Kỳ vọng: ORPHAN_TRANSACTIONS=0
   ```
   *(Nếu có giao dịch mồ côi do user chuyển khoản muộn ngoài cửa sổ, đối chiếu SePay Dashboard và kích hoạt thủ công ngay lập tức trước khi ghi nhận hoàn tất.)*

---

## 6. Phân tích Failure Modes & Runbook Rollback (Phase 00)

| Failure Mode | Dấu hiệu nhận biết | Biện pháp phòng ngừa / Xử lý |
| :--- | :--- | :--- |
| **SePay vẫn bắn vào `/sepay-payment` sau khi xóa** | SePay webhook logs báo `404` | Bắt buộc kiểm chứng Pre-flight #3 trước khi merge PR #1. |
| **Quên `MONGODB_DB_NAME=writebuddy`** | `/health` trả `200 connected` nhưng mọi collection rỗng (đang đọc `ielts_writing_ai_grader`) | Check tường minh `docker compose exec api sh -c 'echo $MONGODB_DB_NAME'` và verify `GET /writing-questions` qua Ops Bypass trước khi mở Maintenance. |
| **`IndexOptionsConflict` lúc boot API sau restore** | Log container báo lỗi tạo index trên `feedback` / `users` / `orders` | Luôn restore vào DB `writebuddy` trống hoàn toàn trước khi start API. |
| **Ghi lọt trong lúc `mongodump`** | Số document sau restore lệch với VPS | Bắt buộc chờ active HTTP = 0 + chạy `docker compose stop api` trước `mongodump`. |
| **Khách chuyển khoản trong cửa sổ bảo trì nhưng đơn đã quá 15m** | `transactions` có bản ghi nhưng thiếu `orderId`, webhook vẫn trả `200` | Khóa `POST /payment/orders` từ T-20m và đợi `ACTIVE_PENDING_ORDERS=0` trước T-0; đối soát `ORPHAN_TRANSACTIONS=0` sau Go-Live. |

### Rollback Runbook Stage 1 (DB Cutover)
- **Trường hợp A — Lỗi phát hiện TRƯỚC khi tắt Maintenance (an toàn 100%, ~2 phút):**
  1. `cp /opt/writebuddy/.env.pre-atlas /opt/writebuddy/.env`
  2. `docker compose up -d api` (container `mongodb` vẫn đang chạy nguyên vẹn).
  3. Kiểm tra `curl -fsS http://localhost:9001/health` trả `"mongo":"connected"` và `GET /writing-questions` có dữ liệu.
  4. Gỡ `@freeze_orders` và tắt Maintenance.
- **Trường hợp B — Lỗi phát hiện SAU khi đã mở traffic lên Atlas và có giao dịch thật:**
  - **TUYỆT ĐỐI KHÔNG** trỏ ngược trực tiếp về VPS `mongo:7` (sẽ gây split-brain mất bài chấm / mất đơn hàng đã nạp tiền trên Atlas).
  - Xử lý forward trên Atlas (nâng tier, chỉnh pool/index). Chỉ thực hiện reverse-dump từ Atlas về VPS trong cửa sổ bảo trì đóng băng ghi mới (khả thi nhờ đã ghim **MongoDB 7.0**).
