---
phase: 2
title: "Kiểm tra tương tác switch và hành vi danh tính bình luận"
status: pending
priority: P2
effort: "1h"
dependencies: [1]
---

# Phase 2: Kiểm tra tương tác switch và hành vi danh tính bình luận

## Context Links

- Hợp đồng triển khai phase 1: `./phase-01-start.md`.
- Phạm vi kiểm tra: web compile/build và kiểm tra tay về tương tác, accessibility, responsive, payload.

## Overview

Kiểm tra switch như một tương tác truy cập được và chứng minh hai UI state vẫn tạo đúng payload danh tính hiện có. Không thêm automated UI-test dependency cho thay đổi nhỏ cục bộ này.

## Requirements

- Automated: chạy web TypeScript check và production build từ repo root.
- Keyboard: Tab tới switch; hành vi Space/Enter rõ; focus-visible luôn thấy được.
- Screen reader: control expose switch role, label ẩn danh truy cập được và on/off state đúng.
- Pointer/touch: label/row và switch trực tiếp mỗi lần chỉ toggle một state, target size đủ.
- Visual: kiểm tra light/dark và narrow/desktop; không overflow, mơ hồ hay thiếu tương phản.
- Hành vi: mặc định ON; request ON là `identityMode: "anonymous"`; OFF là `identityMode: "public"`.
- Regression: danh tính hiển thị theo backend response hiện có; mutation/API/contract/backend không đổi.

## Architecture

Kiểm tra flow hiện có end-to-end: local switch state -> `identityMode` -> body `createSharedComment` không đổi -> hành vi danh tính API/backend hiện có. Accessibility tree và network payload là bằng chứng.

## Related Code Files

- Validate: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/shared-comments-section.tsx` — tương tác và mapping cần test.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/switch.tsx` — ngữ nghĩa Radix switch và focus style mong đợi.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts` — create-comment request boundary không đổi.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/shared-submission-contracts.ts` — identity union/schema không đổi.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json` — web typecheck/build scripts.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json` — workspace command context.

## Implementation Steps

1. Chạy `pnpm --filter @writebuddy/web typecheck`.
2. Chạy `pnpm --filter @writebuddy/web build`.
3. Mở shared-comment composer với user đã đăng nhập; xác nhận render đầu là ON, label đúng tiếng Việt và English.
4. Test keyboard: Tab focus, focus state thấy rõ, phím toggle. Kiểm tra accessibility tree/screen reader về role, name, checked state.
5. Click/tap label/row rộng, rồi switch trực tiếp; mỗi action chỉ đổi một state, touch target thoải mái.
6. Kiểm tra ON/OFF trong light/dark ở narrow và desktop width.
7. Gửi một comment kiểm soát cho mỗi state hoặc inspect request trước khi hoàn tất: ON gửi `anonymous`, OFF gửi `public`; xác nhận identity render theo hành vi hiện có.
8. Review git diff: không đổi API, contract, backend, shared switch primitive hay dependency. Nếu xóa `identityPublic`, xác nhận search toàn repo zero reference.

## Todo

- [x] Web typecheck đạt.
- [x] Web production build đạt.
- [x] Kiểm tra keyboard, screen reader, pointer, touch, theme, responsive đạt.
- [x] Mặc định và hai payload mapping được xác nhận.
- [x] Diff scope và optional i18n cleanup được xác nhận.

## Success Criteria

- [x] Switch mặc định ON, có label, keyboard reachable, được đọc đúng state.
- [x] Vùng row thực dụng và control trực tiếp chỉ toggle đúng một lần.
- [x] Layout light/dark và narrow/desktop rõ, ổn định.
- [x] Network payload chứng minh ON `anonymous`, OFF `public`; render public/anonymous hiện có đúng.
- [x] Typecheck/build đạt, không thêm React test harness hay dependency.

## Risk Assessment

- Review chỉ bằng mắt có thể bỏ sót payload quyền riêng tư bị đảo. Bắt buộc có network/body evidence cho hai state.
- Khác biệt browser/assistive technology có thể che lỗi semantics. Inspect accessibility tree và chạy ít nhất một screen-reader pass.
- Build đạt không chứng minh target size hay responsive. Giữ kiểm tra tay rõ theo device width.

## Security Considerations

Coi việc vô tình public danh tính là privacy regression. Chỉ release sau khi xác nhận mặc định và cả hai payload mapping.

## Next Steps

Implementation sẵn sàng review sau khi mọi checklist đạt. Docs impact: none.
