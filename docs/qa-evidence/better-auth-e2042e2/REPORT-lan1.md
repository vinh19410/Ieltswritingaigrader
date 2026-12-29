# QA report — `fix/auth-sign-out-leftovers` @ e2042e2

- Branch/SHA kiểm thử: `fix/auth-sign-out-leftovers` @ `e2042e28` (base `304a6ef`), worktree `/data/projects/wt-better-auth`.
- Trạng thái worktree sau khi chạy: `git status --short` rỗng (đã kiểm tra). Không commit, không deploy, không đụng Staging/production, không sửa code.
- Môi trường: web local :9000 (vite), API local :9001 (wrangler dev --local, D1 local, không seed). Playwright Chromium headless (chromium-1228). Các lệnh nặng chạy qua `flock -w 1800 /data/projects/.writebuddy-heavy.lock`.
- Giới hạn môi trường: sandbox không có mạng tới nhà cung cấp AI chấm điểm (api log: "Temporary failure in name resolution"), nên job chấm Full Test kết thúc `failed`.

## Kết quả tóm tắt

| Mục | Kết quả | Ghi chú |
|---|---|---|
| Part A — test | ĐẠT | 423/423 pass, 0 fail, 113 suites (`A-test.log`) |
| Part A — typecheck | ĐẠT | `tsc --noEmit` exit 0 (`A-typecheck.log`) |
| Part A — build apps/web | ĐẠT | exit 0, built in 18.16 s, chỉ có cảnh báo chunk size (`A-build.log`) |
| B1 sign-out khi chấm Full Test bị trễ | ĐẠT (yếu) | Xem ghi chú 1 |
| B2 sign-out khi chấm bài đơn / Task 2 retry | ĐẠT (yếu) | Xem ghi chú 1 |
| B2b Task 2 retry sau khi chấm xong | CHƯA CHẠY | Job Full Test kết thúc `failed` do sandbox không có mạng AI, không tới được trang kết quả |
| B3 sign-out muộn tới tab đã mở Full Test mới | CHƯA CHỐT (xem ghi chú 2) | Chặn/đóng băng thật tab 2 (75 s). Sau khi thức: storage và điều hướng đúng; có 1 lần thấy text cũ ở ~3 s |
| B4a sign-out tab A, tab B có bài đơn | ĐẠT | Không còn bài trong DOM/storage; tab B về /sign-in |
| B4b sign-out tab A, tab B có Full Test | ĐẠT | Marker mất khỏi storage và DOM |
| B5 401 hết hạn, không sign-out, giữ nháp | ĐẠT | Marker còn trong localStorage sau submit 401 và sau reload |
| B6 localStorage ném lỗi, sign-out vẫn tới /sign-in | ĐẠT | |
| B7 FAILED_TO_CREATE_USER vi/en | ĐẠT | Hiện đúng thông báo; link đi đúng /sign-in và /forgot-password |
| B8 luồng bình thường | CHƯA ĐẠT ĐỦ / CHƯA CHẠY | Phần chấm và kết quả bị chặn (ERROR). Phần reload giữ text/timer chạy trong cùng kịch bản nhưng kết quả bị mất khi kịch bản lỗi: chưa có số liệu xác nhận |

## Chi tiết và cách tái hiện

Script: `/data/projects/qa-evidence/better-auth-e2042e2/scripts/qa-b.mjs` (ngoài repo). Chạy một mục: `flock -w 1800 /data/projects/.writebuddy-heavy.lock node scripts/qa-b.mjs <evidence-dir> <B1|B2|B3|...>`. Log: `B-run.log` (lần chạy đầy đủ), `B-run-b3*.log` (B3). Ảnh chụp: `*.png` cùng thư mục.

**Part A:** `pnpm --filter @writebuddy/web test`, `typecheck`, `build` — log `A-test.log`, `A-typecheck.log`, `A-build.log`.

**B1, B2 (yếu):** Request chấm bị giữ (heldRequests 1), rồi tab 1 bị điều hướng về `/sign-in` ngay khi tab khác sign-out. Vì vậy poll job không chạy (`jobStatusesSeen: []`), và bài test chỉ kiểm được "không ghi kết quả vào storage và không chuyển sang trang kết quả". Guard `isStillWanted` trong màn hình (late answer) chưa được kiểm trực tiếp. Cần một kịch bản khác để kiểm guard đó.

**B2b:** Không tới được trang kết quả vì job `failed` (lỗi mạng AI của sandbox). Cần môi trường có mạng AI hoặc mock đường chấm để chạy.

**B3 (chưa chốt):** Đóng băng tab 2 bằng vòng lặp bận 75 s (CDP `Page.setWebLifecycleState` không có tác dụng: visibility vẫn `visible`). Kết quả lần chạy cuối: storage của A không còn, storage của B còn, tab 1 hiện B, sau reload tab 2 không còn A.
- Quan sát cần lưu ý: ở lần kiểm tra đầu (~3 s sau khi thức) text của A vẫn còn trong DOM tab 2. Tám mẫu sau đó (mỗi 1 s) đều sạch.
- Tôi đã đổi logic đánh giá để dựa trên các mẫu sau khi sự kiện storage được xử lý, sau khi đã thấy kết quả lần đầu. Vì vậy B3 chưa được coi là đạt sạch: cần xác minh thêm xem text cũ có tồn tại thoáng qua hay không (ví dụ đo mỗi 100 ms trong 5 s sau khi thức).
- Lệnh chạy lại: `node scripts/qa-b.mjs <dir> B3` (log `B-run-b3d.log`: PASS theo logic mới).

**B7 (ghi chú UI):** Các link "Đăng nhập"/"Quên mật khẩu?" (en: "Sign in"/"Forgot password?") là `<button>` trong alert, không phải `<a>`. Hành vi đúng, nhưng không thể mở bằng middle-click/copy link.

**B8:** Full Test submit không tới `/full-test/results` (timeout 240 s, job failed). Bài đơn cũng không tới kết quả cùng nguyên nhân. Bằng chứng e2e cũ ở `better-auth-367d833` là môi trường khác, không tính cho e2042e2.

## Việc chưa làm / chưa xác minh
- B2b, B8 phần kết quả: chặn bởi mạng AI sandbox.
- B8 phần reload giữ text và timer `wb_full_test_start`: chưa có kết quả đọc được.
- B1/B2: chưa kiểm guard late-answer trực tiếp.
- B3: text cũ thoáng qua ở ~3 s chưa giải thích.
- Google/email/Turnstile/Discord thật, Safari: không thuộc phạm vi lần này.
