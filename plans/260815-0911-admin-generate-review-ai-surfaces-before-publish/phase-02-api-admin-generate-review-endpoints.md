---
phase: 2
title: "API: admin generate + review endpoints"
status: pending
priority: P1
effort: "0.5d"
dependencies: [1]
---

# Phase 2: API admin generate + review endpoints

## Overview
6 route mới trên `AdminWritingQuestionsController`: 3 POST generate (có `?force=true`) gọi service với `allowUnpublished: true`, 3 GET review đọc cache (không spend). Theo verb-route precedent `POST /admin/questions/:id/remove-watermark` (`admin-writing-questions.controller.ts:207`).

## Requirements
- Functional:
  - `POST /admin/questions/:id/generate-writing-guide|generate-collocations|generate-sample-essay?force=true|false` — get-or-generate (idempotent, cache-hit trả nhanh không spend); `force=true` gọi force path của service tương ứng (phase 1: bypass in-flight → unset → generate). Trả về response schema của surface (FE render ngay trong dialog). HttpCode 200. **Essay: KHÔNG trả legacy `sampleEssay` fallback như success** — nếu framework generation fail, propagate error (admin cần biết regen fail, không đọc nhầm bài legacy như bài mới; Finding 11).
  - `GET /admin/questions/:id/writing-guide|collocations|sample-essay` — cached-read ONLY (KHÔNG gọi model), **cùng validity predicate với public read path + flags** (Finding 10): guide trả 404 khi `version !== GUIDE_SCHEMA_VERSION`; collocations trả 404 khi unparseable (`toCurrentCollocationGroups` null); essay trả 404 khi stale-hash (helper `currentEntry` dùng chung từ phase 1), response qua `normalizeSampleEssaySections` (shape khớp `sampleEssayResponseSchema`); **legacy `sampleEssay` hiển thị kèm đánh dấu `source: 'legacy'`** (Finding 11).
  - Response shapes reuse contracts hiện có: `writingGuideResponseSchema`, `collocationSuggestionsResponseSchema`, `sampleEssayResponseSchema` (DRY).
  - **Module wiring (Finding 1 — Critical):** `WritingQuestionsModule` hiện export `[SampleEssayService, SampleEssayFrameworkService, WritingQuestionsService, WritingGuideService]` nhưng **THIẾU `CollocationService`** (`writing-questions.module.ts:13-14`). Bắt buộc: thêm `CollocationService` vào `exports`, `AdminModule` **import `WritingQuestionsModule`**, **TUYỆT ĐỐI không re-provide service trong AdminModule** (re-provide tạo instance thứ 2 → dedupe Map bị chia cắt → double-spend — đúng cái phase 1 chống). Precedent duplicate-provider có chủ đích trong `admin.module.ts:25-36` KHÔNG áp dụng ở đây.
  - Spend attribution (Finding 12): controller capture user id từ auth guard (`req.userId` pattern hiện có) → truyền `operatorUserId` vào service option.
- Non-functional:
  - Guard: 6 route nằm sau `@UseGuards(AuthGuard, AdminGuard)` của controller — paid spend chỉ sau Clerk token + `ADMIN_USER_IDS` allowlist.
  - **Throttle riêng (Finding 13):** `@Throttle({ default: { limit: 2, ttl: 60000 } })` trên 3 POST generate routes — global throttler 60/min/IP (`app.module.ts:41-46`) không bound fleet-wide `?force=true` loop với admin token bị compromisel; mỗi essay gen 8k-12k completion tokens, cần ceiling hẹp hơn.

## Architecture
Controller mỏng: parse param + query, delegate service với `{ allowUnpublished: true, operatorUserId, force }`, map response. Validate id qua ObjectId transform pattern hiện có (`requireObjectId`). Force semantics: `force === 'true'` → force path; else get-or-generate.

## Related Code Files
- Modify: `apps/api/src/admin/admin-writing-questions.controller.ts` (6 route mới + throttle decorator)
- Modify: `apps/api/src/admin/admin.module.ts` (import `WritingQuestionsModule`)
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts` (**thêm `CollocationService` vào `exports`** — Finding 1)
- Modify (nếu cần): `packages/contracts/src/admin-writing-questions-contracts.ts` — chỉ khi thêm request schema cho force query (query đơn giản `force?: 'true'|'false'` có thể parse trực tiếp, ưu tiên không thêm schema)

## Implementation Steps
1. `writing-questions.module.ts`: thêm `CollocationService` vào exports; `admin.module.ts`: import `WritingQuestionsModule` (không providers mới).
2. Thêm 3 POST generate route (param id, query force, capture operatorUserId, gọi service với `allowUnpublished: true`, trả surface response; essay propagate lỗi generation).
3. Thêm 3 GET review route — delegate read-cached helper của service theo đúng validity predicate (không viết lại presence check; không spend).
4. Guard wiring test: mở rộng `admin-writing-questions.controller.guard-wiring.test.ts` cho 6 route mới (HANDLER_NAMES list) + assert throttle decorator trên 3 POST.
5. Controller/service tests (pattern `admin-writing-questions.remove-watermark.test.ts`):
   - POST generate draft → 200 + data + **3 cache field persisted** (end-to-end bắt sót filter `:135`); `?force=true` → force path (bypass in-flight); essay gen fail → error (không legacy 200); không phải admin → 403; id rác → 404.
   - GET review: valid cache → 200; **stale-version guide / unparseable collocations / stale-hash essay → 404** (khớp badge); legacy essay → 200 + `source: 'legacy'`; KHÔNG gọi model (assert mock model 0 calls).
   - DI wiring test: admin controller + `SampleEssayFrameworkService` nhận **cùng instance** `CollocationService` (chống instance-forch regress — spy dedupe Map hoặc token assert).

## Success Criteria
- [ ] 6 route hoạt động đúng spec, guard + throttle test phủ đủ
- [ ] GET review không bao giờ trigger model call; stale entries trả 404 đồng nhất với badge flags
- [ ] Draft generate xong public endpoint vẫn 404 (integration test hoặc smoke)
- [ ] Một instance duy nhất mỗi service qua 2 module (test chứng minh)
- [ ] `pnpm --filter @writebuddy/api test` green; typecheck clean

## Risk Assessment
- Long request essay lạnh: mỗi request chỉ sinh MỘT surface (deps phải warm trước — phase 3 đảm bảo thứ tự; gọi essay trực tiếp khi deps lạnh vẫn có thể tự sinh deps nội bộ ~90s worst). **Mitigation thật:** FE tuần tự + skip essay khi deps fail (phase 3); nếu smoke vẫn 504 → công việc mới thêm config timeout tường minh (hiện KHÔNG tồn tại timeout config nào trong `apps/api/src` — đã verify, không viện dẫn precedent hư cấu).
- Re-provide nhầm service trong AdminModule (theo thói quen precedent duplicate-provider) → instance-forch → dedupe vô hiệu. Mitigation: DI wiring test ở Success Criteria + comment module ghi rõ cấm re-provide.
