---
date: 2026-07-21 13:42
status: resolved
topic: full test start card full width
docs_impact: none
---

# Full Test Start Card Full Width

## Context

User muốn card UI "Bắt đầu Full Test" bung full width theo screenshot. Scout chỉ ra wrapper `max-w-xl` trong `apps/web/src/app/components/full-test-setup.tsx:125` đang bóp lại một `ModeCard` vốn đã `w-full`.

## What happened

Chỉ một dòng bị sai: layout cha giới hạn bề ngang, nên card nhìn như chưa full-width dù component con đã set `w-full`. Tôi đổi `max-w-xl` sang `w-full` để card ăn hết bề ngang container hiện tại. Không đụng API, i18n, route, hay logic submit.

## Decisions

- Giữ thay đổi tối thiểu ở wrapper thay vì sửa `ModeCard`. Root cause nằm ở constraint cha, không phải component con.
- Không thêm breakpoint riêng hay chiều rộng cố định mới. Lý do: màn hình và container hiện tại đã đủ quyết định width thực tế.
- Giữ nguyên CTA, fullscreen flow, và hành vi chọn mode. Đây là fix trình bày, không phải đổi UX.

## Verification

- `pnpm --filter @writebuddy/web typecheck` pass.
- Production build pass.
- `git diff --check` pass.
- Code review pass.
- Debugger không thấy side effect trên CTA hoặc luồng fullscreen.
- AgentWiki: skipped, không có sẵn trong workspace này.

## Impact

UI của card "Bắt đầu Full Test" giờ tràn đúng bề ngang như screenshot mong muốn. Đây là thay đổi hiển thị thuần túy, nên docs impact = none và không cần cập nhật evergreen docs.

## Next

- Quan sát trên desktop và mobile để chắc wrapper mới không làm card quá rộng ở container nhỏ.
- Nếu screenshot tiếp theo vẫn lệch, kiểm tra padding/container ngoài trước khi chạm vào card nội bộ.

## Unresolved Questions

None.
