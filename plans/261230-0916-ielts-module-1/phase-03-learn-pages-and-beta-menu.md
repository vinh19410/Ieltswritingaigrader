# Phase 3: Trang Học viết, bài chấm và menu Beta

## Goal
Học viên đi được từ menu tới hết module.

## Files to Create or Modify
- Create routes: `_app/learn.tsx`, `_fullscreen/learn.lesson.$lessonId.tsx`, `_fullscreen/learn.task.$taskId.tsx`
- Create: `app/learn/module-home.tsx`, `course-map.tsx`, `module-gate.tsx`, `module-complete.tsx`, `draft-studio.tsx`, `draft-report.tsx`, `quota-dialog.tsx`, `learn-queries.ts`
- Modify: `app-section-routes.ts`, `app-sidebar-menu.tsx`, `_fullscreen.tsx` (nút quay lại về `/learn`), `api-client.ts`, `public/_redirects`, i18n `nav` + `learn` (vi, en)

## Tasks & Steps

### Task 3.1 — Menu và badge
- Test đỏ trước: sidebar có "Học viết" và "Beta"; `/learn` tô sáng mục này.
- Verify: `pnpm --filter @writebuddy/web test` exits 0.

### Task 3.2 — Trang module và bản đồ khoá
- Tab "Module 1" và "Cả khoá" (`?view=course`). Có trạng thái đang tải, lỗi có nút thử lại.

### Task 3.3 — Bài chấm
- Đồng hồ 22 phút ở bài chấm 2, chạy từ chữ đầu tiên, hết giờ chỉ nhắc chứ không khoá. Đếm từ. Tắt kiểm tra chính tả.
- Bản nháp đang viết lưu ở trình duyệt, đăng ký với `useOpenEditor`. Mất phản hồi: tải lại tiến độ, nếu bản nháp đã chấm xong thì hiện luôn.
- Verify: test web xanh; e2e ở Phase 4.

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
