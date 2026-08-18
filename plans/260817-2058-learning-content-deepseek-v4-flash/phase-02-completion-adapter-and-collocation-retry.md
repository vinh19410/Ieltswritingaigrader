---
phase: 2
title: "Completion adapter + collocation retry"
status: pending
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: Completion adapter + collocation retry

## Overview

Map call shape hiện tại (OpenAI reasoning + `max_completion_tokens` + `image_url`) sang contract DeepSeek V4 Flash khi host là official, giữ OpenAI-compat khi host là gateway hiện tại.

## Context Links

- Official Chat Completions: user `content` = string. Không `image_url`.
- Thinking default **on**. Disable: top-level `thinking: { type: "disabled" }` trên object `create()` (OpenAI SDK `^5.8.0` POST nguyên body; **không** có `extra_body`).
- Token field official = `max_tokens`. Custom/reasoning = `max_completion_tokens` only (`completions.d.ts:1278-1281` — `max_tokens` không tương thích o-series; luna rollback cần field này).
- JSON empty `content` = bug official. Collocation throw ngay `Empty response from OpenAI` (`collocation.service.ts:264-267`) — không repair.
- Guide/essay: `runValidatedWritingGeneration` 1 repair. Empty string → parse fail → repair.
- Image emit: `writing-guide-prompt-builder.ts:44-48`, `sample-essay-prompt-builder.ts:61-62`. Essay Task 2 **luôn** emit content array. Tests assert `/image_url/` trên custom.

## Requirements

- Functional: reuse `isOfficialDeepSeekHost` từ phase 1. `undefined`/empty baseURL = **không** official (SDK default OpenAI).
- Functional: `buildLearningContentCompletionParams({ model, messages, maxTokens, baseURL })` trả object cho `chat.completions.create`:
  - always: `model`, `messages` (maybe rewritten), `response_format: { type: 'json_object' }`
  - official: `max_tokens` only, top-level `thinking: { type: 'disabled' }`. Flatten every user/system content array → string (join text parts; mỗi `image_url.url` → `serializeUntrustedWritingData('image-url', url)`). Không còn part `image_url`. Mọi `messages[].content` trên wire là `string`.
  - custom gateway: **chỉ** `max_completion_tokens`; messages **không** flatten; **không** gửi `thinking`; **không** gửi `max_tokens`.
- Functional: 3 `create()` gọi helper. Budget: guide 12000, colloc 6000, essay 8000 (giữ số hiện tại; thinking off nên headroom thừa, không cắt v1).
- Functional: collocation `generateWithAI`: `content` empty **hoặc** whitespace sau lần 1 → log attempt 1 `success: false`, gọi lại 1 lần với thêm 1 user line `"Return the JSON object now."` (giữ chữ `json`), rồi mới throw. Không retry parse error / 4xx.
- Non-functional: tests host-aware. Official path **không** chứa `image_url`. Custom path Task 1 **có** `image_url` (giữ test hiện tại khi mock baseURL không phải deepseek).

## Architecture

```
create()
  params = buildLearningContentCompletionParams(...)
  openai.chat.completions.create(params)
  text = choices[0].message.content   // never parse reasoning_content
```

Flatten chỉ khi official. Custom wokushop giữ multimodal — họ đã gửi chart Task 1.

Prompt builders **không** bắt buộc đổi. Adapter flatten sau khi builder emit parts. Test builder vẫn assert image_url (đúng — builder emit; adapter strip). Service-level tests: inject official baseURL → request.messages JSON không match `/image_url/`.

## Related Code Files

- Create: `apps/api/src/writing-questions/learning-content-completion-params.ts`
- Create: `apps/api/src/writing-questions/learning-content-completion-params.test.ts`
- Modify: `writing-guide.service.ts` `create()` ~313-321
- Modify: `collocation.service.ts` `create()` ~226-233 + empty retry
- Modify: `sample-essay-framework.service.ts` `create()` ~230-235
- Modify: `writing-guide.service.test.ts` / `sample-essay-framework.service.test.ts` — thêm case official host flatten; giữ case custom host image_url
- Do not: prompt schema, version constants, grading create()

## Implementation Steps

1. Import `isOfficialDeepSeekHost` từ runtime helper (phase 1).
2. `flattenMessageContent(content)` — string stay; array: text parts join `\n`; mỗi `image_url.url` → `serializeUntrustedWritingData('image-url', url)`. Unknown part types skip.
3. `buildLearningContentCompletionParams` as above. Official: `thinking` top-level trên object `create()`. OpenAI SDK `^5.8.0` types có thể không có field — spread/`as` + comment "DeepSeek thinking toggle". **Không** dùng `extra_body`. Test assert `params.thinking.type === 'disabled'` và `!('extra_body' in params)`.
4. Wire 3 call sites. Truyền `this.runtime.baseURL` từ phase 1 (không đọc internals SDK).
5. Collocation retry: empty/whitespace only; log lần 1 fail; lần 2 thêm 1 user line; nếu lần 2 empty → throw cũ. Không retry parse / 4xx.
6. Tests:
   - official + multimodal → no `image_url`, has `max_tokens`, thinking disabled, **không** có `max_completion_tokens`, **không** có `extra_body`
   - official + Task 2 essay (text-only array from builder) → mọi `messages[].content` là `string`
   - custom + multimodal → `image_url` kept, **chỉ** `max_completion_tokens`, no thinking
   - empty baseURL → custom path
   - official-host service tests phải stub `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com` (không `get: () => 'test-value'`)
   - collocation: first empty/whitespace → second call; second empty → throw; first valid JSON → 1 call
7. Guide/essay: empty content vẫn đi validate → repair sẵn. Không thêm retry ngoài loop.

## Success Criteria

- [x] Official host: 0 `image_url` trên wire; mọi content là string; thinking disabled; chỉ `max_tokens`
- [x] Custom host: Task 1 guide/essay vẫn gửi `image_url`; chỉ `max_completion_tokens`
- [x] Collocation empty/whitespace → đúng 2 create rồi throw nếu vẫn empty
- [x] Parser chỉ đọc `message.content`
- [x] `pnpm --filter @writebuddy/api test -- writing-questions`

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Gateway 400 vì `max_tokens` | 400/422 param | Custom **không** gửi `max_tokens` (đã lock). Official vẫn `max_tokens`. |
| Gateway 400 vì `thinking` | 400 | Không gửi thinking trên custom (đã lock). |
| Official 422 vì image_url hoặc content array | 422 Invalid Parameters | Flatten **mọi** array trên official, kể cả Task 2 essay. |
| Task 1 essay text-only kém | Band-7 chart sai số | Scope user: cả 3 Flash. Prompt không enforce số trong body. Rollback env luna nếu chất lượng fail. |
| Thinking default on nếu quên field | `reasoning_content` đầy, `content` rỗng, finish length | Official-only top-level `thinking`. Test bắt wire JSON. |

Observable official flatten: request dump trong test. Nếu live 422 còn `image_url` → bug adapter, không bump version.

## Security Considerations

Flatten nhét URL chart vào text — URL đã public R2/YouPass. Không nhét secret. `user_id` DeepSeek không thêm v1.
