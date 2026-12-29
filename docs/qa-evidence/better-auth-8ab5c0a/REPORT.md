# QA report — PR #316 @ 8ab5c0a33b8b42c7421b9551c5c4e258f2ea3422

Branch `fix/auth-sign-out-leftovers`, commit `fix(web): keep a Full Test saved without its start time`.
Checkout riêng `/data/projects/qa-8ab5c0a` (detached, đã xóa sau khi chạy). `/data/projects/wt-better-auth` không bị sửa file; `git status` trống.
Không sửa code, không commit, không push, không deploy, không đụng Staging/production/Cloudflare.

## Môi trường
- Web: `vite preview` từ bản build của chính SHA này, :9000. API: `wrangler dev --local`, :9001, D1 local mới (0000_init + 0001_better_auth, không seed).
- Packages `contracts`, `domain`, `db-d1` được build trước khi test.
- Chromium headless (Playwright). Lệnh nặng chạy qua `flock -w 1800 /data/projects/.writebuddy-heavy.lock`.
- Server được tắt sau khi chạy xong.

## Kết quả

| Mục | Kết quả | Số liệu / bằng chứng |
|---|---|---|
| A test web | PASS | 439/439 pass, 0 fail, 114 suites, exit 0 (`A-test.log`). Lần chạy đầu lỗi do thiếu `dist` của package chưa build (môi trường, không phải code), log giữ tại `A-test-attempt1-unbuilt-packages.log`. |
| A typecheck | PASS | `tsc --noEmit` exit 0 (`A-typecheck.log`) |
| A build web | PASS | exit 0, built in 15.36 s, chỉ có cảnh báo chunk size (`A-build.log`) |
| B1 Full Test chấm trễ sau sign-out | PASS | heldRequests 1; không ghi storage, không vào kết quả, không có marker trong DOM. Chú ý: app vẫn poll job 1 lần sau sign-out (đã biết). |
| B1ctl đối chứng | PASS | tới /full-test/results |
| B2 bài đơn chấm trễ sau sign-out | PASS | không ghi storage/DOM, không vào /results. Cũng poll 1 lần (đã biết). |
| B2ctl đối chứng | PASS | tới /results |
| B2b retry Task 2, sign-out khi đang chấm | PASS | không có task2Result trong session, không vào /results |
| B3 tab 2 thức sau khi A sign-out và B làm Full Test | PASS | 51 mẫu sau sự kiện `wb_full_test_discard`, 0 mẫu có marker A trong DOM hoặc storage; B còn trong storage; sau reload tab 2 không có A. Chưa lấy mẫu trong cửa sổ trước sự kiện (0 mẫu), nên không khẳng định gì về khoảng đó. |
| B8 luồng bình thường | PASS | reload giữ text và marker; `wb_full_test_start` không đổi; đồng hồ 59:56 → 59:54; Full Test nộp → /full-test/results; bài đơn → /results |
| C1 returnUrl=/submissions, đăng nhập mật khẩu | PASS | /sign-in?returnUrl=%2Fsubmissions → /submissions; không ghé /questions |
| C2 như C1, JS của trang đích bị giữ 2 s | PASS | 41 chunk bị giữ; /sign-in → /submissions; không ghé /questions |
| C2 đối chứng trên e2042e2 | **FAIL (đúng như dự kiến)** | 49 chunk bị giữ; /sign-in → **/questions**, dừng ở /questions. Vậy C2 phân biệt được bản sửa. |
| C3 link chia sẻ | PASS (dữ liệu giả) | Chưa đăng nhập vào /shared/QA-NO-SUCH-TOKEN → /sign-in?returnUrl=%2Fshared%2F…; sau đăng nhập về đúng /shared/QA-NO-SUCH-TOKEN. **Không tạo được bài chia sẻ thật**: bài nộp chỉ được tạo qua luồng chấm AI (`grading-submit.ts`), mà sandbox không có mạng AI và script đã mock `/grading`. |
| C4 đăng ký mới với returnUrl | **FAIL** | /sign-in?returnUrl=%2Fsubmissions → /sign-up → **/questions** → /onboarding → (bỏ qua) → /questions. returnUrl bị mất ở trang đăng ký: `routes/_auth/sign-up.tsx` không nhận returnUrl, và `custom-sign-up-form.tsx` chuyển sang /sign-in không kèm returnUrl. Đây là khoảng trống thiết kế, không phải lỗi của PR này, nhưng luồng vẫn ghé /questions. |
| C5 không có returnUrl | PASS | → /questions |
| C6a returnUrl=//example.com | PASS | → /questions; 0 request tới example.com; origin không đổi |
| C6b returnUrl=https://example.com | PASS | → /questions; 0 request tới example.com; origin không đổi |
| C7 đã đăng nhập, mở /sign-in?returnUrl=/submissions | PASS | → /submissions trong 0.2 s; trang có chữ sau 5 s; không ghé /questions sau khi mở |
| D tín hiệu đăng xuất cũ | PASS | Tab 2 xóa `wb_auth_token`, `wb_full_test_start`, `wb_full_test_session` rồi ghi `"1"` vào `wb_full_test_discard`. Tab 1 (A) sạch DOM và storage sau 500 ms, và đến cuối (10 s). B đăng nhập tab 1 → /questions, không có A; B làm Full Test → /full-test, không có A. |

