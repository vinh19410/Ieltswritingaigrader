# Đặc tả thiết kế: WriteBuddy UI redesign (Staging)

- **Ngày:** 2026-12-24 · **Nhánh:** `feat/ui-redesign` (tách từ develop `b0d195f`) · **Phạm vi:** chỉ giao diện, không đổi API
- **Nguồn:** `writebuddy-redesign-prototype/prototype/index.html`, `design-proposal.md`, code thật trong `apps/web/src/`
- Mọi đường dẫn không ghi gốc đều tính từ `apps/web/src/`. Tên component không ghi thư mục nằm trong `app/components/`.
- Nhãn **MỚI** = chưa có trong code. Nhãn **cần dữ liệu** = app chưa có dữ liệu; bản này làm theo mục "Khi chưa có".

## 0. Quyết định và nguyên tắc

Các mặc định sau do Chief chọn, **người dùng chưa xác nhận**:

| Chủ đề | Mặc định |
|---|---|
| Mèo Cam | Dùng tiết chế, đúng các vị trí trong prototype |
| Chữ | Bài luận dùng serif, giao diện dùng sans |
| Điện thoại | Xem được kho đề, kết quả, lịch sử, tiến bộ, hồ sơ. Phòng viết và Full Test vẫn chặn |
| Gói | Chỉ hiện gói đang bán: Free và Premium. B2B giữ dạng liên hệ |

Các mặc định do tôi chọn thêm trong tài liệu này:

1. **Dark mode:** app hiện **không có chỗ nào bật**. `styles/theme.css:44` có khối `.dark` nhưng không code nào gắn lớp này; chỉ `ui/sonner.tsx:12` đọc nó. `next-themes` đã cài (`apps/web/package.json:64`) nhưng chưa dùng. Bản này thêm nút chọn, mặc định **Sáng** (mục 2.7).
2. **Tương phản thắng prototype:** 6 màu của prototype không đạt và được thay ở mục 1.6.
3. **Gói và thanh toán** cũng mở cho điện thoại, vì đây là màn đọc và chuyển khoản, không phải phòng viết.
4. **Không hiện số liệu bịa.** Lời chứng thực, "60%", "kích hoạt trong 30 giây", "hủy bất cứ lúc nào" trong prototype không được đưa vào app.
5. **Mọi chuỗi mới** đi qua i18next, có cả `vi` và `en`. Chuỗi viết cứng ở component nào được sửa thì chuyển sang i18n cùng lúc.

## 1. Token

### 1.1 Cách áp dụng

Giữ nguyên **tên biến shadcn** và đổi giá trị trong `:root` và `.dark` của `styles/theme.css`. Nhờ vậy các lớp `bg-primary`, `text-muted-foreground`… đang dùng sẽ đổi theo. Biến MỚI phải khai báo ở cả `:root`, `.dark` và `@theme inline` (dạng `--color-<tên>: var(--<tên>)`).

### 1.2 Màu nền tảng (biến đã có)

| Biến | Prototype | Light | Dark |
|---|---|---|---|
| `--background` | bg-canvas | `#F8F9FC` | `#0B1120` |
| `--foreground` | ink-primary | `#0F172A` | `#F8FAFC` |
| `--card`, `--popover` | surface | `#FFFFFF` | `#111827` |
| `--card-foreground`, `--popover-foreground` | ink-primary | `#0F172A` | `#F8FAFC` |
| `--primary` | brand-600 | `#4F46E5` | `#818CF8` **(khác prototype)** |
| `--primary-foreground` | brand-ink | `#FFFFFF` | `#0B1120` **(khác prototype)** |
| `--secondary` | subtle | `#F1F5F9` | `#1E293B` |
| `--secondary-foreground` | ink-primary | `#0F172A` | `#F8FAFC` |
| `--muted` | subtle | `#F1F5F9` | `#1E293B` |
| `--muted-foreground` | ink-muted | `#566479` **(khác prototype)** | `#94A3B8` |
| `--accent` | hover | `#EEF2F6` | `#263349` |
| `--accent-foreground` | ink-primary | `#0F172A` | `#F8FAFC` |
| `--destructive` | err-ink | `#B91C1C` | `#F87171` |
| `--destructive-foreground` | (không có) | `#FFFFFF` | `#0B1120` |
| `--border` | border-subtle | `#E2E8F0` | `#243247` |
| `--input` | border-strong | `#7C8AA0` **(khác prototype)** | `#64748B` |
| `--input-background` | surface | `#FFFFFF` | `#0B1120` (hiện thiếu ở `.dark`) |
| `--switch-background` | border-strong | `#7C8AA0` | `#64748B` (hiện thiếu ở `.dark`) |
| `--ring` | brand-600 | `#4F46E5` | `#818CF8` |
| `--sidebar` | surface | `#FFFFFF` | `#111827` |
| `--sidebar-foreground` | ink-secondary | `#475569` | `#CBD5E1` |
| `--sidebar-primary` / `-foreground` | brand | như `--primary` / `--primary-foreground` | như `--primary` / `--primary-foreground` |
| `--sidebar-accent` | brand-50 | `#EEF2FF` | `rgba(99,102,241,.16)` |
| `--sidebar-accent-foreground` | brand-600 | `#4338CA` | `#C7D2FE` |
| `--sidebar-border` / `--sidebar-ring` | border-subtle / brand | `#E2E8F0` / `#4F46E5` | `#243247` / `#818CF8` |
| `--chart-1` … `--chart-4` | solid tiêu chí | bằng `--criterion-tr/cc/lr/gra-solid` | cùng quy tắc |
| `--chart-5` | brand | `#4F46E5` | `#818CF8` |

Lưu ý khi đổi:

- `--input` hiện là `transparent` ở light. Đổi xong, viền hiện ra ở mọi chỗ dùng `border-input` (input, textarea, select, checkbox, radio, toggle, input-otp). Đây là chủ ý.
- `--accent` là nền hover, không phải màu thương hiệu. `Skeleton` cũng dùng nó.
- `ui/button.tsx` biến thể `destructive`: đổi `text-white` thành `text-destructive-foreground` và bỏ `dark:bg-destructive/60`.

### 1.3 Màu MỚI

