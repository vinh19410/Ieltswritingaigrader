---
phase: 1
title: "Khóa ô sửa"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Khóa ô sửa

## Goal
Ô sửa bình luận không nhận chữ khi request lưu của chính bình luận đó chưa xong.

## Files to Create / Modify
- Modify: `apps/web/src/app/components/shared-comments-section.tsx`
- Modify: `apps/web/test/shared-comment-edit.test.tsx`

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: bảy test mô tả hành vi mong muốn, chạy trên component thật với `fetch` giả lập.
- Target files: `apps/web/test/shared-comment-edit.test.tsx`.
- Steps:
  1. Khóa khi đang lưu; mở khóa và giữ chữ khi lưu lỗi; vẫn khóa sau khi Hủy rồi mở lại; chỉ khóa bình luận đang lưu, kể cả sau khi Hủy ô của bình luận khác; sửa lại được ngay khi danh sách còn đang tải; báo lỗi khi lưu thất bại sau khi Hủy; Hủy sau khi lưu lỗi thì xóa thông báo.
  2. Trong `unmount`, trả lời mọi request lưu còn treo. Với `gcTime: 0`, mutation bị bỏ dở tự đặt lại timer 0 ms mãi mãi và tiến trình test không thoát.
- Success criteria: ba test khóa và test báo lỗi sau khi Hủy đỏ; ba test còn lại xanh vì chúng chặn hồi quy của cách sửa.
- Verify: `cd apps/web && node --import tsx --test test/shared-comment-edit.test.tsx` exits non-zero, `pass 7`, `fail 4` (đỏ là đúng).

### Task 1.2 — Khóa ô
- Goal: không còn đường nào gõ vào ô rồi mất chữ khi lưu xong.
- Target files: `apps/web/src/app/components/shared-comments-section.tsx`.
- Steps:
  1. Thêm `disabled={updateMutation.isPending && updateMutation.variables.commentId === comment.id}` vào `Textarea` của ô sửa.
  2. Nút Hủy: chỉ gọi `updateMutation.reset()` khi `!updateMutation.isPending`.
  3. `updateMutation.onSuccess`: đổi `await invalidate()` thành `void invalidate()`.
- Success criteria: cả mười một test xanh; test cũ không bị sửa kỳ vọng.
- Verify: lệnh ở Task 1.1 exits 0, `pass 11`, `fail 0`.

### Task 1.3 — Kiểm tra rộng
- Verify: `pnpm --filter @writebuddy/web typecheck` và `pnpm --filter @writebuddy/web test` đều exits 0.

## Risk & Rollback
Chỉ đổi giao diện, không đổi API hay dữ liệu. Rollback: revert commit.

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
