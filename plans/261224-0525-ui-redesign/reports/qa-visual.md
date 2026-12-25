# Nghiệm thu bằng ảnh: Sáng/Tối, 3 bề rộng

Ngày 2026-12-24, nhánh `feat/ui-redesign`. Người chụp và tự soát: Fullstack Dev. **Designer chưa soát**; phần đó Designer ghi riêng.

## Ảnh ở đâu

- Ảnh ghép, mỗi màn một tấm (Sáng ở trên, Tối ở dưới): `/data/projects/writebuddy-redesign-prototype/screens/qa/<tên màn>.jpg`, 61 tấm, 11 MB. Không đưa vào git.
- Ảnh gốc: `.playwright/ui-redesign/<tên màn>/<thiết bị>-<chế độ>.jpg` trong worktree (gitignore).
- Chụp lại: đặt `UI_SHEETS_DIR` là thư mục nhận ảnh ghép, chạy `playwright test tests/e2e/ui-redesign-visual.spec.ts --workers=1`, chọn nhóm bằng `--grep "screens: billing"`.
- Ma trận: 1440×900, 1024×768 cảm ứng, 390×844 cảm ứng; thêm 820×1180 dọc cho kho đề và các màn bị chặn. API và phiên đăng nhập là dữ liệu giả.

## Màn đã chụp

| Nhóm | Tên ảnh |
| --- | --- |
| Công khai | `landing`, `terms`, `privacy`, `not-found`, `page-error`, `shared-result` |
| Đăng nhập | `sign-in`, `sign-up`, `forgot-password`, `reset-password`, `reset-password-expired`, `google-return-failed`, `google-return-pending` |
| Onboarding | `onboarding-1-path`, `onboarding-2-current-band`, `onboarding-3-entry-test`, `onboarding-3-entry-result`, `onboarding-4-target-band`, `onboarding-5-done` |
| Kho đề | `questions-task1`, `questions-task2`, `questions-custom`, `questions-full-test`, `questions-full-test-confirm`, `question-preview` |
| Phòng viết | `writing-task1`, `writing-task2-draft`, `writing-sample`, `writing-quota-used-up`, `writing-grading` |
| Kết quả | `results-task1`, `results-task2`, `results-empty`, `submission-task1`, `submission-task2-errors`, `submission-task2-logic`, `submission-task2-rewrite` |
| Full Test | `full-test-session`, `full-test-proctor`, `full-test-results` |
| Tài khoản | `tracking`, `tracking-empty`, `history`, `history-empty`, `leaderboard`, `profile`, `account-menu` |
| Gói, thanh toán | `plans`, `plans-active`, `plans-cancelled`, `checkout-creating`, `checkout-qr`, `checkout-paid`, `checkout-expired`, `checkout-failed` |
| Admin | `admin-overview`, `admin-questions`, `admin-question-edit`, `admin-users`, `admin-feedback`, `admin-zoom` (chỉ 1440, Sáng) |

Không thiếu màn nào trong danh sách của pha 12. Phòng viết và hộp giám sát không có ảnh 390 vì hai màn này chặn điện thoại; màn chặn có trong `full-test-session`.

## Máy kiểm trên từng ảnh

Mỗi trang đúng một `h1` đang hiện, không cuộn ngang, đủ dấu tiếng Việt trong font Inter, không lỗi JavaScript. Kết quả cuối: **65/65 xanh** (60 màn, 2 kịch bản đổi chế độ, 3 kịch bản: hết giờ, ảnh đề hỏng, phóng to ảnh ở admin).

- Chọn Tối rồi tải lại vẫn Tối; "Theo máy" đi theo máy; trang chủ và app dùng chung lựa chọn.
- Nháy nền sáng khi tải trang ở chế độ Tối: đã hết, đo với CPU giảm 4 lần.
- Mã QR nằm trên nền trắng ở chế độ Tối.

## Lỗi thấy trong ảnh và đã sửa

| Màn | Lỗi | Sửa |
| --- | --- | --- |
| Kết quả, nhiều màn khác | Nút "Góp ý" che nội dung | Đưa nút vào thanh bên và đầu trang |
| Phiên Full Test, kết quả | Ảnh đề không tải được thì hiện biểu tượng ảnh hỏng, chữ trắng trên nền trắng ở Tối | Báo "Không tải được hình của đề" |
| Admin (6 trang) | Không có `h1` | Đổi tiêu đề trang thành `h1` |
| Sửa câu hỏi (admin) | Cảnh báo dài bị cắt còn một dòng | Cho xuống dòng |
| Onboarding bước kiểm tra | Nhãn dính viền ô đang chọn | Tách nhãn thành dòng riêng |
| Kho đề | Cả trang sập khi API trả thiếu số liệu thống kê (gặp với dữ liệu giả của e2e cũ, API hiện tại trả đủ) | Ô thống kê bỏ qua số bị thiếu |

## Còn lại

| Mức | Màn | Vấn đề |
| --- | --- | --- |
| Cao, chờ chủ dự án | Phòng viết | Xoay iPad ngang sang dọc rồi ngang lại: **mất hết chữ đang viết** (chạy lại, vẫn còn). Phòng Full Test giữ được chữ |
| Vừa | Hồ sơ | Người đã hủy gói vẫn có nút "Gia hạn" dẫn tới thanh toán (`subscription-status-card.tsx`, có sẵn từ develop). Dải nhắc gia hạn thì không hiện với họ |
| Vừa | Phiên Full Test | Hộp cảnh báo ghi "Còn 2 lần cảnh báo", trang xác nhận ghi "Sau 2 lần cảnh báo, lần rời tiếp theo hệ thống tự nộp bài": dễ hiểu khác nhau về số lần |
| Vừa | Lỗi toàn trang | Hiện nguyên thông báo kỹ thuật cho người học (`error-boundary-fallback.tsx`) |
| Thấp | Kết quả Task 1 | Ghi "Task Response" thay vì "Task Achievement" |
| Thấp | Bản tiếng Anh | Vài lỗi tải ảnh và lỗi hết lượt vẫn là tiếng Việt (`r2-presigned-upload.ts`, `grading-job-poller.ts`); nội dung Dàn ý, Collocation do AI tạo là tiếng Việt |
| Thấp | Admin | Lẫn Anh–Việt; chữ ô chọn trạng thái bị cắt; bảng cuộn ngang trong khung ở 390 |
| Chờ chủ dự án | Điều khoản, trang chủ, chia sẻ | Điều khoản ghi 10 lượt, bảng giá ghi 3; câu "từ giáo viên"; quyền xem trang chia sẻ |

## Chưa kiểm được

- iPad, iPhone và Safari thật; ảnh chụp bằng Chromium giả lập cảm ứng.
- Nút Google (bản build thử không bật), email, Turnstile và thanh toán thật.
- Ảnh bản tiếng Anh: chỉ có test đối chiếu chữ, chưa chụp.
