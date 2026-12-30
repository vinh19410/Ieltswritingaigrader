---
title: "Phase 04: CI/CD ubuntu-latest, Soak 7 Ngày, Giải thể VPS & Phụ lục Phase 05 (Cron Jobs Tương lai)"
description: "Chuyển .github/workflows/deploy-api.yml & scripts/validate-api-deploy-workflow.mjs sang ubuntu-latest (@cloudflare/vitest-plugin + lint:d1-migrations + wrangler d1 migrations apply --remote + wrangler deploy + verify /health & /version + auto wrangler rollback), vận hành Soak 7 ngày Production (giám sát telemetry_wait_events < 500k rows / DB < 2 GB), giải thể sạch VPS 116.118.9.81 (snapshot Mongo 14 ngày read-only, thu hồi runner/SSH, gỡ NestJS HTTP runtime, Docs Manager đồng bộ docs), và Phụ lục Phase 05 thiết kế lại 4 Cron Jobs + dọn bảng TTL."
status: pending
priority: P1
effort: 9-11d
phase: 04
depends_on: [03]
tags: [phase-04, cicd, ubuntu-latest, soak-7d, decommission, future-crons, ttl-pruning]
created: 2026-12-19
---

# Phase 04: CI/CD `ubuntu-latest`, Soak 7 Ngày, Giải thể VPS & Phụ lục Phase 05 (Cron Jobs Tương lai)

