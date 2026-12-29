# Đề Xuất Redesign UI/UX — WriteBuddy

> **Bản mẫu tương tác:** `prototype/index.html` (chạy độc lập, không phụ thuộc CDN, hỗ trợ Light/Dark Mode & xem thử Desktop / iPad / Mobile).

---

## 1. Định hướng thẩm mỹ (Design Direction)

**Chủ đề:** *"Academic Precision meets Friendly Coaching"* (Chuẩn xác học thuật kết hợp đồng hành thân thiện).

- **Thoát khỏi giao diện đen-trắng `#030213` lạnh lẽo cũ:** Chuyển sang sắc **Indigo học thuật (`#4F46E5` / `#6366F1`)** làm màu thương hiệu chủ đạo — đồng nhất với biểu tượng chữ `W` của WriteBuddy và kính của mascot **Mèo Cam**.
- **Tối ưu cho đọc – viết dài giờ:** Nền sáng off-white dịu mắt (`#F8F9FC`) kết hợp thẻ trắng (`#FFFFFF`) và Dark Mode nền slate sâu (`#0B1120` / `#111827`), giúp sinh viên & người đi làm luyện viết buổi tối không mỏi mắt.
- **Mascot Mèo Cam có kiểm soát:** Giữ đúng nhận diện gốc (kính & vòng cổ indigo `#6366F1`, thẻ vàng `W` `#FFD93D`, bút đỏ `#EF4444`, viền navy `#1D3557`). Chỉ xuất hiện tại các điểm chạm tạo động lực (Hero demo, Coaching note ở trang Kết quả, Quy chế Full Test) — tránh làm giao diện bị rối hoặc trẻ con.

---

## 2. Hệ Design Tokens

### 2.1 Màu sắc nền & thương hiệu (Light / Dark)

| Nhóm Token | Light Mode | Dark Mode | Mục đích & Tương phản |
| :--- | :--- | :--- | :--- |
| Brand Primary | `#4F46E5` (hover `#4338CA`) | `#6366F1` (text accent `#818CF8`) | CTA chính, trạng thái active (≥ 6.2:1 với chữ trắng) |
| Canvas / Surface | `#F8F9FC` / `#FFFFFF` | `#0B1120` / `#111827` | Nền trang & thẻ nội dung |
| Subtle Surface / Border | `#F1F5F9` / `#E2E8F0` | `#1E293B` / `#243247` | Phân tầng không gian không cần bóng đậm |
| Ink Primary / Secondary | `#0F172A` / `#475569` | `#F8FAFC` / `#CBD5E1` | Tiêu đề & thân bài (≥ 7:1) |
| Ink Muted | `#64748B` | `#94A3B8` | Nhãn phụ, metadata (≥ 4.7:1, đạt WCAG AA) |
| Mascot Accent (Mèo Cam) | `#FFF7ED` / `#9A3412` (`#F97316`) | `rgba(249,115,22,0.14)` / `#FDBA74` | Điểm nhấn coaching có kiểm soát |

### 2.2 Bảng màu Semantic 4 tiêu chí IELTS (WCAG AA ≥ 4.5:1)

Mọi tiêu chí luôn đi kèm **Icon + Mã viết tắt (`TR/TA`, `CC`, `LR`, `GRA`) + Nhãn**, không bao giờ chỉ dựa vào màu sắc:

| Tiêu chí | Icon | Light (Text / Bg / Border) | Dark (Text / Bg / Border) |
| :--- | :---: | :--- | :--- |
| **TR / TA** (Task Response) | 🎯 | `#1D4ED8` / `#EFF6FF` / `#93C5FD` | `#93C5FD` / `rgba(37,99,235,0.18)` / `#3B82F6` |
| **CC** (Coherence & Cohesion) | 🔗 | `#6D28D9` / `#F5F3FF` / `#C4B5FD` | `#C4B5FD` / `rgba(124,58,237,0.18)` / `#8B5CF6` |
| **LR** (Lexical Resource) | 📚 | `#B45309` / `#FFFBEB` / `#FCD34D` | `#FCD34D` / `rgba(217,119,6,0.18)` / `#F59E0B` |
| **GRA** (Grammar Range & Acc.) | ⚖️ | `#BE123C` / `#FFF1F2` / `#FDA4AF` | `#FDA4AF` / `rgba(225,29,72,0.18)` / `#F43F5E` |

### 2.3 Typography & Spacing
- **UI Sans:** `Inter` / System UI (`14px` body, `12px` badge/label, `24–46px` headings với `letter-spacing: -0.02em`).
- **Essay Reading & Writing:** Font serif học thuật (`Georgia` / `Noto Serif`, `15.5–16px`, `line-height: 1.85–1.95`) tạo cảm giác đọc bài luận giấy thi thật, có nút `A- / A+` trong Focus Studio.
- **Số liệu:** `font-variant-numeric: tabular-nums` cho điểm Band, đồng hồ đếm ngược, số từ và giá tiền.
- **Hệ lưới & Khoảng cách:** Thang `4 / 8 / 12 / 16 / 20 / 24 / 32px`, bo góc `8px` (button/input), `12px` (sub-card), `16px` (main card).

---

## 3. Cải tiến UX Trước / Sau theo 6 màn hình cốt lõi