| Biến MỚI | Light | Dark | Dùng cho |
|---|---|---|---|
| `--brand-soft` | `#EEF2FF` | `rgba(99,102,241,.16)` | Nền nút soft, mục đang chọn, đoạn viết lại |
| `--brand-soft-border` | `#C7D2FE` | `rgba(129,140,248,.45)` | Viền của các phần trên |
| `--brand-soft-foreground` | `#4338CA` | `#C7D2FE` | Chữ trên `--brand-soft` |
| `--primary-hover` | `#4338CA` | `#A5B4FC` | Hover nút chính |
| `--border-strong` | `#CBD5E1` | `#334155` | Viền trang trí đậm (thẻ, nút phụ). **Không** dùng làm viền ô nhập |
| `--mascot-soft` | `#FFF7ED` | `rgba(249,115,22,.14)` | Nền khung Mèo Cam |
| `--mascot-soft-border` | `#FED7AA` | `rgba(251,146,60,.35)` | Viền khung |
| `--mascot-soft-foreground` | `#9A3412` | `#FDBA74` | Chữ trong khung |
| `--success-soft` / `--success-soft-border` / `--success-soft-foreground` | `#ECFDF5` / `#A7F3D0` / `#047857` | `rgba(16,185,129,.14)` / `rgba(52,211,153,.35)` / `#6EE7B7` | Đạt, lưu xong, bản sửa |
| `--warning-soft` / `--warning-soft-border` / `--warning-soft-foreground` | `#FFFBEB` / `#FDE68A` / `#B45309` | `rgba(245,158,11,.15)` / `rgba(251,191,36,.35)` / `#FCD34D` | Cảnh báo |
| `--danger-soft` / `--danger-soft-border` / `--danger-soft-foreground` | `#FEF2F2` / `#FECACA` / `#B91C1C` | `rgba(239,68,68,.15)` / `rgba(248,113,113,.38)` / `#FCA5A5` | Lỗi, sắp hết giờ |

Màu `cat-fur #FDBA74` và `cat-stripe #F97316` chỉ nằm trong SVG Mèo Cam, không thành biến.

### 1.4 Bốn tiêu chí (tất cả MỚI)

Mỗi tiêu chí có 5 biến: `--criterion-{tr|cc|lr|gra}-{soft|active|border|foreground|solid}`.

| Tiêu chí | Chế độ | soft | active | border | foreground | solid |
|---|---|---|---|---|---|---|
| TR `taskResponse` | Light | `#EFF6FF` | `#DBEAFE` | `#93C5FD` | `#1D4ED8` | `#2563EB` |
| | Dark | `rgba(37,99,235,.18)` | `rgba(37,99,235,.32)` | `#3B82F6` | `#93C5FD` | `#60A5FA` |
| CC `coherenceCohesion` | Light | `#F5F3FF` | `#EDE9FE` | `#C4B5FD` | `#6D28D9` | `#7C3AED` |
| | Dark | `rgba(124,58,237,.18)` | `rgba(124,58,237,.34)` | `#8B5CF6` | `#C4B5FD` | `#A78BFA` |
| LR `lexicalResource` | Light | `#FFFBEB` | `#FEF3C7` | `#FCD34D` | `#92400E` **(khác prototype)** | `#D97706` |
| | Dark | `rgba(217,119,6,.18)` | `rgba(217,119,6,.34)` | `#F59E0B` | `#FCD34D` | `#FBBF24` |
| GRA `grammaticalRange` | Light | `#FFF1F2` | `#FFE4E6` | `#FDA4AF` | `#BE123C` | `#E11D48` |
| | Dark | `rgba(225,29,72,.18)` | `rgba(225,29,72,.34)` | `#F43F5E` | `#FDA4AF` | `#FB7185` |

Áp vào `CRITERION_STYLES` trong `grading-inline-error-criterion-styles.ts:23`, giữ nguyên các khóa:

| Khóa | Dùng biến |
|---|---|
| `buttonClass` | nền `active`, viền `border` |
| `badgeClass` | nền `active`, chữ `foreground` |
| `highlightClass` | nền `soft`, chữ `--foreground`, gạch chân 2px `solid` |
| `activeHighlightClass` | nền `active`, chữ `--foreground`, ring 2px `solid` |
| `tabTriggerClass` | thường: `soft` + `border` + `foreground`; đang chọn: nền `active`, viền `solid` |
| `textClass` / `solidBarClass` | `foreground` / `solid` |

`uncategorized` dùng `--muted`, `--border`, `--muted-foreground`.

### 1.5 Font, bo góc, bóng

| Prototype | Biến | Giá trị |
|---|---|---|
| font sans | `--font-sans` MỚI (trong `@theme`) | `"Inter", system-ui, -apple-system, "Segoe UI", sans-serif` |
| font essay | `--font-serif` MỚI | `Georgia, "Times New Roman", "Noto Serif", serif` |
| font mono | `--font-mono` MỚI | `ui-monospace, SFMono-Regular, Menlo, monospace` |
| radius sm 8 | `--radius-sm` | 8px |
| radius md 12 | `--radius-md` = 10px, `--radius-lg` = 12px | đặt `--radius: 0.75rem` |
| radius lg 16 | `--radius-xl` | 16px (công thức `+4px` sẵn có) |
| radius xl 20 | `--radius-2xl` MỚI | 20px, dùng cho dialog |
| shadow xs | `--shadow-xs` | light `0 1px 2px rgba(15,23,42,.05)`; dark `0 1px 2px rgba(0,0,0,.3)` |
| shadow sm | `--shadow-sm` | `0 2px 8px rgba(15,23,42,.06)`; dark `0 2px 10px rgba(0,0,0,.35)` |
| shadow md | `--shadow-md` | `0 8px 24px rgba(15,23,42,.08)`; dark `0 10px 26px rgba(0,0,0,.45)` |
| shadow lg | `--shadow-lg` | `0 18px 40px rgba(15,23,42,.12)`; dark `0 20px 44px rgba(0,0,0,.55)` |

- `theme.css` hiện không có biến font hay shadow. Shadow khác nhau theo chế độ nên khai báo biến gốc ở `:root`/`.dark` rồi trỏ từ `@theme inline`.
- **Inter chưa có trong app** (`public/fonts/` chỉ có `NotoSans-Regular.ttf`). Tự host bản woff2 variable gồm subset `latin` và `vietnamese`, `font-display: swap`, khai báo trong `styles/fonts.css`. Không tải từ Google Fonts.
- Font serif dùng font hệ thống, không tải thêm.
- Cỡ chữ: h1 trang 24/32 700; h2 18/26 700; tiêu đề thẻ 16/24 600; thân 14/22; phụ 12/18; bài luận khi viết 16/1.85, khi xem kết quả 15.5/1.95. Dùng `tabular-nums` cho đồng hồ, band và bảng.

### 1.6 Số đo tương phản

Tính theo công thức WCAG 2.x. Màu trong suốt được trộn lên `--card` trước khi đo. Ngưỡng: chữ 4.5, viền ô nhập và đồ họa 3.0.

