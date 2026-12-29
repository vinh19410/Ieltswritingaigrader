# QA report — `fix/auth-sign-out-leftovers` @ e2042e2 (cập nhật lần 2)

Lần 2 chạy trên checkout riêng detached `e2042e2842d431adbf945366ba71dd8cea119613` (`/data/projects/qa-e2042e2`, đã xoá sau khi chạy). Worktree `/data/projects/wt-better-auth` không bị động tới trong lần này. Lúc kết thúc, worktree đang ở `8ab5c0a` (commit mới của Fullstack Dev trên cùng nhánh), `git status` trống. Kết quả trong báo cáo này **chỉ** áp dụng cho `e2042e2`, không áp dụng cho `8ab5c0a`. Lần 1 được giữ nguyên ở cuối báo cáo.

## Điều kiện chạy lần 2

- Local: web :9000 (vite) và API :9001 (wrangler dev --local) đều chạy từ checkout e2042e2. D1 local mới: chỉ áp `0000_init.sql` và `0001_better_auth.sql`, không seed. Các gói workspace được build (`contracts`, `domain`, `db-d1`).
- **Giả lập (mock, Playwright route):** chỉ các API chấm bài: `POST /grading`, `POST /grading/full-test` (trả 202 kèm jobId), `GET /grading/jobs/:id` (trả `completed` với kết quả đúng contract), và `GET /writing-questions` (2 câu hỏi như helper e2e). Mock tạo kết quả từ chính payload gửi lên.
- **Không giả lập:** đăng ký, đăng nhập, sign-out, onboarding, profile, quota, subscription và lưu trữ đều đi qua API local thật. Việc giữ rồi trả phản hồi chấm bài (late answer) là giả lập bằng route giữ và thả request.
- **Giả lập tab bị đóng băng:** vòng lặp bận 75 s trong tab 2 (không phải đóng băng ở mức hệ điều hành).
- Không có mạng AI: kết quả chấm là mock, không phải kết quả AI thật.

## Kết quả lần 2

| Mục | Kết quả | Số liệu chính |
|---|---|---|
| B1 Full Test, chấm trễ sau sign-out khi tab 1 còn sống | PASS (theo tiêu chí của brief) | heldRequests 1; không ghi storage, không vào kết quả, không có marker trong DOM. Tab 1 đã bị app đưa về /sign-in trước khi thả phản hồi. |
| B1ctl (đối chứng, không sign-out) | PASS | heldRequests 1; poll 1 lần; tới /full-test/results. Chứng minh đường thả phản hồi hoạt động. |
| B2 bài đơn, chấm trễ sau sign-out | PASS | heldRequests 1; không ghi storage/DOM; không vào /results. |
| B2ctl (đối chứng) | PASS | poll 1 lần; tới /results. |
| B2b chấm lại Task 2, sign-out lúc đang chấm, rồi trả kết quả | PASS | heldRequests 1; không có task2Result trong session; không vào /results. |
| B3 tab 2 thức dậy sau khi A sign-out và B bắt đầu Full Test mới | PASS (hậu sự kiện) | xem bảng mẫu bên dưới |
| B8 luồng bình thường | PASS | reload giữ marker (có trong DOM), `wb_full_test_start` không đổi, đồng hồ 59:56 → 59:54 (đếm ngược 2 s khớp 2.5 s chờ); Full Test nộp → /full-test/results hiện band 6.5/7.5; bài đơn → /results hiện band 7. |

**Ghi chú B1/B2/B2b (quan trọng):** sau khi sign-out, app vẫn poll job chấm **đúng 1 lần** (pollsAfterRelease = 1, trong 8 s). Kết quả trễ không được ghi vào storage, không chuyển trang. Tiêu chí của brief (không ghi state, không chuyển trang) đạt. Tiêu chí phụ "không poll sau sign-out" thì không đạt: đây là phát hiện để Chief quyết định (hủy poller khi sign-out, ví dụ qua `signal`, trong `apps/web/src/app/grading-job-poller.ts` và luồng submit). Không phải lỗi ghi dữ liệu.

**Ghi chú B1/B2 về "trang còn sống":** trang không được tải lại; app chuyển sang /sign-in trong SPA trước khi phản hồi trễ tới. Phản hồi tới khi trang đã ở /sign-in, và handler vẫn chạy (có poll), nên đây là trường hợp trang còn sống. Chưa kiểm được trường hợp phản hồi tới khi trang vẫn ở màn hình kết quả mà chưa điều hướng.

## B3 — số liệu lấy mẫu (lần 2)

