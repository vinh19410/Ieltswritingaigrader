---
phase: 2
title: "Wire admin remove-watermark endpoint"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Wire admin remove-watermark endpoint

## Overview

Thay bước `pipeline.removeWatermark` (ImageMagick) trong `AdminWritingQuestionsService.removeWatermark` bằng helper GPT Image 2. Giữ download/R2/self-heal/atomic semantics.

## Requirements

- Functional:
  - `removeWatermark(id)` flow:
    1. Load doc, validate sourceUrl http(s) — **giữ**.
    2. Resolve r2Key (reuse R2 key / YouPass asset / manual/{id}) — **giữ**.
    3. `shouldSelfHealSource` — **giữ**.
    4. `downloadImage` từ ImagePipeline — **giữ**.
    5. **NEW:** `removeWatermarkViaGptImage2(original)` thay `pipeline.removeWatermark`.
    6. `uploadR2(r2Key, cleaned)` — **giữ**.
    7. `$set` imageUrl + updatedAt (+ sourceImageUrl) — **giữ**.
  - Error path: catch → log → `InternalServerErrorException` với message (không leak API key).
  - Log success: include `model=gpt-image-2` + duration.
- Non-functional:
  - Admin module inject/create GPT OpenAI client (lazy factory OK).
  - Không cần `@UseGuards` per-handler (class-level đã có).
  - Không recompute contentHash.

## Architecture

```text
AdminWritingQuestionsService
  imagePipelineFactory → download + uploadR2 only
  gptWatermarkRemover   → removeWatermarkViaGptImage2
```

**DI options (pick KISS matching module):**

- A) Constructor optional deps factory giống `ImagePipelineFactory` (test inject mock) — **recommended**.
- B) Direct `new OpenAI` inside method — harder to test; avoid.

Update `admin.module.ts` nếu cần provider; có thể factory pure function không Nest provider.

## Related Code Files

- Modify:
  - `apps/api/src/admin/admin-writing-questions.service.ts` — swap dewatermark step
  - `apps/api/src/admin/admin.module.ts` — wire factory nếu cần
  - `apps/api/src/admin/admin-writing-questions.remove-watermark.test.ts` — mock GPT helper thay `removeWatermark` magick
- Optionally modify comments on controller noting GPT engine (không đổi route).
- Do **not** modify:
  - `image-watermark-pipeline.ts` magick algorithm (crawler)
  - FE button path (vẫn cùng URL)
  - batch script

## Implementation Steps

1. Inject `RemoveWatermarkFn` / factory vào service (default: real helper + client from env).
2. Replace `pipeline.removeWatermark(original)` call site.
3. Ensure pipeline still constructed only for download/upload (or split deps if cleaner — YAGNI: keep pipeline, just don't call removeWatermark).
4. Update existing unit tests:
   - Happy path still asserts R2 key reuse / self-heal.
   - Failure path: GPT throws → no `updateOne`.
   - Remove expectation that magick `removeWatermark` is called; assert GPT mock called with buffer.
5. Map OpenAI error messages to safe admin-facing Vietnamese/English mixed messages consistent with existing style (`Xử lý ảnh thất bại: ...`).

## Success Criteria

- [x] Admin path không gọi `execFile('magick', ...)`.
- [x] Existing R2/self-heal/atomic tests updated and green.
- [x] Controller route path unchanged.
- [x] Missing `OPENAI_API_KEY` fails loud when button used (not at module boot if other admin routes must work — prefer lazy client on call).

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Boot fail without OPENAI_API_KEY | Module init throws | Lazy create client on first removeWatermark call |
| Double cost on retry | maxRetries>0 | Enforce maxRetries=0 in client factory |
| Partial upload then DB fail | rare | Keep order: upload then DB; accept orphan R2 if DB fails after upload (same as today) |

## Rollback

Revert service to `pipeline.removeWatermark`; keep helper unused.
