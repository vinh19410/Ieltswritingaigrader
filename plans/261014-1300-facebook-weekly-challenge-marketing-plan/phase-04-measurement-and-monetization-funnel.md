# Phase 04: Đo Lường, Dự Phòng & Phễu Kiếm Tiền Dài Hạn (Monetization Funnel)

## Liên Kết Ngữ Cảnh
- Tổng quan kế hoạch: [plan.md](./plan.md)
- Định vị marketing tổng thể: `docs/marketing-overview.md`
- Trang quản trị hệ thống: `/admin` (Usage/Cost, Users, Submissions)

## Tổng Quan
- **Ưu tiên:** P2
- **Trạng thái:** Pending
- **Thời lượng ước tính:** 1.0 giờ (Theo dõi hàng ngày & tổng kết tối 17/10/2026)
- **Mục tiêu:** Đo lường cả chỉ số bề mặt trên Facebook (100% nhiệm vụ tuần) lẫn chỉ số kinh doanh cốt lõi của WriteBuddy (lượt đăng ký & chấm bài tại `https://writebuddy.io.vn`), đồng thời xây dựng nền tảng cho trọng tâm *"Kiếm nhiều tiền hơn từ nội dung của tôi"*.

## 1. Bảng Chỉ Số Đo Lường (KPI Scorecard)

| Nhóm chỉ số | Chỉ số cụ thể | Mức tối thiểu (Đạt nhiệm vụ FB) | Mức mục tiêu (Target 4 ngày) | Cách kiểm tra |
|---|---|---|---|---|
| **Facebook Weekly Challenge** | Tiến độ nhiệm vụ tuần | 100% (5/5 hạng mục) | 100% trước tối 15/10 | Bảng điều khiển chuyên nghiệp FB |
| **Facebook Reels** | Số Reels công khai mới | +2 Reels (tổng 3/3) | +2 Reels, mỗi Reel >300 plays | Tab Reels / Insights |
| **Facebook Followers** | Người theo dõi mới | +3 người theo dõi | +15 đến +30 người theo dõi | Professional Dashboard |
| **WriteBuddy Product Funnel** | Người dùng mới đăng ký | 10 users | 30+ users mới | `/admin` (Users directory & Discord webhook notification) |
| **WriteBuddy Engagement** | Lượt nộp bài chấm (Submissions) | 20 bài | 50+ bài chấm mới | `/admin` (Usage/Cost & Submissions count) |

## 2. Kết Nối Giữa "Nội Dung Facebook" Và "Kiếm Tiền Cho WriteBuddy"

Trọng tâm tuần bạn chọn trên Facebook là **"Kiếm nhiều tiền hơn từ nội dung của tôi"**. Để nội dung thực sự ra tiền trong các tuần tiếp theo, phễu chuyển đổi hoạt động theo 3 bước:

```
[Facebook Reels & Bài viết gốc]
       │ (Hook: Giải thích lỗi tiếng Việt + Viết lại từ chính bài của bạn)
       ▼
[Follower trang Facebook + Truy cập https://writebuddy.io.vn]
       │ (Lead Magnet: Hiện đang MIỄN PHÍ, không giới hạn lượt chấm)
       ▼
[User đăng ký qua Clerk + Nhận Email báo cáo chấm tự động (FR16)]
       │ (Lưu lịch sử bài chấm, tạo thói quen luyện Full Test 60 phút)
       ▼
[Chuyển đổi sang gói trả phí Premium (59k/tháng) / Pro (119k/tháng) khi bật Paywall]
```

### Đòn bẩy giữ chân tự động đã có sẵn trong sản phẩm (Product-Led Retention):
- Ngay khi người dùng từ Facebook vào chấm 1 bài trên `writebuddy.io.vn`, hệ thống API tự động gửi **Email báo cáo kết quả chấm kèm deep link `/submissions/{id}`** (FR16) và bắn thông báo user mới về **Discord** (`260930-2015-discord-new-user-notification`).
- Người dùng có thể bấm **Chia sẻ bài chấm (Share submission)** (FR13) lên lại Facebook hoặc nhóm học tập để bạn bè vào bình luận, tạo vòng lặp lan truyền (Viral Loop) tự nhiên.

## 3. Quản Trị Rủi Ro & Phương Án Xử Lý (Risk Mitigation)

| Rủi ro có thể xảy ra | Dấu hiệu nhận biết | Hành động khắc phục tức thời |
|---|---|---|
| **Đăng Reel nhưng bộ đếm vẫn đứng ở 1/3** | Sau 30 phút đăng Reel #2 vẫn báo 1/3 | Kiểm tra ngay quyền riêng tư của Reel (phải là **Công khai / Public**, không phải Bạn bè). Nếu đăng từ Meta Business Suite trên máy tính bị trễ đồng bộ, hãy đăng Reel trực tiếp từ ứng dụng Facebook trên điện thoại. |
| **Có người bấm Like bài viết nhưng bộ đếm Follower vẫn 0/3** | Người xem chỉ thả Like bài chứ chưa bấm Follow trang | Vào danh sách người thả cảm xúc bài viết → bấm nút **Mời (Invite)** từng người; đồng thời nhờ 3 người bạn thân bấm Follow trực tiếp trên trang để thông chốt bộ đếm. |
| **Tài khoản bị cảnh báo "Nội dung không nguyên gốc"** | Trong mục Kiếm tiền hiện cảnh báo vàng/đỏ | Chỉ sử dụng video tự quay màn hình `writebuddy.io.vn` hoặc bản render sạch từ repo (`writebuddy-intro-v3.mp4`), tuyệt đối không lấy video có sẵn trên TikTok/mạng xã hội khác đăng lại. |
