---
phase: 2
title: "Khóa luồng owner comment và kiểm tra hồi quy"
status: completed
priority: P1
effort: "1-2h"
dependencies: [1]
---

# Phase 2: Khóa luồng owner comment và kiểm tra hồi quy

## Overview

Bổ sung bằng chứng tự động rằng owner đã được backend cho phép dùng comment CRUD và web chỉ hiện hành động mở khi share state hợp lệ. Sau đó kiểm tra thủ công toàn luồng từ dialog tới comments surface, gồm anonymous/public mode và các hành vi chia sẻ không được thay đổi.

## Requirements

- Functional:
  - API test chứng minh owner tạo anonymous comment, nhận `isMine: true`, sửa nội dung và xóa comment của mình.
  - Cùng test hoặc test liền kề chứng minh owner tạo public comment bằng identity resolver hiện có và vẫn nhận `isMine: true`.
  - Giữ test chứng minh owner không thể xóa comment của viewer; không thêm owner moderation override.
  - Web test bao phủ helper visibility với active token, disabled state, missing/empty token.
  - Manual pass xác nhận action mở đúng shared route và owner thao tác create/edit/delete qua `SharedCommentsSection` hiện có.
- Non-functional:
  - Không sửa runtime backend nếu regression test đã pass; service là verified behavior, test chỉ khóa contract.
  - Focused tests, web typecheck và production build phải đạt, không nới assertion để che lỗi.

## Architecture

- API regression đặt tại service boundary, dùng in-memory DB harness hiện có trong `shared-submissions.service.test.ts`.
- Owner user ID vừa sở hữu essay/share vừa là `commenterUserId`; `toCommentDto` phải trả `isMine: true` khi list/create/update dưới cùng user ID.
- Quyền sửa/xóa tiếp tục so sánh `comment.commenterUserId` với authenticated `userId`; owner status không tạo đặc quyền mới.
- Web coverage là pure-helper test theo harness hiện có; helper được component dùng trực tiếp để tránh test-only abstraction.

## Related Code Files

- Create: None.
- Modify:
  - `apps/api/src/shared-submissions/shared-submissions.service.test.ts`
  - `apps/web/test/share-result-actions-visibility.test.ts`
  - `docs/project-changelog.md`
- Verify only:
  - `apps/api/src/shared-submissions/shared-submissions.service.ts`
  - `apps/web/src/app/components/share-submission-dialog.tsx`
  - `apps/web/src/app/components/share-url-helpers.ts`
  - `apps/web/src/app/components/shared-comments-section.tsx`
  - `apps/web/src/routes/shared.$shareToken.tsx`
- Delete: None.

## Implementation Steps

1. Thêm API regression test “owner can create, update, and delete own comments”:
   - Enable share bằng `owner-1`.
   - Tạo anonymous comment bằng `owner-1`; assert content, identity mode và `isMine: true`.
   - Update cùng comment bằng `owner-1`; assert nội dung mới và `isMine: true`.
   - List bằng `owner-1`; assert comment vẫn là mine.
   - Delete bằng `owner-1`; assert list rỗng.
2. Trong cùng coverage, tạo public comment bằng owner; assert identity snapshot hiện có (`displayName`/`avatarUrl`), `identityMode: public` và `isMine: true`; dọn comment để test độc lập.
3. Không thay test hiện có “owner cannot delete viewer comment”; chạy chung để khóa author-only authorization.
4. Mở rộng `share-result-actions-visibility.test.ts` để assert helper open-action:
   - `enabled=true` + token không rỗng -> visible.
   - `enabled=false`, state thiếu, token null/undefined/rỗng -> hidden.
5. Chạy focused API/web tests, sau đó web typecheck và build.
6. Manual validation bằng owner account:
   - Mở result/submission detail, mở dialog; share disabled không có open action.
   - Enable share; copy link vẫn hoạt động; keyboard focus/activate open action.
   - Xác nhận cùng origin và pathname `/shared/<current-token>`; không có URL ngoài nhận token.
   - Gửi anonymous comment mặc định; thấy edit/delete; sửa rồi xóa.
   - Chuyển switch sang public; gửi comment; thấy public identity do chính commenter chọn và vẫn edit/delete được.
   - Disable share; action biến mất và old route unavailable. Re-enable; action dùng token mới, copy link khớp token mới.
7. Manual viewer smoke test nếu có second authenticated session: viewer đọc/bình luận như trước; owner vẫn không sửa/xóa comment viewer; trang không hiển thị owner metadata hay owner badge.
8. Thêm một dòng ngắn vào changelog ngày hiện tại về lối mở trang chia sẻ cho owner; không lặp chi tiết API/kiến trúc đã có.

## Validation

```bash
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test src/shared-submissions/shared-submissions.service.test.ts
node --import tsx --test apps/web/test/share-result-actions-visibility.test.ts
pnpm --filter @writebuddy/web typecheck
pnpm --filter @writebuddy/web build
```

## Success Criteria

- [ ] API regression chứng minh owner anonymous/public create hoạt động và trả `isMine: true`.
- [ ] API regression chứng minh owner update/delete comment của mình hoạt động.
- [ ] Existing authorization test vẫn chứng minh owner không thể xóa comment của viewer.
- [ ] Web test khóa visibility theo active share + non-empty current token.
- [ ] Manual owner flow đi từ dialog tới shared route và hoàn tất create/edit/delete bằng UI hiện có.
- [ ] Owner privacy, viewer flow, copy link, enable/disable và token rotation không hồi quy.
- [ ] Tất cả validation commands đạt.

## Risk Assessment

- False-positive test: dùng public service methods và list result, không assert trực tiếp mutable arrays trừ harness setup.
- Authorization drift: giữ negative case owner-vs-viewer trong cùng focused suite.
- Privacy ambiguity: public comment chỉ lộ commenter identity theo lựa chọn explicit; shared submission vẫn không trả/hiển thị owner identity.
- Environment limitation: second-user manual smoke test có thể thiếu session; API negative authorization test vẫn là gate bắt buộc và không được bỏ.

## Docs Impact

Minor. Cập nhật `docs/project-changelog.md` vì workflow người dùng thay đổi; không cần sửa evergreen architecture/setup/public-contract docs.

## Unresolved Questions

None.
