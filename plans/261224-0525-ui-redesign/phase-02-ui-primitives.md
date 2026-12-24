---
phase: 2
title: "Component gốc ui/*"
status: pending
depends_on: [1]
---

# Pha 02 — Component gốc `ui/*`

## Mục tiêu

Nút, ô nhập, thẻ, nhãn, tab, hộp thoại, toast, công tắc đúng đặc tả. Mọi màn, gồm cả admin, tự đổi theo.

Đặc tả: [mục 2.1–2.3](design-spec.md#2-component-dùng-chung).

## File Ownership

**Tạo:** `test/ui-primitives.test.tsx`

**Sửa** (tất cả trong `src/app/components/ui/`): `button`, `input`, `textarea`, `select`, `checkbox`, `radio-group`, `toggle`, `input-otp`, `card`, `badge`, `tabs`, `dialog`, `alert-dialog`, `sheet`, `dropdown-menu`, `popover`, `sonner`, `switch`, `alert`, `progress`, `skeleton`, `sidebar`, `table`. Thêm khoá vào `src/i18n/locales/{vi,en}/shell.json` cho nhãn "Đóng".

Pha 03 nhận bàn giao `shell.json`.

## Các bước

1. **Nút:** cỡ và biến thể theo mục 2.1, thêm `soft`, `destructive-soft`. Giữ mọi biến thể và cỡ đang có vì admin còn dùng. Vùng chạm 44px qua `pointer-coarse:` bằng lớp giả, không làm nút to ra trên máy tính.
2. **Ô nhập:** cao 40, chữ 16px trên điện thoại, viền `--input`, lỗi theo `aria-invalid`.
3. **Focus:** thay vòng 3px mờ bằng viền đặc 2px `--ring`, cách 2px.
4. **Nhãn, thông báo:** thêm biến thể mới. `alert` mặc định `role="status"`; chỉ biến thể lỗi dùng `role="alert"`. Trước khi đổi, tìm nơi gọi đang dựa vào `role="alert"`.
5. **Hộp thoại, sheet:** chữ "Close" chuyển sang i18n (`shell:close`). Nội dung dài thì cuộn trong hộp, tối đa 90dvh.
6. **Toast:** giữ `top-center`. **Sidebar:** đổi bề rộng 248px, ngăn kéo 280px; giữ tên cookie và phím tắt.
7. **`ui-primitives.test.tsx`:** dựng HTML tĩnh, kiểm biến thể mới, `role` của `alert`, nhãn đóng theo hai ngôn ngữ.

## Tiêu chí nghiệm thu

- Mọi nơi gọi cũ chạy được mà không phải sửa ngoài thư mục `ui/`.
- Đi bằng phím Tab thấy rõ viền focus trên nút, ô nhập, tab, công tắc, mục menu.
- Hộp thoại dài trên màn 390×700 cuộn được và luôn thấy nút đóng.
- Trang admin: bảng, form và hộp thoại không vỡ (soát ở dev).

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/ui-primitives.test.tsx test/web-toaster-feedback.test.tsx \
  test/essay-editor-submit-lock.test.tsx test/admin-questions-toolbar.test.tsx \
  test/admin-question-learning-surfaces-tabs.test.tsx test/writing-guide-panel-zoom-dialog.test.tsx
```

## Test dễ hỏng

- `web-toaster-feedback`: vị trí toast, thuộc tính `disabled` và `aria-describedby` của nút nộp.
- `admin-*`: so khớp HTML của nút và tab.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Nút cao hơn làm tràn thanh công cụ admin | Soát 3 trang admin | Dùng cỡ `sm` có sẵn; nếu buộc sửa file admin thì ghi lại cho pha 12 |
| `useTranslation` trong `ui/dialog` lỗi khi test không có i18n | Test cũ đỏ | Có chuỗi dự phòng, không ném lỗi |
| Thẻ giảm đệm từ 24 xuống 20 làm lệch bố cục cũ | Soát mắt | Chấp nhận tới khi màn đó được làm lại |

## Rollback

Revert commit. Nếu pha sau đã dùng biến thể mới thì phải revert các pha đó trước.
