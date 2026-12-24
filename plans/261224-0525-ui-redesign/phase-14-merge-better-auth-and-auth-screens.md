---
phase: 14
title: "Ghép Better Auth và làm màn xác thực"
status: pending
depends_on: [12]
external_depends_on: "feat/better-auth pha 5"
---

# Pha 14 — Ghép Better Auth và màn xác thực

## Mục tiêu

Một nhánh chứa cả hai việc, rồi áp giao diện mới lên các màn auth sở hữu.

Đặc tả: [mục 4](design-spec.md#4-các-màn-prototype-không-có) dòng "Đăng nhập", "Đăng ký", "SSO callback", "Hồ sơ", "Chia sẻ công khai", "Riêng tư".

## Điều kiện vào

- Auth pha 1–5 đã commit, test xanh, đã review. **Không bắt đầu khi auth pha 4 còn đang sửa**, vì phải làm lại.
- Nhánh auth ngừng sửa web; lỗi web tìm thấy sau đó sửa ở nhánh auth rồi merge lại.

## File Ownership

**Gỡ xung đột:** `src/routes/{_app,_fullscreen}.tsx`, `src/app/components/account-menu.tsx`. `routeTree.gen.ts` sinh lại, không sửa tay.

**Sửa phần trình bày**
- `src/routes/{_auth,privacy,onboarding,shared.$shareToken}.tsx`, `src/routes/_auth/{sign-in,sign-up,sso-callback,forgot-password,reset-password}.tsx`
- `src/app/components/auth/{custom-sign-in-form,custom-sign-up-form,password-strength-indicator,forgot-password-form,reset-password-form,turnstile-widget}.tsx`
- `src/app/components/{custom-profile-form,shared-comments-section,account-menu}.tsx`
- `src/i18n/locales/{vi,en}/auth.json` (thêm khoá, xoá `landing.features.drills`)
- `test/no-hardcoded-palette.test.ts` (gỡ miễn trừ auth), `tests/e2e/ui-redesign-visual.spec.ts` (thêm màn auth)

## Các bước

1. `git merge feat/better-auth` vào `feat/ui-redesign`, là **một commit merge riêng**, chưa đổi giao diện. Gỡ xung đột theo [bảng trong plan.md](plan.md#file-dễ-xung-đột). Nếu có xung đột ngoài ba file dự kiến thì dừng và tìm nguyên nhân: có pha đã sửa ngoài quyền.
2. `pnpm install --frozen-lockfile`, typecheck, test. Xanh rồi mới làm bước 3.
3. Khung xác thực: thẻ 420, nền `--background`, bỏ gradient. Áp cho đăng nhập, đăng ký, quên, đặt lại mật khẩu, đang chuyển từ Google. Một ô "Họ tên", không có bước mã 6 số.
4. Form hồ sơ, menu tài khoản, trang riêng tư (chữ không đổi), layout onboarding.
5. Chia sẻ công khai: header gọn có "Thử WriteBuddy", bình luận 1–2000 ký tự, công tắc ẩn danh, sửa/xoá của mình.
6. Chụp bổ sung các màn trên theo ma trận pha 12.

## Lưu ý từ pha trước

- Trang admin và trang chia sẻ còn chữ tiếng Anh viết cứng trong bản tiếng Việt: "Back to History", "Saved submission" (thấy ở `apps/web/src/app/components/admin-submission-detail-view.tsx`). Rà cả hai trang rồi chuyển sang file dịch.

## Tiêu chí nghiệm thu

- Diff so với `feat/better-auth` ở các file auth chỉ gồm `className`, thứ tự khối, thuộc tính trợ năng và khoá dịch. Không đổi hook, lời gọi hàm, điều kiện, chuyển trang. Code Reviewer xác nhận riêng mục này.
- Không còn `@clerk` trong `apps/web/src`.
- `_app.tsx` không có guard; bảng chặn thiết bị ở pha 03 vẫn đúng.
- Lỗi đăng nhập sai, email đã dùng, link đặt lại hết hạn, quá nhiều lần thử đều hiện rõ với `role="alert"`.
- Người chưa đăng nhập xem được trang chia sẻ trên 390px.
- `pnpm test:ci`, hai bộ e2e, build đều xanh.

## Lệnh kiểm tra

```bash
grep -rn "@clerk" apps/web/src && echo "CÒN CLERK"
git diff feat/better-auth -- apps/web/src/app/components/auth apps/web/src/routes/_auth apps/web/src/routes/_auth.tsx
L="flock -w 1800 /data/projects/.writebuddy-heavy.lock"
$L pnpm test:ci
PLAYWRIGHT_AUTH_STATE=none $L pnpm exec playwright test --workers=1
```

Script `build` sau khi có auth pha 5 sẽ tự gọi API để kiểm loại auth. Build cục bộ cần API phù hợp hoặc cách bỏ qua mà kế hoạch auth quy định.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Gỡ xung đột làm mất phần dọn token khi đăng xuất hoặc chặn route | Test auth của họ, đọc diff | Lấy bản auth rồi áp lại phần của redesign |
| Chuỗi Google/Turnstile bị che trên 390px | Ảnh | Không đổi kích thước khung Turnstile |
| `ProductDeviceGuard` quay lại `_app` sau merge | Test guard | Xoá lại |
| Nhánh auth thay đổi sau khi merge | So mã commit | Merge lại, chạy lại kiểm tra |

## Rollback

Trước khi đẩy: bỏ commit merge và làm lại. Sau khi đẩy: revert các commit giao diện; commit merge giữ nguyên vì auth cần nó.