| Cặp | Light | Dark |
|---|---|---|
| `--foreground` / `--background` | 16.96 | 18.00 |
| `--foreground` / `--card` | 17.85 | 16.96 |
| `--sidebar-foreground` / `--sidebar` | 7.58 | 11.95 |
| `--muted-foreground` / `--card` | 6.01 | 6.92 |
| `--muted-foreground` / `--background` | 5.71 | 7.34 |
| `--muted-foreground` / `--muted` | 5.49 | 5.71 |
| `--muted-foreground` / `--accent` | 5.34 | 4.96 |
| `--primary-foreground` / `--primary` | 6.29 | 6.31 |
| `--primary` (chữ, link) / `--card` | 6.29 | 5.95 |
| `--primary` / `--background` | 5.97 | 6.31 |
| `--primary-foreground` / `--primary-hover` | 7.90 | 9.45 |
| `--brand-soft-foreground` / `--brand-soft` | 7.07 | 10.02 |
| `--destructive-foreground` / `--destructive` | 6.47 | 6.81 |
| `--destructive` (chữ) / `--card` | 6.47 | 6.41 |
| `--mascot-soft-foreground` / `--mascot-soft` | 6.88 | 8.77 |
| `--success-soft-foreground` / `--success-soft` | 5.21 | 9.36 |
| `--warning-soft-foreground` / `--warning-soft` | 4.84 | 9.53 |
| `--danger-soft-foreground` / `--danger-soft` | 5.91 | 8.11 |
| TR `foreground` / `soft` · `active` | 6.16 · 5.49 | 8.31 · 7.05 |
| CC `foreground` / `soft` · `active` | 6.48 · 5.98 | 8.34 · 7.07 |
| LR `foreground` / `soft` · `active` | 6.84 · 6.37 | 9.76 · 7.38 |
| GRA `foreground` / `soft` · `active` | 5.72 · 5.24 | 8.32 · 6.92 |
| `solid` TR / CC / LR / GRA trên `--card` (≥3) | 5.17 / 5.70 / 3.19 / 4.70 | 6.98 / 6.52 / 10.63 / 6.59 |
| `--input` trên `--card` · `--background` (≥3) | 3.50 · 3.32 | 3.73 · 3.96 |

**Màu prototype không đạt, đã thay:**

| Cặp trong prototype | Đo được | Thay bằng |
|---|---|---|
| Dark: chữ trắng / nút `#6366F1` | 4.47 | Nền `#818CF8`, chữ `#0B1120` |
| Dark: chữ `#6366F1` / surface | 3.97 | `#818CF8` |
| Light: `#64748B` / subtle · hover | 4.34 · 4.23 | `#566479` |
| Viền ô nhập `#CBD5E1` / trắng (light), `#334155` (dark) | 1.48, 1.71 | `#7C8AA0`, `#64748B` |
| Light: icon/thanh `#10B981`, `#F59E0B` / trắng | 2.54, 2.15 | Dùng màu `…-soft-foreground` tương ứng |
| Light: chữ trắng / `#EF4444` | 3.76 | `#B91C1C` |

LR `#B45309` trên nền active đo được 4.51: vẫn đạt nhưng sát ngưỡng, nên đổi sang `#92400E`.

### 1.7 Màu viết cứng phải thay

Token chỉ có tác dụng khi bỏ các lớp palette Tailwind viết cứng. Ưu tiên theo số lần xuất hiện:

| File | Số lần | Thay bằng |
|---|---|---|
| `grading-inline-error-criterion-styles.ts` | 170 | Biến tiêu chí (1.4) |
| `quota-usage-banner.tsx` | 18 | brand-soft / warning / danger |
| `ErrorTracking.tsx` | 19 | Biến `--chart-*`; bỏ `#8884d8 #82ca9d #ffc658 #ff7c7c` |
| `grading-sub-criteria-grid.tsx`, `grading-upgraded-score-summary.tsx` | 18, 16 | Tiêu chí, success |
| `essay-submission/writing-guide-panel.tsx` | 16 | brand-soft, tiêu chí |
| `grading-error-severity.ts` | 14 | danger / warning / muted |
| `auth/password-strength-indicator.tsx` | 10 | danger / warning / success |
| `renewal-reminder-banner.tsx`, `grading-results-score-sections.tsx` | 9, 9 | warning, brand |
| `routes/_auth.tsx`, `app-sidebar-menu.tsx`, `account-menu.tsx` | 4, 4, 2 | Bỏ gradient xanh–tím, dùng `--primary` |
| `maintenance-*.tsx` | nhiều | Chỉ đổi ở cuối, xem mục 4 |

`grading-band-color.ts:10` tô nền theo band; chữ trắng trên vàng không đạt tương phản và 5 màu này trùng nghĩa với màu tiêu chí. Trên UI: band tổng dùng `--primary`, band tiêu chí dùng màu tiêu chí. Hàm này còn phục vụ bản in PDF, **không xóa**.

## 2. Component dùng chung

Quy tắc chung: focus là viền 2px `--ring`, cách 2px, hiện với `focus-visible`. Hiện `ui/*` dùng ring 3px mờ 50%; đổi sang ring đặc để đủ tương phản. Disabled: `opacity-50`, không nhận chuột, luôn có lý do bằng chữ nếu là nút chính của màn. Chuyển động 150ms, chỉ màu và bóng.

### 2.1 Nút: sửa `ui/button.tsx`

| Cỡ | Cao | Đệm ngang | Chữ | Bo |
|---|---|---|---|---|
| `sm` | 32 (hiện 32) | 12 | 13/600 | `--radius-sm` |
| `default` | 38 (hiện 36) | 16 | 14/600 | `--radius-sm` |
| `lg` | 46 (hiện 40) | 24 | 15/600 | `--radius-lg` |
| `icon` | 38×38 (hiện 36) | – | – | `--radius-sm` |

Trên thiết bị cảm ứng (`pointer: coarse`), mọi cỡ có vùng chạm tối thiểu 44×44.

| Biến thể | Thường | Hover |
|---|---|---|
| `default` | `--primary` | `--primary-hover`, bóng `sm`. Không nhấc 1px như prototype |
| `outline` | `--card`, viền `--border-strong` | `--accent` |
| `secondary` | `--secondary` | `--accent` |
| `ghost` | trong suốt | `--accent` |
| `soft` MỚI | `--brand-soft`, chữ `--brand-soft-foreground` | viền `--brand-soft-border` |
| `destructive` | `--destructive` | 90% |
| `destructive-soft` MỚI | `--danger-soft`, chữ `--danger-soft-foreground` | viền `--danger-soft-border` |

Đang gửi: giữ nguyên bề rộng, thêm vòng xoay 16px, đổi nhãn ("Đang chấm…"), `aria-busy`.

### 2.2 Ô nhập: `ui/input.tsx`, `ui/textarea.tsx`, `ui/select.tsx`

Cao 40 (hiện 36), đệm 12, chữ 14 (16 trên điện thoại để iOS không tự phóng), bo `--radius-sm`, viền 1px `--input`, nền `--input-background`. Hover: viền `--muted-foreground`. Lỗi: `aria-invalid`, viền `--destructive`, câu lỗi 12px bên dưới nối bằng `aria-describedby`. Luôn có `Label`; placeholder không thay nhãn.

### 2.3 Thẻ, nhãn, tab, hộp thoại, thông báo

