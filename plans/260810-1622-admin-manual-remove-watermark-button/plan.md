---
title: "Admin manual remove-watermark button in question edit popup"
description: "Nút 'Xóa watermark & upload lại R2' trong popup Sửa câu hỏi (admin) — trigger dewatermark + reupload cho ảnh chưa được làm sạch tốt"
status: completed
priority: P2
effort: 3.5h
tags: [admin, watermark, r2, imagemagick, ux]
created: 2026-08-10
---

# Admin manual remove-watermark button

## Red Team Corrections (kongming, 2026-08-10) — MUST APPLY IN COOK

Verdict: GO_CONDITIONAL. Áp dụng 4 điều chỉnh sau khi implement (đã reflect vào phase-01):

1. **R2 key routing — reuse existing R2 key trước khi parse**. Doc đã migrate không có `sourceImageUrl` → fallback về `imageUrl` (đã là R2 URL) → `parseYoupassAssetId` fail → hiện plan sẽ dùng `manual/{id}.png` → tạo orphan object, crawler tuần sau sẽ đè lại bằng bản xấu. **Sửa**: nếu `imageUrl` bắt đầu bằng `R2_PUBLIC_URL` → **reuse nguyên key hiện có trong imageUrl** (strip prefix). Chỉ khi không phải R2 mới xét YouPass → `manual/{id}.png`.
2. **Không recompute `contentHash`** trong endpoint này (đảm bảo skip). `create-writing-question-content-hash.ts` hash anchor vào `sourceImageUrl ?? imageUrl`; ta không đụng cả 2 field đã có → hash không đổi tự nhiên.
3. **Self-heal `sourceImageUrl`** cho mọi doc chưa có sourceImageUrl mà imageUrl chưa phải R2 URL (không chỉ YouPass). Set `sourceImageUrl = old imageUrl` trước khi update. Giữ nguồn cho lần bấm sau.
4. **Response shape**: trả `toResponse(doc)` trần (như PATCH `/admin/questions/:id` hiện có), KHÔNG wrap `{ question: doc }`. FE parse đúng schema hiện có.

Ghi chú thêm (không blocking):
- Guard đã class-level trong controller → **không cần** `@UseGuards` per-handler.
- SSRF-lite: validate `sourceUrl.startsWith('http://') || 'https://'` trước khi download (dù admin-only).
- Log success (duration, key, questionId) + failure — cần khi admin debug.
- CDN stale: `?v=` chỉ bust cache trong admin popup; surface student-facing vẫn thấy cache TTL cũ. Chấp nhận có chủ đích (đưa vào Non-Goals).
- Bug ngoài scope: `admin-writing-questions.service.ts:251-271` `toHashRecord` bỏ rơi `sourceImageUrl` → hash drift trên PATCH sau crawl. Không fix trong plan này; ghi chú vào Open Questions.

Full advisory: kongming inline (không tạo report file).

## Context

- Pipeline crawler đã có: [image-watermark-pipeline.ts](apps/api/src/writing-question-crawler/image-watermark-pipeline.ts) export `downloadImage`, `removeWatermark`, `uploadR2`, `headR2`, `processYoupassImage`, `createImagePipeline`, `resolveImagePipelineConfig`.
- Batch backfill: [remove-youpass-watermarks-batch.ts](apps/api/src/scripts/remove-youpass-watermarks-batch.ts) chạy pipeline per-record, cập nhật `imageUrl` + `sourceImageUrl` + `updatedAt`.
- Popup admin: [admin-question-form-dialog.tsx](apps/web/src/app/components/admin-question-form-dialog.tsx) với edit mode, dùng [admin-question-form-fields.tsx](apps/web/src/app/components/admin-question-form-fields.tsx) render `QuestionImagePreview` (line 122-146).
- Admin API: [admin-writing-questions.controller.ts](apps/api/src/admin/admin-writing-questions.controller.ts) PATCH `/admin/questions/:id` guard `AuthGuard + AdminGuard`; service ở [admin-writing-questions.service.ts](apps/api/src/admin/admin-writing-questions.service.ts) (partial update `$set`/`$unset`).
- Frontend API client: [api-client.ts](apps/web/src/app/api-client.ts) `updateAdminQuestion()` line 750-774.
- **User pain:** Sau crawl, một số ảnh vẫn còn watermark do algorithm chưa cover hết variants (VD: forest-industry, wm-a/b/c samples đang test). Admin cần re-trigger thủ công per-question khi phát hiện.

