# QA report — PR #318 @ 7fb9004 (nhánh fix/auth-return-and-late-results, 5 commit trên 4fc3dc0)

Ghi chú tiêu đề: tiêu đề giao việc ghi "Migrate auth từ Clerk sang Better Auth", nhưng nội dung và "Done when" là brief QA cho PR #318 @ 7fb9004. Báo cáo này làm theo nội dung QA.

## Kết luận

- **A (test, typecheck, build): PASS.**
- **B1, B1b, B2, B3, B4, B5, B6, B7: PASS** trên 7fb9004 với tiêu chí dưới đây. Đối chứng 4fc3dc0 **FAIL** ở B1, B2a, B4, B5a, B5b, nên các kịch bản này phân biệt được bản cũ và bản mới.
- Có **3 thay đổi tiêu chí / sửa kịch bản** (liệt kê ở mục 4). Không có lỗi mới của PR được tìm thấy.
- Không chạy gì trên Staging, production hay Cloudflare. Không sửa code, không commit, không push.

## 1. Môi trường

- Checkout: `/data/projects/qa-7fb9004` (git worktree detach tại 7fb9004, tạo từ `wt-better-auth`). Đối chứng: `/data/projects/qa-4fc3dc0` (`git archive 4fc3dc0`, không tạo worktree mới). Cả hai đều bị xóa khi dọn dẹp.
- `pnpm install --frozen-lockfile` OK. Build `contracts`, `domain`, `db-d1` OK.
- API: `wrangler dev --port 9001 --local` (D1 local, migrate OK). Web: `vite preview --port 9000 --strictPort`.
- Mọi lệnh nặng chạy qua `flock -w 1800 /data/projects/.writebuddy-heavy.lock`.
- Wt-better-auth: không chạy gì bên trong; HEAD hiện là 869cf00 do bot khác commit test (không do QA). Không thay đổi trạng thái worktree này.

## 2. Kết quả theo mục

| Mục | 7fb9004 | Đối chứng 4fc3dc0 | Ghi chú |
|---|---|---|---|
| A | **PASS** — 513/513 test, 123 suite, 0 fail; typecheck exit 0; build exit 0 | — | `A-test.log`, `A-typecheck.log`, `A-build.log`, `A-driver.log` (TYPECHECK_EXIT=0, BUILD_EXIT=0). Build có cảnh báo chunk size, không lỗi. `sign-up-return-url` không flaky lần này, không cần chạy riêng. |
| B1 share code | **PASS** — leakCount 0 (12 request analytics đã ghi, không có mã, kể cả mã mã hoá); page_view `/shared/:shareToken` được gửi (đã che) | **FAIL** — leakCount 16 | Bước `/shared/<code>` ẩn danh chuyển sang `/sign-in?returnUrl=%2Fshared%2F<code>`: đây là hành vi app, không phải lỗi. Có chạy lại với `maintenance_bypass`. |
| B1b page_view | **PASS** — 5 lần tải trang đủ, đúng thứ tự, không mất, không trùng | **PASS** — giống hệt | Có 1 mục `/onboarding?returnUrl=%2Fquestions` do chuyển hướng sau đăng ký, có ở cả hai bản; xem mục 4.1. SPA không gửi page_view (đúng: `index.html` chỉ gửi sau khi đã thấy secret). |
| B2a Back/Forward | **PASS** — Back không nộp lại (postsAfterBackTry 1); Forward về `/full-test/results`; Full Test mới mở bài trống và nộp được (postsAfterNew 2) | **FAIL** — sau Back, nút nộp hiện lại, lần thử nộp thứ 2 gửi thêm request (postsAfterBackTry 2) | Đây là khác biệt do PR. |
| B2c Task 2 lỗi | **PASS** — có nút "Nộp lại Task 2" trước và sau khi tải lại; lượt retry trả về; band Task 2 = 7.0 | PASS | Đối chứng không phân biệt được bản này (không phải lỗi được sửa). |
| B3 sửa khi chờ | **PASS** — bài Task 1 đã sửa còn nguyên trong trang và storage (`task1EssayContent`); bản Task 1 cũ không có trong bài đang mở | Không chạy | Xem mục 4.2. |
| B4 retry 2 lần | **PASS** — sau khi lượt retry cũ trả về, band đã lưu = **8.0** (lượt mới); toast hiện, link đi tới `/submissions/<id>` | **FAIL** — band bị ghi đè thành **5.5** | Lỗi được PR sửa. |
| B5a đề tự chọn (prompt) | **PASS** — bản nháp còn nguyên trước khi có kết quả và ngay sau khi bấm link; link tới `/submissions/<id>` | **FAIL** — link mở trong cùng tab, bản nháp mất | PR giữ bản nháp bằng cách mở tab mới. Xem mục 4.3. |
| B5b đề tự chọn (file) | **PASS** — như B5a | **FAIL** — như B5a | |
| B6 hai tab | **PASS** — 5 route (`/submit/<id>`, `/submit/custom`, `/full-test`, `/full-test/results`, `/shared/<code>`): tab 1 về `/sign-in` không có returnUrl. Đối chứng: khách chưa đăng nhập (3 route) giữ returnUrl; phiên bị thu hồi giữ returnUrl (`/sign-in?returnUrl=%2Fquestions%3Ftab%3Dfull-test`) | Không chạy | |
| B7 hồi quy | Xem bảng dưới | — | |

### B7 — hồi quy trên 7fb9004

