---
phase: 6
title: "Đưa lên Staging và nghiệm thu"
status: pending
depends_on: [5]
---

# Pha 6 — Đưa lên Staging và nghiệm thu

## Mục tiêu

Đăng nhập thật chạy trên Staging, đo được CPU, có admin đầu tiên. **Không** đụng production.

Cần Chief cho phép trước khi bắt đầu: pha này ghi vào tài nguyên Cloudflare.

## Điều kiện vào

| Cần | Ai | Thiếu thì |
| --- | --- | --- |
| Pha 1–5 xong, `pnpm test:ci` xanh, đã review | Dev, Tester, Code Reviewer | Dừng |
| Gói Workers Paid | Chủ dự án | Dừng: đăng nhập bằng mật khẩu có thể lỗi 1102 |
| Google OAuth client, redirect `https://writebuddy-api-worker-staging.th-vinh102.workers.dev/api/auth/callback/google` | Chủ dự án | Làm tiếp, bỏ phần Google |
| Khoá Resend + tên miền gửi | Chủ dự án | Làm tiếp, bỏ phần quên mật khẩu |
| Cách deploy web Staging hiện tại [UNVERIFIED] | Chief xác nhận | Dừng ở phần web |

## File Ownership

Không sửa code ứng dụng. Chỉ thêm `plans/reports/` cho báo cáo nghiệm thu. `wrangler.toml` trong repo chứa ID giả (`00000000-…`): dùng cấu hình Staging thật ngoài repo và **không commit** ID hay secret.

## Các bước

1. **Sao lưu D1:** `wrangler d1 export writebuddy-db-staging --remote --output <file ngoài repo>`. Ghi version Worker và web đang chạy.
2. **Secret/biến:** `BETTER_AUTH_SECRET` (sinh mới, khác production), `BETTER_AUTH_URL`, `GOOGLE_*`, `RESEND_*`. `CORS_ORIGIN` và `WEB_APP_ORIGIN` là origin web Staging, không có localhost. Xoá trống `ADMIN_USER_IDS` và `CONTENT_EDITOR_USER_IDS` vì chỉ còn Clerk ID cũ.
3. **Migration** rồi **deploy API ngay sau đó**. Giữa hai lệnh, Worker cũ lỗi ở các truy vấn gói cước vì cột đã đổi tên; chỉ vài phút, chấp nhận trên Staging.
4. **Deploy web** với `VITE_API_URL` của Staging.
   - **Trước khi deploy, kiểm tra trạng thái `feat/ui-redesign`.** Nếu redesign đã xong pha 12 của họ, build từ `feat/ui-redesign` đã merge `feat/better-auth` (pha 14–15 của họ), không build từ riêng nhánh này, nếu không giao diện mới biến mất khỏi Staging. Nếu chưa xong pha 12, deploy bình thường từ nhánh này và báo để redesign bỏ lần deploy A.
5. Chạy danh sách nghiệm thu.
6. **Cấp admin đầu tiên** theo mục (f) của [plan.md](plan.md).
7. Tạo tài khoản test riêng cho e2e, lưu mật khẩu trong kho secret.
8. Sau khi mọi thứ chạy ổn, xoá `CLERK_*` khỏi Worker Staging.

## Danh sách nghiệm thu

