---
phase: 1
title: "Thêm lối mở trang chia sẻ cho chủ bài và copy bản địa hóa"
status: completed
priority: P1
effort: "1-2h"
dependencies: []
---

# Phase 1: Thêm lối mở trang chia sẻ cho chủ bài và copy bản địa hóa

## Overview

Cho chủ bài đi từ dialog chia sẻ tới comments surface chuẩn tại `/shared/$shareToken`. Hành động chỉ xuất hiện với active share có token hiện tại, dùng URL cùng origin và copy `en`/`vi` rõ nghĩa.

## Requirements

- Functional:
  - Dialog share đang bật và có `shareToken` phải hiển thị hành động “mở trang chia sẻ”.
  - Hành động mở đúng URL do `buildAbsoluteShareUrl(currentShareToken)` tạo trong cùng tab.
  - Share tắt, loading chưa có state hoặc thiếu token không được hiển thị hành động.
  - Giữ nguyên enable/disable mutation, token rotation state, read-only URL field và copy-link button.
- Non-functional:
  - Link có text label bản địa hóa, focus/activate được bằng bàn phím và không tạo nested interactive controls.
  - Không chuyển token tới external origin, `target="_blank"`, analytics hoặc log mới.
  - Không duplicate `SharedCommentsSection` trên owner result/submission pages.

## Architecture

- `ShareSubmissionDialog` tiếp tục lấy `SubmissionShareState` bằng query hiện có.
- Thêm helper thuần trong `share-url-helpers.ts`, ví dụ `shouldShowOpenSharedSubmissionAction`, nhận `enabled` và `shareToken`; chỉ trả `true` khi cả hai hợp lệ.
- Component dùng chính helper này để render `Button asChild` + native same-origin `<a href={shareUrl}>` trong block share đang active.
- `buildAbsoluteShareUrl` vẫn là nguồn tạo URL duy nhất; route đích và `SharedCommentsSection` không đổi.
- Thêm một key dưới namespace `share` ở cả `en/common.json` và `vi/common.json`; dùng cùng key trong component.

## Related Code Files

- Create: None.
- Modify:
  - `apps/web/src/app/components/share-submission-dialog.tsx`
  - `apps/web/src/app/components/share-url-helpers.ts`
  - `apps/web/src/i18n/locales/en/common.json`
  - `apps/web/src/i18n/locales/vi/common.json`
- Verify only:
  - `apps/web/src/routes/shared.$shareToken.tsx`
  - `apps/web/src/app/components/shared-comments-section.tsx`
- Delete: None.

## Implementation Steps

1. Thêm helper điều kiện hiển thị vào `share-url-helpers.ts`; xử lý `enabled=false`, `undefined`, token rỗng/null và token hợp lệ.
2. Trong `ShareSubmissionDialog`, derive `shareUrl` như hiện tại và derive visibility từ helper mới; không thay query/mutation/copy handler.
3. Render hành động link trong block enabled, cạnh hoặc dưới copy-link controls theo layout responsive hiện có.
4. Dùng `Button asChild` với `<a href={shareUrl}>`, visible localized label và icon trang trí `aria-hidden`; giữ điều hướng cùng tab.
5. Thêm key tương đương trong:
   - `apps/web/src/i18n/locales/en/common.json`, ví dụ “Open shared page”.
   - `apps/web/src/i18n/locales/vi/common.json`, ví dụ “Mở trang chia sẻ”.
6. Rà soát không có comments UI mới trên result/detail và không truyền share token vào external URL, telemetry hoặc log.

## Validation

Focused automated test được thêm ở phase 2. Trong phase này chạy kiểm tra nhanh sau thay đổi:

```bash
pnpm --filter @writebuddy/web typecheck
```

## Success Criteria

- [ ] Enabled share + current token hiển thị đúng một hành động mở trang chia sẻ.
- [ ] Disabled/missing-token state không hiển thị hành động.
- [ ] Hành động mở same-origin `/shared/<current-token>` trong cùng tab, dùng URL helper hiện có.
- [ ] Nhãn hiển thị đúng ở locale `en` và `vi`, có accessible name và keyboard focus.
- [ ] Enable/disable, copy link và dialog layout hiện tại không đổi hành vi.
- [ ] Không tạo component, dependency, route hoặc API mới.

## Risk Assessment

- Token leakage: tránh external target/redirect và không đưa URL vào telemetry; route hiện có tiếp tục chịu analytics masking.
- Stale token: render từ query cache hiện tại được mutation success cập nhật; action biến mất khi share disabled.
- Accessibility regression: dùng native anchor dưới `Button asChild`, visible text, không bọc button trong button.
- Layout regression: kiểm tra narrow/desktop vì input, copy và open action cùng nằm trong dialog giới hạn `sm:max-w-md`.

## Docs Impact

None. Chỉ thêm affordance và localized copy trong UI hiện có.

## Unresolved Questions

None.
