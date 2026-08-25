---
title: "Ship: admin feedback detail + status toggle"
date: 2026-08-25
summary: "Issue #245: /admin/feedback dialog chi tiết + toggle pending↔processed + filter All/Pending/Processed; $or nuốt legacy docs, ObjectId tường minh (driver v7), red-team 8/9 fix, 1 accepted-risk; contracts 128/128, api 1098/1098, web 254/254, typecheck 5/5; smoke deferred beta."
---

# Ship: admin feedback detail + status toggle

**Ngày**: 2026-08-25 21:10
**Severity**: Low (feature ship sạch, không sự cố — nhưng vài bẫy đáng ghi lại)
**Component**: Admin UI `/admin/feedback` + feedback status API
**Trạng thái**: Resolved — nhánh `feat/admin-feedback-detail-status-toggle` (issue #245, plan `plans/260825-2002-admin-feedback-detail-and-status-toggle/`)

## Đã ship gì

Inbox `/admin/feedback`: dialog xem chi tiết feedback, toggle pending↔processed ngay trong dialog, filter All/Pending/Processed cho danh sách. Admin-only, không đụng surface user.

## Quyết định kỹ thuật

1. **Filter "Pending" là `$or` nuốt cả docs không có `status` (`$exists: false`) lẫn `status: null`** — feedback tạo trước lần deploy này không có trường này; lọc `status: 'pending'` thuần thì legacy docs biến mất khỏi inbox ngay sau deploy. Filter share giữa find và count để total và pagination luôn khớp list.
2. **`new ObjectId(id)` tường minh trong repository** — driver v7 không tự cast string→ObjectId trong query. Quên cái này query trả về rỗng im lặng, không báo lỗi — viết tường minh để người sau khỏi ngồi debug nửa giờ.
3. **`FeedbackDocument.status` optional trong type** — nói thật với type system rằng DB đang có docs thiếu trường, thay vì giả vờ luôn có rồi `!` khắp nơi.
4. **Normalize helper `undefined → 'pending'` ở biên đọc API** — chống deploy-skew: code mới chạy trên data cũ trong cửa sổ deploy. Normalize một lần ở nguồn, không rải rác từng client component.
5. **Dialog cập nhật snapshot từ response của mutation trong `onSuccess`** — dùng data server vừa trả thay vì refetch hay optimistic guess; không có cửa sổ state lệch.
6. **Filter Select đặt ngoài Card bị data-gate** — repo không dùng `placeholderData`, nên Select nằm trong Card chờ data thì admin không đổi filter được lúc list đang load. Đưa ra ngoài, UI luôn tương tác được.
7. **Clamp page khi `page > totalPages`** — filter Pending co danh sách lại; đứng trang 5 rồi lọc ra 1 trang mà không clamp là công thức trắng trang.
8. **Guard-wiring metadata test trên AdminController** theo precedent sẵn của repo — test hành vi route thật, không test implementation detail.

## Red-team gate

2 reviewer song song: 9 findings sau dedup, 8 đã fix, 1 accepted-risk. Giá nhất: kongming checkpoint bắt được **GET quên forward `status` param** ngay TRƯỚC khi code — sửa trên paper rẻ hơn sửa trong code rất nhiều.

## Rủi ro đã chấp nhận

Toggle là **last-write-wins, không CAS**. Hai admin bấm cùng lúc thì lần sau thắng. Chấp nhận vì đây là pattern toggle hiện có của repo, stakes thấp (admin-only, không đụng dữ liệu AI sinh), thêm CAS cho tính năng này là over-engineering.

## Verify

Contracts 128/128, API 1098/1098, web 254/254, typecheck 5/5 sạch. Manual browser smoke **deferred đến beta deploy** — cần Clerk admin + dev Mongo mới vào được `/admin/feedback`; không có môi trường đó ở worktree local nên không giả vờ đã smoke.

## Next Steps

- Beta deploy xong: smoke dialog mở → toggle → filter phản ánh đúng, đặc biệt trên feedback legacy (không có `status`).
- Nếu thật sự có >1 admin thao tác feedback cùng lúc, cân nhắc CAS cho toggle.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
