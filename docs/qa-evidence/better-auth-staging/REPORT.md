# Nghiệm thu Better Auth trên Staging — commit 367d833

Người thực hiện: Tester (WriteBuddy). Ngày: 2026-12-24.
Môi trường: web https://writebuddy-staging.th-vinh102.workers.dev, API https://writebuddy-api-worker-staging.th-vinh102.workers.dev. Không chạm production, không sửa code, không push, không deploy.
Bằng chứng: ảnh chụp và JSON trong thư mục này. Lần 1 dùng công cụ trình duyệt của OpenMausBot; lần 2 (mục 12, 13, 14, 16, WebKit, QR) dùng Playwright Chromium headless qua proxy, script `scripts/acceptance.cjs` và `scripts/qr-headers.cjs`. Bằng chứng lần 2: `mục12-14-dang-lai-mat-khau-va-tab-cu.json`, `mục13-chan-mang.json`, `mục16-sso-nonce-sai.json`, `qr-thanh-toan.json`, các ảnh `mục*.png`. WebKit không tạo JSON vì không khởi chạy được (xem mục 2).

## Kết luận nhanh (cập nhật lần 2)
- **12: đạt.** Đặt lại mật khẩu đầy đủ: mật khẩu cũ bị từ chối, mật khẩu mới vào được, link đã dùng bị từ chối, tab cũ bị đăng xuất.
- **13: đạt.** Chặn API: app vẫn ở trang hiện tại, giữ token, báo "đang thử lại". Bỏ chặn: tự vào lại, không cần tải lại.
- **14: đạt.** Token do server thu hồi sau khi đặt lại mật khẩu: một lần về `/sign-in`, `wb_auth_token` bị xóa, ổn định 12 giây.
- **15: đạt** (lần 1, không đổi).
- **16: đạt.** Nonce sai: 0 request tới `one-time-token/verify`, 0 request API, màn hình lỗi hiện.
- **WebKit (mục 2): không chạy được** trên máy này: thiếu thư viện hệ thống (`libgstreamer-1.0.so.0`, `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libatomic.so.1`). Không dùng sudo nên bỏ qua.
- **QR (L1): không phải do proxy.** Xem chi tiết ở mục L1.
- Các mục 2 (Safari), 3, 4, 5, 7 và lỗi M1 vẫn như lần 1. Quyết định merge `feat/better-auth` → `develop` thuộc WriteBuddy Chief, dựa trên toàn bộ danh sách này.

## Kết quả theo mục

| # | Kiểm tra | Kết quả | Bằng chứng / ghi chú |
|---|---|---|---|
| 1 | `/api/auth/ok` | Đạt | HTTP 200 `{"ok":true}` |
| 2 | Đăng ký/đăng nhập/đăng xuất trên Chrome và Safari | Chrome đạt (lần 1); Safari **không chạy được** | Chrome lần 1: đăng ký, đăng nhập, đăng xuất đạt. Lần 2: đăng nhập và tải lại đạt (mục 13). WebKit: `playwright install webkit` tải xong nhưng thiếu thư viện hệ thống (`libgstreamer-1.0.so.0`, `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libatomic.so.1`); không sudo, bỏ qua. Đăng xuất trên Chrome lần 2 chưa chạy |
| 3 | CPU đăng nhập trong Cloudflare Metrics (≥20 lần) | Chưa chạy | Không có quyền xem Cloudflare Metrics. Đo đăng nhập 22 lần của Chief đã đạt (không lặp lại) |
| 4 | Google | Chưa chạy | Không có nút Google trên trang đăng nhập và đăng ký (chưa cấu hình) |
| 5 | Quên mật khẩu tới hộp thư thật | Chưa chạy | Không có hộp thư. Mục 12 dùng link trong file, không dùng hộp thư |
| 6 | Đăng nhập sai liên tục | Đạt | 58 lần 401, từ lần 59 trả 429 kèm `Retry-After` (183 → 178 giây). Sau khi chờ, đăng nhập đúng `userB` trả 200. Chưa kiểm tra khóa theo IP thật trong DB |
| 7 | Tin Discord | Chưa chạy | Ngoài phạm vi công cụ đã mount |
| 8 | Nộp bài, nhận kết quả | Đạt | `userB` nộp đúng một bài 167 từ, nhận band 6.5 (TR 6.0, CC 7.0, LR 6.0, GR 7.0). Ba yêu cầu nội dung hướng dẫn trả 503 (xem lỗi L2) |
| 9 | Admin và người thường mở `/admin` | Đạt | `admin` vào `/admin` và `/admin/users` (5 tài khoản). `userB` mở `/admin`: URL giữ nguyên, không hiện giao diện quản trị, `/admin/me` trả 403 (không chuyển hướng) |
| 10 | Đổi tên, đổi ảnh | Tên đạt; ảnh **hỏng** | Tên "QA admin Renamed" hiện ở menu và còn sau khi tải lại. Ảnh (PNG 64×64): không hiện, không có thẻ ảnh sau khi lưu và tải lại (lỗi M1) |
| 11 | `create-e2e-auth-state.mjs` với Staging | Đạt (script) | Thoát mã 0, lưu `.playwright/auth/writebuddy-storage-state.json` (đã bị git bỏ qua). Chưa chạy bộ e2e đầy đủ |
| 12 | Đặt lại mật khẩu; mật khẩu cũ/mới; link đã dùng; tab cũ bị đăng xuất | **Đạt** | `mục12-14-…json`, `mục12-01…05.png`. Chi tiết dưới bảng |
| 13 | Chặn kết nối API rồi tải lại; không bị đăng xuất | **Đạt** | `mục13-chan-mang.json`, `mục13-01…03.png`. Chi tiết dưới bảng |
| 14 | Token bị server thu hồi: về `/sign-in` đúng một lần | **Đạt** | `mục12-14-…json` (khối `s14`), `mục14-01-tab-cu-sau-12s.png`. Chi tiết dưới bảng |
| 15 | Trang thanh toán đang mở tự cập nhật qua SSE | Đạt | Đơn tạo cho `userB` (59.000đ, nội dung `WBXN9GY8D8`). Gửi webhook giả lập `POST /payment/webhook/sepay` với khóa từ file: HTTP 200 `{"success":true}`. Trang chuyển sang "Thanh toán thành công!" không tải lại (cùng URL). Lưu ý: `userB` đã thành Premium trên Staging |
| 16 | `/sso-callback` với nonce sai: không đổi mã, hiện lỗi | **Đạt** | `mục16-sso-nonce-sai.json`, `mục16-01-sso-nonce-sai.png`. Chi tiết dưới bảng |

