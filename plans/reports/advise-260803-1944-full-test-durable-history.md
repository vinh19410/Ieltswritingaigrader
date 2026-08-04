# Advise: Milestone tiếp theo — Full Test durable history

Date: 2026-08-03 | Version base: v0.0.35 | Branch: develop

## Input
"Milestone tiếp theo cần đạt được là gì?" → interview chốt: mục tiêu = hoàn thiện sản phẩm core (đã có feedback thật), core gap top = **Full Test durable history**, scope = **tối thiểu, tái dùng hạ tầng**.

## Phát hiện scout (verified)
- Server ĐÃ persist Full Test: mỗi Task1/Task2 lưu thành `submission` (có `submissionId`); collection `full_test_sessions` nối `task1SubmissionId`+`task2SubmissionId`, scope `userId`, có index; `FullTestSessionService.findOwned()` dựng lại cặp; auto-email key theo `sessionId`.
- Gap thật = lớp đọc/hiển thị, KHÔNG phải persistence từ đầu.
- Web results view đọc từ Zustand (mất khi đóng tab); chưa có endpoint list/detail session; lịch sử chưa gộp cặp.
- Band math sẵn: `packages/contracts/src/full-test-band.ts` (`fullTestOverallBand`, double-weight Task 2).

## Reframing (confirmed)
- Vấn đề: Full Test đã chấm & lưu bền nhưng user không xem lại được sau khi đóng tab (UI đọc browser state); lịch sử không hiện Full Test như cặp.
- Yêu cầu: (1) API list sessions; (2) API detail rebuild cặp; (3) web history hiện cặp + overall band; (4) results view đọc theo `sessionId` deep-link.
- Non-goals: resume giữa chừng; analytics Full Test riêng; teacher/cohort.
- Constraints: tái dùng submissions/full_test_sessions/fullTestOverallBand; không Redis/replica/migrate; YAGNI.

## Verdict
Milestone ~70% xong ở tầng dữ liệu → chỉ cần finish read/surface. Nhỏ, chắc chắn cao. Lưu ý: không kéo user mới; cân nhắc beta mỏng song song để validate bằng user thật (quyết định của user).

## Lộ trình đề xuất
- Phase A (ship riêng, ~v0.0.36): contracts detail → `GET /full-test-sessions/:id` → web results đọc `sessionId` → email CTA trỏ trang session. Giải quyết "đóng tab mất kết quả".
- Phase B: `GET /full-test-sessions` list + entry lịch sử gộp cặp + quyết định ẩn/nhãn task lẻ.

## Không nên
- Resume giữa chừng, analytics riêng, collection mới/migrate, nhân đôi band math, Redis/replica.

## Trade-offs
- Wrinkle: submission task lẻ của Full Test có thể đã hiện lẻ trong lịch sử → phải quyết ẩn hay gắn nhãn (thuộc Phase B).
- An toàn nhưng không tăng trưởng.

## Work checklist
- [ ] Contracts: `fullTestSessionDetailSchema` + `fullTestSessionListItemSchema` (reuse `fullTestOverallBand`).
- [ ] API `GET /full-test-sessions/:id` (findOwned + rebuild từ submission-query-helpers, scope userId).
- [ ] API `GET /full-test-sessions` list paginated theo userId.
- [ ] Web `/full-test/results?sessionId=` fetch server, Zustand fallback.
- [ ] Web history entry Full Test (nhãn cặp + overall band); task lẻ Task1/Task2 GẮN NHÃN "Full Test" (không ẩn), có thể link về session gộp.
- [ ] Email CTA trỏ trang session gộp.
- [ ] Tests service list/detail + owner-scope không leak.

## Success metrics
- Mở lại `/full-test/results?sessionId=X` sau khi đóng tab → đủ cặp + overall band (không cần browser state).
- `GET /full-test-sessions/:id` của user khác → không leak (test pass).
- API overall band == `fullTestOverallBand(task1,task2)` (unit test).
- Lịch sử: mỗi lần thi Full Test = 1 dòng cặp, không phải 2 dòng lẻ.
- `pnpm test` + `pnpm run typecheck` xanh.

## Decisions (resolved 2026-08-03)
- Task lẻ Task1/Task2 của Full Test: **GẮN NHÃN "Full Test"** trong lịch sử (không ẩn); ưu tiên cho link về trang session gộp.
- Beta mỏng song song: **KHÔNG** — tập trung hoàn thiện core trước.

## Unresolved questions
- (none)