Số liệu sạch: 0 lỗi JS (`pageerror`). 155 request bị hủy trong B đều là `ERR_ABORTED`, phù hợp với đăng xuất và điều hướng.

## Giả lập và giới hạn
- **Giả lập (chỉ ở B):** `/grading`, `/grading/full-test`, `/grading/jobs/*` và `/writing-questions` được mock bằng route Playwright. Kết quả chấm không phải của AI thật. Các API auth, đăng nhập, đăng xuất, onboarding, profile và lưu trữ đều là API local thật.
- **Không giả lập:** C1–C7 và D. Không có mock nào trong `qa-cd.mjs`.
- **Giả lập trong B3:** đóng băng tab 2 bằng vòng lặp bận 75 s, không phải đóng băng mức hệ điều hành.
- **Chưa chạy / chưa xác minh:**
  - Google, email thật, Turnstile, Discord thật.
  - Safari/WebKit (không chạy trên máy này).
  - Kết quả chấm AI thật.
  - C3 với bài chia sẻ thật (không tạo được dữ liệu).
  - B3 trong cửa sổ trước khi sự kiện storage được xử lý (không lấy mẫu được).
  - Phản hồi trễ khi trang đang ở màn hình kết quả, chưa điều hướng.

## Sự cố trong quá trình chạy (đã xử lý, nêu rõ để minh bạch)
1. Lần chạy `pnpm test` đầu lỗi do package chưa build. Đã build và chạy lại, log lần đầu được giữ.
2. Lần đối chứng C2 đầu tiên **không hợp lệ**: server của 8ab5c0a vẫn chạy sau khi tôi tắt nhầm wrapper, nên kịch bản chạy trên 8ab5c0a chứ không phải e2042e2. Đã diệt đúng tiến trình, xác nhận cổng trống, khởi động lại từ e2042e2 và kiểm tra cwd của từng tiến trình. Kết quả hợp lệ là lần thứ hai. Log lần đầu giữ tại `CTRL-C2-run-INVALID-hit-8ab5c0a-server.log`.
3. Hai lỗi trong harness C6 (regex khớp cả query của trang đăng nhập; lần chạy chỉ C6 không tạo tài khoản) đã được sửa trước lần chạy cuối. Đây không phải kết quả của app.
4. Ảnh `CD-C2-final.png` bị đè bởi lần đối chứng; đã chạy lại C2 trên 8ab5c0a để có ảnh đúng. Ảnh của e2042e2 đổi tên thành `CTRL-C2-final-e2042e2-FAIL.png`.

## Bằng chứng (thư mục này)
- A: `A-test.log`, `A-typecheck.log`, `A-build.log`, `A-test-attempt1-unbuilt-packages.log`, `C-packages-build.log`, `C-install.log`, `C-db-migrate.log`
- B: `C-results-8ab5c0a.json` (B1–B8 và pageErrors), `C-run-B.log`, ảnh `C-B1CTL-tab1.png`, `C-B3-tab2-after-wake.png`, `C-B8-*.png`
- C/D: `CD-results-8ab5c0a.json` (C1–C7, D), `CD-run-1.log`, `CD-run-2-C6.log` (lỗi harness, giữ lại), `CD-run-3-C6.log`, `CD-run-4-C2-rerun-for-screenshot.log`, ảnh `CD-*-final.png`, `CD-D-tab1-userB.png`
- Đối chứng e2042e2: `CD-results-e2042e2.json`, `CTRL-C2-run-e2042e2.log`, `CTRL-C2-final-e2042e2-FAIL.png`, `CTRL-install-e2042e2.log`, `CTRL-packages-build-e2042e2.log`, `CTRL-db-migrate-e2042e2.log`, `CTRL-web-build-e2042e2.log`
- Script (ngoài repo): `scripts/qa-cd.mjs` (C1–C7, D, tiêu chí viết trong code trước khi chạy); `scripts/qa-c.mjs` và `scripts/qa-b.mjs` (B, từ lần trước)
- Server logs: `C-api-9001.log`, `C-web-9000.log`, `C-api-9001-rerun.log`, `C-web-9000-rerun.log`

## Việc cần quyết định (không tự sửa)
- **C4 FAIL:** returnUrl bị mất ở trang đăng ký. Cần quyết định có đưa returnUrl qua /sign-up hay chấp nhận hành vi hiện tại.
- **B1/B2:** app vẫn poll job 1 lần sau sign-out (đã biết, không phải lỗi ghi dữ liệu).