| Phần | Component | Đặc tả |
|---|---|---|
| Thẻ | `ui/card.tsx` | Bo `--radius-xl`, viền `--border`, bóng `xs`, đệm 20 (hiện 24), khoảng cách trong 16. Thẻ bấm được: hover viền `--primary` và bóng `sm`; cả thẻ là một liên kết |
| Nhãn | `ui/badge.tsx` | Bo tròn, đệm 3×9, chữ 12/600. Thêm biến thể MỚI `brand`, `success`, `warning`, `danger`, `tr`, `cc`, `lr`, `gra` |
| Tab | `ui/tabs.tsx` | Thanh: nền `--muted`, viền `--border`, đệm 4, bo 12. Tab: cao 36, đệm 8×14, chữ 13.5/600, bo 9; đang chọn nền `--card`, bóng `xs`, chữ `--foreground`. Không đủ chỗ thì cuộn ngang, không xuống dòng |
| Chip lọc | nút trong `question-selection.tsx` | Đệm 6×12, chữ 12.5/600, bo tròn; đang chọn nền `--primary`; có `aria-pressed` |
| Hộp thoại | `ui/dialog.tsx`, `ui/alert-dialog.tsx` | Bo `--radius-2xl`, rộng tối đa 560, đệm 22, lớp phủ `rgba(15,23,42,.58)` và blur 4. Nhãn nút đóng đang viết cứng "Close", chuyển sang i18n. Điện thoại: cách mép 16, cao tối đa 90dvh, nội dung cuộn |
| Toast | `ui/sonner.tsx` | **Giữ giữa phía trên**, không theo prototype (góc phải dưới), vì `GlobalFeedbackFab` đang ở góc đó. Nền `--popover`, viền theo loại, luôn có icon và chữ |
| Công tắc | `ui/switch.tsx` | 46×26, núm 20; tắt `--switch-background`, bật `--primary`. `SubscriptionPlans.tsx:38` đang tự vẽ công tắc, thay bằng component này |
| Thông báo trong trang | `ui/alert.tsx` | Thêm biến thể MỚI `info`, `success`, `warning`. Chỉ lỗi dùng `role="alert"`; các loại còn lại dùng `role="status"` |
| Tiến độ | `ui/progress.tsx` | Cao 8, nền `--muted`, thanh `--primary` hoặc màu `solid` tiêu chí |

### 2.4 Khung app: `app/app-shell.tsx`, `app-sidebar-menu.tsx`, `ui/sidebar.tsx`

- Sidebar 248px (`SIDEBAR_WIDTH` hiện 16rem), thu gọn 48px, đệm 16×12. Mục: cao 40, đệm 10×12, bo 10, chữ 14/500. Đang ở: nền `--sidebar-accent`, chữ `--sidebar-accent-foreground` 600, `aria-current="page"`.
- **Thứ tự mục:** Kho đề, Full Test, Tiến bộ, Lịch sử bài nộp, Bảng xếp hạng.
  - Prototype gộp "Tiến bộ & Lịch sử". Giữ hai mục riêng vì app có hai route.
  - **Bảng xếp hạng hiện không có liên kết nào dẫn tới**, dù route `/leaderboard` tồn tại. Thêm mục này vào `navigationItems`; kiểu `AppSection` và đường dẫn đã có ở `app/app-section-routes.ts:10`.
  - "Bài chấm gần nhất" của prototype: không làm thành mục menu. Bài đầu tiên trong Lịch sử đã đáp ứng.
- Chân sidebar: band hiện tại và lượt chấm còn lại (đã có, `app-sidebar-menu.tsx:138`), nút nâng cấp theo điều kiện cũ (ẩn khi tắt paywall hoặc đã có gói), rồi `AccountMenu`. Bỏ gradient ở nút nâng cấp. Không có ô "streak".
- Bỏ tiêu đề chung viết cứng tiếng Anh "Essay feedback workspace" (`app-shell.tsx:63`). Mỗi trang có `PageHeader` MỚI: h1, mô tả một dòng, hành động bên phải. Mỗi trang đúng một h1.
- Vùng chính: rộng tối đa 1280, đệm 28×24, điện thoại 16.
- Giữ `RenewalReminderBanner` (trên cùng vùng chính), `GlobalFeedbackFab`, `VersionBadge`.
- Dưới 768: thanh trên cao 56 gồm nút menu, logo, lượt còn lại; sidebar thành ngăn kéo 280px. iPad ngang: sidebar mặc định thu gọn ở phòng viết, mở ở các trang khác.

### 2.5 Trạng thái tải, trống, lỗi

| Trạng thái | Đặc tả |
|---|---|
| Đang tải | `ui/skeleton.tsx` đúng hình khối cuối cùng để trang không nhảy. Hiện sau 200ms. Vùng tải có `aria-busy` |
| Trống | `EmptyState` MỚI: Mèo 64px, tiêu đề 16/600, một câu, một nút. Ví dụ Lịch sử: "Chưa có bài nào" và nút "Chọn đề để viết" |
| Lỗi | `ErrorState` MỚI: icon, câu nói rõ việc gì hỏng, nút "Thử lại". Không dùng Mèo khi lỗi thanh toán hoặc mất bài |
| Lỗi toàn trang | `error-boundary-fallback.tsx`, `app/not-found-section.tsx`: cùng khung với `EmptyState` |

### 2.6 Mèo Cam: `MeoCam` MỚI

- Props `pose`, `size` (40, 44, 56, 64), `decorative`. Trang trí thì `aria-hidden="true"`; mang nghĩa thì có `<title>`.
- SVG đang nằm trong JS của prototype (`meoCamSVG`, `prototype/index.html:1986`). Bản chuẩn theo `docs/mascot-guide.md:54` ở `assets/brand/mascot/meo-cam/`, bị gitignore và **không có trên máy này**. Dùng bản trong prototype cho Staging; thay khi có bản chuẩn.
- Chỉ xuất hiện ở: hero trang chủ (point 56), banner kết quả (cheer 44), xác nhận Full Test (strict 64), trạng thái trống và 404 (64), hoàn tất onboarding (cheer 64). Mỗi màn tối đa một con. Không có trong phòng viết, thanh toán, admin.

### 2.7 Nút Sáng/Tối (việc mới)

- **Vị trí chính:** trong `account-menu.tsx`, ngay dưới mục đổi ngôn ngữ (dòng 114–117) và trước đường kẻ của Đăng xuất. Dạng nhóm radio: Sáng, Tối, Theo máy.
- **Khi chưa đăng nhập:** nút icon 38×38 ở header trang chủ, cạnh Đăng nhập. Trang xác thực, chia sẻ và điều khoản theo lựa chọn đã lưu, không có nút riêng.
- **Cách làm:** `ThemeProvider` của `next-themes` ở `routes/__root.tsx`, `attribute="class"`, `defaultTheme="light"`, `enableSystem`. `ui/sonner.tsx` đọc lớp trên `<html>` nên khớp sẵn.
- **Vì sao mặc định Sáng:** các lớp `dark:` có ở 35 file nhưng chưa từng chạy với người dùng thật. Chỉ mở nút sau khi đã thay màu viết cứng ở mục 1.7 cho 6 màn chính. Nếu chưa kịp, ẩn nút và vẫn phát hành bản Sáng.
- Mã QR thanh toán luôn nằm trên nền trắng ở cả hai chế độ.

