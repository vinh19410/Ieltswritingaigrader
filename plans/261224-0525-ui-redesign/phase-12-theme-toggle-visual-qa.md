---
phase: 12
title: "Mở nút Sáng/Tối và nghiệm thu bằng ảnh"
status: in-progress # chờ UI/UX Designer soát ảnh
depends_on: [4, 5, 6, 7, 8, 9, 10, 11]
---

# Pha 12 — Mở nút Sáng/Tối và nghiệm thu bằng ảnh

## Mục tiêu

Có ảnh của **mọi màn** ở Sáng/Tối và 3 bề rộng, đã được Designer soát, trước khi bất cứ thứ gì lên Staging.

## File Ownership

**Tạo**
- `tests/e2e/ui-redesign-visual.spec.ts`, `tests/e2e/helpers/ui-redesign-mock-routes.ts`
- `apps/web/test/no-hardcoded-palette.test.ts`
- `plans/261224-0525-ui-redesign/reports/qa-visual.md` và ảnh ghép

**Sửa**
- `apps/web/src/app/theme-config.ts` (đổi cờ thành `true`)
- `apps/web/src/app/components/account-menu.tsx` (**file auth**: đúng một import và một dòng `<ThemeMenuItems />` ngay sau mục đổi ngôn ngữ)
- `apps/web/src/app/components/admin-question-learning-surface-shared.tsx` (màu viết cứng)
- `docs/design-guidelines.md` (thay quy định "trung tính", ghi token mới)

Lỗi tìm thấy ở màn khác: sửa **theo danh sách file của pha sở hữu màn đó**, commit riêng, không gộp vào pha này.

## Các bước

1. **Test màu:** quét `src/app` và `src/routes`, đỏ khi còn lớp palette Tailwind hoặc mã hex. Miễn trừ có lý do: `maintenance-*`, `meo-cam`, `writebuddy-logo`, `grading-band-color`, logo Google, `figma/`, ba component không dùng, và `auth/*`, `routes/_auth.tsx` (gỡ miễn trừ hai mục cuối ở pha 14).
2. **Bộ ảnh:** dùng lại cách giả lập phiên và API của `helpers/full-test-mock-routes.ts` nhưng viết trong helper mới, không sửa file cũ (auth pha 5 sở hữu). Helper mới gọi `installFullTestMocks` trước rồi phủ thêm dữ liệu của mình: khi auth thay phần giả lập phiên thì bộ ảnh đi theo.
3. Chạy trên bản build xem trước ở máy, giả lập mọi API; không cần tài khoản thật. Vẫn cần khoá `pk_test_` của Clerk trong môi trường để trang khởi động.
4. **Ma trận:** chế độ {Sáng, Tối} × bề rộng {1440×900, 1024×768 cảm ứng ngang, 390×844 cảm ứng}. Thêm 820×1180 dọc cho 2 màn bị chặn và `/questions`.
5. Ghép ảnh mỗi màn thành một tấm 2×3 để soát nhanh. Ảnh gốc để ở `.playwright/ui-redesign/` (đã gitignore).
6. UI/UX Designer soát theo đặc tả, ghi vào `qa-visual.md`: màn, mức độ, pha sở hữu. Sửa hết lỗi mức cao rồi chụp lại màn đó.
7. Chạy trọn bộ: `pnpm test:ci`, `full-test.spec.ts`, build. **Từng lệnh một.**

## Danh sách màn phải có ảnh

Trang chủ, điều khoản, riêng tư, 404, lỗi toàn trang; onboarding 5 bước; kho đề 4 tab, xem đề, xác nhận Full Test; phòng viết Task 1, Task 2, bài mẫu, hết lượt, đang chấm; kết quả Task 1, Task 2, cuộn tới từng mục; chi tiết bài; phiên Full Test, hộp giám sát, kết quả Full Test; tiến bộ có và không có bài; lịch sử có và trống; bảng xếp hạng; hồ sơ; gói; thanh toán 5 trạng thái; chia sẻ công khai; menu tài khoản mở; admin: câu hỏi, sửa câu hỏi, người dùng, góp ý; đăng nhập và đăng ký (chụp để biết hiện trạng, làm lại ở pha 14).

## Lưu ý từ pha trước