### Chi tiết mục 12 (Chromium, 3 ngữ cảnh riêng + 1 ngữ cảnh đăng nhập sẵn)
- Ngữ cảnh A: đăng nhập `userA` trước khi đặt lại (vào `/onboarding`, có token).
- Ngữ cảnh B: `/forgot-password`, gửi email `userA`. API `request-password-reset` trả **200**, hiện màn hình trung tính "Kiểm tra email" ngay lần đầu (1 yêu cầu gửi đi, trong giới hạn 5/5 phút).
- Ngữ cảnh B: mở link đặt lại #1 (trong file) → `/reset-password` có 2 ô mật khẩu. Đặt mật khẩu mới: API trả **204**, trang về `/sign-in`.
- Mật khẩu cũ (ngữ cảnh C, không phiên): **bị từ chối**, hiện "Email hoặc mật khẩu không đúng.", không có token.
- Mật khẩu mới (ngữ cảnh N): **đăng nhập được**, về `/onboarding`, có token.
- Dùng lại link #1 (ngữ cảnh R): **bị từ chối**, hiện "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được dùng.", không có ô mật khẩu.
- Mật khẩu mới được ghi vào `/data/projects/qa-secrets/better-auth-staging/userA-password-after-reset.txt` (quyền 600, ngoài repo). Mật khẩu cũ trong file tài khoản không còn dùng được cho `userA`. Link #2 và #3 chưa dùng.

### Chi tiết mục 14 (tab A, token phát hành trước khi đặt lại)
- Tải lại tab A → `/onboarding` → `GET /onboarding/status` **401** → về `/sign-in?returnUrl=%2Fonboarding`.
- Số lần tải tài liệu tới `/sign-in`: **1** (đếm theo request `document`; log Playwright có 2 sự kiện `framenavigated` cùng URL, là cập nhật trong cùng tài liệu, không phải lần tải mới).
- Theo dõi 12 giây sau đó: vẫn ở `/sign-in`, không lặp. `wb_auth_token` đã bị xóa.
- `GET /api/auth/get-session` trả 200 trong lúc chuyển trang. Chưa kiểm tra nội dung body (Better Auth có thể trả 200 với phiên rỗng). Không ảnh hưởng kết luận.

### Chi tiết mục 13 (Chromium, userB)
- Đăng nhập `userB` → `/questions`, có token.
- Chặn toàn bộ request tới host API (4 request bị hủy), tải lại: 10 giây liên tiếp ở `/questions`, không bị đẩy về `/sign-in`, token còn. Hiện thông báo: "Không kết nối được máy chủ. Bạn vẫn đang đăng nhập, hệ thống đang thử lại."
- Bỏ chặn: 10 giây sau app ở `/questions` mà không cần tải lại (tự vào lại). Chưa xác nhận thông báo lỗi có biến mất hay không.

