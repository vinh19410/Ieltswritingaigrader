---
phase: 1
title: "Backend source enum update"
status: completed
effort: "30m"
dependencies: []
---

# Phase 1: Backend source enum update

## Overview

Thêm `"landing_page"` vào Zod source enum trong controller. Backend service không cần thay đổi — upsert logic đã đúng.

## Related Code Files

- Modify: `apps/api/src/email-leads/email-leads.controller.ts`

## Implementation Steps

1. Mở `apps/api/src/email-leads/email-leads.controller.ts`
2. Tìm Zod schema định nghĩa `source` field (hiện tại: `z.enum(['post_grading', 'quota_blocked'])`)
3. Thêm `'landing_page'` vào enum:
   ```ts
   source: z.enum(['post_grading', 'quota_blocked', 'landing_page'])
   ```
4. Chạy compile check: `pnpm --filter api build` hoặc `pnpm tsc --noEmit`

## Success Criteria

- [x] Zod enum chấp nhận `source: "landing_page"`
- [x] Compile không có lỗi
- [x] Các source cũ (`post_grading`, `quota_blocked`) vẫn valid
