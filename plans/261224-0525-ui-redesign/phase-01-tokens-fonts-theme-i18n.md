---
phase: 1
title: "Token, font, theme, khung i18n"
status: pending
depends_on: []
---

# Pha 01 — Token, font, theme, khung i18n

## Mục tiêu

Đổi nền màu, chữ, bo góc của cả app bằng biến, chưa đổi bố cục màn nào. Tạo sẵn chỗ cho chuỗi mới để các pha sau không phải sửa file chung.

Đặc tả: [mục 1](design-spec.md#1-token), [mục 2.7](design-spec.md#27-nút-sángtối-việc-mới).

## Chuẩn bị (một lần cho cả worktree)

Worktree chưa có `node_modules`.

```bash
cd /data/projects/wt-ui-redesign
flock -w 1800 /data/projects/.writebuddy-heavy.lock pnpm install --frozen-lockfile
pnpm --filter @writebuddy/contracts build
```

Chạy test và typecheck của web **trước khi sửa** để có mốc; ghi lại test nào đỏ sẵn.

## File Ownership

**Tạo**
- `apps/web/public/fonts/{Inter-latin.woff2,Inter-vietnamese.woff2,Inter-LICENSE.txt}`
- `src/app/theme-config.ts`
- `src/i18n/locales/{vi,en}/{shell,questions,studio,results,exam,progress,billing,landing,account}.json`
- `test/theme-tokens.test.ts`, `test/i18n-locale-parity.test.ts`

**Sửa**
- `src/styles/{theme.css,fonts.css}`
- `src/routes/__root.tsx`, `src/i18n/index.ts`
- `src/app/components/grading-inline-error-criterion-styles.ts`, `src/app/components/grading-error-severity.ts`
- `test/render-under-root.tsx`, `test/grading-results-criterion-tab-navigation.test.ts`, `src/app/components/grading-error-severity.test.ts`

## Các bước

1. **`theme.css`:** áp bảng 1.2 và 1.3–1.5. Biến mới khai báo ở `:root`, `.dark` **và** `@theme inline`. Bóng khai báo biến gốc theo chế độ rồi trỏ từ `@theme inline`. Thêm khối `prefers-reduced-motion` toàn cục.
2. **Font:** lấy hai file woff2 variable và giấy phép từ gói `@fontsource-variable/inter` bằng `npm pack` trong **thư mục tạm riêng**, chép vào `public/fonts/`. Không thêm dependency. Chép `unicode-range` của từng bộ từ CSS trong gói; `font-display: swap`.
3. **Theme:** `theme-config.ts` xuất `THEME_TOGGLE_ENABLED = false` và khoá lưu. `__root.tsx` bọc `ThemeProvider` (`attribute="class"`, `defaultTheme="light"`, `enableSystem`) và đặt `forcedTheme="light"` khi cờ tắt. Vẫn chỉ có một `<Toaster />`.
4. **Màu tiêu chí và mức lỗi:** áp bảng khoá ở mục 1.4 bằng lớp token (`bg-criterion-tr-soft`…). Viết đủ tên lớp dạng chuỗi tĩnh; không ghép chuỗi, vì Tailwind không thấy được lớp ghép.
5. **i18n:** đăng ký 9 namespace mới (file `{}`), cả trong `render-under-root.tsx`. Khi đổi ngôn ngữ, cập nhật `document.documentElement.lang`; bỏ qua khi không có `document`.
6. **Test mới:** `theme-tokens` kiểm mọi biến có ở cả hai chế độ và tính tương phản các cặp ở mục 1.6 (gồm trộn màu trong suốt). `i18n-locale-parity` so khoá `vi`/`en` của **mọi** namespace. Nếu namespace cũ đã lệch sẵn thì liệt kê ngoại lệ tường minh, không sửa JSON cũ.

## Tiêu chí nghiệm thu

- Test tương phản đạt: chữ ≥ 4.5, viền ô nhập và đồ họa ≥ 3.0, ở cả hai chế độ.
- App vẫn luôn Sáng, kể cả khi máy đặt chế độ tối hoặc `localStorage` có `theme=dark`.
- Không có yêu cầu mạng nào tới Google Fonts. "ế", "ữ", "₫" hiện đúng bằng Inter.
- `<html lang>` đổi khi đổi ngôn ngữ.
- Hai test cũ về màu được sửa **đúng tên lớp**, không nới điều kiện.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/theme-tokens.test.ts test/i18n-locale-parity.test.ts \
  test/grading-results-criterion-tab-navigation.test.ts src/app/components/grading-error-severity.test.ts \
  test/web-toaster-feedback.test.tsx test/maintenance-ui.test.tsx
```

Rồi chạy lệnh chung cuối pha trong [plan.md](plan.md#ma-trận-test).

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Lớp token mới không sinh CSS | Tìm tên lớp trong CSS sau build ở pha 12; nhìn tab tiêu chí khi chạy dev | Kiểm khai báo trong `@theme inline` |
| `--input` hết trong suốt làm lộ viền kép ở trang admin | Soát form admin | Bỏ viền thừa ở pha 02 (component gốc), không sửa từng trang |
| Script của `ThemeProvider` lọt vào HTML test làm hỏng so khớp | `web-toaster-feedback` đỏ | Sửa cách test tìm phần tử, không bỏ kiểm "một Toaster" |
| Chữ sáng trên nền sáng do biến cũ còn lại | Test mọi biến | Bổ sung biến thiếu |

## Rollback

Revert commit của pha. Không có dữ liệu hay cấu hình nào thay đổi.