## Desired Outcome

- Popup "Sửa câu hỏi" (edit mode) có nút **"Xóa watermark & upload lại R2"** ngay dưới ảnh preview.
- Click nút → gọi endpoint mới `POST /admin/questions/:id/remove-watermark` → server tải ảnh từ `imageUrl` hiện tại (hoặc `sourceImageUrl` nếu có, để dewatermark từ bản chưa xử lý) → chạy `removeWatermark` → upload R2 (force overwrite) → cập nhật `imageUrl` + `updatedAt` → trả về doc.
- Button hoạt động với **bất kỳ URL nào** (YouPass hay không) — R2 key strategy (áp dụng theo thứ tự):
  1. Nếu `imageUrl` hiện tại bắt đầu bằng `R2_PUBLIC_URL` → **reuse key hiện có trong URL** (strip `R2_PUBLIC_URL + '/'`). Giữ URL bất biến, không tạo orphan.
  2. Ngược lại, parse `sourceUrl` bằng `parseYoupassAssetId` → nếu có assetId → key `writing-questions/{assetId}.png`.
  3. Không match → key `writing-questions/manual/{questionId}.png`.
- Force = true luôn (bypass HEAD cache) — đúng intent "manual re-trigger vì lần trước clean chưa tốt".
- Failure atomic: bất kỳ bước nào fail → **không sửa DB**, trả HTTP 500 + message chi tiết cho admin retry.
- Frontend cache-bust: ảnh preview append `?v={updatedAt.getTime()}` sau khi mutation success → hiện ngay bản mới.

## Non-Goals

- KHÔNG batch/queue — sync HTTP request (button loading state, magick+R2 vài giây).
- KHÔNG thay đổi crawler / scheduler / batch script.
- KHÔNG watermark detection tự động (admin quyết định khi nào bấm).
- KHÔNG audit log riêng (đã có `updatedAt` và Mongo change stream nếu cần forensic sau này).
- KHÔNG expose endpoint cho non-admin.
- KHÔNG resize/convert format — chỉ dewatermark như pipeline hiện tại.
- KHÔNG purge CDN cache surface student-facing — cache-bust `?v=` chỉ áp dụng cho admin popup; user-facing xem imageUrl gốc sẽ thấy bản mới sau TTL edge cache tự hết.

## Acceptance Criteria

- [x] Popup edit question có nút "Xóa watermark & upload lại R2" ngay dưới ảnh preview; button ẩn ở create mode (không có id).
- [x] Click nút với ảnh YouPass còn watermark → sau ~5-10s, ảnh preview cập nhật thành bản đã xóa watermark; toast "Đã xóa watermark & upload lại".
- [x] Click nút với ảnh không phải YouPass (giả lập, hoặc URL bất kỳ tồn tại) → cũng chạy được, R2 key `writing-questions/manual/{questionId}.png`.
- [x] Endpoint `POST /admin/questions/:id/remove-watermark` yêu cầu `AuthGuard + AdminGuard` (401/403 nếu không auth).
- [x] Endpoint không đổi `contentHash` (imageUrl giữ nguyên nếu YouPass — R2 URL identical vì cùng assetId key; hoặc pattern manual/ ổn định theo questionId).
- [x] Magick/download/R2 fail → doc không đổi, trả 500 + message.
- [x] Không có leak temp file (magick dùng `try/finally rm` như pipeline hiện tại).
- [x] Unit test cho controller/service happy path + 2 failure paths (download fail, upload fail).
- [x] Frontend test cho button visibility (edit-only) + loading state + toast.

