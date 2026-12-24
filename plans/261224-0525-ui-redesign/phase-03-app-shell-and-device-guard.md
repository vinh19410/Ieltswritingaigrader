---
phase: 3
title: "Khung app, Mèo Cam, trạng thái chung, chặn thiết bị"
status: pending
depends_on: [2]
---

# Pha 03 — Khung app và chặn thiết bị

## Mục tiêu

Khung mới cho mọi trang trong app. Điện thoại và iPad dọc vào được mọi màn trừ phòng viết và Full Test.

Đặc tả: [mục 2.4–2.7](design-spec.md#24-khung-app-appapp-shelltsx-app-sidebar-menutsx-uisidebartsx), đầu [mục 3](design-spec.md#3-sáu-màn-trong-prototype), [mục 5](design-spec.md#5-tiếp-cận).

## File Ownership

**Tạo** (trong `src/app/components/`): `page-header.tsx`, `empty-state.tsx`, `error-state.tsx`, `meo-cam.tsx`, `theme-toggle.tsx`; `test/shared-states.test.tsx`

**Sửa**
- `src/app/{app-shell.tsx,app-section-routes.ts,not-found-section.tsx}`
- `src/app/components/{app-sidebar-menu,product-device-guard,renewal-reminder-banner,global-feedback-fab,version-badge,writebuddy-logo,error-boundary-fallback}.tsx`
- `src/routes/_app.tsx`, `src/routes/_fullscreen.tsx` (**file auth cũng sửa: chỉ các dòng nêu dưới**)
- `src/i18n/locales/{vi,en}/{nav,shell}.json`
- `test/product-device-guard.test.ts`

## Các bước

1. **Component chung:** `PageHeader` (một `h1`, mô tả, hành động), `EmptyState`, `ErrorState`, `MeoCam` (chép SVG từ `prototype/index.html:1986`, bỏ mọi phần phụ thuộc JS của prototype).
2. **`theme-toggle.tsx`:** xuất `ThemeMenuItems` (nhóm radio trong menu) và `ThemeToggleButton` (nút icon). Cả hai trả về `null` khi `THEME_TOGGLE_ENABLED` là `false`. Pha này **chưa gắn vào đâu**.
3. **Khung app:** thanh bên theo thứ tự Kho đề, Full Test, Tiến bộ, Lịch sử, Bảng xếp hạng; `aria-current="page"`; thanh trên 56px ở điện thoại có lượt chấm còn lại; liên kết "Bỏ qua tới nội dung". Bỏ tiêu đề chung tiếng Anh. Trong lúc các trang chưa có `PageHeader` (pha 04–11), khung hiện tiêu đề tạm theo mục đang mở bằng chuỗi `nav`; pha 12 kiểm mỗi trang chỉ có một `h1`.
4. **Chặn thiết bị:**
   - Thêm hàm thuần `requiresWritingDevice(pathname)`: đúng với `/submit/*` và đúng `/full-test` (bỏ dấu `/` cuối), sai với `/full-test/results`, `/plans`, `/checkout`.
   - `ProductDeviceGuard` nhận `enabled`. Giữ nguyên các mốc bề rộng.
   - Xuất hook `useProductDeviceState()` cho pha 04.
   - Màn chặn thêm nút "Về kho đề" trỏ tới `/questions`.
   - `_app.tsx`: chỉ bỏ guard và import. `_fullscreen.tsx`: `<ProductDeviceGuard enabled={requiresWritingDevice(pathname)}>`, chữ "Back" sang i18n, liên kết bỏ qua. Giữ `hideBack`, nhánh quay lại của `/submit/custom` và điều kiện FAB.
5. **Test guard:** cập nhật có chủ ý. `_app.tsx` **không** còn guard; `_fullscreen.tsx` có guard với `enabled`; danh sách trang công khai giữ nguyên; thêm ca cho `requiresWritingDevice`.

## Tiêu chí nghiệm thu

| Đường dẫn, màn cảm ứng | 390 dọc | 820 dọc | 1180 ngang |
| --- | --- | --- | --- |
| `/questions`, `/results`, `/tracking`, `/submissions`, `/leaderboard`, `/profile`, `/plans`, `/checkout`, `/full-test/results` | Mở được | Mở được | Mở được |
| `/submit/<id>`, `/full-test` | Chặn, có "Về kho đề" | Nhắc xoay ngang | Mở được |

- Bảng xếp hạng vào được từ thanh bên. Đang ở kết quả thì Kho đề vẫn sáng như cũ.
- Phiên Full Test đang chạy vẫn không có nút Quay lại và FAB.
- Diff của `_app.tsx` và `_fullscreen.tsx` không chạm dòng nào về Clerk hay token.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/product-device-guard.test.ts test/shared-states.test.tsx \
  test/feedback-visibility.test.ts test/web-toaster-feedback.test.tsx test/i18n-locale-parity.test.ts
git diff --stat -- src/routes
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Đổi cấu trúc cây làm trang bị gỡ rồi dựng lại khi đổi route | Chuyển Full Test sang kết quả, bài và kết quả còn nguyên | Luôn giữ một `ProductDeviceGuard`, chỉ đổi `enabled` |
| Điện thoại giờ gọi API ở các trang trước đây bị chặn | Tab Network | Đúng chủ ý; không có lời gọi mới so với máy tính |
| Hai `h1` trên một trang khi pha sau thêm `PageHeader` | Kiểm ở pha 12 | Khung bỏ tiêu đề tạm cho route đã có `PageHeader` |
| Xoay dọc iPad khi đang viết làm mất bài | Có sẵn, xem [plan.md](plan.md#rủi-ro-chính) | Không mở rộng phạm vi; báo Chief |

## Rollback

Revert commit. Chặn thiết bị trở lại như cũ cho mọi trang.
