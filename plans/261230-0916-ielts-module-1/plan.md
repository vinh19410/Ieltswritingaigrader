---
title: "Học viết: Module 1 chạy thử (beta)"
description: "Mục Học viết (Beta) với 6 bài học tương tác, 2 bài chấm AI, tiến độ lưu trên server và bản đồ cả khoá."
status: in-progress
priority: P2
effort: "2d"
tags: [web, api-worker, d1, learning, beta]
created: 2026-12-30
issue: 370
---

# Học viết: Module 1 chạy thử (beta)

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/370 · Mode: beta (`develop`) · Route: feature · Base: `ba411fbf`

Nguồn: giáo trình "IELTS Academic Writing 5.0 → 7.0+" (Module 1, tuần 1–2) và prototype "Học viết", cả hai do người dùng đưa. Prototype quyết định cách tương tác và giọng văn; giáo trình quyết định mục tiêu và nội dung.

## Kết quả cần có

Học viên đăng nhập thấy "Học viết" có badge "Beta" ngay cạnh trong menu, mở ra và học trọn Module 1: 6 bài học, 2 bài chấm, đổi máy vẫn còn tiến độ.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Tiến độ, câu của học viên và các bản nháp nằm ở D1; chỉ bước đang làm dở nằm ở trình duyệt | Chạy thử với người thật thì mất tiến độ khi đổi máy là hỏng. Bước dở dang không đáng một request mỗi cú bấm |
| Bài chấm dùng endpoint riêng, trả lời đồng bộ, không ghi vào `essays` | Bài chỉ có một đoạn 100–140 từ. Đưa vào luồng Task 2 sẽ bị trừ vì thiếu kết bài, rồi kéo tụt "Band hiện tại" và làm bẩn Lịch sử bài nộp |
| Mỗi lần chấm trừ 1 lượt trong hạn mức ngày; chấm lỗi thì trả lại | Đúng prototype ("Còn 3/3 lượt chấm", màn hình hết lượt). Đánh đổi: hai bài × hai bản nháp = 4 lượt, nhiều hơn 3 lượt miễn phí một ngày |
| Bản nháp "đang chấm" ghi vào D1 trước khi trừ lượt và gọi AI | Mất kết nối hay gửi lại không mất lượt, không trừ hai lần. Worker chết giữa chừng thì lần đọc sau trả lượt |
| AI có gạch lỗi mà không trích được chữ nào trong bài: coi là chấm hỏng, trả lượt | Nếu coi là bài sạch thì bài sau mở sai |
| Bài sau mở khi bài trước **xong**; mốc 80% chỉ xét ở cửa sang Module 2 | Theo prototype. Giáo trình ghi 80% cho từng bài; làm lại bài để nâng điểm vẫn được |
| AI chỉ gạch tối đa 5 lỗi, gắn với bài học, không viết lại hộ | Giáo trình: học viên tự sửa thành Draft 2 |
| Trong một lượt học, điểm tính lần trả lời đầu; ôn lại hoặc học lại bài mà đúng thì lỗi cũ được xoá | Đúng prototype, và là lối đi cho người dưới 80%. Mẫu số là mọi câu của các bài đã xong |
| Làm tròn band theo `calculateOverallBand` của app: 6.25 → 6.5 | Prototype ghi 6.25 → 6.0, trái với bộ chấm của app và quy tắc IELTS. Số liệu hai câu đố ở Bài 1.1 đổi theo |
| Module 2–4 chỉ hiện trên bản đồ với nhãn "Sắp ra mắt"; ngày về đích chỉ tính cho Module 1 | Chưa có nội dung thì không hứa ngày |
| Nhắc học qua email dùng hàng đợi sẵn có với `delaySeconds`, gửi nối tiếp khi quá 12 giờ | Không cần thêm cron hay cấu hình deploy. Trễ quá 2 giờ thì bỏ; hai email cách nhau ít nhất 10 giờ |
| Không thêm flag; badge Beta là đủ. Production chỉ nhận khi bấm Deploy production | Người dùng yêu cầu hiện menu. Production chưa mở cho người dùng. **Lần deploy production kế tiếp sẽ mang theo mục này**: nêu rõ trong báo cáo |
| Nội dung bài học chỉ có tiếng Việt; khung giao diện có cả vi và en | Giáo trình dạy bằng tiếng Việt |

## Ngoài phạm vi

Nội dung Module 2–4, video, PDF tải về, giảng viên chấm vòng 2, trang quản trị nội dung khoá học, sửa API cũ `apps/api`.
Phần tóm tắt cuối bài thay cho PDF Cheat Sheet; bước "Công thức" thay cho video.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Hợp đồng dữ liệu, D1 và API](./phase-01-contracts-d1-api.md) | Completed |
| 2 | [Phase 2: Nội dung và bộ bài tập](./phase-02-lesson-content-and-exercises.md) | Completed |
| 3 | [Phase 3: Trang Học viết, bài chấm và menu Beta](./phase-03-learn-pages-and-beta-menu.md) | Completed |
| 4 | [Phase 4: E2E, tài liệu và bằng chứng](./phase-04-e2e-docs-proof.md) | In progress |

## Tiêu chí nghiệm thu

- [ ] AC1: Menu có "Học viết" với badge "Beta" cạnh chữ, trên desktop và trong ngăn kéo điện thoại; `/learn` mở trực tiếp được (không 404).
- [ ] AC2: Đủ 6 bài học, mỗi bài làm được từ đầu đến màn hình kết quả; bài sau mở khi bài trước xong.
- [ ] AC3: Tiến độ, điểm bài tập và câu của học viên còn nguyên sau khi tải lại và khi đăng nhập ở máy khác; bước dở dang còn sau khi tải lại.
- [ ] AC4: Hai bài chấm gọi AI thật, trả 4 tiêu chí và tối đa 5 lỗi có trích đúng nguyên văn, so được các bản nháp; trừ 1 lượt mỗi lần, hoàn lượt khi lỗi.
- [ ] AC5: Hết lượt thì hiện màn hình giữ bản nháp và giờ có lượt lại; có lối sang `/plans` khi tài khoản đang ở gói miễn phí và paywall bật; bài chấm không xuất hiện ở Lịch sử bài nộp hay Tiến bộ.
- [ ] AC6: "Cửa sang Module 2" tính đúng 4 điều kiện: bài tập ≥ 80%, nộp 2 bài chấm, đã sửa sau khi chấm (hoặc bản đầu không có lỗi nào), ngữ pháp tốt nhất ở bài chấm 2 ≥ 6.0.
- [ ] AC7: Chọn giờ nhắc thì có đúng một email; đổi giờ hoặc đã học thì email cũ không gửi.
- [ ] AC8: Dùng được trên 390px, 820px, 1440px, sáng và tối, bàn phím; không cuộn ngang.
- [ ] AC9: `pnpm test:ci` và e2e xanh.

## Rủi ro và quay lại

- Migration `0002` chỉ thêm bảng. Revert code không cần gỡ bảng. Nhánh khác có thể cũng tạo `0002`: ai merge sau thì sinh lại.
- Bộ tìm lỗi câu bằng luật có thể báo nhầm. Nó chỉ gợi ý; không bước nào bắt học viên kẹt lại vì nó (sau 2 lần thử có lối đi tiếp).
- AI trả lời chậm hoặc mất kết nối: bản nháp giữ ở trình duyệt; gửi lại cùng số bản nháp và cùng nội dung không bị trừ lượt lần hai khi bản đó đã chấm xong.
- **Quay lại:** revert PR rồi deploy staging.

<!-- slug: ielts-module-1 -->