## 3. Sáu màn trong prototype

Mốc bề rộng: điện thoại dưới 768, iPad 768–1279, desktop từ 1280. Kiểm ở 360, 390, 820, 1024, 1180, 1440.

**Đổi điều kiện chặn thiết bị.** `product-device-guard.tsx:25` đang bọc toàn bộ `routes/_app.tsx:36` và `routes/_fullscreen.tsx:38`, nên điện thoại bị chặn ở mọi màn. Bản này chỉ bọc `submit.$questionId` và `full-test` (không bọc `full-test.results`). Nhắc xoay ngang iPad cũng chỉ áp cho hai màn đó. Màn chặn thêm nút "Về kho đề".

### 3.1 Trang chủ: `routes/index.tsx`, `landing-page.tsx`

| Vùng prototype | Component thật | Ghi chú |
|---|---|---|
| Header 64px | `landing-page.tsx` | Giữ liên kết **Blog** (prototype bỏ sót). Thêm Tính năng, Bài chấm mẫu, Bảng giá; nút Sáng/Tối |
| Hero và bài chấm mẫu | MỚI, nội dung tĩnh qua i18n | Ghi rõ nhãn "Ví dụ minh họa". Không trình bày như bài của học viên thật |
| 4 tính năng | 4 `FeatureCard` hiện có | Thẻ "Luyện tập thích ứng" (`landing.features.drills`, `i18n/locales/vi/auth.json:79`) quảng cáo tính năng **app chưa có**. Thay bằng "Bài viết lại nâng band", là tính năng thật |
| Lời chứng thực | – | **Bỏ.** Tên người và con số trong prototype là hư cấu |
| Bảng giá | dữ liệu `PRICING_TIERS` | Free và Premium |
| (thiếu) | `email-capture-inline.tsx` | **Giữ**, đặt trước footer |
| Footer | hiện có | Điều khoản, Riêng tư, Blog, liên hệ |

Desktop: hero 2 cột, tính năng 4 cột, khung 1180. iPad: hero 1 cột, tính năng 2 cột. Điện thoại: 1 cột, liên kết header vào menu, nút chính rộng hết hàng.

### 3.2 Kho đề: `routes/_app/questions.tsx`, `question-selection.tsx`

| Vùng prototype | Component thật | Ghi chú |
|---|---|---|
| Đầu trang, "Vào phòng viết nhanh" | `PageHeader`; nút mở tab Tự chọn (`/questions?tab=custom`) | Không trỏ thẳng `/submit/custom`: khi chưa có đề, route đó tự quay lại tab này (`submit.$questionId.tsx:99`). Nhãn nút: "Viết đề của bạn" |
| Ô lượt chấm | `quotaQueryOptions` (đã dùng ở sidebar) | `quota-usage-banner.tsx` hiện chỉ hiện ở trang kết quả; giữ ở đó. Ô mới dùng cùng 3 mức: còn trên 1, còn 1, hết (kèm giờ mở lại) |
| Ô band mục tiêu | settings `targetBand`, tracking `overallBand` | Có dữ liệu. Chưa đặt thì hiện nút "Đặt mục tiêu" dẫn tới Hồ sơ |
| Ô tiêu chí ưu tiên | `criterionErrorBreakdown` | Có dữ liệu: tiêu chí có `count` cao nhất. Chưa có bài thì ẩn ô |
| Ô streak | – | **cần dữ liệu.** Khi chưa có: bỏ ô, còn 3 cột |
| 4 tab | `Tabs` | Giữ thứ tự hiện tại và mặc định của app: Task 1, Task 2, Full Test, Tự chọn |
| Chip dạng bài | chip hiện có | 7 dạng Task 1, 6 dạng Task 2 |
| Lọc đã làm/chưa làm | – | **cần dữ liệu.** Khi chưa có: không hiện |
| Ô tìm kiếm | – | **cần dữ liệu** (API chỉ nhận task, type, limit, offset). Khi chưa có: không hiện; không lọc tạm trên 12 đề của trang |
| Thẻ đề | thẻ hiện có | Giữ **ảnh thu nhỏ** Task 1. Nhãn dạng bài, đề cắt 3 dòng, nút "Bắt đầu viết" |
| (thiếu) | phân trang 12 đề/trang | **Giữ**, dưới lưới |
| (không có) | `recent-attempts-inline.tsx` | File có trong code nhưng **không màn nào dùng**. Không đưa vào bản này |
| Chấm bài tự chọn | `custom-question-setup.tsx`, `custom-question-essay-upload.tsx`, `custom-question-prompt-image-input.tsx` | Rộng tối đa 780. PDF, DOCX, PNG, JPG, WEBP, tối đa 10 MB. Đã chọn file thì ẩn ô dán bài |
| Full Test | `full-test-setup.tsx`, `full-test-setup-parts.tsx` | Hai bước: chọn cách lấy đề, xác nhận. Giữ cảnh báo lượt chấm và nội quy |

Lưới đề: desktop 3 cột, iPad 2, điện thoại 1. Ô số liệu: 3 cột, điện thoại xếp dọc. Trên điện thoại, nút "Bắt đầu viết" đổi thành "Xem đề" mở hộp thoại đủ đề và câu "Mở trên iPad ngang hoặc máy tính để viết"; tab Full Test hiện cùng câu này.

### 3.3 Phòng viết: `routes/_fullscreen/submit.$questionId.tsx`, `EssaySubmission.tsx`

