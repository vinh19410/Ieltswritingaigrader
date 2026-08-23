---
phase: 2
title: "Tests for rewrite model routing"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Tests for rewrite model routing

## Overview

Khóa routing bằng unit test. Factory hiện tại (`grading-rewrite.service.test.ts:919-925`) chỉ trả `OPENAI_API_KEY` / `OPENAI_MODEL`; `LEARNING_CONTENT_*` = undefined → unofficial adapter. Cùng một `openAiMock` gán cả hai client (`:962-964`). Viết lại factory — đừng “sửa `get() => test-value`” (shape đó không tồn tại ở đây).

## Context Links

- Official adapter mẫu: `learning-content-completion-params.test.ts`
- Live factory: `grading-rewrite.service.test.ts:908-964`
- Generation unofficial assert: `grading-rewrite-generation.test.ts:78-93`

## Requirements

- Functional: config mock = **explicit key map**. Default (hầu hết test cũ): Flash model + **non-official** / unset learning URL → unofficial params (`max_completion_tokens`, không `thinking`).
- Functional: **case official riêng**: `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com` + `LEARNING_CONTENT_API_KEY` dedicated. Assert `max_tokens=12000`, `thinking.type=disabled`, string content, không `image_url`. Official host thiếu dedicated key → constructor throw.
- Functional: **không** gắn assert official (`max_tokens` / `thinking`) vào miss cũ `:310` (prompt alignment) hay `:524` (in-flight coalesce).
- Functional: hai mock **khác object**, hai call log. Visual: `visionCalls.length === 1 && textCalls.length === 0` + `image_url`. Unverifiable / Task 2: ngược lại, không `data:image`.
- Functional: generation helper: (a) no/`undefined` baseURL = unofficial `max_completion_tokens`; (b) official DeepSeek URL = `max_tokens` + thinking disabled; (c) visual = `max_completion_tokens` + image.
- Non-functional: giữ `resolveModelForTask` matrix. Thêm `resolveVisionRuntime` (ignore `OPENAI_BASE_URL`).

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite.service.test.ts`
- Modify: `apps/api/src/grading/grading-rewrite-generation.test.ts` (HEAD clean — **phải** thêm case, đừng quên vì `git status` không hiện)
- Modify: `apps/api/src/grading/grading-openai-runtime.test.ts`

## Implementation Steps

1. Viết lại `createServiceContext` config: map key tường minh. Default unofficial. Optional override official.
2. Tách `textMock` / `visionMock` + `textCalls` / `visionCalls`. Xóa shared `openAiCalls` trên routing cases.
3. Thêm test official text miss (env map + dedicated key).
4. Sửa visual `:562-600` và unverifiable `:630-669` sang hai log. Giữ `:310` / `:524` cho prompt/coalesce.
5. Generation: giữ case hiện tại là unofficial; thêm official + visual.
6. Runtime: vision host ≠ wokushop; missing `OPENAI_API_KEY` throw.
7. Chạy hẹp: `pnpm --filter @writebuddy/api exec node --test src/grading/grading-rewrite.service.test.ts src/grading/grading-rewrite-generation.test.ts src/grading/grading-openai-runtime.test.ts src/writing-questions/learning-content-openai-runtime.test.ts src/writing-questions/learning-content-completion-params.test.ts`

## Success Criteria

- [x] Đảo client trên visual/text làm test đỏ
- [x] Official key-gate + official token-field test xanh
- [x] `:310` / `:524` không assert `thinking` / `max_tokens`
- [x] `resolveModelForTask` tests còn
- [x] Focused command xanh

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Shared mock còn | visual test chỉ regex `openAiCalls[0]` | Hai log bắt buộc |
| Assert official trên factory default | test đỏ vĩnh viễn | Case riêng |
| Quên generation test vì file clean | `git status` không hiện file | Related Code Files bắt Modify |

## Security Considerations

Fixtures không nhét secret thật. Không snapshot apiKey.