- Tiêu chí đặt trước khi chạy (có trong `qa-c.mjs`): PASS khi sự kiện `wb_full_test_discard` được xử lý trong tab 2, không có mẫu nào từ thời điểm đó trở đi thấy marker A trong DOM hoặc storage, và marker B còn trong storage ở cuối. Mẫu trước sự kiện được báo riêng và không quyết định kết quả.
- Lấy mẫu: trong trang, mỗi 100 ms, 51 mẫu (5 s), bắt đầu sau khi tab 2 chạy lại.
- Sự kiện `wb_full_test_discard` được xử lý lúc 77 824 ms (đồng hồ performance của trang). Mẫu đầu tiên lúc 77 892 ms.
- Tổng mẫu 51; mẫu trước sự kiện 0; mẫu sau sự kiện 51.
- Mẫu sau sự kiện có marker A trong DOM: 0. Có marker A trong storage: 0.
- URL trong các mẫu: /questions?tab=full-test (không đổi).
- Cuối: storage không có A, có B. Sau khi reload tab 2: không có A trong DOM và storage, B còn trong storage.
- Không chụp được trạng thái **trước** khi sự kiện được xử lý: lúc tab bị đóng băng, trang không chạy mã đo. Số liệu cho cửa sổ đó không có.
- Quan sát của lần 1 (~3 s sau khi thức, chữ A còn trong DOM): **không tái hiện** trong lần 2. Lần 2 đo từ đúng lúc thức dậy, nên quan sát lần 1 vẫn chưa được giải thích. Đây là một nhận định, không phải lỗi đã xác nhận.
- Tab 2 ở /questions?tab=full-test; localStorage chứa dấu của phiên B và không có dấu của A. Không ghi giá trị token.

## Bằng chứng

- `C-results-e2042e2.json` (kết quả đầy đủ và pageErrors), `C-run-full.log`, `C-run-smoke*.log`, `C-run-part2.log`, `C-run-part3.log`.
- Ảnh: `C-B1CTL-tab1.png`, `C-B8-fulltest-results.png`, `C-B8-single-results.png`, `C-B3-tab2-after-wake.png`.
- Cài đặt và migrate: `C-install.log`, `C-db-migrate.log`, `C-packages-build.log`, `C-api-9001.log`, `C-web-9000.log`.

## Chạy lại trên SHA khác

```bash
# 1. checkout riêng (không dùng worktree đang sửa code)
git -C /data/projects/wt-better-auth worktree add --detach /data/projects/qa-<sha7> <sha>
cd /data/projects/qa-<sha7>
ln -s /data/projects/wt-better-auth/apps/api-worker/.dev.vars apps/api-worker/.dev.vars   # chỉ khi cần .dev.vars của worktree gốc
flock -w 1800 /data/projects/.writebuddy-heavy.lock pnpm install --frozen-lockfile
flock -w 1800 /data/projects/.writebuddy-heavy.lock sh -c 'pnpm --filter @writebuddy/contracts --filter @writebuddy/domain --filter @writebuddy/db-d1 run build'
(cd apps/api-worker && flock -w 1800 /data/projects/.writebuddy-heavy.lock npx wrangler d1 migrations apply DB --local -y)
# 2. khởi động (nền): API :9001 (apps/api-worker: pnpm run dev), web :9000 (apps/web: npx vite --port 9000 --strictPort)
# 3. chạy script, có flock và timeout dài
node /data/projects/qa-evidence/better-auth-e2042e2/scripts/qa-c.mjs --sha=<sha> --repo=/data/projects/qa-<sha7> --out=/data/projects/qa-evidence/better-auth-<sha7>
# 4. dọn dẹp: dừng API/web, xoá symlink .dev.vars trước rồi xoá worktree
rm /data/projects/qa-<sha7>/apps/api-worker/.dev.vars
git -C /data/projects/wt-better-auth worktree remove --force /data/projects/qa-<sha7> && git -C /data/projects/wt-better-auth worktree prune
```

Script kiểm tra HEAD của checkout khớp `--sha` và từ chối chạy nếu không khớp.

## Việc còn lại / chưa xác minh (lần 2)

- Phản hồi trễ khi trang đang ở màn hình kết quả, chưa điều hướng: chưa kiểm.
- Cửa sổ trước khi sự kiện storage được xử lý trong tab đóng băng: không đo được.
- Đóng băng bằng vòng lặp bận, không phải đóng băng ở mức hệ điều hành hay bfcache.
- Kết quả chấm là mock. Chưa có kết quả AI thật.
- Google/email/Turnstile/Discord thật, Safari: ngoài phạm vi.

---

# Lần 1 (giữ nguyên)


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
