---
title: "Phase 03: Công cụ ETL Idempotent, Diễn tập Staging D1 & Big-Bang Maintenance Cutover Production"
description: "Xây dựng bộ công cụ ETL MongoDB -> D1 idempotent (scripts/etl-mongo-to-d1/), diễn tập ETL đầy đủ trên Staging D1 từ dump VPS mongo:7 (<80KB/stmt, bsonSize<=1.8MB, ON CONFLICT DO UPDATE, PRAGMA defer_foreign_keys=ON, đối soát 3 tầng 0 lệch), chạy Staging Full Parity E2E 21 controllers + apps/web, thực thi Playbook Big-Bang Maintenance Cutover Production (15-30p lúc 02:00 VN) kèm 30p E2E sau X-Maintenance-Bypass (1 QR thật + grading + DOCX), chụp POST_ETL_BOOKMARK & wrangler d1 export --remote, và khóa ranh giới rollback cứng."
status: pending
priority: P1
effort: 5-7d
phase: 03
depends_on: [02]
tags: [phase-03, etl, reconciliation, staging-e2e, big-bang-cutover, maintenance-window, rollback-boundary]
created: 2026-12-19
---

# Phase 03: Công cụ ETL Idempotent, Diễn tập Staging D1 & Big-Bang Maintenance Cutover Production

> [!IMPORTANT]
> **Cập nhật phạm vi từ Owner (2026-12-20 — Clean-Slate Rebuild):** Production hiện chỉ có ~0–2 user không thường xuyên → ETL rút gọn chỉ còn **`writing_questions` (+ `writing_question_surfaces` / `writing_question_raw_payloads` và ảnh R2 đi kèm) + seed mặc định `throttle_config`**. Bỏ qua toàn bộ 22 collection dữ liệu user/essay/payment/telemetry cũ và không cần chờ cạn đơn `pending` nhiều giờ trước cutover.

- **Kế hoạch mẹ:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/plan.md)
- **Pha tiền đề:** [phase-02-grading-workflows-r2-admin-and-internal-api.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-02-grading-workflows-r2-admin-and-internal-api.md) (**Gate 1 & Gate 2 PASS**, `apps/web` đã deploy Production).
- **Phán quyết áp dụng:** **Binding Ruling #1** (tách bảng, chuẩn UTC 24-char `Z`, cấm `BEGIN/COMMIT`), **Ruling #3** (SePay nhận `503` auto-retry trong lúc bảo trì, cấm `200` rỗng), **Ruling #5** (Big-Bang Maintenance Cutover 15–30p lúc 02:00 VN, ETL idempotent `< 80 KB`/stmt, cấm `INSERT OR REPLACE`, đối soát 3 tầng 0 lệch, 30p E2E sau `X-Maintenance-Bypass`, `POST_ETL_BOOKMARK` + `d1 export`, ranh giới rollback cứng cấm quay về VPS sau khi có ghi mới trên D1).

---

## 1. Xây dựng Công cụ ETL Idempotent (`scripts/etl-mongo-to-d1/`, mỗi file `< 190 LOC`)

