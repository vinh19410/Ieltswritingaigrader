---
phase: 11
title: "Trang chủ, điều khoản, onboarding, hồ sơ"
status: pending
depends_on: [3, 10]
---

# Pha 11 — Trang chủ, điều khoản, onboarding, hồ sơ

Đặc tả: [mục 3.1](design-spec.md#31-trang-chủ-routesindextsx-landing-pagetsx), [mục 4](design-spec.md#4-các-màn-prototype-không-có) dòng "Onboarding", "Hồ sơ", "Điều khoản".

## File Ownership

**Tạo** (trong `src/app/components/`): `public-page-header.tsx`, `landing-sample-result.tsx`; `test/landing-page.test.tsx`

**Sửa**
- `src/routes/{terms.tsx,onboarding/index.tsx,_app/profile.tsx}`
- `src/app/components/{landing-page,email-capture-inline,user-settings-form}.tsx`
- `src/app/components/onboarding/{onboarding-wizard,step-choose-path,step-completion,step-current-band,step-entry-test,step-target-band}.tsx`
- `src/i18n/locales/{vi,en}/{landing,account,onboarding}.json`

**Không sửa** (auth sở hữu, để pha 14): `routes/index.tsx`, `routes/privacy.tsx`, `routes/onboarding.tsx`, `custom-profile-form.tsx`, `use-email-capture.ts`, `auth.json`.

## Các bước

1. Header công khai dùng chung: logo, Tính năng, Bài chấm mẫu, Bảng giá, Blog, `ThemeToggleButton` (còn ẩn), Đăng nhập, Đăng ký. Giữ nguyên các liên kết đăng nhập và đăng ký hiện có.
2. Trang chủ: hero và bài mẫu tĩnh có nhãn "Ví dụ minh họa"; 4 tính năng, thay "Luyện tập thích ứng" bằng "Bài viết lại nâng band"; giá từ `PRICING_TIERS`; thu email; footer. Không lời chứng thực, không "60%".
3. Chuỗi tiêu đề cũ vẫn đọc từ `auth:landing.*` vì test đang đọc ở đó. Chuỗi mới vào `landing.json`, không dùng chữ "AI" trong tiêu đề và nút.
4. Điều khoản: chỉ đổi khung và chữ; **nội dung không đổi một ký tự**.
5. Onboarding: "Bước 1/3", thẻ radio cao ≥ 56, Mèo cheer ở bước cuối. Giữ dữ liệu gửi đi.
6. Hồ sơ: đổi thứ tự khối theo đặc tả. Form tên và ảnh để nguyên tới pha 14.

## Tiêu chí nghiệm thu

- Trang chủ không có con số hay tên người không có nguồn.
- Test nội dung điều khoản xanh mà không sửa test.
- Đi hết onboarding bằng bàn phím; mục tiêu lưu đúng.
- 390px: liên kết header vào menu, nút chính rộng hết hàng.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/landing-page.test.tsx test/grading-teacher-framing-copy.test.ts \
  test/grading-advisory-disclaimer.test.ts test/product-device-guard.test.ts test/i18n-locale-parity.test.ts
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Bài mẫu bị hiểu là bài học viên thật | Soát chữ | Nhãn "Ví dụ minh họa" luôn thấy cùng lúc với điểm |
| Thu email không gửi sau khi đổi form | Giả lập gửi thành công, lỗi | Không đổi hook |
| Người đã đăng nhập mở `/` thấy nháy trang chủ | Thử tay | Logic ở `routes/index.tsx`, không đổi |

## Rollback

Revert commit; độc lập, trừ `ThemeToggleButton` ở header trang chủ.