## Ship

Shipped qua commit `f3a08350` "feat(admin): manual remove-watermark & re-upload R2 button in question edit dialog (#160)" trên develop. **Superseded bởi** plan `260811-1211-admin-remove-watermark-via-gpt-image-2` (completed) — implementation GPT Image 2 thay ImageMagick cho chất lượng tốt hơn. Cả 2 plan bundleged vào v0.0.36 qua PR #175 (merge `9841aa2a`). Code verify: `admin-questions-list.tsx:53,216-217` (`removeWatermarkMutation`).

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Backend endpoint + service](./phase-01-backend-endpoint.md) | Done |
| 2 | [Frontend button and mutation](./phase-02-frontend-button-and-mutation.md) | Done |
| 3 | [Tests and verification](./phase-03-tests-and-verification.md) | Done |

## Key Decisions

1. **Endpoint shape**: `POST /admin/questions/:id/remove-watermark` — dedicated action verb, tách khỏi PATCH generic. Rationale: resource-action semantics, dễ audit/log, dễ test riêng.
2. **Nguồn ảnh để dewatermark**: `sourceImageUrl` nếu có (doc post-migration), fallback `imageUrl` (doc cũ hoặc admin-uploaded). Rationale: dewatermark từ bản gốc chưa xử lý tốt hơn dewatermark chồng lên bản đã xử lý dở (phòng khi thuật toán mới thay đổi threshold).
3. **R2 key strategy**: YouPass parseable → `writing-questions/{assetId}.png` (overwrite key crawler đã dùng). Non-YouPass → `writing-questions/manual/{questionId}.png` (stable per question). Rationale: overwrite in-place giữ URL cũ hoạt động, không tạo orphan.
4. **Force = luôn true**: button chỉ có ý nghĩa khi admin muốn re-process. HEAD cache bypass. Rationale: đúng user intent, đơn giản hoá UI.
5. **Composition**: Admin service compose primitives (`downloadImage` + `removeWatermark` + `uploadR2`) thay vì gọi `processYoupassImage`. Rationale: `processYoupassImage` bắt buộc YouPass URL và có HEAD short-circuit; ta cần generic + always-force. KISS: dùng primitives sẵn có, không đẻ thêm public function trong pipeline.
6. **Failure atomic**: try/catch bao trọn download+magick+upload; chỉ update DB sau khi cả 3 bước ok. Rationale: giữ imageUrl cũ khi có lỗi (đúng answer user).
7. **Cache-bust**: frontend inline `?v={new Date(updatedAt).getTime()}` khi render `<img src>`; không lưu ?v vào DB. Rationale: DB clean, cache-bust ephemeral.
8. **Dependency injection**: reuse `createImagePipeline` provider đã có trong crawler module — admin module inject `ImagePipeline` token (hoặc factory). Nếu provider chưa export ra module scope, phase 1 sẽ chuyển provider lên shared module để tái sử dụng.

## Risks

