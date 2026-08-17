---
phase: 4
title: "Web data layer: verify contracts + api-client + mutation hooks (regenerate)"
status: pending
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 4: Web data layer — verify contracts + api-client + mutation hooks (regenerate)

> Absorbed từ plan `260817-1408-...` phase 1 (issue #218 gộp vào plan này 2026-08-17). Nút regenerate trên edit page giờ là scope plan này — phase sau của phase 2 endpoints.

## Overview
Lớp dữ liệu web cho nút Re-generate ("Tạo lại theo framework hiện tại") trên edit page: verify 3 POST generate endpoint (phase 2) đúng spec khi cook, thêm 3 hàm api-client, và 3 mutation hooks với invalidation đúng quy tắc (success + error).

## Requirements
- Functional:
  - **Verify contracts:** 3 POST paths; query `force` (UI không gửi); response = `Admin*SurfaceResponse` 260817 (`validity`, essay `source`). **Cấm** thêm schema POST mới. Cấm local types trùng contracts.
  - 3 hàm api-client: `regenerateAdminQuestionWritingGuide|Collocations|SampleEssay(id)` — POST, **không** `force`, typed `Admin*SurfaceResponse`.
  - 3 mutation hooks: `onSuccess`/`onError` đều invalidate. Generate/regenerate phải invalidate **cả 3** surface keys (`writing-guide`, `collocations`, `sample-essay`) + question + list — helper hiện tại (`:84-90`) khi `kind=sample-essay` **không** đụng guide/collocations. PATCH giữ helper cũ.
  - Essay success: không toast cascade spend; G/C success → toast nhắc tab bài mẫu.
- Non-functional:
  - Additive-only: không đổi signature/behavior hooks/mutations hiện có.
  - Pending state expose cho caller (`isPending`) để phase 5 disable button.
  - Version-change là natural cache-miss của get-or-generate (guide freshness gate `writing-guide.service.ts:245`; essay cache-miss ở key version mới) — KHÔNG cần force cho nút này.

## Architecture
Tab UI (phase 5) → mutation hook → api-client POST → endpoint phase 2 → service get-or-generate (idempotent) → response surface + validity → invalidate `["admin","question-surface",id,kind]` + `["admin","question-surface",id,"sample-essay"]` + `["admin","question",id]` + list prefix (reuse `invalidateSurfaces` có sẵn `use-admin-question-mutations.ts:84-90`).

## Related Code Files
- Modify: `apps/web/src/app/api-client.ts` (3 hàm POST cạnh `updateAdminQuestion*` ~`:812-844`; pattern `removeAdminQuestionWatermark` `:943`)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (3 mutation + return)
- Modify: none in contracts unless phase 2 forgot to reuse 260817 types (contingency only)

## Implementation Steps
1. Verify phase 2 endpoints đã implement + smoke 1 endpoint: path, response shape, status codes. Ghi chênh lệch vào section Notes dưới.
2. (Contingency) Thêm POST response types vào contracts nếu thiếu.
3. Thêm 3 hàm api-client (POST, no body, no force; typed return).
4. Thêm 3 mutation hooks: invalidate success + error, toast tiếng Việt ngắn, expose `isPending`.
5. `pnpm run typecheck` — green.

## Success Criteria
- [x] 3 hàm api-client compile + gọi đúng endpoint đã verify
- [x] 3 mutation hooks invalidate trên success VÀ error; pending state expose
- [x] Không regression: hooks hiện có trong return object giữ nguyên tên/shape
- [x] `pnpm run typecheck` green

## Risk Assessment
- Phase 2 spec drift khi implement → bước 1 bắt ngay (404/shape sai). Response: bổ sung types contingency hoặc chỉnh client; không tự chế endpoint khác spec.
- Response thiếu `cascade` → dùng copy toast tĩnh nhắc essay tab — không block.

## Notes
_(ghi kết quả verify contracts ở bước 1 khi cook)_
