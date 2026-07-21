---
date: "2026-07-21"
status: "resolved"
component: "SharedCommentsSection UI planning"
issue: 38
docs_impact: "none"
---

# Switch ẩn danh cho bình luận

## Context

Phiên này chỉ là plan fast-mode cho việc thay radio danh tính bình luận bằng một switch ẩn danh trong `apps/web/src/app/components/shared-comments-section.tsx`. Không có implementation trong phiên này. Plan đã được validate từ `plans/260721-0953-replace-comment-identity-radio-with-anonymous-switch/plan.md`, hai phase đủ ngắn nên task hydration bị bỏ qua. GitHub issue [#38](https://github.com/vinh19410/Ieltswritingaigrader/issues/38) đang ở trạng thái ready to review. Issue [#34](https://github.com/vinh19410/Ieltswritingaigrader/issues/34) liên quan đã hoàn tất, chỉ còn vai trò bối cảnh.

## What happened

Mình chốt hướng UI: ON = `anonymous`, OFF = `public`, mặc định ON. Phạm vi bị khóa ở local component, giữ nguyên mutation body, API, contract và backend. `identityPublic` chỉ được xem là candidate cleanup sau khi `rg` xác nhận zero consumer ở cuối.

## Decisions

- Giữ `ShareCommentIdentityMode` và payload hiện tại.
- Chỉ thay control từ `RadioGroup` sang `Switch`.
- Không thêm test harness mới.
- Docs impact: none.
- AgentWiki publish/share: bỏ qua theo yêu cầu phiên này; chỉ giữ plan local + GitHub issue.

## Evidence

- [plan.md](../260721-0953-replace-comment-identity-radio-with-anonymous-switch/plan.md)
- [phase-01-start.md](../260721-0953-replace-comment-identity-radio-with-anonymous-switch/phase-01-start.md)
- [phase-02-validate-switch-interaction-and-comment-identity-behavior.md](../260721-0953-replace-comment-identity-radio-with-anonymous-switch/phase-02-validate-switch-interaction-and-comment-identity-behavior.md)
- [shared-comments-section.tsx](../../apps/web/src/app/components/shared-comments-section.tsx)
- [GitHub issue #38](https://github.com/vinh19410/Ieltswritingaigrader/issues/38)

## Impact

Không chạm API, backend, contract hay shared primitive. Rủi ro thật sự nằm ở việc đảo mapping danh tính hoặc để click/tap toggle kép, nên phase 2 phải xác nhận network payload và accessibility thay vì chỉ nhìn UI.

## Next

Chuyển sang thực thi phase 1 rồi phase 2 theo đúng plan. Không có work mở nào khác từ phiên này.

## Unresolved Questions

None.
