---
phase: 1
title: "Web data layer: verify contracts + api-client + mutation hooks"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Web data layer — verify contracts + api-client + mutation hooks

## Overview
Lớp dữ liệu web cho nút Re-generate: verify 3 POST generate endpoint của plan 0911 đã merge đúng spec, thêm 3 hàm api-client, và 3 mutation hooks với invalidation đúng quy tắc (success + error).

## Requirements
- Functional:
  - **Verify contracts (bước đầu tiên, kongming bắt buộc):** đọc code thật sau khi 0911 Phase 2 merge — endpoint paths `POST /admin/questions/:id/generate-writing-guide|generate-collocations|generate-sample-essay`, query `force` (ta KHÔNG dùng), response shape = surface schema + `validity` (reuse contracts surface hiện có của 260817). Nếu thiếu types POST response trong `@writebuddy/contracts` → thêm minimal types (`apps/web` không tự khai local types trùng contracts).
  - 3 hàm api-client: `regenerateAdminQuestionWritingGuide(id)`, `regenerateAdminQuestionCollocations(id)`, `regenerateAdminQuestionSampleEssay(id)` — POST, **không** `force` param, return typed response.
  - 3 mutation hooks trong `useAdminQuestionMutations`: `mutationFn` wrap api-client; `onSuccess` → toast + `invalidateSurfaces(id, kind)`; `onError` → toast lỗi + **vẫn invalidate** (server có thể land sau proxy timeout — precedent remove-watermark `use-admin-question-mutations.ts:139-144`).
  - Essay regenerate success: KHÔNG toast spend warning cascade (chính nó là hành động spend có confirm rồi); guide/collocations regenerate success → toast cascade nhắc kiểm tra essay tab (dùng `cascade` từ response nếu có, else copy tĩnh).
- Non-functional:
  - Không đổi signature/behavior của hooks/mutations hiện có (additive-only).
  - Pending state phải expose cho caller (`isPending`) để Phase 2 disable button.

## Architecture
Data flow: Tab UI (Phase 2) → mutation hook → api-client POST → 0911 endpoint → service get-or-generate (idempotent, version-mismatch = natural cache miss) → response surface + validity → invalidate `["admin","question-surface",id,kind]` + `["admin","question-surface",id,"sample-essay"]` + `["admin","question",id]` + list prefix (reuse `invalidateSurfaces` có sẵn `use-admin-question-mutations.ts:84-90`).

## Related Code Files
- Modify: `apps/web/src/app/api-client.ts` (3 hàm POST, đặt cạnh `updateAdminQuestion*` ~`:812-844`; pattern `removeAdminQuestionWatermark` `:943`)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (3 mutation + return; giữ nguyên các hook hiện có)
- Modify (chỉ contingency khi 0911 chưa cung cấp): `packages/contracts/src/admin-question-learning-content-contracts.ts` (types POST response)

## Implementation Steps
1. Verify 0911 Phase 2 đã merge + smoke 1 endpoint (curl hoặc test): path, response shape, status codes. Ghi nhận chênh lệch với spec vào section Notes dưới nếu có.
2. (Contingency) Thêm POST response types vào contracts nếu thiếu; build contracts nếu workspace cần.
3. Thêm 3 hàm api-client (POST, no body, no force; typed return).
4. Thêm 3 mutation hooks: invalidate success + error, toast copy tiếng Việt ngắn gọn, expose `isPending`.
5. `pnpm run typecheck` — green.

## Success Criteria
- [ ] 3 hàm api-client compile + gọi đúng endpoint đã verify
- [ ] 3 mutation hooks invalidate trên success VÀ error; pending state expose
- [ ] Không regression: các hook hiện có trong return object giữ nguyên tên/shape
- [ ] `pnpm run typecheck` green

## Risk Assessment
- 0911 Phase 2 chưa merge / spec drift → bước 1 bắt được ngay (404 hoặc shape sai). Response: bổ sung types contingency hoặc điều chỉnh client; không tự chế endpoint khác spec.
- Response thiếu `cascade` (guide/collocations regenerate) → dùng copy toast tĩnh nhắc kiểm tra essay tab — không block.

## Notes
_(ghi kết quả verify contracts ở bước 1 khi cook)_