| Màn hình | Trạng thái cũ (Figma Make `#030213`) | Cải tiến trong Redesign mới |
| :--- | :--- | :--- |
| **1. Landing (`/`)** | Bố cục đơn giản, ít điểm nhấn thương hiệu, người dùng chưa thấy ngay chất lượng chấm bài. | Hero 2 cột với **Live Demo tương tác**: người dùng bấm trực tiếp vào lỗi gạch chân để thấy Mèo Cam sửa và gợi ý nâng từ vựng ngay trên trang chủ; phân nhóm rõ 3 chân dung người dùng Việt. |
| **2. Kho đề (`/questions`)** | Danh sách thẻ phẳng, thiếu ngữ cảnh mục tiêu cá nhân; Custom Checker tách rời cảm giác luồng chính. | **App Shell mới** có thanh chỉ số nhanh (Quota hôm nay, Mục tiêu Band, Chuỗi ngày học, Tiêu chí ưu tiên). Lọc theo dạng bài Task 1/2 & trạng thái đã làm. **Custom Checker** ẩn khung textarea khi đã chọn file và hiển thị thẻ file rõ ràng kèm nút gỡ; tab **Full Test 60'** nêu minh bạch quy chế Proctor & trọng số Task 2 gấp đôi. |
| **3. Phòng viết (`/submit`)** | Nhiều thành phần cạnh tranh thị giác, khó tối ưu khi cần tập trung viết trên màn hình nhỏ/iPad. | **Focus Studio 3 cột** với Topbar tối giản: đếm ngược có trạng thái cảnh báo 5 phút cuối, đếm từ trực tiếp theo chuẩn 150/250 từ, nút ẩn/hiện độc lập 2 panel phụ, **phóng to biểu đồ Task 1** (Lightbox), và **click-to-insert Collocations** ngay vào vị trí con trỏ. |
| **4. Kết quả (`/results`)** | Dễ bị ngợp bởi lượng văn bản phân tích dài; khó đối chiếu giữa lỗi trong bài và nhận xét từng tiêu chí. | **Hero Band + 4 thẻ tiêu chí** nhất quán màu sắc & biểu tượng, kèm ghi chú ngắn của Mèo Cam và banner Điểm mạnh / Cảnh báo thiếu từ. **Bố cục 2 cột đồng bộ 2 chiều**: bấm lỗi trên bài viết tự nhảy sang đúng tab tiêu chí bên phải (và ngược lại), tích hợp tab **Logic** và **Viết lại Band 8.0+ kèm 10 collocations**. |
| **5. Tiến bộ (`/tracking`)** | Chủ yếu hiển thị số liệu rời rạc, chưa gắn liền với hành động sửa lỗi tức thì. | Biểu đồ xu hướng Band theo thời gian (inline SVG kèm đường mục tiêu `7.0`), top lỗi hay lặp lại có mũi tên xu hướng + nhãn chữ, **Quick Drill tương tác trực tiếp** ngay cạnh biểu đồ để luyện sửa lỗi trong 2 phút, và bảng lịch sử bài nộp bấm xem lại nhanh. |
| **6. Gói dịch vụ (`/plans`)** | Chỉ có 2 thẻ tĩnh cơ bản, phần B2B mới là dòng link mailto nhỏ. | Tách rõ 2 đối tượng **Cá nhân (B2C)** và **Giáo viên / Trung tâm (B2B)**; giữ toggle Tháng/Năm minh bạch (tiết kiệm 30%), thanh toán VietQR rõ ràng, tuyệt đối không dùng đồng hồ đếm ngược tạo áp lực giả tạo. |

---

## 4. Các điểm cần anh Vinh chốt trước khi viết Spec triển khai

1. **Tỷ lệ xuất hiện của Mèo Cam trong ứng dụng:** Anh muốn Mèo Cam xuất hiện ở mức tinh tế như bản prototype hiện tại (Hero, Coaching note ở Results, Full Test) hay muốn mở rộng thêm ở các trạng thái trống (Empty state) và Onboarding?
2. **Font chữ cho trình soạn thảo & bài chấm:** Bản prototype đang dùng serif (`Georgia`) cho nội dung bài luận để tách biệt với UI sans-serif. Anh thích giữ phong cách **Editorial Serif** cho bài viết hay muốn dùng đồng nhất **Sans-serif (`Inter`)** giống giao diện thi IELTS trên máy tính (CD-IELTS)?
3. **Chính sách thiết bị di động:** Tài liệu cũ đang chặn điện thoại trên các màn hình app (`ProductDeviceGuard`). Bản prototype đã thiết kế responsive đầy đủ xuống `360px` — anh muốn cho phép **xem kết quả, tiến bộ, kho đề trên điện thoại** và chỉ khuyến nghị dùng máy tính/iPad khi vào **Phòng viết / Full Test**, hay giữ quy tắc chặn như cũ?
4. **Gói Pro (119k/tháng) & B2B:** Anh muốn giữ thẻ **Pro (Sắp ra mắt)** và tab **B2B (Trung tâm)** ngay trên trang `/plans` để thu thập danh sách quan tâm (waitlist/lead), hay chỉ hiển thị 2 gói đang bán thực tế là **Miễn phí** và **Premium**?
