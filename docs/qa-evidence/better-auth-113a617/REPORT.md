# QA báo cáo — PR #318 (fix/auth-return-and-late-results) @ 113a617

- SHA kiểm thử: `113a6174b11fd0aaef453279b8bed73b8f49e2a5` (checkout riêng, tạo bằng `git archive`; không sửa worktree gốc).
- Control: `7fb9004` (checkout riêng, đã xóa sau khi chạy).
- Môi trường: Chromium (Playwright) trên build thật; web `vite preview` :9000, API `wrangler dev --local` :9001, D1 local.
- Mô phỏng: phản hồi chấm điểm (`/grading`, `/grading/full-test`, `/grading/jobs/*`, `/writing-questions`); analytics trả 204; mã chia sẻ là mã ngẫu nhiên không khớp hàng nào.
- Không kiểm thử: Google, email, Turnstile, Discord thật; Safari; Staging; production; Cloudflare.
- Lệnh nặng chạy qua `flock -w 1800 /data/projects/.writebuddy-heavy.lock`.

## Kết quả

| Mục | Kết quả | Chi tiết |
|---|---|---|
| A | PASS | test 531/531 (124 suite, 0 fail); typecheck exit 0; build exit 0 (`A-exit-codes.txt`) |
| B1 tab đóng băng, `/full-test` (cùng và khác tài khoản) | PASS (2/2) | trước khi đóng băng: tab A ở đúng `/full-test`, có nội dung; đóng băng 12 s; tab B đăng xuất + đăng nhập trong khoảng 3.8 s–6.4 s; tab A mở lại lúc 12.0 s; kết thúc ở `/questions`, không lộ tên tài khoản cũ |
| B1 tab đóng băng, `/full-test/results` (cùng và khác tài khoản) | PASS (2/2) | tương tự; kết thúc ở `/questions` |
| B1 tab đóng băng, `/submit/custom` | KHÔNG ÁP DỤNG | không vào được bằng giao diện, chỉ có unit test. Không tính PASS và không chặn merge |
| B1 control @ 7fb9004, `/full-test` và `/full-test/results` (cùng và khác tài khoản) | ĐÚNG KỲ VỌNG (4/4 FAIL) | tab A kết thúc ở chính route đó, body 21 ký tự (trang trắng), không về `/questions` |
| B2 chỉ đăng xuất ở tab B, `/full-test` | PASS | tab A → `/sign-in`, không có `returnUrl` |
| B2 chỉ đăng xuất ở tab B, `/full-test/results` | PASS | tab A → `/sign-in`, không có `returnUrl` |
| B2 chỉ đăng xuất ở tab B, `/submit/custom` | KHÔNG ÁP DỤNG | như B1. Không tính PASS và không chặn merge |
| B2 control: phiên bị thu hồi (không đăng xuất), `/full-test` | PASS (control) | tab A → `/sign-in?returnUrl=%2Ffull-test` (giữ `returnUrl`) |
| B3 mã chia sẻ viết hoa/thường | PASS | 4 đường dẫn; 8 request tới GTM/GA, 0 request chứa mã (url/body/referer, không phân biệt hoa thường, có mã hóa). Cả 4 lần đều chuyển tới `/sign-in`, nên trang chia sẻ chưa được kiểm sâu |
| B4 sửa tên hồ sơ rồi mở trang | PASS | đổi tên lưu được; `/full-test` và `/submit/<id>` render; ≤ 40 request `/api/` trong 8 s; 0 pageerror mới |
| C regression | PASS | qa-c 7/7; qa-cd C1–C7 8/8 (gồm C6a, C6b); D PASS; qa-7fb B2a, B4, B5a PASS |

## Kết quả cũ không hợp lệ (đã thay thế)
- B1 cũ (`B1-frozen-*`, 6 ca PASS trên 113a617, 6 ca "PASS" trên 7fb9004): **INVALID**. Tab A không vào được trang cần thử: `goto` khi chưa có bài làm, app chuyển về `/questions?tab=…` ngay (log: `before` = `/questions?tab=full-test` ở mọi ca). Tham số `B1_FREEZE_MS` không được truyền vào trang nên đối chứng 12 s không chặn tab nào. Không dùng kết quả cũ làm bằng chứng.
- B2 cũ (`B6-tabs-signout-returnurl`, 5 route PASS): **INVALID** cho các route `/submit/custom`, `/full-test`, `/full-test/results` vì cùng lý do `goto`. Route `/shared/<mã>` không thuộc phạm vi đã sửa. Kết quả B2 mới thay thế cho cả ba route trên.

## Vì sao `/submit/custom` là KHÔNG ÁP DỤNG
- Ở 113a617 giao diện không còn đường nào dẫn tới `/submit/custom`. Đề tự chọn được chấm ngay trong `/questions` (`apps/web/src/routes/_app/questions.tsx`, `onSubmitCustomEssay={submit}`), rồi sang `/results`.
- Sửa lại bài tự chọn đi tới `/questions?tab=custom&revise=true` (`apps/web/src/app/revision-flow.ts:70`).
- Route vẫn còn trong code: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:56` rẽ sang `CustomSubmitView`, lấy đề từ `selectedQuestion` trong store. Mở thẳng khi chưa có đề trong bộ nhớ thì chuyển về `/questions?tab=custom`.
- Không chạy biến thể bằng `goto`, vì brief không cho phép cách đó.

## Tiêu chí và thay đổi (nêu rõ)
1. Bắt buộc tab A vào đúng route và có nội dung trước khi đóng băng; nếu không thì INVALID.
2. Bắt buộc tab A được mở lại sau khi tab B đăng nhập xong; nếu không thì INVALID.
3. Trước đó đã đổi so sánh đường dẫn (bỏ query): `/questions?tab=…` tính là `/questions`. Thay đổi này không ảnh hưởng kết quả B1/B2 mới.
4. Không đổi PASS/FAIL sau khi thấy kết quả. Control đạt đúng kỳ vọng ở lần chạy đầu tiên của bản v2.

## Điều còn lại / cần lưu ý
- Trang 7fb9004 trả về 21 ký tự body; tôi không lưu ảnh chụp để xác nhận nội dung cụ thể.
- Có 4 pageerror `B4R: API error: 404` trong `qa-7fb` B4 (Task 2 retry). Xuất hiện cả ở 7fb9004 nên không phải lỗi mới, nhưng chưa được giải thích.
- Worktree gốc `/data/projects/wt-better-auth` ở `113a617` (nhánh `fix/auth-return-and-late-results`, sạch). Các commit 21d5ddf, b7cb23e, 0238511, 113a617 được tạo lúc 20:34–20:38 UTC bởi người/bot khác, không phải do QA này.
- Sign-up bị giới hạn 60/giờ/IP: đã xóa các dòng `auth_rate_limits` của D1 local trước các đợt chạy (chỉ local).

## Bằng chứng
- `/data/projects/qa-evidence/better-auth-113a617/`: log A, B1v2 (`B1v2-run.log`, `B1v2-custom-run.log`), B2v2 (`B2v2-run.log`), B3/B4/C (`B-new-run.log`, `C-*.log`), `scripts/qa-v2.mjs` (kịch bản v2).
- `/data/projects/qa-evidence/better-auth-7fb9004-control/`: `B1v2-run.log` (đối chứng).
- `/data/projects/qa-evidence/better-auth-113a617/` còn có `B1-run.log`, `B2-run.log` cũ: đã chạy với lỗi nêu trên, không dùng làm kết quả.
