---
title: "Cho phép chủ bài tự bình luận trên bài chia sẻ"
description: "Thêm lối mở trang chia sẻ ngay trong dialog của chủ bài và khóa luồng owner comment hiện có bằng regression tests."
status: completed
priority: P1
effort: "2-4h"
issue: 40
branch: develop
tags: [bugfix, frontend, backend, comments]
blockedBy: []
blocks: []
created: 2026-07-21
---

# Cho phép chủ bài tự bình luận trên bài chia sẻ

## Overview

Backend hiện đã cho phép mọi người dùng đăng nhập, gồm chủ bài, tạo bình luận trên share đang active; `isMine` và quyền sửa/xóa đều dựa trên tác giả bình luận. Lỗi trải nghiệm nằm ở web: UI bình luận chuẩn chỉ tồn tại tại `/shared/$shareToken`, trong khi dialog chia sẻ của chủ bài chỉ bật/tắt và sao chép link, không có hành động mở trang đó.

Sửa theo phạm vi tối thiểu: thêm hành động cùng origin để chủ bài mở chính route chia sẻ hiện tại, giữ một `SharedCommentsSection` duy nhất, thêm copy `en`/`vi`, rồi bổ sung regression tests cho owner CRUD và điều kiện hiển thị hành động mở.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Khi share đang bật và có token, dialog hiển thị hành động có thể truy cập bằng bàn phím để mở `/shared/<token>` hiện tại | P1 |
| 2 | Chủ bài dùng UI bình luận chuẩn để gửi anonymous/public comment, nhận `isMine`, sửa và xóa bình luận của mình | P1 |
| 3 | Giữ nguyên viewer flow, quyền riêng tư tác giả, share lifecycle, copy link và authorization theo tác giả bình luận | P1 |
| 4 | Khóa hành vi bằng focused API/web tests, web typecheck và production build | P1 |

## Scope

- Thêm hành động mở trang chia sẻ trong `ShareSubmissionDialog` chỉ khi trạng thái active có `shareToken` hợp lệ.
- Tái sử dụng `buildAbsoluteShareUrl`; điều hướng cùng origin trong cùng tab, không gửi token tới URL ngoài, analytics hoặc logging mới.
- Thêm helper thuần cho điều kiện hiển thị để component và web test dùng cùng một nguồn quyết định.
- Thêm key i18n `en`/`vi` cho nhãn hành động; giữ các copy và hành vi bật/tắt/sao chép hiện tại.
- Thêm API regression test chứng minh owner tạo anonymous/public comment, nhận `isMine`, sửa/xóa comment của mình; giữ test owner không được xóa comment của viewer.
- Không tạo component, service, dependency, endpoint, contract hoặc comments surface mới.
- Không nhúng `SharedCommentsSection` vào `/results` hay trang submission detail.

## Architecture

```text
Owner result/submission detail
  -> ShareSubmissionDialog
  -> active share state + current shareToken
  -> buildAbsoluteShareUrl(current token)
  -> same-origin /shared/$shareToken
  -> AuthTokenProvider + SharedCommentsSection
  -> existing shared comment API
     -> isMine = commenterUserId === current userId
     -> update/delete allowed only for comment author
```

Không đổi backend runtime. `SharedSubmissionsService` là hành vi đã xác minh; phase kiểm thử chỉ thêm bằng chứng chống hồi quy.

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Thêm lối mở trang chia sẻ cho chủ bài và copy bản địa hóa](./phase-01-start.md) | Pending | — |
| 2 | [Khóa luồng owner comment và kiểm tra hồi quy](./phase-02-verify-owner-comment-flow-and-regressions.md) | Pending | 1 |

## Dependencies