| Vùng prototype | Component thật | Ghi chú |
|---|---|---|
| Thanh trên cố định | header trong `_fullscreen.tsx` | Nút Quay lại đang viết cứng tiếng Anh |
| Đồng hồ | `essay-submission/writing-timer.tsx` | 20/40 phút, còn từ 5 phút trở xuống thì dùng màu danger. **Không có nút tạm dừng** (prototype có, app không) |
| "Đã lưu nháp tự động" | – | **App không lưu nháp.** `app/open-draft.ts` chỉ biết trình soạn nào còn mở. (Riêng Full Test có giữ bài trong trình duyệt, `app/app-flow-store.ts:126`.) Không được hiện câu này; bỏ khỏi giao diện |
| Cột đề và dàn ý | `essay-submission/writing-guide-panel.tsx`, `zoomable-image-dialog.tsx` | Có sẵn phóng to biểu đồ |
| Khung soạn | `essay-submission/structured-essay-form.tsx` | **Giữ 4 phần** theo task. Prototype chỉ có một ô. Kiểu dáng: 4 ô liền nhau trên một "tờ giấy", nhãn phần 12/600 phía trên, chữ serif 16/1.85 |
| Đếm từ | có sẵn | Thêm tổng và từng phần. Bỏ "số đoạn" vì đã chia 4 phần |
| A−/A+ | MỚI, chỉ ở máy khách | 14, 16, 18, 20px, mặc định 16. Làm sau nếu thiếu thời gian |
| Cột collocation | `essay-submission/collocation-suggestions-panel.tsx`, `collocation-groups-view.tsx` | App **sao chép** khi bấm (`collocation-groups-view.tsx:24`), không chèn vào bài. Giữ sao chép và báo "Đã sao chép" |
| (thiếu) | công tắc xem bài mẫu (`EssaySubmission.tsx:415`) | **Giữ** trên thanh công cụ của khung soạn; khi bật, nền `--brand-soft` và khóa nút nộp có lý do |
| (thiếu) | chọn task/dạng khi chưa có đề; `essay-length-notice.tsx`; hộp thoại hết giờ; chế độ sửa bài | **Giữ** |
| Nút nộp | `essay-submission/essay-submit-action.tsx` | Từ 50 từ. Chưa đủ thì nói rõ lý do |
| Hết lượt | `quota-blocked-view.tsx` | Không che bài đang viết |
| Đang chấm | `grading-in-progress-overlay.tsx`, `grading-results-skeleton.tsx` | Theo token mới |

- **Bố cục:** từ 1024, `ResizablePanelGroup` 22/56/22 như hiện tại (đề tự chọn 22/78). Không dùng cột cố định của prototype. Nút ẩn/hiện từng cột là MỚI, dùng `collapsible` của panel.
- **iPad ngang từ 1024:** 3 cột, sidebar thu gọn. Giữ container `@container/guide`.
- **Cửa sổ dưới 1024:** hiện hai cột phụ bị ẩn và không có cách mở. Thêm hai nút "Dàn ý" và "Collocation" mở `ui/sheet.tsx` từ cạnh bên, rộng 360.
- **Điện thoại:** màn chặn.

### 3.4 Kết quả: `routes/_app/results.tsx`, `GradingResults.tsx`

Thứ tự từ trên xuống:

| # | Vùng prototype | Component thật | Ghi chú |
|---|---|---|---|
| 1 | Thanh cố định | `grading-results-sticky-header.tsx` | Chia sẻ, Sửa bài, Bài mới |
| 2 | "+0.5 so với bài trước" | `score-delta-card.tsx` | **Chỉ khi có `previousResult`** (`GradingResults.tsx:172`), tức vừa sửa lại bài. Trường hợp khác không hiện |
| 3 | (thiếu) Lượt chấm còn lại; cảnh báo số từ | `quota-usage-banner.tsx` (`routes/_app/results.tsx:34`), `grading-word-count-warning-banner.tsx` | **Giữ** cả hai, trên hero |
| 4 | Hero: vòng band và 4 tiêu chí | `OverallBandSection` (`grading-results-score-sections.tsx`), `radial-score-display.tsx` | Vòng 84px. 4 thẻ là nút; bấm thì chuyển tab lỗi tiêu chí đó |
| 5 | Lời Mèo Cam | – | **cần dữ liệu** cho lời nhận xét riêng. Khi chưa có: Mèo cheer 44 và một câu mẫu i18n nêu tiêu chí thấp nhất. Không giả giọng AI |
| 6 | (thiếu) Đề bài | `QuestionSummarySection` | **Giữ**, thu gọn được |
| 7 | Điểm mạnh | `grading-strengths-summary-section.tsx` | 5–7 ý; bài cũ không có thì ẩn |
| 8 | Trái: bài có đánh dấu | `essay-annotation-view.tsx` | Serif 15.5/1.95, cố định khi cuộn |
| 9 | Phải: lỗi theo tab | `CriteriaTabsSection`, `grading-criteria-inline-errors.tsx` | 4 tab TR, CC, LR, GRA. **Giữ** lưới tiêu chí con (`grading-sub-criteria-grid.tsx`) và mức độ lỗi (`grading-error-severity.ts`) |
| 10 | Logic | `grading-logic-analysis-section.tsx` | Prototype để trong tab. Giữ thành mục riêng dưới hai cột vì bảng cần bề ngang |
| 11 | (thiếu) Sửa câu, nhận xét đoạn | `grading-sentence-corrections-section.tsx`, `grading-paragraph-feedback-section.tsx` | **Giữ.** Ẩn với Task 2 như hiện tại (`GradingResults.tsx:203`, `:214`) |
| 12 | (không có) Nâng từ vựng | `grading-vocabulary-enhancements-section.tsx` | File có trong code nhưng **không màn nào dùng**. Không đưa vào bản này |
| 13 | Bài viết lại | `grading-full-essay-rewrite-section.tsx`, `grading-highlighted-rewrite.tsx`, `grading-upgraded-score-summary.tsx`, `rewrite-progress-panel.tsx` | Mục riêng vì có thể vẫn đang tạo. **Giữ** band sau nâng cấp và tiến độ |

- Thêm thanh nhảy mục MỚI dưới header: Tổng quan, Lỗi, Logic, Bài viết lại. Ẩn liên kết của mục không có dữ liệu.
- Thẻ lỗi: câu gốc gạch ngang màu danger, bản sửa màu success đậm, giải thích 13/20. Có nhãn chữ "Gốc" và "Sửa" để không dựa vào màu.
- Bấm lỗi bên trái thì cuộn tới thẻ bên phải, và ngược lại.
- **Desktop, iPad ngang từ 1024:** hai cột 1.02/0.98, khoảng cách 18. **Dưới 1024:** một cột, bài trước, lỗi sau. **Điện thoại:** 4 tiêu chí thành lưới 2×2, tab lỗi cuộn ngang, bấm lỗi mở popover có sẵn; Chia sẻ thành nút icon.
- Các biến thể `embedded` và `readOnly` (chi tiết bài, chia sẻ, Full Test, admin) dùng cùng kiểu.

### 3.5 Tiến bộ: `routes/_app/tracking.tsx`, `ErrorTracking.tsx`

| Vùng prototype | Dữ liệu thật | Ghi chú |
|---|---|---|
| Ô band trung bình | `overallBand`, `bandImprovement` | Có |
| Ô % mục tiêu | `targetBand`, `targetProgress` | Có. Chưa đặt thì "Đặt mục tiêu" |
| Ô lỗi lặp nhiều nhất | `errorBreakdown` | Có |
| Ô Quick Drill tuần này | – | **cần dữ liệu.** Khi chưa có: thay bằng tổng số bài (`totalSubmissions`) |
| Biểu đồ xu hướng, đường mục tiêu | `bandHistory`, `targetBand` | Có. Đường mục tiêu nét đứt, có nhãn |
| Thẻ Quick Drill | – | **cần dữ liệu.** Khi chưa có: đặt thẻ "Bước tiếp theo" đang có ở chỗ này |
| Lỗi theo 4 tiêu chí, xu hướng | `criterionErrorBreakdown` | Có `count`, `percentage`, `trend`, `topCategories` |
| Bảng lịch sử | danh sách bài nộp | Có. Hiện 5 bài mới nhất và "Xem tất cả" |
| (thiếu) | biểu đồ từng tiêu chí (`criteriaProgress`), 3 tab, nhãn lỗi con | **Giữ** |