| # | Kiểm tra | Đạt khi |
| --- | --- | --- |
| 1 | `/api/auth/ok` | 200 `{"ok":true}` |
| 2 | Đăng ký, đăng nhập, đăng xuất trên Chrome và **Safari** | Chạy cả hai |
| 3 | CPU của đăng nhập trong Cloudflare Metrics, ít nhất 20 lần | Không có `exceededCpu`; ghi lại trung vị và cao nhất |
| 4 | Google: tài khoản mới; email trùng tài khoản mật khẩu | Vào được; trường hợp hai hiện hướng dẫn đặt lại. Đặt lại xong vào được bằng Google, mật khẩu vừa đặt bị từ chối và thiết bị khác bị đăng xuất; đặt lại lần nữa thì dùng được cả hai |
| 5 | Quên mật khẩu tới hộp thư thật | Nhận trong 1 phút, không vào spam, link chỉ dùng một lần |
| 6 | Đăng nhập sai liên tục | 429; khoá trong `auth_rate_limits` là IP thật, không phải khoá chung; hết thời gian trong `Retry-After` thì vào lại được |
| 7 | Tin Discord | Có, ghi "User ID" |
| 8 | Nộp bài, nhận kết quả, tạo đơn thanh toán và theo dõi SSE | Như trước |
| 9 | Admin và người thường mở `/admin` | Admin vào được; người thường bị đẩy ra |
| 10 | Đổi tên, đổi ảnh | Hiện ở menu và bảng xếp hạng (có thể trễ do cache KV) |
| 11 | `create-e2e-auth-state.mjs` rồi e2e trên Staging | Vào được trang cần đăng nhập |
| 12 | **Bắt buộc (từ pha 4).** Đăng ký → onboarding → đăng xuất → đăng nhập → quên mật khẩu → đặt lại, trong lúc một tab khác vẫn mở | Cả chuỗi chạy; tab cũ bị đăng xuất ở lần gọi API kế tiếp |
| 13 | **Bắt buộc (từ pha 4).** Chặn kết nối tới API trong DevTools rồi tải lại trang; bỏ chặn | Không bị đăng xuất; bỏ chặn thì tự vào được |
| 14 | **Bắt buộc (từ pha 4).** Token hết hiệu lực | Chuyển về đăng nhập đúng một lần, không lặp |
| 15 | **Bắt buộc (từ pha 4).** Trang thanh toán đang mở khi đơn được xác nhận | Trang tự cập nhật qua SSE |
| 16 | **Bắt buộc (từ pha 4).** Mở `/sso-callback` với nonce sai | Không gọi API đổi mã; màn hình hiện lỗi |

Mục 12–16 là năm tiêu chí của [pha 4](phase-04-web-auth.md#tiêu-chí-nghiệm-thu) chưa được đánh dấu. Tại `aaecf03`, mục 12, 13, 14, 16 đã đạt ở local bằng trình duyệt headless; mục 15 chưa chạy. Kết quả local không thay cho Staging. **Cả năm phải đạt trên Staging trước khi merge `feat/better-auth` vào `develop`.** Đạt thì đánh dấu ở pha 4 và chuyển pha 4 sang `completed`.

## Failure modes

| Tình huống | Khả năng × tác động | Xử lý |
| --- | --- | --- |
| Lỗi 1102 khi đăng nhập | vừa × cao | Nâng gói rồi **deploy lại**; không hạ thuật toán |
| `redirect_uri_mismatch` | vừa × thấp | So khớp `BETTER_AUTH_URL` với redirect URI |
| Web báo lỗi CORS | thấp × cao | Kiểm tra `CORS_ORIGIN` khớp đúng origin |
| Email vào spam | vừa × vừa | SPF/DKIM trong Resend |

## Rollback

1. Deploy lại version Worker cũ và web cũ đã ghi ở bước 1.
2. Chạy SQL ngược trong [pha 1](phase-01-d1-schema-and-dependencies.md#rollback). Lệnh này xoá mọi tài khoản đã tạo trên Staging.
3. Khôi phục `leaderboard_user_identities` từ bản sao lưu nếu cần.
4. Đặt lại `CLERK_*` nếu đã xoá; vì vậy bước 8 làm sau cùng.

## Ra khỏi pha

Báo cáo nghiệm thu có số đo CPU, ảnh chụp Safari và danh sách mục chưa thử. Mục 12–16 đều đạt thì merge `feat/better-auth` → `develop` được, thiếu một mục thì chưa; `develop` → `main` **vẫn khoá** tới giờ cutover.