| File (`scripts/etl-mongo-to-d1/`) | Trách nhiệm cốt lõi | Ràng buộc bắt buộc (Binding Ruling #5) |
| :--- | :--- | :--- |
| `preflight-bson-size.ts` | Quét toàn bộ 23 collections từ bản dump / `mongo:7` read-only trước khi transform. | **Fail-fast** nếu bất kỳ hàng đích nào sau tách bảng vượt **`1_800_000` bytes (1.8 MB)** (dưới trần cứng 2 MB/row của D1); tự báo danh sách `(collection, _id, byteSize)` và hỗ trợ đẩy `raw_payload` vượt ngưỡng sang R2. |
| `utf8-nfc-escape.ts` | Chuẩn hóa chuỗi & timestamp trước khi sinh SQL literal. | Chuẩn hóa **UTF-8 NFC** (`str.normalize('NFC')`), **lọc sạch ký tự `\0` (NUL)**, escape dấu nháy đơn **`'` → `''`**, ép mọi `Date` thành chuỗi UTC **24 ký tự** (`YYYY-MM-DDTHH:mm:ss.sssZ`, cấm `+07:00`), giữ nguyên 24-char hex `_id` từ MongoDB. |
| `extract-transform.ts` | Đọc cursor ổn định `sort({ _id: 1 })` từ 23 collections → ánh xạ sang ~28 bảng đích `STRICT`. | Tách `writing_questions` → `writing_question_surfaces` + `writing_question_raw_payloads`; tách `grading_results` → `grading_rewrites` + tính sẵn 4 cột scalar `tr_band`, `cc_band`, `lr_band`, `gr_band` + `error_summary_json` (~300 B); tách `email_leads.sources[]` → `email_lead_sources`; đặt `transactions.status = 'activated'` cho mọi giao dịch lịch sử đã hoàn tất. |
| `sql-emitter.ts` | Sinh các file `.sql` theo thứ tự topological (bảng cha trước, bảng con sau, mỗi file `5–15 MB`). | • Dòng 1 mỗi file bắt buộc: **`PRAGMA defer_foreign_keys = ON;`**.<br>• **CẤM TUYỆT ĐỐI** `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`.<br>• **CẤM TUYỆT ĐỐI** `INSERT OR REPLACE` (tránh kích hoạt `ON DELETE CASCADE` xóa nhầm dữ liệu bảng con).<br>• Bắt buộc dùng **`INSERT INTO <table> (...) VALUES (...) ON CONFLICT(id) DO UPDATE SET ...;`** (hoặc khóa composite tương ứng) để rerun idempotent 100%.<br>• Mọi câu SQL đơn **`< 80_000` bytes (`< 80 KB`)** (dưới trần 100 KB của D1; các dòng `grading_results` JSON lớn tách thành 1 câu/dòng). |
| `load-d1.ts` | Thực thi tuần tự các file `.sql` qua **`wrangler d1 execute <DB> --remote --file=<chunk>.sql`**. | Không dùng REST `/query` (tránh trần 1.200 req/5p); hỗ trợ `--resume-from` nếu rớt mạng giữa chừng (nhờ `ON CONFLICT DO UPDATE` idempotent). |
| `reconcile-3tier.ts` | Đối soát tự động **3 tầng** giữa nguồn MongoDB (đã đóng băng) và D1 đích. | **Tiêu chí PASS = `0` sai lệch trên cả 3 tầng cho toàn bộ 23 collections → ~28 bảng:**<br>• **Tầng 1 (Row Count):** `countDocuments()` MongoDB vs `SELECT COUNT(*) FROM <table>` (và tổng bản ghi tách bảng con).<br>• **Tầng 2 (Aggregate Sanity):** `SUM(amount)` trên `orders` & `transactions`, `SUM(prompt_tokens)`, `SUM(completion_tokens)`, `SUM(total_tokens)` trên `ai_usage_logs`, `SUM(count)` trên `user_daily_quotas`, và `COUNT(DISTINCT user_id)` trên mọi bảng user.<br>• **Tầng 3 (Canonical SHA-256):** Sort theo `id ASC`, gom bucket **1.000 rows/bucket**, tính SHA-256 của `(id, key_fields_canonical_json)` trên cả 2 phía và so sánh từng bucket — báo ngay bucket đầu tiên lệch nếu có. |

---

## 2. Diễn tập ETL & Full Parity E2E trên Staging D1 (Bắt buộc Trước Khi Đặt Lịch Cutover)

1. **Lấy snapshot thật từ VPS `mongo:7` (chỉ đọc, không dừng Production):**
   - Chạy `mongodump` vào thời điểm thấp tải (hoặc từ bản backup đêm gần nhất của VPS), nạp vào bản MongoDB local/staging tạm để chạy trọn quy trình `scripts/etl-mongo-to-d1/`.
2. **Diễn tập ETL 2 vòng liên tiếp trên `writebuddy-db-staging`:**
   - **Vòng 1 (Clean load):** Áp `wrangler d1 migrations apply writebuddy-db-staging --remote`, chạy `preflight-bson-size` → `extract-transform` → `sql-emitter` → `load-d1` → `reconcile-3tier`. Ghi lại tổng thời gian thực tế (`T_etl_staging`, mục tiêu `< 5 phút` để đảm bảo cửa sổ Prod nằm gọn trong 15–30 phút).
   - **Vòng 2 (Idempotency rerun):** Chạy lại `load-d1` toàn bộ các file `.sql` lần thứ 2 trên cùng DB đã có dữ liệu → chạy lại `reconcile-3tier` xác nhận vẫn **0 lệch** và **0 dòng bị xóa nhầm do cascade**.
3. **Staging Full Parity E2E (21 Controllers + `apps/web` Staging):**
   - Thực thi bộ kiểm thử E2E đối chiếu hành vi trên dữ liệu thật vừa ETL:
     - Public/Read (5 controllers): `/health`, `/version`, `/writing-questions*` (đủ surfaces), `/leaderboard` (3 tab + `currentUser`), `/vocabulary/lookup`, `/email-leads`.
     - User CRUD (8 controllers): đăng nhập Clerk, `GET /subscription` (kiểm tra user hết hạn trả `free/expired` với 0 ghi D1; user `cancelled` còn hạn vẫn Pro), `/submissions` (đối chiếu danh sách lịch sử cũ), `/tracking`, `/quota`, `/user-settings`, `/onboarding`, `/shared-submissions`, `/feedback`, `/telemetry`.
     - Payment & Webhooks: tạo đơn, mở SSE `checkout.tsx`, mô phỏng SePay webhook (cả bình thường & trễ 40 phút), kiểm tra `PaymentSessionDO` + `EVENTS_QUEUE` biên lai Resend, kiểm tra `/clerk-webhook` Svix.
     - Grading & Admin & `/internal/*`: chấm bài text, DOCX, PDF/ảnh Presigned PUT, `full-test`, `rewrite`, `admin-users` (500 IDs), `admin-usage-stats`, `admin-questions` upload R2, `remove-watermark`, và smoke `/internal/*` từ `crawl-youpass.yml`.

---

## 3. Playbook Big-Bang Maintenance Cutover Production (15–30 phút lúc 02:00 VN)

### 3.1. Checklist Tiền điều kiện (T-24h → T-1h)
- [ ] **Gate 0, Gate 1, Gate 2 PASS**; diễn tập ETL Staging 2 vòng đạt **0 lệch** ở cả 3 tầng; `T_etl_staging < 8 phút`.
- [ ] **`apps/web`** (vá 3 bug `checkout.tsx` + poll 5–10p + `200`/`202` + Presigned PUT) đã chạy ổn định trên Production ít nhất 24h.
- [ ] **PR #1** live (`410 POST /sepay-payment`, SePay Dashboard trỏ `POST https://api.writebuddy.io.vn/payment/webhook/sepay`).
- [ ] `writebuddy-db-prod` (`apac`, Read Replication bật) đã áp sạch `wrangler d1 migrations apply writebuddy-db-prod --remote` và trống dữ liệu nghiệp vụ.
- [ ] `apps/api-worker` Production đã deploy (đủ secrets, `0` crons), nhưng `writebuddy-maintenance` vẫn đang định tuyến `ACTIVE_BACKEND=vps`.
- [ ] Thông báo bảo trì dự kiến **02:00–02:30 giờ Việt Nam (19:00–19:30 UTC)** cho đội ngũ; chuẩn bị 1 tài khoản test + 10.000đ cho giao dịch VietQR thật trong bước E2E bypass.

### 3.2. Timeline Thực thi Từng Bước (02:00 VN)

| Mốc thời gian | Bước thực thi | Lệnh / Thao tác & Tiêu chí xác nhận |
| :--- | :--- | :--- |
| **T-20m (01:40 VN)** | **Làm cạn đơn `pending`** | Kiểm tra đơn `orders` `status = 'pending'` trên VPS `mongo:7`. Khóa tạo đơn mới (hoặc chờ 15–20 phút để các phiên checkout đang mở hoàn tất/hết hạn). |
| **T-0 (02:00 VN)** | **Bật Maintenance `503`** | Set `MAINTENANCE_MODE=true` trên `MAINTENANCE_KV`. Verify `curl -i https://api.writebuddy.io.vn/health` trả **`503`** + **`X-WriteBuddy-Maintenance: 1`**. Xác nhận SePay webhook gọi vào lúc này nhận **`503`** (SePay tự động retry; **CẤM trả `200` rỗng**). |
| **T+1m (02:01 VN)** | **Đóng băng ghi VPS `mongo:7`** | Trên VPS `116.118.9.81`: chạy `docker compose stop api` (giữ container `mongo` chạy read-only nội bộ để dump). Xác nhận `0` write ops/s trên `mongo:7`. |
| **T+2m (02:02 VN)** | **Snapshot & Pre-flight** | Tạo backup lạnh `mongodump --archive=prod-pre-cutover-202612XX.gz --gzip` (lưu 1 bản trên VPS + 1 bản lên R2 private backup bucket). Chạy `preflight-bson-size.ts` xác nhận `0` doc vượt `1.8 MB`. |
| **T+4m (02:04 VN)** | **Extract, Emit SQL & Load D1 Prod** | Chạy `extract-transform.ts` → `sql-emitter.ts` (`< 80 KB`/stmt, `ON CONFLICT DO UPDATE`, `PRAGMA defer_foreign_keys = ON`, 0 `BEGIN/COMMIT`) → `load-d1.ts` (`wrangler d1 execute writebuddy-db-prod --remote --file=...`). |
| **T+10m (02:10 VN)** | **Đối soát 3 Tầng (Hard Gate)** | Chạy `reconcile-3tier.ts --env prod`. **Yêu cầu tuyệt đối: `0` mismatch** trên cả 3 tầng (`COUNT(*)`, `SUM`+`COUNT(DISTINCT)`, SHA-256 1k/bucket). Nếu có bất kỳ lệch nào → **DỪNG CUTOVER**, kiểm tra và sửa trước khi tiếp tục hoặc quay lại VPS (`~2 phút`). |
| **T+12m (02:12 VN)** | **Chuyển `ACTIVE_BACKEND=hono` (vẫn giữ `MAINTENANCE_MODE=true`) & 30p E2E sau `X-Maintenance-Bypass`** | Bật routing nội bộ của bypass sang `HONO_API` (người dùng thường vẫn thấy trang bảo trì `503`). Thực hiện bộ kiểm chứng E2E production thực tế trong **30 phút** (hoặc đến khi đủ 100% tiêu chí xanh) kèm header `X-Maintenance-Bypass`:<br>1. `GET /health`, `GET /version`, `GET /leaderboard`, `GET /writing-questions`.<br>2. Đăng nhập user thật → kiểm tra lịch sử bài cũ, `GET /subscription`, `GET /tracking`.<br>3. **1 giao dịch VietQR thật:** tạo đơn → mở SSE `checkout.tsx` → chuyển khoản thật → kiểm tra webhook SePay `200`, `transactions.status = 'activated'`, `orders.status = 'completed'`, SSE nhận tức thì, email biên lai Resend về hộp thư.<br>4. **1 bài chấm Text + 1 bài upload DOCX + 1 bài upload Ảnh/PDF Presigned PUT** → `202` → `GradingWorkflow` hoàn tất → `TrackingStats` cập nhật.<br>5. **1 smoke test `/internal/*`** (token thật + `x-actor` + kiểm tra `COALESCE` ảnh R2). |
| **T+42m** | **Chụp `POST_ETL_BOOKMARK` & Cold Backup** | Chạy:<br>`npx wrangler d1 time-travel info writebuddy-db-prod` *(lưu `POST_ETL_BOOKMARK` vào nhật ký release)*<br>`npx wrangler d1 export writebuddy-db-prod --remote --output ./backups/post-etl-prod.sql` *(nén `.sql.gz` và đẩy lên R2 private backup bucket)*. |
| **T+45m** | **Mở 100% Traffic Production** | Set `MAINTENANCE_MODE=false` trên `MAINTENANCE_KV` (với `ACTIVE_BACKEND=hono`). Theo dõi Cloudflare Workers Logs, Sentry, D1 Metrics & SePay retries (các webhook nhận `503` trong cửa sổ bảo trì sẽ tự retry thành công lúc này). |

---

## 4. Ranh giới Rollback Cứng (Binding Ruling #5)

| Giai đoạn | Tình trạng ghi mới trên D1 | Quy trình Rollback Hợp lệ |
| :--- | :---: | :--- |
| **Giai đoạn A: Trước khi mở traffic** *(từ T-0 đến trước khi tắt `MAINTENANCE_MODE`, chưa chạy giao dịch/ghi thật từ user)* | `0` ghi của người dùng trên D1 | **Cho phép rollback về VPS trong ~2 phút:** giữ `ACTIVE_BACKEND=vps` → trên VPS chạy `docker compose start api` → verify `GET /health` trên VPS → tắt `MAINTENANCE_MODE=false`. Dữ liệu VPS còn nguyên vẹn 100%. |
| **Giai đoạn B: Sau khi đã tắt `MAINTENANCE_MODE` và có bất kỳ lệnh ghi mới nào trên D1** | `>= 1` ghi mới trên D1 | **CẤM TUYỆT ĐỐI ROLLBACK VỀ VPS `mongo:7`** *(sẽ gây split-brain dữ liệu thanh toán & bài nộp không thể ghép ngược an toàn)*.<br>Chỉ xử lý bằng 2 đường nội bộ Cloudflare:<br>1. **Fix-forward nhanh:** `wrangler rollback` cho `apps/api-worker` (lùi bản Worker code `< 30s`, giữ nguyên D1) hoặc vá nóng PR.<br>2. **Hồi phục dữ liệu sự cố nghiêm trọng:** dùng **`wrangler d1 time-travel restore writebuddy-db-prod --bookmark <BOOKMARK>`** (hoặc về `POST_ETL_BOOKMARK` khi có sự cố corruption ngay những phút đầu). |
| **Bảo toàn VPS Standby Read-Only 14 Ngày** | VPS `api` & `mongo` tắt hẳn sau cutover | Giữ nguyên ổ đĩa & snapshot `mongodump` VPS `116.118.9.81` ở trạng thái **tắt / read-only trong 14 ngày** để đối chiếu kiểm toán khi cần; chỉ xóa hoàn toàn ở Phase 04 sau soak 7 ngày + hết hạn lưu giữ kiểm toán. |

---

## 5. Disjoint File Ownership (Phase 03 — Mọi file mới `< 200 LOC`)

| Track | Chủ sở hữu | File độc quyền | Cấm chạm |
| :--- | :--- | :--- | :--- |
| **P3-Track-A** | `Fullstack Dev` | `scripts/etl-mongo-to-d1/{package.json,tsconfig.json,preflight-bson-size.ts,utf8-nfc-escape.ts,extract-transform.ts,sql-emitter.ts,load-d1.ts,reconcile-3tier.ts}`, `scripts/etl-mongo-to-d1/test/{sql-emitter,reconcile-3tier}.test.ts` | `apps/*`, `packages/*`, `deploy/*`, `.github/*` |
| **Cutover Ops** | `WriteBuddy Chief` + `Fullstack Dev` + `Tester` | Thực thi playbook Staging/Prod, ghi nhật ký `POST_ETL_BOOKMARK` & kết quả đối soát 3 tầng vào `reports/qa-phase-03.md` | Không sửa code ứng dụng trong cửa sổ bảo trì |
| **Review** | `Code Reviewer` | `plans/261219-1531-backend-api-hono-d1-rewrite/reports/review-phase-03.md` | Chỉ đọc mã nguồn |

---

## 6. Failure Modes & Biện pháp Phòng ngừa

| Failure Mode | Dấu hiệu nhận diện | Cách xử lý |
| :--- | :--- | :--- |
| **FM-12: `wrangler d1 execute --file` lỗi câu SQL > 100 KB hoặc lỗi escape** | Lỗi `SQLITE_ERROR` / `statement too long` lúc nạp chunk. | `sql-emitter.ts` khóa cứng `< 80 KB`/stmt + unit test với chuỗi có dấu `'`, `\0`, emoji UTF-8; sửa & chạy lại chunk bị lỗi nhờ `ON CONFLICT DO UPDATE` idempotent. |
| **FM-13: Lệch đối soát Tầng 3 (SHA-256 bucket mismatch)** | `reconcile-3tier.ts` báo sai hash ở 1 bucket 1.000 dòng. | In diff các `id` lệch trong bucket (thường do normalization số thực `REAL`, thứ tự key JSON hoặc timezone `Date`), sửa mapper và chạy lại trên Staging trước khi cho phép đặt lịch Production. |
| **FM-14: SePay gửi webhook trong cửa sổ bảo trì 15–30p** | Khách chuyển khoản lúc 02:05 VN trong lúc `MAINTENANCE_MODE=true`. | `writebuddy-maintenance` trả **`503`** (không trả `200`), SePay giữ hàng đợi retry; khi mở lại `HONO_API` lúc 02:30 VN, webhook retry thành công nhờ **24h grace window** (Ruling #3). |
| **FM-15: Lỗi E2E phát hiện trong 30p kiểm chứng sau `X-Maintenance-Bypass`** | 1 trong 5 ca E2E (QR thật, grading, DOCX, presign, `/internal/*`) fail trước khi mở traffic. | Chưa mở traffic cho user → chưa có ghi thật từ user → đánh giá fix-forward trong 10p hoặc kích hoạt rollback Giai đoạn A về VPS trong ~2 phút. |

---

## 7. Exit Checklist (Gate 3 — Bắt buộc PASS 100% Để Chuyển Sang Phase 04)

- [ ] `scripts/etl-mongo-to-d1/` pass unit tests (`sql-emitter`, `reconcile-3tier`, mỗi file `< 200 LOC`).
- [ ] Diễn tập Staging ETL 2 vòng liên tiếp đạt **0 lệch** trên cả 3 tầng; Staging Full Parity E2E 21 controllers + `apps/web` PASS 100%.
- [ ] Cutover Production (02:00 VN): Maintenance `503` + `X-WriteBuddy-Maintenance: 1`, `docker compose stop api`, ETL Prod đạt **0 lệch** cả 3 tầng.
- [ ] Hoàn tất 30 phút E2E sau `X-Maintenance-Bypass` (gồm 1 giao dịch VietQR thật + grading + DOCX + presign + `/internal/*`).
- [ ] Đã chụp & lưu **`POST_ETL_BOOKMARK`** và cold backup **`wrangler d1 export --remote`** lên R2 private bucket.
- [ ] 100% traffic `api.writebuddy.io.vn/*` chạy ổn định trên `HONO_API` + `writebuddy-db-prod`, VPS `api` ở trạng thái stopped standby read-only.
- [ ] `Tester (WriteBuddy)` ký `reports/qa-phase-03.md` và `Code Reviewer (WriteBuddy)` ký `reports/review-phase-03.md`.