- **`sourceImageUrl` không tồn tại cho doc cũ** → fallback `imageUrl`. Nếu `imageUrl` là R2 URL (doc đã migrate mà mất source) → key routing rule #1 reuse cùng key → download từ R2 → dewatermark → upload đè cùng key. Idempotent lossless (PNG). Chấp nhận cảnh báo mềm ở FE nếu muốn. Nhờ self-heal đúng điều kiện (`!isR2Url(imageUrl)`), ta KHÔNG set `sourceImageUrl = R2 URL` (tránh anchor hash sai).
- **R2 write đè key crawler-managed**: hai luồng cùng ghi cùng key nhưng cùng bucket, cùng convention. Concurrent write hiếm (admin thao tác thủ công, crawler chạy Monday 03:00). **Mitigation**: chấp nhận last-write-wins; document trong phase 1.
- **ImageMagick không có trong test env**: pipeline dùng `execFile('magick', ...)`. Unit test admin service phải inject mock `ImagePipeline` (không gọi thật). **Mitigation**: dùng dependency injection pattern như batch script test đã làm.
- **Timeout button trên UI dài**: magick + R2 có thể 5-15s. TanStack Query default timeout dài; browser fetch cũng không timeout mặc định. **Mitigation**: server-side có sẵn timeouts (`MAGICK_TIMEOUT_MS=30s`, `R2_TIMEOUT_MS=15s`); client hiện spinner + disable button khi pending; toast lỗi rõ nếu quá.
- **`contentHash` re-compute**: hash anchor vào `sourceImageUrl ?? imageUrl` (create-writing-question-content-hash.ts). Endpoint này KHÔNG recompute hash và KHÔNG đổi value của cả 2 field trên doc đã migrate (reuse R2 key = imageUrl identical; self-heal chỉ chạy khi imageUrl chưa phải R2). Với doc chưa migrate → self-heal set `sourceImageUrl = old imageUrl` → hash-anchor = old imageUrl = giá trị hash cũ. Không drift.
- **Concurrent button clicks**: 2 admin cùng bấm cùng question — race giữa 2 request. Chấp nhận: kết quả cuối là request thắng cuối; doc luôn ở trạng thái nhất quán. Không thêm lock.

## Related Files

Nguồn cần đọc/sửa:
- [image-watermark-pipeline.ts](apps/api/src/writing-question-crawler/image-watermark-pipeline.ts) — reuse primitives (không sửa).
- [admin-writing-questions.controller.ts](apps/api/src/admin/admin-writing-questions.controller.ts) — thêm handler mới.
- [admin-writing-questions.service.ts](apps/api/src/admin/admin-writing-questions.service.ts) — thêm method `removeWatermark(id)`.
- [admin-writing-questions.module.ts](apps/api/src/admin/admin-writing-questions.module.ts) — wire `ImagePipeline` provider.
- [admin-question-form-dialog.tsx](apps/web/src/app/components/admin-question-form-dialog.tsx) — inject button/prop vào form.
- [admin-question-form-fields.tsx](apps/web/src/app/components/admin-question-form-fields.tsx) — thêm button dưới `QuestionImagePreview`, cache-bust ?v.
- [api-client.ts](apps/web/src/app/api-client.ts) — thêm `removeAdminQuestionWatermark(id)`.
- [use-admin-question-mutations.ts](apps/web/src/app/hooks/use-admin-question-mutations.ts) *(hoặc tương đương)* — thêm hook mutation.
- `packages/contracts/src/admin-*.ts` — thêm request/response schema Zod nếu contract chung.

Sẽ tạo mới:
- `apps/api/src/admin/admin-writing-questions.remove-watermark.spec.ts` (unit test service happy + failure paths).
- Frontend test cho button (nếu convention có sẵn — RTL/Vitest).

## Open Questions

- (Đã confirm với user) Nguồn ảnh: bất kỳ URL (kể cả admin-uploaded non-YouPass) — plan đã handle bằng fallback R2 key `writing-questions/manual/{questionId}.png`.
- (Đã confirm) Failure: giữ imageUrl cũ + 500. Đã lock atomic.
- (Đã confirm) Force: luôn true. Đã lock.
- (Đã confirm) Cache-bust: ?v={updatedAt}. Đã lock (client-side).
- Có cần rate-limit endpoint không? *(P3 — admin scope nhỏ, có thể skip; đặt tạm ngoài scope)*.
- Bug ngoài scope: `admin-writing-questions.service.ts` `toHashRecord` (line ~251-271) bỏ rơi `sourceImageUrl` khi tính hash-input cho PATCH thường → hash drift so với crawl hash. Fix riêng issue sau, không nằm trong plan này.

<!-- slug: admin-manual-remove-watermark-button -->
