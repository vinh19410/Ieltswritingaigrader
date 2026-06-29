---
phase: 5
title: "i18n & Polish"
status: completed
priority: P2
dependencies: [4]
---

# Phase 5: i18n & Polish

## Overview

Add Vietnamese and English i18n strings for all new UI text introduced in phases 2–4, add the "Full Test" sidebar entry, and do final UI polish.

## Related Code Files

- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/nav.json`
- Modify: `apps/web/src/i18n/locales/en/nav.json`
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`

## Implementation Steps

1. **Add i18n keys to `common.json`** (both `vi` and `en`):

```jsonc
// vi/common.json additions
"fullTest": {
  "tab": "Full Test",
  "badge": "60 phút · Task 1 + Task 2",
  "setup": {
    "title": "Chọn chế độ Full Test",
    "manualLabel": "Tự chọn đề",
    "manualDesc": "Bạn tự chọn đề Task 1 và Task 2",
    "randomLabel": "Random (Hệ thống chọn)",
    "randomDesc": "Hệ thống tự chọn ngẫu nhiên 2 đề cho bạn",
    "confirmTitle": "Xác nhận đề thi",
    "task1Label": "Task 1",
    "task2Label": "Task 2",
    "startCta": "Bắt đầu Full Test",
    "quotaWarning": "Bạn cần ít nhất 2 lượt chấm để làm Full Test.",
    "pickTask1": "Chọn đề Task 1",
    "pickTask2": "Chọn đề Task 2"
  },
  "session": {
    "nextTask": "Tiếp theo: Task 2 →",
    "submitAll": "Nộp bài Full Test",
    "gradingTask1": "Đang chấm Task 1...",
    "gradingTask2": "Đang chấm Task 2...",
    "timeWarning": "Còn dưới 5 phút!"
  },
  "results": {
    "title": "Kết quả Full Test",
    "average": "Trung bình",
    "task1Tab": "Task 1",
    "task2Tab": "Task 2",
    "retry": "Làm lại",
    "viewHistory": "Xem lịch sử",
    "task2Failed": "Không thể chấm Task 2. Vui lòng nộp lại.",
    "retryTask2": "Nộp lại Task 2"
  }
}
```

2. **Add sidebar nav item** for Full Test in `app-sidebar-menu.tsx`:
   - Add `{ value: "full-test", icon: ClipboardList }` to `navigationItems`
   - Add i18n keys in `nav.json`: `items.full-test.label` = "Full Test", `items.full-test.desc` = "Thi thử 60 phút"
   - Clicking "Full Test" navigates to `/questions` with the full-test tab pre-selected (pass `?tab=full-test` search param, or handle via store flag — simplest is a `defaultTab` search param on `/questions`)

3. **Questions route search param**: Update `questions.tsx` to accept `search: { tab?: string }` and pass it as default `activeTask` to `QuestionSelection`. This lets the sidebar nav link directly to the Full Test tab.

4. **Polish checklist**:
   - Confirm timer displays `MM:SS` format (not `HH:MM:SS`) — 60 min fits in two digits
   - Ensure the fullscreen routes (`/full-test`, `/full-test/results`) use the `_fullscreen` layout (no sidebar)
   - Test mobile layout for the results dual-tab view
   - Verify `pnpm run typecheck` passes with zero errors

## Success Criteria

- [x] All new UI strings have vi + en translations with no hardcoded Vietnamese in component code
- [x] "Full Test" appears in the sidebar navigation
- [x] Sidebar nav link opens `/questions` with Full Test tab active
- [x] Timer shows `MM:SS` (e.g., `60:00` → `00:00`)
- [x] `pnpm run typecheck` passes
