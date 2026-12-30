---
title: "Chọn cách viết bài: từng phần hoặc viết tự do"
description: "Học viên chọn viết trong bốn ô theo phần hoặc một ô trống; đổi qua lại không mất chữ và lựa chọn được nhớ trên máy."
status: completed
priority: P2
effort: "2h"
tags: [web, writing-room]
created: 2026-12-30
issue: 368
---

# Chọn cách viết bài: từng phần hoặc viết tự do

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/368 · Mode: beta (`develop`) · Route: feature · Base: `ba411fbf`

## Kết quả cần có

Trong phòng viết (`/submit/$questionId`), học viên chọn một trong hai cách hiển thị chỗ viết bài: **Từng phần** (bốn ô như hiện nay) hoặc **Tự do** (một ô, gõ liền mạch, không phải chuyển ô).

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Chế độ tự do là mảng `sections` có đúng một phần tử, id `essay` | Đếm từ, giới hạn ký tự, nộp bài, bài mẫu và viết lại vẫn dùng một đường code. API nhận một chuỗi như cũ |
| Mặc định là "Từng phần" | Không đổi gì với người dùng hiện tại nếu họ không chọn |
| Nhớ lựa chọn trong `localStorage` (`wb_essay_view_mode`) | Sở thích hiển thị, không cần API hay D1. Đọc hoặc ghi lỗi thì dùng mặc định |
| Từng phần sang tự do: nối các phần có chữ bằng một dòng trống | Phần chưa viết không để lại khoảng trống. Khác `joinEssaySections`: hàm đó giữ cả ô trống nên không dùng lại được |
| Tự do sang từng phần: tách theo dòng trống; không có dòng trống thì tách theo xuống dòng | Nhiều người chỉ bấm Enter một lần giữa hai đoạn |
| Dư đoạn thì đoạn dư nằm ở thân bài cuối, đoạn cuối vẫn vào Kết bài (Task 2) | Bài Task 2 năm đoạn rất phổ biến |
| Bốn đoạn trở xuống thì xếp lần lượt theo thứ tự ô, kể cả khi thiếu Kết bài | Học viên có thể đang viết dở, không đoán được đoạn cuối đã là kết bài hay chưa |
| Đổi rồi đổi lại mà nội dung không khác thì trả đúng nội dung cũ của từng ô. So theo nội dung, không theo tham chiếu mảng | Tắt bài mẫu tạo mảng mới dù chữ không đổi. Bài viết dở (ví dụ bỏ trống Mở bài) không bị xô lệch khi học viên chỉ xem thử |
| Bài mẫu luôn hiển thị từng phần và nút chọn ẩn đi khi đang xem bài mẫu | Nhãn từng phần giúp học bố cục. Tắt bài mẫu thì bài của học viên về đúng cách viết đã chọn |
| Khóa nút chọn khi đang chấm | Bài đã gửi không được đổi trong lúc chờ |

## Ngoài phạm vi

Full Test và đề tự nhập (đã là một ô trống), đồng bộ lựa chọn giữa các máy hoặc các tab đang mở, định dạng văn bản, lưu nháp. Viết lại và chấm lại Task 2 của Full Test dùng chung phòng viết nên cũng có nút chọn.

## Rủi ro

- Mất chữ khi đổi chế độ là lỗi nặng nhất: test phải so từng từ trước và sau khi đổi.
- Lần viết lại có thể nhận `sections` của chế độ khác với lựa chọn hiện tại: chuyển đổi khi mở.
- Tự do sang từng phần có thể dài thêm vài ký tự (xuống dòng thành dòng trống). Bài sát 5.000 ký tự có thể bị khóa nộp kèm thông báo sẵn có; không mất chữ.
- `localStorage` chỉ chứa lựa chọn, không chứa bài viết.
- **Quay lại:** revert PR. Không có thay đổi dữ liệu.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Chọn cách viết bài](./phase-01-essay-view-mode.md) | Completed |

## Tiêu chí nghiệm thu

- [x] Phòng viết có nút chọn "Từng phần" và "Tự do"; mặc định là "Từng phần" với bốn ô như trước.
- [x] "Tự do" hiện một ô, tổng số từ và mức tối thiểu vẫn đúng, nộp được bài.
- [x] Đổi qua lại không mất từ nào; đổi rồi đổi lại khi chưa sửa thì từng ô như cũ.
- [x] Mở lại trang vẫn giữ lựa chọn; không đọc hay ghi được khóa `wb_essay_view_mode` thì phòng viết vẫn chạy.
- [x] Xem bài mẫu rồi tắt thì bài đang viết tự do còn nguyên.
- [x] Đổi sang tự do, bật rồi tắt bài mẫu, đổi lại: từng ô như cũ. Tải bài mẫu lỗi thì bài tự do còn nguyên.
- [x] Ở 1180×820 thanh công cụ không xuống thêm hàng.
- [x] Viết lại sau khi chấm mở đúng bài theo cách viết đã chọn.

<!-- slug: essay-view-mode -->
