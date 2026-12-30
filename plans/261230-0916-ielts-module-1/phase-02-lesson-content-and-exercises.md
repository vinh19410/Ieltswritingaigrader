# Phase 2: Nội dung và bộ bài tập

## Goal
Sáu bài học chạy từ đầu đến cuối trên một bộ component dùng chung, nội dung tách khỏi giao diện.

## Files to Create or Modify
- Create: `apps/web/src/app/learn/content/` (types, 6 file bài học, tasks, course map)
- Create: `apps/web/src/app/learn/sentence-marks.ts` (bộ tìm lỗi câu)
- Create: `apps/web/src/app/learn/exercises/*.tsx`, `lesson-player.tsx`, `lesson-session.ts`
- Create: `apps/web/public/mascot/*.svg` (6 dáng từ prototype), `public/fonts/PatrickHand-*.woff2` + giấy phép
- Create: `apps/web/test/learn-content.test.ts`, `learn-sentence-marks.test.ts`, `learn-lesson-session.test.ts`

## Lộ trình từng bài

| Bài | Các bước |
| --- | --- |
| 1.1 Giải mã 4 tiêu chí | cược band → tính trung bình → kéo cột → so hai đoạn → 8 thẻ ngộ nhận → bút đỏ 4 lỗi → viết câu đầu tiên → kết quả |
| 1.2 Câu phức, mệnh đề quan hệ | ôn lỗi cũ → chỗ nối đúng/sai → công thức → lắp mảnh nối → sửa câu của mình → kết quả |
| 1.3 Rút gọn, danh từ hoá | ôn → xếp cụm danh từ → rút gọn đúng/treo → công thức → lắp mệnh đề V-ing → sửa câu → kết quả |
| 1.4 Paraphrase ba tầng | ôn → giữ nghĩa/lệch nghĩa → thuộc tầng nào → công thức → chọn cụm từ → sửa câu → kết quả |
| 1.5 Văn phong, nói chừng mực | ôn → quá chắc/vừa/rào quá tay → thang độ chắc → bút đỏ → lắp từ → sửa câu → kết quả |
| 1.6 Tổng hợp có giờ | ôn → bút đỏ 120 giây → 5 bước tự rà trên bài chấm 1 → so band 6.0 và 7.5 → câu hoàn chỉnh → kết quả |

## Tasks & Steps

### Task 2.1 — Bộ tìm lỗi câu
- Chuyển `timLoi` của prototype sang TypeScript, giữ hành vi; test với câu mẫu, câu band 7.5, câu có although/which/who/however.
- Verify: `pnpm --filter @writebuddy/web test` exits 0.

### Task 2.2 — Nội dung
- Test đỏ trước: mã câu trong nội dung khớp đúng `LEARN_LESSON_ITEMS`; mỗi câu lựa chọn có đúng một đáp án; mọi trích dẫn nằm nguyên văn trong đoạn; câu xếp từ ghép lại đúng đáp án; số band trong Bài 1.1 khớp `calculateOverallBand`.
- Verify: như trên.

### Task 2.3 — Bài tập và trình chạy bài
- Mỗi loại bài tập một file dưới 200 dòng, chỉ dùng token màu, chuỗi giao diện qua i18n `learn`.
- Điểm chỉ ghi lần trả lời đầu. Bước dở lưu `localStorage` theo tài khoản và bài, hỏng thì bắt đầu lại từ đầu bài.
- Verify: như trên + `no-hardcoded-palette`, `i18n-locale-parity` xanh.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output, with secrets, tokens and personal
  data redacted and each redaction named,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
