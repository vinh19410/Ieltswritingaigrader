# Chặn chủ bài tự bình luận

**Date**: 2026-07-21 14:12  
**Severity**: Medium  
**Component**: shared submissions / comments  
**Status**: Implemented, awaiting deployment

## What Happened

Feature trước đó cố ý cho owner đi qua cùng một thread comment của chính bài share. Nó không phải bug kiểu null check; nó là policy sai: API `createComment()` chưa chặn owner, UI chỉ mới dựa vào `canComment`, còn cleanup dữ liệu thì phải tự đi quét `share_comments` để xóa comment cũ của owner.

## The Brutal Truth

Chúng ta đã để một rule sản phẩm lệch ngay trong feature. Cái đau là lỗi này không “tự lộ ra” bằng crash; nó lộ ra bằng việc owner vẫn có thể comment chính bài của mình, tức là quyền đã bị thiết kế sai từ đầu. Loại lỗi này rất tốn thời gian vì nhìn qua tưởng chỉ cần sửa UI, nhưng thực tế phải khóa ở API và dọn dữ liệu cũ.

## Technical Details

API now returns `canComment: share.ownerUserId !== viewerUserId` from `apps/api/src/shared-submissions/shared-submissions.service.ts`, and `createComment()` throws `ForbiddenException('Submission owners cannot comment on their own shared submission')` for owners. UI `apps/web/src/app/components/shared-comments-section.tsx` hides the composer when `canComment` is false. Cleanup uses `removeOwnerShareComments()` with `$lookup` from `share_comments` to `submission_shares`, then matches `commenterUserId === share.ownerUserId`.

Tests cover both sides: owner self-comment is rejected in `shared-submissions.service.test.ts`, and cleanup dry-run/apply behavior is asserted in `remove-owner-share-comments.test.ts`. The branch evidence says the one existing owner self-comment was deleted `1/1`, then dry-run recheck returned `0`.

## What We Tried

1. UI gating via `canComment`.
2. API hard block on comment creation.
3. Cleanup script with dry-run/apply to remove legacy owner comments.

## Root Cause Analysis

Root cause: earlier feature intentionally treated owner like a normal participant in the comment thread. That decision was never re-evaluated against the product rule “owner can read, not self-comment.” We shipped the permission model before we shipped the policy.

## Lessons Learned

Policy belongs at the API boundary first, UI second, data cleanup third. If a feature changes who may act on a shared resource, assume legacy rows already violate the new rule and plan a cleanup path up front.

## Next Steps

Keep the deploy guard in production so the rule stays enforced outside local/dev flows. Follow up if we need a permanent migration or ops check to prevent any future owner-authored comments from slipping back in.

## Unresolved Questions

- None.