- `trend` của lỗi: tăng là xấu. Hiện bằng mũi tên và chữ "Tăng"/"Giảm"/"Ổn định"; `TrendIndicator` (`ErrorTracking.tsx:19`) đang chỉ có nhãn tiếng Anh. Câu "% reduction" ở dòng 205 cũng chuyển sang i18n.
- Biểu đồ cao 280, 4 đường khác màu và khác kiểu điểm; có bảng số đi kèm cho trình đọc màn hình.
- Desktop 1.25/0.75. iPad và điện thoại 1 cột; ô số liệu 2 cột, dưới 480 còn 1. Bảng trên điện thoại thành danh sách thẻ. Chưa có bài: một `EmptyState`, không vẽ biểu đồ rỗng.

### 3.6 Gói: `routes/_fullscreen/plans.tsx`, `SubscriptionPlans.tsx`

| Vùng prototype | Thực tế | Ghi chú |
|---|---|---|
| Free, Premium | `PRICING_TIERS` | Free 3 bài/ngày; Premium 59.000đ/tháng |
| Công tắc tháng/năm | `annualPrice: 499000` (`packages/contracts/src/pricing-tiers.ts:21`) | **Đang bán thật.** So với 12 tháng là 708.000đ, giảm 29,5%; ghi "Tiết kiệm 209.000đ" thay cho "−30%" |
| Pro 119.000đ, danh sách chờ | `available: false` (`packages/contracts/src/pricing-tiers.ts:38`) | **Không hiện** |
| B2B Tutor, Center | không có sản phẩm | Một dòng liên hệ như `SubscriptionPlans.tsx:127` |
| "Kích hoạt trong 30 giây", "Hủy bất cứ lúc nào" | chưa kiểm chứng | **Không hiện** |

- Danh sách tính năng Premium còn dòng "Lịch sử bài viết (sắp ra mắt)" dù lịch sử đã có. Nằm ở `packages/contracts`, ngoài phạm vi UI: báo Chief quyết.
- Hai thẻ, tối đa 760, căn giữa; Premium viền 2px `--primary` và bóng `md`; giá 34/800. Người đang dùng Premium thấy "Gói hiện tại". Điện thoại 1 cột, Premium lên trước.

## 4. Các màn prototype không có

| Màn | File | Đặc tả |
|---|---|---|
| Đăng nhập | `auth/custom-sign-in-form.tsx`, `routes/_auth.tsx` | **Chỉ trình bày**, không đổi logic: nhánh `feat/better-auth` đang thay Clerk. Nền `--background`, bỏ gradient; thẻ rộng 420, logo trên. Thứ tự: Google, đường kẻ "hoặc", email, mật khẩu (nút hiện/ẩn 44px), Quên mật khẩu, nút chính. Lỗi chung ở đầu form với `role="alert"` |
| Đăng ký | `auth/custom-sign-up-form.tsx`, `auth/password-strength-indicator.tsx` | Như trên. Họ và tên 2 cột, dưới 480 còn 1. Độ mạnh mật khẩu có chữ. Bước mã 6 số giữ giao diện nhưng có thể mất theo nhánh auth |
| SSO callback | `routes/_auth/sso-callback.tsx` | Logo, vòng xoay, một câu |
| Onboarding | `onboarding/onboarding-wizard.tsx`, `onboarding/step-*.tsx` | Khung 560. Tiến độ 3 chặng, thêm chữ "Bước 1/3". Lựa chọn là thẻ radio cao tối thiểu 56. Bước cuối có Mèo cheer 64 |
| Hồ sơ | `custom-profile-form.tsx`, `subscription-status-card.tsx`, `subscription-payment-history.tsx`, `user-settings-form.tsx` | Khung 760, thứ tự: Hồ sơ, Mục tiêu band, Gói, Lịch sử thanh toán, Email PDF. Đưa mục tiêu lên vì nhiều ô dẫn tới đây. Tự lưu thì báo toast |
| Bảng xếp hạng | `routes/_app/leaderboard.tsx` | 3 tab, lọc thời gian và task, 20 dòng/trang. Dòng của mình nền `--brand-soft`, chữ "Bạn". Hạng 1–3 có số, không chỉ icon. Điện thoại: hạng, tên, giá trị; tab có chữ, không chỉ icon |
| Lịch sử | `submission-history-list.tsx` | Dòng thẻ: đề 1 dòng, nhãn task và dạng, ngày, số từ, 4 band nhỏ, band tổng 22/800. Điện thoại: 4 band xuống dòng dưới. Giữ phân trang |
| Chi tiết bài | `submission-detail-view.tsx` | Theo 3.4, thêm nút về Lịch sử |
| Phiên Full Test | `full-test-session.tsx`, `full-test-countdown-timer.tsx`, `full-test-proctor-warning-dialog.tsx` | 60 phút. Giao diện tối giản, không Mèo, không FAB nếu quy tắc hiện tại ẩn. Không đổi logic giám sát. Vùng soạn dùng kiểu 3.3 |
| Kết quả Full Test | `full-test-results.tsx`, `full-test-results-summary.tsx`, `full-test-no-response-panel.tsx` | Tổng quan 3 ô: Task 1, Task 2, band chung. Giữ tab dưới 1536 và 2 cột từ 1536. Giữ thử lại Task 2 và trạng thái không có bài |
| Thanh toán | `routes/_fullscreen/checkout.tsx`, `checkout-qr-display.tsx`, `checkout-countdown-timer.tsx`, `checkout-success-view.tsx` | Khung 480. Trạng thái: đang tạo, chờ chuyển, thành công, hết hạn, lỗi. Hết hạn: che hẳn QR, giữ nút "Tạo đơn mới" và câu báo hệ thống vẫn kiểm tra giao dịch sát giờ. Thêm nút sao chép **nội dung chuyển khoản** và số tiền (MỚI, máy khách), vì người dùng điện thoại không tự quét được màn hình của mình. Chuyển chữ sang i18n |
| Chia sẻ công khai | `routes/shared.$shareToken.tsx`, `shared-comments-section.tsx`, `share-submission-dialog.tsx` | Kết quả `readOnly`, header gọn có "Thử WriteBuddy". Bình luận: ô 1–2000 ký tự, công tắc ẩn danh, sửa/xóa của mình. Mở được trên điện thoại |
| Admin | `routes/admin/*`, `admin-*.tsx` | **Chỉ nhận token mới.** Không đổi bố cục, không Mèo. Kiểm bảng và form còn đọc được |
| Bảo trì | `maintenance-page.tsx`, `maintenance-hero-svg.tsx`, `maintenance-stepper.tsx`, `maintenance-eta-card.tsx` | Làm cuối. Giữ bố cục và hoạt họa, đổi nền và chữ sang token. Nhiều màu viết cứng nhất nhưng ít người thấy |
| Điều khoản, Riêng tư | `routes/terms.tsx`, `routes/privacy.tsx` | Giữ nguyên nội dung. Cột 720, chữ 16/28, header chung với trang chủ |