- Dùng TanStack Query, dialog/button primitives, i18n và share URL helper hiện có.
- GitHub issue [#40](https://github.com/vinh19410/Ieltswritingaigrader/issues/40) theo dõi review và handoff triển khai.
- `plans/260720-2110-shared-ielts-submission-comments/` và `plans/260721-0953-replace-comment-identity-radio-with-anonymous-switch/` chỉ là bối cảnh; source tương ứng đã triển khai, không phải dependency chặn.
- Không thêm package, dịch vụ ngoài hoặc migration.

## Expected File Changes

### Modify

- `apps/web/src/app/components/share-submission-dialog.tsx`
- `apps/web/src/app/components/share-url-helpers.ts`
- `apps/web/src/i18n/locales/en/common.json`
- `apps/web/src/i18n/locales/vi/common.json`
- `apps/api/src/shared-submissions/shared-submissions.service.test.ts`
- `apps/web/test/share-result-actions-visibility.test.ts`
- `docs/project-changelog.md`

### Verify Only

- `apps/api/src/shared-submissions/shared-submissions.service.ts`
- `apps/web/src/app/components/shared-comments-section.tsx`
- `apps/web/src/routes/shared.$shareToken.tsx`

### Create/Delete

- None.

## Validation Commands

```bash
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test src/shared-submissions/shared-submissions.service.test.ts
node --import tsx --test apps/web/test/share-result-actions-visibility.test.ts
pnpm --filter @writebuddy/web typecheck
pnpm --filter @writebuddy/web build
```

## Success Criteria

- [ ] Dialog không hiển thị hành động mở khi share tắt, đang thiếu token hoặc chưa có share URL.
- [ ] Khi share bật, hành động có nhãn `en`/`vi`, focus được và mở đúng same-origin `/shared/<current-token>` trong cùng tab.
- [ ] Owner gửi được anonymous và public comment tại trang chia sẻ; comment trả `isMine: true` và hiện điều khiển sửa/xóa.
- [ ] Owner sửa/xóa comment của mình được nhưng vẫn không thể sửa/xóa comment của viewer.
- [ ] Viewer flow, author privacy, enable/disable, token rotation, copy link và comment API contract không đổi.
- [ ] Focused API/web tests, web typecheck và web production build đạt.

## Risks and Security

| Risk | Mitigation |
|------|------------|
| Share token rò sang origin ngoài | Tạo `href` bằng helper hiện có với `window.location.origin`; điều hướng cùng tab; không thêm `target="_blank"`, external redirect, analytics payload hoặc log chứa token. |
| Dùng token cũ sau disable/re-enable | Derive action từ query state hiện tại; mutation success cập nhật cache; ẩn action khi disabled/missing token. |
| Vô tình cho owner quyền moderation | Không đổi service authorization; giữ và chạy test owner không được xóa comment của viewer. |
| Nhầm “public comment” với lộ danh tính tác giả | Không thêm owner badge/metadata; danh tính chỉ hiện khi chính commenter chọn public theo contract hiện có. |
| Test helper lệch UI | Component phải dùng chính helper điều kiện hiển thị được test, không tạo logic song song. |
| Regression copy-link/share toggle | Không thay `handleCopy` hay mutation lifecycle; kiểm tra thủ công cả enable, copy, disable, re-enable. |

## Docs Impact

Minor. Thêm một dòng vào `docs/project-changelog.md` mô tả chủ bài có thể mở trang chia sẻ và bình luận bằng comments surface hiện có. Không đổi evergreen architecture/setup/public-contract docs.

## Unresolved Questions

None.

## Validation Log

### Verification Results (2026-07-21, vibe pipeline)
- Claims checked: 10
- Verified: 10 | Failed: 0 | Unverified: 0
- Tier: Light (2 phases)
- Failures: none
- Evidence:
  - `apps/web/src/app/components/share-submission-dialog.tsx` — enable/copy only; no open-shared action
  - `apps/web/src/app/components/share-url-helpers.ts` — `buildAbsoluteShareUrl` / `shouldShowResultShareActions` exist; no open-action helper yet
  - `apps/api/src/shared-submissions/shared-submissions.service.ts:208-330` — `commenterUserId` + `isMine` author-only auth
  - `apps/api/src/shared-submissions/shared-submissions.service.test.ts:69-86` — owner cannot delete viewer comments
  - `apps/web/src/i18n/locales/{en,vi}/common.json` — `share.*` keys present; open-page key missing
  - `apps/web/test/share-result-actions-visibility.test.ts` — result CTA helpers only; open-action untested

### Decisions (auto, no ambiguity)
- Route: bugfix (issue label + plan tags); implement via plan phases
- Ship mode: beta
- Branch: `fix/issue-40-allow-owners-comment-shared`
- No user interview required; acceptance criteria and scope already locked in issue #40

## Red Team Review

| # | Severity | Finding | Disposition | Rationale |
|---|----------|---------|-------------|-----------|
| 1 | Medium | Share token could leak via `target="_blank"` / external href | Reject | Plan requires same-tab same-origin `href` from `buildAbsoluteShareUrl`; no blank target |
| 2 | Medium | Owner moderation privilege creep | Reject | Plan forbids service auth changes; keeps owner-vs-viewer delete negative test |
| 3 | Low | Dual visibility logic in component vs test | Reject | Plan requires shared pure helper used by both component and tests |
| 4 | Low | Layout squeeze of copy + open controls | Accept as residual | Mitigated by using existing dialog layout patterns; manual check in phase 2 |

### Whole-Plan Consistency Sweep
- No accepted structural changes to plan files.
- Phases, expected file list, and validation commands remain consistent.
- Residual risk #4 is UX polish only; not a blocker.

<!-- slug: allow-submission-owners-to-comment -->
