---
phase: 6
title: "Đưa lên Staging và nghiệm thu"
status: in-progress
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

Mục 12–16 là năm tiêu chí của [pha 4](phase-04-web-auth.md#tiêu-chí-nghiệm-thu) và là điều kiện để merge `feat/better-auth` vào `develop`. Cả năm đã đạt trên Staging ngày 2026-12-24.

## Kết quả nghiệm thu (2026-12-24)

Bản `367d833` trên Staging, Chromium. Mục 12, 13, 14, 16 chạy bằng Playwright headless. Báo cáo và ảnh của Tester lưu ngoài repo, trong `qa-evidence/better-auth-staging/`. Dòng ghi **[Chief]** là số đo hoặc kiểm tra do Chief báo lại, không có trong thư mục đó.

| # | Kết quả | Ghi chú |
| --- | --- | --- |
| 1 | Đạt | HTTP 200 `{"ok":true}` |
| 2 | **Đạt một phần** | Chromium đạt. Safari chưa chạy: máy kiểm thử thiếu thư viện hệ thống cho WebKit |
| 3 | Đạt, **thiếu số CPU** | **[Chief]** 44 request, không có `exceededCpu`. Thời gian phản hồi của đăng nhập: trung vị 0,55 giây, cao nhất 1,06 giây; đây **không phải** thời gian CPU. Trung vị và cao nhất của CPU chưa ghi được |
| 4 | Chưa chạy | Chưa có Google OAuth client |
| 5 | Chưa chạy | Chưa có khoá gửi email |
| 6 | Đạt | 58 lần 401, từ lần 59 trả 429 kèm `Retry-After`; hết thời gian chờ thì đăng nhập lại được. **[Chief]** Khoá trong `auth_rate_limits` là IP thật |
| 7 | Chưa chạy | Discord |
| 8 | Đạt | Nộp một bài, nhận điểm. Đơn thanh toán và SSE: xem mục 15. Nội dung hướng dẫn trả 503, xem lỗi (b) |
| 9 | **Đạt một phần** | Admin vào được. Người thường nhận 403 và không thấy nội dung admin, nhưng URL `/admin` giữ nguyên, không chuyển hướng như tiêu chí |
| 10 | **Đạt một phần** | Đổi tên đạt ở menu; chưa ghi nhận kiểm tra bảng xếp hạng. Ảnh không hiện, xem lỗi (a) |
| 11 | **Đạt một phần** | `create-e2e-auth-state.mjs` đăng nhập và lưu phiên được. Chưa chạy bộ e2e trên Staging |
| 12 | Đạt | Mật khẩu cũ bị từ chối, mật khẩu mới vào được, link đã dùng bị từ chối, tab cũ bị đăng xuất. Link đặt lại dùng mã do Chief chèn sẵn vào D1, **không đi qua email thật**. Chạy theo từng đoạn; báo cáo không ghi bước hoàn thành onboarding |
| 13 | Đạt | Chặn API 10 giây: không bị đăng xuất, còn token. Bỏ chặn: dùng tiếp được mà không phải tải lại |
| 14 | Đạt | Một lần tải `/sign-in`, token bị xoá, không lặp trong 12 giây |
| 15 | Đạt | Trang tự chuyển sang thành công. Webhook SePay **giả lập**, không có giao dịch thật |
| 16 | Đạt | 0 request đổi mã, màn hình lỗi hiện |

**Lỗi cấu hình Staging, không do code auth:**

- **(a) Ảnh đại diện 404.** `R2_PUBLIC_URL` trỏ `cms.writebuddy.io.vn`, còn bucket Staging không có tên miền công khai. **[Chief]**
- **(b) Hướng dẫn viết, collocation, bài mẫu trả 503.** Khoá AI của Staging không dùng được model `deepseek-v4-flash`.
- **(c) QR thanh toán không hiện.** Staging chưa đặt `SEPAY_BANK_CODE` và `SEPAY_ACCOUNT_NUMBER`, nên URL QR có `bank=&acc=` rỗng (`buildSepayQrUrl` trong `apps/api-worker/src/services/payment-service.ts`). **[Chief]** Nhà cung cấp trả "Tài khoản ngân hàng phải chứa chữ hoặc số"; có số tài khoản thì trả PNG. Báo cáo của Tester quy lỗi cho phản hồi của nhà cung cấp; kết luận đó không đúng.

**Còn lại để đóng pha:** mục 4, 5, 7; Safari (2); số CPU (3); chuyển hướng `/admin` hoặc sửa tiêu chí (9); ảnh đại diện (10); e2e trên Staging (11).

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