## 5. Tiếp cận

**Bàn phím và thứ tự focus**

- Liên kết "Bỏ qua tới nội dung" MỚI ở đầu `app-shell.tsx` và `_fullscreen.tsx`.
- Thứ tự: thanh trên, sidebar, tiêu đề trang, nội dung. Phòng viết: Quay lại, đồng hồ, dàn ý, 4 ô soạn, collocation, nộp.
- **Lỗi đánh dấu trong bài hiện không tới được bằng bàn phím:** `essay-annotation-view.tsx:209` dùng `<span>` chỉ có `onClick`. Thêm `role="button"`, `tabIndex={0}`, Enter/Space; dùng span thay vì button để đoạn văn vẫn xuống dòng tự nhiên. Bỏ `aria-invalid`, thay bằng `aria-label` gồm tiêu chí và đoạn lỗi.
- Hộp thoại giữ focus bên trong và trả về nút đã mở (Radix có sẵn). Chuyển tới lỗi thì focus theo.

**Nhãn và thông báo**

- Mọi nút icon có `aria-label` qua i18n. Icon đi kèm chữ thì `aria-hidden`.
- Đồng hồ: `role="timer"`, không đọc từng giây; chỉ báo ở mốc 5 phút, 1 phút và hết giờ.
- Đang chấm và tiến độ viết lại: `role="status"`. Lỗi: `role="alert"`.
- Vòng band: chữ thay thế "Band tổng 6.5 trên 9".
- Khi đổi ngôn ngữ, `<html lang>` phải đổi theo; hiện `index.html` cố định `vi` và chỉ trang bảo trì cập nhật. Bài luận và đề tiếng Anh có `lang="en"`.

**Vùng chạm:** 44×44 trên thiết bị cảm ứng, cách nhau ít nhất 8px. Lỗi đánh dấu trong bài là ngoại lệ vì nằm trong dòng chữ; danh sách lỗi bên cạnh là đường thay thế đủ 44px.

**Chuyển động:** thêm khối `@media (prefers-reduced-motion: reduce)` toàn cục trong `styles/theme.css`, đưa animation và transition về gần 0 và tắt cuộn mượt. Hiện chỉ có trang bảo trì, cuộn kết quả, tiến độ chấm và đồng hồ xử lý việc này. Đồng hồ sắp hết giờ vẫn đổi màu và có icon khi không nhấp nháy.

**Khác:** phóng 200% không mất nội dung; ở 360px không cuộn ngang trang; màu luôn đi kèm chữ, icon hoặc gạch chân.

## 6. Bằng chứng dữ liệu

Đường dẫn `contracts/` là `packages/contracts/src/`.

### 6.1 Đã có

| Dữ liệu | Bằng chứng |
|---|---|
| Band mục tiêu (4–9, có thể trống) | `contracts/user-settings-contracts.ts:4`; sửa ở `user-settings-form.tsx:37`; hiển thị ở `ErrorTracking.tsx:219` |
| Tiến độ tới mục tiêu | `contracts/tracking-contracts.ts:45`; `ErrorTracking.tsx:227` |
| Xu hướng lỗi theo loại và theo tiêu chí | `contracts/tracking-contracts.ts:3`, `:17`, `:46`, `:47`; `ErrorTracking.tsx:19`, `:59` |
| Lịch sử band, band từng tiêu chí | `contracts/tracking-contracts.ts:48`, `:49` |
| Gói năm 499.000đ | `contracts/pricing-tiers.ts:21`; chuyển sang thanh toán ở `SubscriptionPlans.tsx:112` |
| Điểm từng bài trong lịch sử | `contracts/submission-history-contracts.ts:22` |
| Điểm mạnh | `contracts/grading-contracts.ts:338` |
| Lượt chấm và giờ mở lại | `quota-usage-banner.tsx:16` |

### 6.2 Chưa có

| Phần trong prototype | Bằng chứng | Khi chưa có |
|---|---|---|
| Quick Drill và số liệu tuần | Không có trong `contracts/`; web chỉ có câu quảng cáo `landing-page.tsx:64` | "Bước tiếp theo", tổng số bài |
| Streak | Tìm `streak` trong web: không có kết quả | Bỏ ô |
| Lọc đã làm/chưa làm | `contracts/writing-question-contracts.ts:6` không có trạng thái | Ẩn |
| Tìm kiếm đề | `apps/api/src/writing-questions/writing-questions.controller.ts:39`: chỉ `task`, `type`, `limit`, `offset` | Ẩn |
| Lưu nháp tự động ở phòng viết | `app/open-draft.ts:5`: chỉ giữ trong bộ nhớ | Không hiện câu "đã lưu" |
| Tạm dừng đồng hồ | `essay-submission/writing-timer.tsx`: không có | Bỏ nút |
| Chèn collocation vào bài | `essay-submission/collocation-groups-view.tsx:24`: sao chép | Giữ sao chép |
| So với bài trước | `GradingResults.tsx:172`: chỉ khi vừa sửa lại bài | Ẩn |
| Lời nhận xét riêng của Mèo Cam | `contracts/grading-contracts.ts`: không có trường này | Câu mẫu theo tiêu chí thấp nhất |
| Gói Pro, danh sách chờ | `contracts/pricing-tiers.ts:38`: `available: false` | Không hiện |
| Gói B2B | `SubscriptionPlans.tsx:127`: chỉ có email | Một dòng liên hệ |
| Lời chứng thực, "60%" | Không có nguồn | Bỏ |
| Sáng/Tối | `ui/sonner.tsx:12` chỉ đọc | Làm mới, mục 2.7 |

## 7. Việc kèm theo

- Ba component không màn nào dùng: `recent-attempts-inline.tsx`, `grading-vocabulary-enhancements-section.tsx`, `grading-results-inline-errors-section.tsx`. Không cần làm lại giao diện; việc xóa để người khác quyết.
- `docs/design-guidelines.md` đang yêu cầu giao diện trung tính và "Do not add purple-first branding by default". Thiết kế mới dùng indigo, nên tài liệu cần cập nhật cùng đợt.
- Tệp dễ xung đột với `feat/better-auth`: `routes/_auth*`, `auth/*`, `account-menu.tsx`, `routes/__root.tsx`, `custom-profile-form.tsx`. Nên gộp nhánh auth trước, rồi áp phần trình bày lên trên.
- Thứ tự gợi ý: token và `ui/*`; khung app; kho đề và phòng viết; kết quả; tiến bộ và gói; các màn ở mục 4; nút Sáng/Tối cuối cùng.
