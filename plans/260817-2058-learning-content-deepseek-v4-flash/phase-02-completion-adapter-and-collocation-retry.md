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
- Thinking default **on**. Disable: `extra_body: { thinking: { type: "disabled" } }` (OpenAI SDK `^5.8.0` — field không có trong types).
- Token field official = `max_tokens`. `max_completion_tokens` undocumented trên DeepSeek.
- JSON empty `content` = bug official. Collocation throw ngay `Empty response from OpenAI` (`collocation.service.ts:264-267`) — không repair.
- Guide/essay: `runValidatedWritingGeneration` 1 repair. Empty string → parse fail → repair.
- Image emit: `writing-guide-prompt-builder.ts:44-48`, `sample-essay-prompt-builder.ts:61-62`. Tests assert `/image_url/`.

## Requirements

- Functional: helper `isOfficialDeepSeekHost(baseURL)` — hostname `api.deepseek.com` (và `api.deepseek.com` với path). `undefined`/empty baseURL = **không** official (SDK default OpenAI).
- Functional: `buildLearningContentCompletionParams({ model, messages, maxTokens, baseURL })` trả object cho `chat.completions.create`:
  - always: `model`, `messages` (maybe rewritten), `response_format: { type: 'json_object' }`
  - official: `max_tokens`, top-level `thinking: { type: 'disabled' }` (official **Node** sample; Python mới dùng `extra_body`). Flatten every user/system content array → string (join text parts; image_url → dòng `Image URL: <url>`). Không còn part `image_url`.
  - custom gateway: `max_tokens` **và** `max_completion_tokens` cùng số; messages **không** flatten; **không** gửi `thinking`.
- Functional: 3 `create()` gọi helper. Budget: guide 12000, colloc 6000, essay 8000 (giữ số hiện tại; thinking off nên headroom thừa, không cắt v1).
- Functional: collocation `generateWithAI`: nếu `content` empty/whitespace sau lần 1 → gọi lại 1 lần rồi mới throw. Log usage cả 2 attempt.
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

1. `isOfficialDeepSeekHost(baseURL?: string): boolean` — parse URL, compare hostname lowercase. Invalid URL → false.
2. `flattenMessageContent(content)` — string stay; array: text parts join `\n`; mỗi `image_url.url` thành `Image URL: ...`. Unknown part types skip.
3. `buildLearningContentCompletionParams` as above. Official: `thinking` top-level trên object `create()`. OpenAI SDK `^5.8.0` types có thể không có field — spread/`as` + comment "DeepSeek thinking toggle". **Không** dùng Python `extra_body` trên Node.
4. Wire 3 call sites. Truyền `this.runtime.baseURL` từ phase 1 (không đọc internals SDK).
5. Collocation retry: chỉ empty content, **không** retry parse error / 4xx. 1 lần. Nếu lần 2 empty → throw cũ.
6. Tests:
   - official + multimodal messages → no `image_url`, has `max_tokens`, has thinking disabled, no lone `max_completion_tokens` without `max_tokens`
   - custom + multimodal → `image_url` kept, both token fields, no thinking
   - empty baseURL → custom path
   - collocation: first empty content → second call happens; second empty → throw
   - collocation: first valid JSON → 1 call
7. Guide/essay: empty content vẫn đi validate → repair sẵn. Không thêm retry ngoài loop.

## Success Criteria

- [ ] Official host: 0 `image_url` trên wire; thinking disabled; `max_tokens` set
- [ ] Custom host: Task 1 guide/essay vẫn gửi `image_url` (tests hiện tại + case mới)
- [ ] Collocation empty → đúng 2 create rồi throw nếu vẫn empty
- [ ] Parser chỉ đọc `message.content`
- [ ] `pnpm --filter @writebuddy/api test -- writing-questions`

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Gateway 400 vì `max_tokens` lạ | 400/422 param | Bỏ `max_tokens` trên custom path; giữ `max_completion_tokens` only. Official vẫn `max_tokens`. Quyết định trước cook: **gửi cả hai trên custom**. Nếu smoke 400 → chỉ `max_completion_tokens`. |
| Gateway 400 vì `extra_body.thinking` | 400 | Không gửi thinking trên custom (đã lock). |
| Official 422 vì image_url | 422 Invalid Parameters | Flatten bắt buộc trên official (đã lock). |
| Task 1 essay text-only kém | Band-7 chart sai số | Scope user: cả 3 Flash. Rule prompt "never invent figures" vẫn chặn bịa. Rollback env luna nếu chất lượng fail. |
| Thinking default on nếu quên extra_body | `reasoning_content` đầy, `content` rỗng, finish length | Official-only extra_body. Test bắt field. |
| Dual token fields trên custom bị ignore 1 cái | Không signal | An toàn: một field apply. |

Observable official flatten: request dump trong test. Nếu live 422 còn `image_url` → bug adapter, không bump version.

## Security Considerations

Flatten nhét URL chart vào text — URL đã public R2/YouPass. Không nhét secret. `user_id` DeepSeek không thêm v1.
