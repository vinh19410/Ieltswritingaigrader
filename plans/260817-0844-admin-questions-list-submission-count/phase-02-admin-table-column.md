---
phase: 2
title: "Admin table column"
status: completed
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Admin table column

## Overview

Hiện `submissionCount` trên bảng `/admin/questions` bằng cột English `Attempts` (khớp Title/Status/Task/Type). Số 0 vẫn hiện.

## Context Links

- Phase 1 list item contract
- Table: `apps/web/src/app/components/admin-questions-table.tsx` (headers ~86–95, cells ~106–116)
- List invalidate: `apps/web/src/app/hooks/use-admin-question-mutations.ts`
- Fetch: `apps/web/src/app/api-client.ts` `fetchAdminQuestions` → `res.json()` typed `AdminWritingQuestionsListResponse`
- Overlap: plan `260815-0911-…` cũng sửa file table (badge surface). Chừa cột riêng, không đụng badge/dialog.

## Requirements

- Functional: cột `Attempts` ngay sau `Type`, `tabular-nums`, giá trị `question.submissionCount`.
- Functional: empty page không regress; pagination/select/actions giữ nguyên.
- Non-functional: không sort/filter theo count. Không đổi form dialog.

## Architecture

`AdminWritingQuestionsListResponse.items` đã có `submissionCount` từ phase 1. Table đọc field, không fetch thêm. Mutation invalidate `["admin", "questions"]` đã có — không sửa mutation response. Count phản ánh essays tại thời điểm fetch (list staleTime 30s `server-state-query-options.ts:194`) — mutation chỉ trigger refetch, không đổi count.

## Related Code Files

- Modify: `apps/web/src/app/components/admin-questions-table.tsx`
- Optional: typecheck web nếu list item type đổi làm form/list lệch — `AdminWritingQuestionResponse` vẫn dùng cho edit dialog.

## Implementation Steps

1. **Bước 0 (bắt buộc):** `pnpm --filter @writebuddy/contracts build` — web đọc contracts từ `dist` (package.json types → dist; tsconfig không alias src), không build thì typecheck dùng artifact stale thiếu `submissionCount`.
2. Thêm `<TableHead className="text-right">Attempts</TableHead>` sau Type.
3. Thêm cell `text-right tabular-nums` render `question.submissionCount`.
4. Không đổi checkbox/status/actions.
5. `pnpm --filter @writebuddy/web typecheck` (tên package là `@writebuddy/web`, KHÔNG phải `web`; và lint nếu repo chạy trên file này).

## Success Criteria

- [x] Header + cell Attempts sau Type.
- [x] 0 hiển thị, không blank.
- [x] Typecheck web xanh (sau khi build contracts).
- [x] Không conflict với cột Status / row actions.

## Risk Assessment

- Merge conflict với plan 260815 trên cùng file table. Signal: conflict khi cook song song. Response: giữ 2 cột độc lập, resolve thủ công.
- List type chưa ship phase 1 → type error `submissionCount`. Response: phase 2 phụ thuộc phase 1.

## Security Considerations

Admin route sẵn. Chỉ render số nguyên từ API admin.
