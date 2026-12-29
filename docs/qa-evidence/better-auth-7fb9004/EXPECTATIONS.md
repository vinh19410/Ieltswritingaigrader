# Kỳ vọng trước khi chạy (7fb9004)
A: pnpm install --frozen-lockfile OK; test web 100% pass (kỳ vọng ≥ 473 + test mới); typecheck 0 lỗi; build 0 lỗi.
B1: mã chia sẻ không xuất hiện trong bất kỳ request analytics/sentry/facebook nào (kể cả mã hoá, body, referrer).
B1b: page_view gửi đúng số lượt như 4fc3dc0 (không mất, không trùng).
B2: Full Test nộp, Back, Forward -> trang kết quả; không nộp được lần 2 (0 request nộp thêm); Full Test mới từ trang kết quả mở bài trống; Task 2 lỗi có nút nộp lại, chạy được, tải lại vẫn còn kết quả.
B3: bài sửa trong lúc chờ kết quả không bị ghi đè.
B4: nộp lại Task 2 hai lần; kết quả lưu là lần sau.
B5: đề tự chọn / file không mất khi bấm "Xem kết quả" của bài trước.
B6: tab 2 đăng xuất -> tab 1 về /sign-in; chưa đăng nhập và phiên thu hồi giữ returnUrl.
B7: hồi quy B1–B9 (4fc3dc0) + C3, C4 (phải đạt), C5, C7.