- **Kế hoạch mẹ:** [plan.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/plan.md)
- **Pha tiền đề:** [phase-03-etl-rehearsal-and-big-bang-cutover.md](file:///data/projects/Ieltswritingaigrader/plans/261219-1531-backend-api-hono-d1-rewrite/phase-03-etl-rehearsal-and-big-bang-cutover.md) (**Gate 3 PASS** — 100% traffic Production đã chuyển sang `apps/api-worker` + `writebuddy-db-prod`).
- **Phán quyết áp dụng:** **Binding Ruling #1** (CI migration linter + `wrangler d1 migrations apply --remote`), **Ruling #3** (0 Cron Triggers trong suốt soak, theo dõi & dọn thủ công `telemetry_wait_events < 500k rows` / DB `< 2 GB`, chỉ phát triển lại cron ở Phụ lục Phase 05), **Ruling #5** (giữ VPS `mongo:7` standby read-only đủ 14 ngày trước khi hủy hoàn toàn).

---

## 1. Chuyển CI/CD sang `ubuntu-latest` & Auto-Rollback

### 1.1. Nâng cấp `.github/workflows/deploy-api.yml`
Chuyển toàn bộ pipeline khỏi self-hosted runner trên VPS `116.118.9.81` sang **`runs-on: ubuntu-latest`** với trình tự cứng (fail-fast ở mọi bước):
1. **Quality & Schema Gate:**
   - `pnpm install --frozen-lockfile`
   - `pnpm run lint:d1-migrations` *(cấm `PRAGMA foreign_keys = OFF`, `BEGIN/COMMIT`, thiếu `STRICT`, `INSERT OR REPLACE`)*
   - `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/domain test`
   - `pnpm --filter @writebuddy/api-worker typecheck`
   - `pnpm --filter @writebuddy/api-worker test` *(chạy `@cloudflare/vitest-plugin` + `readD1Migrations`/`applyD1Migrations` trên `workerd` thật)*
2. **Pre-Deploy D1 Snapshot & Migration:**
   - Chụp bookmark Time Travel trước khi chạy migration mới: `npx wrangler d1 time-travel info writebuddy-db-prod` (ghi vào GitHub Actions Job Summary).
   - Áp migration idempotent: `npx wrangler d1 migrations apply writebuddy-db-prod --remote` *(dùng `CLOUDFLARE_API_TOKEN` scoped tối thiểu cho Workers & D1, không chia sẻ cho workflow crawl)*.
3. **Deploy Worker & Post-Deploy Verification:**
   - `npx wrangler deploy --var APP_VERSION:$APP_VERSION --var GIT_SHA:$GITHUB_SHA --var BUILD_AT:$BUILD_AT`
   - Chờ 5 giây, kiểm chứng live:
     - `GET https://api.writebuddy.io.vn/health` trả HTTP `200` + `{ status: 'ok' }`.
     - `GET https://api.writebuddy.io.vn/version` trả HTTP `200` và `gitSha === $GITHUB_SHA`.
     - `POST https://api.writebuddy.io.vn/sepay-payment` vẫn trả **`410`**.
4. **Auto-Rollback nếu Verify thất bại (`if: failure()` ở bước verify):**
   - Chạy ngay `npx wrangler rollback --yes --message "Auto-rollback failed verify for $GITHUB_SHA"`.
   - Gửi cảnh báo đỏ kèm log & `PRE_MIGRATION_BOOKMARK` tới Discord webhook (`DISCORD_WEBHOOK_URL`).
5. **Cold Backup Hàng tuần (tách workflow nhẹ `backup-d1-weekly.yml` trên `ubuntu-latest`, không dùng Worker Cron):**
   - Mỗi Chủ nhật 03:00 VN (`0 20 * * 6` UTC): chạy `wrangler d1 export writebuddy-db-prod --remote --output backup.sql`, nén `.sql.gz`, tải lên R2 private backup bucket (`backups/d1/YYYY-MM-DD.sql.gz`) để bù phần lưu trữ lạnh vượt quá retention 30 ngày của Time Travel.

### 1.2. Cập nhật `scripts/validate-api-deploy-workflow.mjs`
- Cập nhật các assertion hợp đồng cho `deploy-api.yml`:
  - Khẳng định `runs-on: ubuntu-latest` (cấm `self-hosted`).
  - Khẳng định có đủ 5 bước bắt buộc: `lint:d1-migrations`, `@writebuddy/api-worker test`, `wrangler d1 migrations apply`, `wrangler deploy`, và `wrangler rollback` khi verify fail.
  - Khẳng định không còn SSH command tới `116.118.9.81` hay lệnh `docker compose` trong `deploy-api.yml`.

---

## 2. Giai đoạn Soak 7 Ngày trên Production (Theo dõi Hằng ngày)

> **Mục tiêu:** Xác nhận 100% ổn định trong 7 ngày vận hành thực tế liên tiếp trước khi gỡ NestJS HTTP runtime và tiến tới giải thể VPS.

| Chỉ số giám sát | Ngưỡng PASS (7 ngày liên tiếp) | Cách kiểm tra hằng ngày | Hành động khi chạm ngưỡng cảnh báo |
| :--- | :---: | :--- | :--- |
| **OOM & Worker Exceptions** | `0` `exceededMemory`; 5xx rate `< 0.1%` | Cloudflare Workers Logs & Sentry | Kiểm tra endpoint gây peak RAM; fix-forward hoặc `wrangler rollback`. |
| **Thanh toán SePay & Lazy Expiry** | `0` đơn `unmatched`/`manual_review` mất tiền; `0` báo lỗi sai tier | Query `SELECT status, COUNT(*) FROM transactions GROUP BY status` + đối chiếu Dashboard SePay | Kiểm tra ngay log `manual_review` trên Sentry; xử lý kích hoạt/hoàn tiền thủ công trong ngày. |
| **D1 Latency & Contention** | `first-primary` `p95 < 80 ms`; `0` lỗi `database is locked` kéo dài | Cloudflare D1 Analytics | Rà lại batch size `EVENTS_QUEUE` (`20 msg / 5s`) hoặc kiểm tra query thiếu index. |
| **Dung lượng Bảng Không TTL (Ruling #3)** | **`telemetry_wait_events < 500.000 rows (~250 MB)`** & **tổng D1 `< 2 GB`** | `wrangler d1 execute writebuddy-db-prod --remote --command "SELECT COUNT(*) FROM telemetry_wait_events;"` + `wrangler d1 info writebuddy-db-prod` | Nếu vượt `400.000 rows` hoặc DB `> 1.5 GB` trước khi bật Phase 05 → chạy ngay lệnh dọn batch thủ công bên dưới (`DELETE ... LIMIT 5000` lặp lại, không xóa 1 lần gây lock). |
| **Queues & Workflows** | `EVENTS_DLQ = 0` message kẹt chưa xử lý; `GradingWorkflow` failure rate `< 1%` | Cloudflare Queues & Workflows Dashboard | Inspect message trong `EVENTS_DLQ` (thường do Resend/OpenAI outage) và replay sau khi khắc phục. |

**Runbook dọn thủ công tạm thời cho `telemetry_wait_events` (chỉ chạy nếu chạm ngưỡng trước Phase 05):**
```bash
# Xóa theo lô nhỏ 5.000 dòng giữ lại 30 ngày gần nhất (an toàn cho D1 single-writer)
CUTOFF=$(date -u -d '30 days ago' +%Y-%m-%dT%H:%M:%S.000Z)
npx wrangler d1 execute writebuddy-db-prod --remote \
  --command "DELETE FROM telemetry_wait_events WHERE id IN (SELECT id FROM telemetry_wait_events WHERE created_at < '$CUTOFF' LIMIT 5000);"
```

---

## 3. Lộ trình Giải thể Sạch VPS `116.118.9.81` & Đồng bộ Tài liệu

| Mốc thời gian | Hạng mục giải thể | Điều kiện kích hoạt & Xác minh |
| :--- | :--- | :--- |
| **Ngày 7 (Soak PASS)** | **Dọn `deploy/maintenance` & Gỡ NestJS HTTP Runtime** | • Dọn nhánh fallback VPS (`ACTIVE_BACKEND=vps`) khỏi `deploy/maintenance/src/worker.js`, giữ nguyên `MAINTENANCE_MODE` `503`, chặn `410 POST /sepay-payment`, Unified CORS 5 headers, `[[ratelimits]]` và Service Binding trực tiếp tới `HONO_API`.<br>• Gỡ NestJS HTTP runtime (`src/main.ts`, 21 HTTP controllers, `@nestjs/platform-express`, `@nestjs/schedule`, `@nestjs/throttler`, `mongodb`, `mammoth`, `@sentry/node`) khỏi `apps/api/` — chỉ giữ lại phần CLI offline (`commands/`, `writing-question-crawler/`) và `grading-evals/` gọi `/internal/*`. |
| **Ngày 7–8** | **Thu hồi Runner & SSH Keys** | • Gỡ GitHub Actions self-hosted runner khỏi repository settings.<br>• Xóa SSH deploy keys khỏi GitHub Secrets & `~/.ssh/authorized_keys` trên VPS.<br>• Xóa workflow `.github/workflows/vps-maintenance.yml` nếu không còn dùng tới VPS. |
| **Ngày 8** | **Đồng bộ Tài liệu (`Docs Manager`)** | Giao `Docs Manager (WriteBuddy)` cập nhật:<br>• `docs/deployment-guide.md` (kiến trúc Hono + D1 `apac` + `ubuntu-latest` + `wrangler d1 migrations apply`).<br>• `docs/cloudflare-migration-maintenance-runbook.md` (runbook D1 Time Travel, `POST_ETL_BOOKMARK`, xử lý `EVENTS_DLQ`, dọn thủ công `telemetry_wait_events`).<br>• `apps/api-worker/README.md` (mới: hướng dẫn dev local, `@cloudflare/vitest-plugin`, `/internal/*`). |
| **Ngày 14 (Đủ 14 ngày standby read-only — Ruling #5)** | **Hủy hoàn toàn VPS `116.118.9.81`** | • Xác nhận bản cold archive `mongodump` ngày cutover + bản `wrangler d1 export` hậu cutover nằm an toàn trên R2 private backup bucket.<br>• Xác nhận 0 DNS record nào trên Cloudflare còn trỏ về IP `116.118.9.81`.<br>• Tắt & hủy thuê bao VPS `116.118.9.81` → chi phí hạ tầng chốt cứng **$5.00/tháng (MVP)** / **$5.30–$6.80/tháng (Growth)** với **$0 DB**. |

---

## 4. Disjoint File Ownership (Phase 04 — Mọi file mới `< 200 LOC`)

| Track | Chủ sở hữu | File độc quyền | Cấm chạm |
| :--- | :--- | :--- | :--- |
| **P4-Track-A (CI/CD & Decommission)** | `Fullstack Dev` | Sửa `.github/workflows/deploy-api.yml`, `scripts/validate-api-deploy-workflow.mjs`; tạo `.github/workflows/backup-d1-weekly.yml` *(~65 LOC)*; sau soak 7 ngày: dọn VPS fallback trong `deploy/maintenance/src/worker.js` và gỡ NestJS HTTP runtime khỏi `apps/api/` | `apps/api-worker/src/*`, `packages/*`, `apps/web/*` |
| **Docs Sync** | `Docs Manager` | `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `apps/api-worker/README.md` | Chỉ đọc mã nguồn & tests |
| **QA & Review** | `Tester`, `Code Reviewer` | `plans/261219-1531-backend-api-hono-d1-rewrite/reports/{qa,review}-phase-04.md` | Chỉ đọc mã nguồn |

---

## 5. Ma trận Kiểm thử & Failure Modes (Phase 04)

| Ca kiểm thử / Failure Mode | Dấu hiệu / Lệnh kiểm chứng | Hành động khắc phục |
| :--- | :--- | :--- |
| **CI Contract Check** | `node scripts/validate-api-deploy-workflow.mjs` + 1 lần push chạy thực tế trên `ubuntu-latest` | Xác nhận chạy đủ `lint:d1-migrations`, `@cloudflare/vitest-plugin`, `wrangler d1 migrations apply --remote`, `wrangler deploy`, verify `/health` & `/version`. |
| **FM-16: Auto-rollback CI không chạy khi deploy bản lỗi** | Diễn tập trên Staging bằng bản Worker cố tình trả `500` ở `/health`. | Xác nhận bước `wrangler rollback` tự động khôi phục bản Worker xanh trước đó trong `< 30s` và bắn cảnh báo Discord. |
| **FM-17: `telemetry_wait_events` phình vượt 500k rows trong lúc chưa có Phase 05** | Giám sát soak báo `COUNT(*) > 400.000` hoặc D1 `> 1.5 GB`. | Chạy ngay runbook xóa theo lô `LIMIT 5000` ở Mục 2 và ưu tiên triển khai sớm job `pruneTelemetryAndQuotas` của Phụ lục Phase 05. |
| **FM-18: Xóa nhầm file CLI offline (`commands/`, `grading-evals/`) khi gỡ NestJS** | `crawl-youpass.yml` hoặc `pnpm --filter @writebuddy/api run test:grading-evals` báo lỗi thiếu module. | Chỉ gỡ HTTP runtime (`main.ts`, controllers, `@nestjs/platform-express`), kiểm thử lại `crawl-youpass.yml` (dry-run) & `test:grading-evals` ngay trong PR decommission. |

---

## 6. Exit Checklist (Gate 4 — Hoàn tất Toàn bộ Chương trình Rewrite)

- [ ] `.github/workflows/deploy-api.yml` & `scripts/validate-api-deploy-workflow.mjs` chạy xanh trên `ubuntu-latest` (đủ `vitest` + `lint:d1-migrations` + `d1 migrations apply` + `wrangler deploy` + verify `/health`/`/version` + diễn tập auto `wrangler rollback`).
- [ ] `backup-d1-weekly.yml` đã chạy thành công ít nhất 1 lần, xác nhận file `.sql.gz` lưu trong R2 private backup bucket.
- [ ] Hoàn thành **Soak 7 ngày** Production sạch (`0` OOM, `0` lỗi mất tiền/double-charge, `telemetry_wait_events < 500k rows`, D1 `< 2 GB`).
- [ ] Gỡ sạch nhánh VPS fallback ở `deploy/maintenance/`, gỡ NestJS HTTP runtime khỏi `apps/api/`, thu hồi self-hosted runner & SSH keys.
- [ ] `Docs Manager (WriteBuddy)` hoàn tất cập nhật tài liệu vận hành.
- [ ] Đủ 14 ngày standby read-only: hủy VPS `116.118.9.81` sau khi xác nhận 0 DNS trỏ về VPS và bản archive `mongodump` nằm an toàn trên R2.
- [ ] `Tester (WriteBuddy)` ký `reports/qa-phase-04.md` và `Code Reviewer (WriteBuddy)` ký `reports/review-phase-04.md`.

---

## 7. Phụ lục Phase 05 (Tương lai — Khi Owner Kích hoạt Lại Cron Jobs & Dọn Bảng TTL)

> **Trạng thái hiện tại:** **TẠM DỪNG THEO QUYẾT ĐỊNH OWNER (`OD-4`)**. Không khai báo bất kỳ `[triggers] crons` nào trong `apps/api-worker/wrangler.toml` cho tới khi Owner phê duyệt triển khai Phase 05 sau khi hệ thống Hono + D1 vận hành ổn định.

### 7.1. Bảng Lịch 4 Cron Jobs Thuần UTC (Thay thế 4 NestJS Schedulers + 2 MongoDB TTL Indexes)

*(Cloudflare Cron Triggers chạy **100% UTC**; Việt Nam `UTC+7` không có DST nên `00:00 VN = 17:00 UTC` và `09:00 VN = 02:00 UTC`.)*

| # | Cron Trigger (UTC) | Giờ Việt Nam tương ứng | Job xử lý | Thiết kế An toàn trên D1 Single-Writer |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `*/5 * * * *` | Mỗi 5 phút | **`expireOrders`** | `UPDATE orders SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?1 LIMIT 200` (qua subquery `WHERE id IN (...)`). Chỉ phục vụ làm gọn trạng thái hiển thị/thống kê — **KHÔNG** làm thay đổi cửa sổ ân hạn 24h ở `POST /payment/webhook/sepay` (vẫn nhận `status IN ('pending', 'expired')`). |
| **2** | `5 17 * * *` | `00:05 VN` hằng ngày | **`handleExpiry`** *(gộp luôn `reconcileTier`)* | Chọn lô `LIMIT 200` bản ghi `subscriptions` có `status IN ('active', 'cancelled') AND end_date <= ?1`, chạy `1 db.batch()` cập nhật `subscriptions.status = 'expired'` và `users.tier = 'free'`. Phối hợp chặt với `resolveEffectiveSubscription()` (vẫn giữ pure read ở runtime). |
| **3** | `0 2 * * *` | `09:00 VN` hằng ngày | **`handleReminders`** | Tìm `subscriptions` `status = 'active'` sắp hết hạn trong đúng 3 ngày và chưa gửi nhắc (`last_reminder_sent IS NULL OR last_reminder_sent < ?windowStart`) theo lô `LIMIT 100`. Đẩy message `subscription.reminder` sang `EVENTS_QUEUE` kèm Resend **`Idempotency-Key: renewal-reminder:${userId}:${endDate}`**, cập nhật `last_reminder_sent` nguyên tử. |
| **4** | `30 17 * * *` | `00:30 VN` hằng ngày | **`pruneTelemetryAndQuotas`** *(thay 2 TTL index MongoDB)* | Xóa theo vòng lặp lô nhỏ `LIMIT 5000` (tối đa 10 lô/lần chạy để giữ CPU & D1 write lock ngắn):<br>• `telemetry_wait_events`: xóa `created_at < now - 30 days` (dùng index `created_at`).<br>• `user_daily_quotas`: xóa `created_at < now - 14 days` (dùng index `created_at`). |

### 7.2. Nguyên tắc Khi Triển khai Phase 05
- **Idempotency & Chống chạy trùng (`cron_runs` / lease key trên D1):** Mỗi lần chạy ghi khóa nhẹ `(job_name, bucket_iso)` với `.onConflictDoNothing().returning()` để bảo vệ nếu Cloudflare retry `scheduled()`.
- **Bounded Batch Writes:** Mọi câu `UPDATE`/`DELETE` trong cron đều giới hạn lô (`LIMIT 200` cho nghiệp vụ, `LIMIT 5000` cho TTL pruning) để không bao giờ gây nghẽn single-writer D1 của người dùng đang chấm bài hoặc thanh toán.
- **Kiểm thử bắt buộc:** Dùng `@cloudflare/vitest-plugin` gọi trực tiếp handler `scheduled(controller, env, ctx)` cho cả 4 biểu thức UTC, xác nhận idempotent khi chạy lại 2 lần liên tiếp và không đụng chạm cửa sổ ân hạn 24h của SePay.
