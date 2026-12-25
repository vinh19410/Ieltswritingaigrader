---
phase: 13
title: "Chặn nhầm Worker và deploy Staging lần A"
status: in-progress # phần A xong, phần B chờ cho phép deploy
depends_on: [12]
---

# Pha 13 — Deploy Staging lần A

## Mục tiêu

UI mới chạy trên https://writebuddy-staging.th-vinh102.workers.dev với Clerk Development và API Staging hiện tại. Không thể chạm Worker production `writebuddy` do gõ thiếu cờ.

**Phần A (script)** làm được ngay sau pha 12. **Phần B (deploy)** cần Chief cho phép.

## File Ownership

**Tạo:** `scripts/deploy-web-staging.mjs`, `scripts/test/deploy-web-staging.test.mjs`, `apps/web/wrangler.staging.toml`, `plans/261224-0525-ui-redesign/reports/deploy-staging-a.md`

**Không sửa:** `apps/web/wrangler.toml` (production), `package.json` gốc (auth pha 5).

`wrangler.staging.toml`: `name = "writebuddy-staging"`, phần `assets` và `compatibility_date` như file production, **không** có `routes`.

## Phần A — Script `deploy-web-staging.mjs`

Mặc định chỉ kiểm tra. Chỉ deploy khi có `--deploy`. Dừng ngay ở bước đầu tiên không đạt:

| # | Kiểm tra | Dừng khi |
| --- | --- | --- |
| 1 | Cây git sạch, ghi mã commit | Có thay đổi chưa commit |
| 2 | Tên Worker đọc từ `wrangler.staging.toml` | Khác đúng chuỗi `writebuddy-staging`, hoặc file có `routes` |
| 3 | `VITE_API_URL` | Trống (web sẽ âm thầm dùng `localhost:9001`), hoặc host khác `writebuddy-api-worker-staging.th-vinh102.workers.dev` |
| 4 | Loại auth của mã nguồn: có `apps/web/src/app/auth/auth-client.ts` là Better Auth, không có là Clerk. Bản Clerk cần `VITE_CLERK_PUBLISHABLE_KEY` | Khoá không bắt đầu bằng `pk_test_` |
| 5 | Loại auth của API: `GET <API>/api/auth/ok` trả 200 và JSON `ok` là Better Auth; 404 là Clerk | Khác loại với bước 4, hoặc mã khác (5xx, hết giờ) |
| 6 | Commit đang chạy: đọc `/build-info.json` trên Staging; phải là tổ tiên của `HEAD` | Không phải tổ tiên. Lần đầu không có file (máy chủ trả HTML): phải thêm `--first-deploy` |
| 7 | Build; quét `dist` | Có `api.writebuddy.io.vn` hoặc `localhost:9001`, thiếu `index.html` |
| 8 | Ghi `dist/build-info.json`: `commit`, `auth`, `builtAt`. **Không** ghi tên người, đường dẫn máy hay khoá | – |

Rồi `wrangler deploy --config <đường dẫn tuyệt đối>/wrangler.staging.toml --name writebuddy-staging`, gọi qua `pnpm --filter @writebuddy/api-worker exec wrangler` vì repo chỉ có wrangler ở đó. Không in giá trị khoá ra màn hình.

Test bằng dữ liệu giả cho từng bước ở bảng; không gọi mạng thật. Quét chuỗi `pk_live_` trong gói là **sai**, vì thư viện Clerk tự chứa chuỗi đó.

## Phần B — Deploy

Một người giữ quyền deploy web Staging trong suốt phần này; Chief báo phiên auth không deploy cùng lúc.

1. **Xác định hiện trạng:** `wrangler whoami`; danh sách version của `writebuddy-staging`; API mà Staging đang gọi (xem tab Network). Ghi vào báo cáo: **mã version cũ**, tên file gói cũ, thời điểm.
2. Ghi tên file gói đang chạy ở https://writebuddy.io.vn để đối chiếu sau.
3. Chạy script không cờ, đọc kết quả. Chạy lại với `--first-deploy --deploy`.
4. **Kiểm sau deploy:**
   - `/build-info.json` đúng commit; `/`, `/questions`, `/plans` mở thẳng được.
   - Production vẫn đúng tên gói như bước 2.
   - Đăng nhập thật bằng tài khoản test; nộp một bài Task 2; xem kết quả, lịch sử, tiến bộ.
   - Mở trang thanh toán tới lúc hiện QR rồi huỷ đơn, **chỉ khi** đã xác nhận Staging không dùng cổng thanh toán thật.
   - Trên máy cảm ứng thật hoặc giả lập: `/questions` mở được, `/submit/*` bị chặn.
5. Chụp 6 màn chính trên Staging, ghi báo cáo, gửi Chief link.

## Tiêu chí nghiệm thu

- Test script xanh; thử sai tên Worker, sai API, sai loại auth đều bị dừng.
- Mọi mục ở bước 4 đạt. Có mã version cũ trong báo cáo.

## Lệnh kiểm tra

```bash
node --test scripts/test/deploy-web-staging.test.mjs
node scripts/deploy-web-staging.mjs            # chỉ kiểm tra
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Auth đã đổi API trước | Bước 5 của script | **Không** deploy A; chuyển sang pha 14 |
| Phiên Cloudflare hết hạn | `whoami` lỗi | Dừng, nhờ chủ dự án đăng nhập lại; không xin token qua chat |
| CORS của API không nhận Staging | Lỗi CORS ở Network | Quay lại version cũ, báo Chief; không sửa API ở nhánh này |
| Tab cũ gọi file chunk đã mất | Màn lỗi toàn trang | Tải lại trang; ghi vào thông báo cho người thử |
| Ai đó dùng `pnpm deploy:web` | – | Lệnh này nhắm production. Cấm dùng trong đợt này |

## Rollback

```bash
pnpm --filter @writebuddy/api-worker exec wrangler rollback <version-cũ> --name writebuddy-staging
```

Rồi kiểm tên gói đã về bản cũ và đăng nhập được. Lệnh này chưa được thử trên Worker chỉ có file tĩnh [UNVERIFIED]; nếu lỗi, build lại commit cũ và deploy bằng `wrangler.staging.toml`. Chỉ quay về version cùng loại auth với API đang chạy.
