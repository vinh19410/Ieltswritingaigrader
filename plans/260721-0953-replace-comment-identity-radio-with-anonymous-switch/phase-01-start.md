---
phase: 1
title: "Triển khai switch ẩn danh cục bộ"
status: pending
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Triển khai switch ẩn danh cục bộ

## Context Links

- Bối cảnh UI trước: GitHub issue #34 và plan radio-control đã hoàn tất; bị thay thế, không phải dependency.
- Quy tắc dự án: `README.md`, `CLAUDE.md`, `docs/design-guidelines.md`, `docs/code-standards.md`.

## Overview

Thay hai radio card danh tính trong comment composer bằng `Switch` dựa trên Radix đã có. Giữ state cục bộ, request shape, hành vi danh tính và mặc định ẩn danh.

## Key Insights

- State hiện khởi tạo `identityMode` là `"anonymous"`; mutation gửi nguyên giá trị này.
- `Switch` hiện có cung cấp `role="switch"`, checked state, keyboard handling, focus-visible và dark-mode token.
- `identityPublic` hiện chỉ xuất hiện tại selector này; xác nhận lại sau edit trước khi xóa locale key.

## Requirements

- Chức năng: `checked === true` map `"anonymous"`; `false` map `"public"`.
- Chức năng: giữ nguyên `ShareCommentIdentityMode`, create mutation, API client, contract và backend.
- Accessibility: nối label ẩn danh và switch bằng `Label htmlFor`/`Switch id` khớp nhau.
- Tương tác: biến row/label có border thành vùng click/touch thực dụng, không thêm handler gây toggle kép.
- Hiển thị: dùng neutral token hiện có, chiều cao hàng đủ chạm, responsive, rõ trong light/dark.
- i18n: tái dùng `share.identityAnonymous`; chỉ xóa `share.identityPublic` nếu search toàn repo cuối cùng có zero consumer.

## Architecture

Giữ `identityMode` là source of truth:

```tsx
checked={identityMode === "anonymous"}
onCheckedChange={(checked) => setIdentityMode(checked ? "anonymous" : "public")}
```

Render một row cục bộ bằng `Label` và `Switch`. Không đổi shared primitive, không thêm abstraction, persisted setting hay request transformation.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/shared-comments-section.tsx` — thay radio card bằng switch row và mapping tường minh.
- Reference unchanged: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/switch.tsx` — tái dùng primitive hiện có.
- Conditional modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json` — chỉ xóa `identityPublic` nếu không còn dùng.
- Conditional modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json` — chỉ xóa `identityPublic` nếu không còn dùng.
- Reference unchanged: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/shared-submission-contracts.ts` — giữ identity enum và request schema.

## Implementation Steps

1. Import `Switch` hiện có; gỡ import `RadioGroup`, `RadioGroupItem`.
2. Thay option-card group bằng một row ẩn danh có border. Gán switch id ổn định cục bộ; nối `Label` hiển thị qua `htmlFor`.
3. Bind `checked` với `identityMode === "anonymous"`; map `onCheckedChange` tường minh sang `anonymous`/`public`.
4. Dùng label/row liên kết để mở rộng vùng click/touch; tránh parent `onClick` làm switch toggle hai lần.
5. Giữ `createSharedComment(shareToken, { content, identityMode })` và UI bình luận ngoài selector không đổi.
6. Chạy `rg` toàn repo cho `identityPublic`; chỉ xóa hai locale entry nếu không còn consumer. Không thêm copy thay thế.

## Todo

- [x] Radio control/import được gỡ cục bộ.
- [x] Label, id, checked mapping và row style của switch được thêm.
- [x] Diff mutation/API/contract/backend rỗng.
- [x] i18n cleanup theo kết quả usage đã xác nhận.

## Success Criteria

- [x] Render đầu hiển thị switch ON từ state `"anonymous"`.
- [x] ON/OFF chỉ cập nhật `identityMode` bằng đúng union value.
- [x] Label hiển thị kích hoạt switch liên kết; click trực tiếp switch chỉ toggle một lần.
- [x] Focus ring, disabled style capability và theme token đến từ primitive hiện có.
- [x] Không đổi dependency hay shared primitive.

## Risk Assessment

- Mapping đảo có thể lộ tên ngoài ý muốn. Giảm thiểu bằng equality tường minh và kiểm tra payload ở phase 2.
- Row click rộng có thể toggle kép. Dùng label association, không thêm handler trùng; test row và switch riêng.
- Xóa copy sớm có thể phá surface khác. Bắt buộc search usage toàn repo trước khi xóa locale.

## Security Considerations

Không đổi auth/data boundary. Mặc định nhạy cảm quyền riêng tư vẫn là anonymous; phase 2 kiểm chứng thực tế.

## Next Steps

Chuyển phase 2 sau khi hoàn tất local UI diff.
