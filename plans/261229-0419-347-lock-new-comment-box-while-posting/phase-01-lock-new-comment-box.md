---
phase: 1
title: "Khóa ô viết bình luận mới"
status: completed
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Khóa ô viết bình luận mới

## Goal
Ô viết bình luận mới không nhận chữ khi request gửi chưa xong, và dùng lại được ngay khi gửi xong.

## Files to Create / Modify
- Create: `apps/web/test/shared-comment-create.test.tsx`
- Modify: `apps/web/src/app/components/shared-comments-section.tsx`
- Modify: `docs/project-changelog.md`

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: bốn test mô tả hành vi mong muốn, chạy trên component thật với `fetch` giả lập.
- Target files: `apps/web/test/shared-comment-create.test.tsx`.
- Steps: khóa khi đang gửi; gửi lỗi thì mở khóa, giữ chữ và báo lỗi; gửi xong thì ô trống và mở khóa khi danh sách còn đang tải; lúc đó gửi được bình luận thứ hai, và danh sách tải xong không xóa chữ mới.
- Success criteria: test thứ nhất và thứ tư đỏ; hai test còn lại xanh vì chúng chặn hồi quy của cách sửa.
- Verify: `cd apps/web && node --import tsx --test test/shared-comment-create.test.tsx` exits non-zero, `pass 2`, `fail 2` (đỏ là đúng). Nếu báo thiếu `@writebuddy/contracts/dist`, chạy `pnpm exec turbo run build --filter='@writebuddy/web^...'` ở thư mục gốc trước.

### Task 1.2 — Khóa ô
- Goal: chữ gõ sau khi bấm Gửi không còn bị mất.
- Target files: `apps/web/src/app/components/shared-comments-section.tsx`.
- Steps:
  1. Thêm `disabled={createMutation.isPending}` vào `Textarea` có `value={content}`.
  2. `createMutation.onSuccess`: bỏ `async`, đổi `await invalidate()` thành `void invalidate()`.
- Success criteria: cả bốn test xanh; `shared-comment-edit.test.tsx` vẫn 11/11.
- Verify: `cd apps/web && node --import tsx --test test/shared-comment-create.test.tsx test/shared-comment-edit.test.tsx` exits 0, `pass 15`, `fail 0`.

### Task 1.3 — Changelog và kiểm tra rộng
- Goal: ghi thay đổi người dùng thấy được; không hỏng phần khác.
- Target files: `docs/project-changelog.md`.
- Steps: thêm một mục cho issue #347 ở đầu file, theo dạng của mục #335.
- Success criteria: mục mới nằm đầu changelog.
- Verify: `pnpm --filter @writebuddy/web typecheck` và `pnpm --filter @writebuddy/web test` đều exits 0.

## Risk & Rollback
Chỉ đổi giao diện, không đổi API hay dữ liệu. Request gửi bị treo, hoặc bấm Gửi khi đã mất mạng, thì ô bị khóa tới khi request kết thúc. Trước đây lúc này vẫn sửa được chữ. Tải lại trang sẽ mở khóa nhưng mất chữ đã gõ. Rollback: revert commit.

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