- Bộ B cũ (qa-b-new, 17 kịch bản: B1back, B2deep, B3a, B3b, B4a-skip, B4b-finish, B5a–d, B6a–c, B7a, B7b, B8): **PASS** toàn bộ. B7c lần đầu ERROR do harness (xem mục 4.4), sau sửa chạy 3/3 PASS.
- qa-c (B1, B1ctl, B2, B2ctl, B2b, B3, B8): **PASS** toàn bộ.
- qa-cd (C1, C2, C3, C4, C5, C6a, C6b, C7): **PASS** toàn bộ. **C3, C4 đều PASS** (yêu cầu của brief).
- D: lần đầu ERROR do đăng ký bị 429 (xem mục 5). Sau khi xóa bộ đếm rate limit local, **PASS**.

## 3. Bằng chứng

- Log chạy: `RUN-1` … `RUN-16` (từng lần chạy, có ghi lý do), `RUN-7-B-REGRESSION.log`, `RUN-12-QA-C.log`, `RUN-13-QA-CD.log`.
- Kết quả JSON: `NEW-results-7fb9004.json`, `C-results-7fb9004.json`, `CD-results-7fb9004.json`. Đối chứng: `control-4fc3dc0/` (`NEW-results-4fc3dc0.json`, `RUN-CTL-*.log`).
- Ảnh chẩn đoán: `B7c-diag-no-form.png` (form Task 2 hiện bố cục Task 2), `B4-diag-R1.png`, `NEW-B1back-7fb9004.png`.
- Script: `scripts/qa-7fb.mjs` (B1–B6), `scripts/qa-b-new.mjs`, `scripts/qa-c.mjs`, `scripts/qa-cd.mjs`. Kỳ vọng trước khi chạy: `EXPECTATIONS.md`.

## 4. Thay đổi tiêu chí và sửa kịch bản (nêu rõ)

1. **B1b** — tiêu chí: 5 lần tải trang đầu tiên phải có đúng 1 page_view, đúng thứ tự. Mục `/onboarding?returnUrl=%2Fquestions` (chuyển hướng sau đăng ký của người dùng mới) được tách riêng, không tính là lần tải. Lần chạy 2 báo FAIL theo tiêu chí chặt; sau làm rõ tiêu chí, PASS trên cả hai bản (kết quả giống nhau, nên không phải hồi quy).
2. **B3** — kiểm tra cũ tìm marker OLD ở bất kỳ đâu trong `wb_full_test_session`, nhưng Task 2 chưa sửa có cùng marker nên luôn báo FAIL sai. Kiểm tra mới chỉ xét đường dẫn `task1EssayContent`. Đã xác minh: chỉ `task2EssayContent` chứa OLD, `task1EssayContent` chứa EDIT.
3. **B4** — ba điều chỉnh: (a) toast được đo và bấm link trước khi reload (lần đầu reload trước nên toast đã biến mất); (b) so band bằng số (`8.0` ≠ `'8'`); (c) bắt buộc toast và link tới trang kết quả.
4. **B5** — kiểm tra bản nháp chuyển từ "Back trong lịch sử" sang "ngay sau khi bấm link" (Back đưa về trang `/submit`, không phải tab đề tự chọn, nên không đo đúng). Đã ghi `draftAfterBack` như thông tin tham khảo.
5. **Sửa harness (không đổi tiêu chí)** — form Task 2 có id `introduction`, `body1`, `body2`, `conclusion` (không có `#overview`). Các bước retry Task 2 (B2c, B4, B7c) điền 4 textarea theo vị trí. Không ảnh hưởng đến PASS/FAIL của sản phẩm.

## 5. Môi trường và các điều không chắc

- **Giới hạn đăng ký 60 lần/giờ/IP** (`create-auth.ts`, `/sign-up/email`, lưu trong D1 local). Các lần chạy liên tiếp làm kịch bản D nhận 429 và ERROR ở bước đăng ký. Đã xóa các hàng trong `auth_rate_limits` của **D1 local** của checkout 7fb (3 hàng, `--local`, không chạm remote). Không đụng Staging hay production.
- Lượt B7c đầu tiên và B4 từng báo "không thấy form essay" trong một số lần chạy. Nguyên nhân là selector Task 2 (mục 4.5). Chưa rõ vì sao có lần B4 tìm thấy `#overview` trên trang retry; lần chạy sau đều dùng cách điền theo vị trí và PASS. Chưa điều tra thêm.
- B6 của đối chứng và B3 của đối chứng không chạy (không có trong yêu cầu).

## 6. Phần mô phỏng và phần chưa chạy

**Mô phỏng:**
- Grading: mock `/grading`, `/grading/full-test`, `/grading/jobs/*`, `/writing-questions` (không có AI chấm thật).
- Mã chia sẻ là chuỗi ngẫu nhiên không khớp, nên trang chia sẻ hiển thị not-found (đúng cho bài kiểm này).
- Analytics: các request tới analytics/Sentry/Facebook được chặn và ghi lại; không xác minh gtag.js thật có tải được từ mạng hay không.

**Chưa chạy / ngoài phạm vi:**
- Google, email thật, Turnstile, Discord thật (không có).
- Safari (chỉ Chromium).
- Staging, production, Cloudflare: không đụng tới.
- Đối chứng 4fc3dc0 cho B3 và B6 (không yêu cầu).
- Không có lần chạy "một lượt" gộp toàn bộ; kết quả được gom từ nhiều lần chạy (liệt kê trong mục 3).

## 7. Dọn dẹp

- Đã dừng server 7fb và 4fc3dc0.
- Đã xóa `/data/projects/qa-4fc3dc0` (thư mục do QA tạo, không phải worktree).
- Đã gỡ `/data/projects/qa-7fb9004` bằng `git worktree remove --force` và `prune`.
- Thư mục bằng chứng `/data/projects/qa-evidence/better-auth-7fb9004/` được giữ lại. Không có mật khẩu hay token trong file.
