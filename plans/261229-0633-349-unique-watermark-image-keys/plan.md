---
title: "Xoá watermark không còn ghi đè ảnh đề"
description: "Ảnh đã xoá watermark có địa chỉ mới, lần crawl sau không đưa ảnh cũ trở lại, và admin được hỏi trước khi đề đang published phải tạo lại nội dung AI."
status: completed
priority: P3
effort: "2h"
tags: [api-worker, web, admin, bugfix]
created: 2026-12-29
issue: 349
---

# Xoá watermark không còn ghi đè ảnh đề

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/349 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân

- `runLoadWatermarkQuestionStep` (`apps/api-worker/src/workflows/remove-watermark-workflow.ts:62`) trả lại đúng khoá R2 của ảnh đang dùng. Ảnh chưa nằm trên R2 thì dùng khoá cố định `{assetId}.png` hoặc `manual/{questionId}.png`. `R2_BUCKET.put` ghi đè tệp đó, địa chỉ không đổi, nên cache trả ảnh cũ tối đa 4 giờ.
- Nội dung Task 1 được coi là còn đúng khi địa chỉ ảnh khớp (`packages/domain/src/writing-questions/task1-visual-inventory.ts:111`), nên ghi đè cũng không làm nội dung cũ hết hạn.

## Rủi ro mới nếu chỉ đổi khoá

Crawler gửi địa chỉ `writing-questions/{assetId}.png` cho mỗi đề (`apps/api/src/commands/internal-api-repository.ts:50`). Xoá watermark không đổi `contentHash`, nên lần crawl sau vẫn khớp đúng đề đó, và `PRESERVE_R2_IMAGE_URL_SQL` (`apps/api-worker/src/routes/internal/writing-questions-batch.ts:19`) chỉ giữ ảnh đang có khi ảnh gửi tới nằm trên YouPass. Kết quả: ảnh cũ quay lại. Trước đây không lộ ra vì hai bên dùng chung một khoá.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Khoá mới `writing-questions/manual/<questionId>-<uuid>.png`, dùng chung hàm với việc tải ảnh lên | Cùng quy tắc với #336 |
| Tạo khoá trong bước `load-question` | Workflows lưu kết quả bước, chạy lại không sinh thêm khoá |
| Crawl giữ ảnh đang có nếu nằm dưới `/writing-questions/manual/` | Thư mục này chỉ chứa ảnh do admin làm; ảnh của crawler vẫn cập nhật như cũ |
| Nội dung AI hết hạn khi ảnh đổi, kèm cảnh báo | Issue đề nghị; giữ nội dung cũ sẽ sai khi lần xử lý trước làm hỏng số liệu |
| Hỏi trước khi chạy, không báo sau | Thao tác dài tới 3–4 phút, trình duyệt có thể báo lỗi trong khi máy chủ đã xong, khi đó cảnh báo sau sẽ không hiện |
| Chỉ hỏi khi đề published và ảnh mới làm hết hạn nội dung AI đang dùng được: Task 1 là bất kỳ nội dung nào, Task 2 chỉ bài mẫu | Địa chỉ ảnh nằm trong hash nguồn của bài mẫu ở cả hai task (`packages/domain/src/ielts-writing-framework/sample-source-identity.ts:39`) |
| So khớp ảnh `manual/` bằng đường dẫn, không ghép `R2_PUBLIC_URL` | D1 giới hạn mẫu `LIKE` ở 50 byte |
| Dùng `window.confirm` | Cùng form đã dùng cho việc đổi Task |
| Bỏ `?v=` ở ảnh xem trước | Chỉ có để né việc trùng địa chỉ |

## Hệ quả đã chấp nhận

- Mỗi lần xoá watermark để lại một tệp trên R2. Ảnh cũ vẫn mở được bằng địa chỉ cũ.
- Trang mở từ trước có thể không hỏi, nếu sau đó người khác publish đề hoặc khách truy cập vừa làm AI tạo nội dung.
- Xoá watermark trả 400 nếu mã câu hỏi có ký tự ngoài `A-Za-z0-9_-`, giống việc tải ảnh lên. Mã do hệ thống sinh luôn hợp lệ.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Khoá mới, crawl và cảnh báo](./phase-01-new-key-crawl-and-warning.md) | Completed |

## Success Criteria

- [x] Xoá watermark hai lần cho cùng đề cho hai địa chỉ khác nhau; các tệp có trước còn nguyên byte.
- [x] Sau khi xoá watermark, crawl lại đề đó không đổi ảnh; ảnh của crawler vẫn cập nhật như cũ.
- [x] Đề published có nội dung AI sẽ hết hạn: hỏi trước; bấm Hủy thì không gọi API.
- [x] Đề nháp hoặc không có nội dung AI nào hết hạn: chạy ngay như cũ.
- [ ] CI và `Deploy staging` xanh sau khi merge.

## Non-goals

- API cũ `apps/api`; dọn tệp cũ trên R2; đổi quy tắc `contentHash`.
- Ảnh được thay trong lúc đang xoá watermark bị kết quả xử lý ghi đè trong D1: có từ trước.

## Red Team Review

Một người phản biện độc lập, 29/12/2026: 0 High, 0 Medium, 3 Low. Mô phỏng câu upsert bằng SQLite xác nhận crawl đưa ảnh cũ trở lại nếu không có nhánh mới.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Low | Cờ `has*` ở trang có thể đã cũ | Ghi vào hệ quả đã chấp nhận |
| Low | Bộ e2e trả cứng 502 và không có cờ `has*` | Cho từng ca tự đặt, mặc định như cũ |
| Low | `parseYoupassAssetId` hết nơi dùng; một chú thích và một dòng changelog thành sai | Thêm vào Task 1.2 và 1.5 |

## Validation Log

### Session 1 — 29/12/2026
- Hai người đọc độc lập đối chiếu các dẫn chứng `file:line` với mã. Failed: 1, đã sửa: Task 2 có ảnh và bài mẫu cũng phải tạo lại bài mẫu.
- Cố vấn `kongming`: GO.
- Câu hỏi cho người dùng: không có. Issue đã đề nghị tên tệp mới kèm cảnh báo.
- Whole-plan sweep: không còn mâu thuẫn giữa `plan.md` và phase.

### Trước khi ship — 29/12/2026
- `pnpm test`, `pnpm run check`, release guards và `lint:d1-migrations` đạt. 6 kịch bản Chromium đạt hai lần liên tiếp; ở lần chạy đầu, hai ca hết giờ vì chạy cùng lúc với test toàn repo.
- Review độc lập: 0 Critical, 0 Important, 1 Minor (câu hỏi nói quá với Task 2), đã sửa.
