---
phase: 1
title: "GPT Image 2 watermark helper"
status: pending
priority: P1
effort: "2.5h"
dependencies: []
---

# Phase 1: GPT Image 2 watermark helper

## Overview

Tạo pure helper (buffer in → buffer out) gọi OpenAI Images Edit với `gpt-image-2` để xóa watermark, kèm unit test mock SDK. Không wire Nest endpoint ở phase này.

## Requirements

- Functional:
  - Export function/module nhận `Buffer` ảnh input + deps inject (`OpenAI` client hoặc narrow `images.edit` fn).
  - Gọi `client.images.edit` với:
    - `model: "gpt-image-2"`
    - `image`: file từ buffer qua `toFile` (SDK `openai` package) — MIME `image/png` hoặc detect từ magic bytes nếu cần
    - `prompt`: constant cố định (không user-editable v1)
    - `quality: "medium"`
    - `size: "auto"`
    - `output_format: "png"` (nếu SDK/API hỗ trợ field này trên edit)
    - `n: 1` (implicit)
  - Decode `response.data[0].b64_json` → `Buffer`.
  - Throw Error rõ nếu thiếu b64 / API error.
- Non-functional:
  - Không network trong unit test (inject mock).
  - Không phụ thuộc Nest/Mongo/R2.
  - File ≤ ~200 LOC; kebab-case tên dài self-documenting.

## Architecture

```text
remove-watermark-via-gpt-image-2.ts
  WATERMARK_REMOVAL_PROMPT (const)
  createGptImage2OpenAiClient(getEnv) → OpenAI { timeout: 180_000, maxRetries: 0 }
  removeWatermarkViaGptImage2(buffer, deps?) → Promise<Buffer>
```

**Prompt invariant (English, fixed):** tinh thần — remove only semi-transparent watermark text/logo overlays; preserve chart/table pixel-faithfully (numbers, axes, labels, grid, geometry, colors, legend, title); reconstruct only local background under watermark from neighbors; do not invent/estimate/correct data; do not re-typeset/re-layout/crop/add text.

**Tránh từ:** improve, redraw, clean up, make professional, fix OCR.

## Related Code Files

- Create:
  - `apps/api/src/admin/remove-watermark-via-gpt-image-2.ts` (hoặc `apps/api/src/writing-question-crawler/` nếu muốn shared — **prefer `admin/`** vì crawler không dùng GPT)
  - `apps/api/src/admin/remove-watermark-via-gpt-image-2.test.ts`
- Modify: none (phase 1)
- Read-only refs:
  - `apps/api/src/grading/grading-openai-runtime.ts` — pattern client timeout/retries (không reuse)
  - OpenAI docs: images edit + model `gpt-image-2`

## Implementation Steps

1. **Pre-cook spike gate (blocking, có thể manual script ngoài unit test):**
   - Confirm org verification GPT Image trên key dev.
   - Chạy 3–5 residual samples (vd samples trong `tmp-watermark-removal/` hoặc residual YouPass) qua edit; side-by-side check số liệu.
   - Ghi kết quả ngắn vào `plans/260811-1211-admin-remove-watermark-via-gpt-image-2/reports/spike-gpt-image-2-fidelity.md` (pass/fail).
   - Fail spike → STOP, không cook phase 2.
2. Tạo helper + prompt constant + client factory (`OPENAI_API_KEY`, optional `OPENAI_BASE_URL` giống grading nếu project dùng).
3. Map file input: `toFile(buffer, "source.png", { type: "image/png" })` (hoặc jpeg nếu buffer là jpeg — detect magic bytes `FF D8` / `89 50`).
4. Unit tests:
   - Happy: mock edit returns b64 → buffer equals decoded.
   - Missing b64 → throws.
   - API throws → rethrow/wrap message.
   - Assert edit called with `model: "gpt-image-2"` và quality medium.

## Success Criteria

- [x] Helper export pure, injectable deps.
- [x] Unit tests pass without real OpenAI network.
- [x] Spike report exists with **pass** on chart number fidelity (or explicit STOP).
- [x] No changes to crawler/magick pipeline.

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Spike fidelity fail | Numbers differ | Iterate prompt once; if still fail → NO-GO, keep magick + manual upload |
| SDK field names differ (openai v5) | typecheck fail | Read installed `openai` types for `images.edit` params; align |
| Org not verified | 403 on spike | Unblock org verification before cook |

## Rollback

Xóa helper file + test; endpoint vẫn magick (chưa wire).