- App dựng hoàn toàn ở trình duyệt nên script chống nháy của `next-themes` có thể không chạy; người chọn Tối có thể thấy nháy nền sáng khi tải trang (suy luận từ code, chưa thử). Kiểm tra trước khi mở nút. Nếu nháy thật, đặt script nhỏ trong `apps/web/index.html` đọc khoá `theme`; file này được phép sửa trong pha 12 cho đúng việc đó.
- Phòng viết: chạy lại kịch bản hết giờ và xoay iPad (ngang sang dọc rồi ngang lại, đang có chữ trong ô soạn) trên giao diện cuối cùng.
- Hộp phóng to ảnh dùng chung giữa phòng viết và admin: mở thử ở trang admin, mới thử ở phòng viết.
- Bản tiếng Anh: câu dự phòng khi không có Collocation hoặc Dàn ý vẫn là tiếng Việt. Ghi lại màn và chữ cụ thể để sửa.
- Trang kết quả: nút nổi "Góp ý" che ô đếm của tab GRA ở 1440 và mép khối Mèo Cam ở 390, thấy rõ trong ảnh. Cần sửa.
- `apps/web/src/app/components/grading-results-inline-errors-section.tsx` không còn nơi dùng. Kiểm tra lại rồi xoá.
- Chuyển từ pha 14 sang đây: ảnh các màn đăng nhập, đăng ký, quên và đặt lại mật khẩu, quay về từ Google, hồ sơ, chia sẻ, riêng tư theo ma trận; `tests/e2e/ui-redesign-visual.spec.ts`; `test/no-hardcoded-palette.test.ts` (không cần miễn trừ cho màn auth); chạy cả hai bộ e2e.
- Mục đổi Sáng/Tối trong menu tài khoản chưa có (`<ThemeMenuItems />`), chèn khi mở nút.
- Bảng giá: danh sách tính năng gói chưa có bản tiếng Anh ("Feedback chi tiết"), và có mục tiếng Anh trong bản tiếng Việt ("Writing guides").
- Điều khoản ghi 10 lượt chấm miễn phí mỗi ngày, bảng giá ghi 3. Chữ điều khoản cần chủ dự án chốt.
- Trang chia sẻ: sản phẩm bắt đăng nhập mới xem được (API, tài liệu và hộp thoại chia sẻ đều ghi vậy), khác tiêu chí pha 14. Đã giữ nguyên, chờ chủ dự án chốt.
- Đăng nhập xong luôn về `/questions`, bỏ qua `returnUrl`: effect trong `apps/web/src/routes/_auth.tsx` chạy lần hai khi địa chỉ đã đổi. Sửa ở nhánh auth rồi merge lại; sau đó thử lại link chia sẻ khi chưa đăng nhập.

## Tiêu chí nghiệm thu

- Đủ ảnh cho mọi màn trên. Màn nào không chụp được thì ghi rõ lý do.
- Không lỗi mức cao. Mỗi trang đúng một `h1`. 390px không trang nào cuộn ngang (kiểm bằng `scrollWidth`).
- Chọn Tối, tải lại, vẫn Tối; "Theo máy" đi theo máy; trang chủ và app dùng chung lựa chọn.
- Chữ Việt đúng font, không rớt dấu. QR trên nền trắng ở bản tối.
- Test màu, `pnpm test:ci`, e2e Full Test xanh.

## Lệnh kiểm tra

```bash
L="flock -w 1800 /data/projects/.writebuddy-heavy.lock"; export NODE_OPTIONS=--max-old-space-size=3072
$L pnpm test:ci
$L pnpm --filter @writebuddy/web build
PLAYWRIGHT_AUTH_STATE=none $L pnpm exec playwright test tests/e2e/full-test.spec.ts --workers=1
PLAYWRIGHT_AUTH_STATE=none $L pnpm exec playwright test tests/e2e/ui-redesign-visual.spec.ts --workers=1
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Hết RAM khi chụp | SIGKILL | Chia theo nhóm màn bằng `--grep`, đóng trình duyệt giữa các nhóm |
| Ảnh khác nhau mỗi lần chụp | Chụp hai lần một màn | Cố định giờ, tắt chuyển động, chờ font tải xong |
| Bản tối còn vùng trắng | Ảnh, test màu | Sửa ở pha sở hữu. Chưa sửa kịp thì đặt cờ về `false` và phát hành bản Sáng |
| Không có khoá `pk_test_` trên máy | Trang trắng khi khởi động | `NEEDS INPUT` gửi Chief; tạm chụp trang không cần đăng nhập |

## Rollback

Đặt `THEME_TOGGLE_ENABLED = false`: nút biến mất và mọi người về Sáng, kể cả ai đã chọn Tối.