### Chi tiết mục 16 (Chromium, ngữ cảnh mới)
- Đặt sẵn một phiên Google đang chờ với nonce `correct-nonce-…`, rồi mở `/sso-callback` với `ott` giả và nonce khác.
- Hiện tiêu đề "Đăng nhập Google thất bại" và thông báo "Không hoàn tất được đăng nhập Google. Vui lòng thử lại."
- Request tới `one-time-token/verify`: **0**. Request API nào sau khi tải trang: **0**.
- Chưa chạy đối chứng (nonce đúng) để so sánh. Không cần cho mục này.

## Lỗi phát hiện

- **M1 (trung bình) — ảnh đại diện không lưu.** Tái hiện: đăng nhập `admin` → Hồ sơ → "Đổi ảnh đại diện" → chọn PNG 64×64 → tải lại trang. Kết quả: không có thẻ `img`, avatar về chữ cái viết tắt. Lần 1 chưa có log API. Theo Chief (không kiểm lại trong lần 2): API trả 200 và hồ sơ được cập nhật; ảnh 404 vì kho ảnh Staging không có địa chỉ công khai (cấu hình Staging).
- **L1 (thấp) — ảnh QR trang thanh toán không tải.** Nguyên nhân đã kiểm tra lại: `qr.sepay.vn/img` trả **200** với `content-type: text/html` (56 byte), kèm `x-content-type-options: nosniff`. Cùng một URL, Node fetch qua proxy và curl qua proxy đều nhận 200. Chromium (Playwright) chặn ảnh bằng ORB (`net::ERR_BLOCKED_BY_ORB`). Kết luận: **không phải lỗi proxy** của công cụ trình duyệt; phản hồi của nhà cung cấp QR là HTML, không phải ảnh. Chưa điều tra nội dung 56 byte hay tham số URL checkout. Không liên quan auth. Lưu ý: tài khoản `admin` đã mở `/checkout` để kiểm tra, có thể đã tạo đơn chờ (chưa kiểm tra).
- **L2 (thấp–trung bình) — ba yêu cầu 503.** Tái hiện: mở `/submit/<id>` của `userB`. `GET writebuddy-api-worker-staging…/writing-questions/#/writing-guide`, `#/collocations`, `#/sample-essay` đều 503. Nguyên nhân đã biết: nhà cung cấp trả 404 cho model deepseek-v4-flash, không thuộc auth.
- **L3 (thấp) — cảnh báo console.** "Function components cannot be given refs" xuất hiện ở mọi trang đã mở.
- **L4 (thấp) — `/admin` với người thường.** URL không chuyển hướng; chỉ ẩn nội dung và trả 403.

## Ghi chú môi trường
- Node 24 trên máy này không dùng proxy từ môi trường; cần `NODE_USE_ENV_PROXY=1` cho Node fetch. Playwright dùng `HTTPS_PROXY` (`http://127.0.0.1:3128`) qua tùy chọn `proxy` khi khởi chạy. Không tắt kiểm tra chứng chỉ.
- Playwright 1.61.1 từ `wt-better-auth/node_modules`, Chromium `chromium-1228` trong `/data/.cache/ms-playwright`.
- Dữ liệu thử đã thay đổi trên Staging (lần 2): đổi mật khẩu `userA` (qua mục 12; mật khẩu mới ở file quyền 600); 1 yêu cầu quên mật khẩu; đăng nhập sai 1 lần cho `userA` (mục 12) và các lần đăng nhập thành công của `userA`, `userB`, `admin`; mở `/checkout` bằng `admin`.
- Dữ liệu thử lần 1 vẫn còn: tài khoản `qa-signup-12-…`, `userB` Premium (qua webhook), tên `admin` đã đổi, thử đổi ảnh `admin`, đăng nhập sai 70 lần với IP này (đã hết khóa).
- Không kiểm tra production. Không sửa code. Không commit, push, hay deploy. Worktree `/data/projects/wt-better-auth` sạch ở commit `367d833`.
- Script và bằng chứng nằm ngoài repo: `/data/projects/qa-evidence/better-auth-staging/scripts/`. Đã quét các file JSON/TXT/LOG: không có mật khẩu, token, link đặt lại hay khóa webhook.

## Việc còn lại
1. Mục 2 (Safari): cần máy có thư viện WebKit hoặc cài trình duyệt Safari thật. Không chạy được trên máy này.
2. Mục 3, 4, 5, 7: cần quyền Cloudflare Metrics, cấu hình Google, hộp thư thật, Discord. Ngoài phạm vi lần này.
3. M1 (ảnh đại diện): cần sửa lỗi rồi kiểm tra lại.
4. L1 (QR): cần kiểm tra phản hồi 56 byte của `qr.sepay.vn` hoặc tham số URL checkout (ngoài auth).
