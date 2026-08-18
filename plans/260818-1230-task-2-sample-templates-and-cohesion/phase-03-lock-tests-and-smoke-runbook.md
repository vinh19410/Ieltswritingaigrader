---
phase: 3
title: "Lock tests and smoke runbook"
status: pending
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Lock tests and smoke runbook

## Overview

Khóa hành vi prompt bằng unit test. Smoke 1 câu / họ sau deploy — không fleet prewarm. Cập nhật changelog 1 đoạn.

## Context Links

- Tests hiện: `sample-essay-prompt-builder.test.ts` (neo `/Develop EXACTLY its two body ideas/` dòng 51–52 — **phải đổi wording**, không bỏ neo ý)
- GET: giữ `normalizeSections` (`sample-essay.service.ts:86-88`). **Không** thêm word/sentence floor. Đừng xóa normalize (bug 3-part).
- Docs: `docs/project-changelog.md`

## Requirements

- Functional: test lock template/CC/don'ts/ANCHORING mới + T1 không regress.
- Functional: runbook smoke 6 họ (không bắt buộc chạy trong CI).
- Non-functional: 0 prewarm `--apply` fleet. 0 `$unset` sample.

## Architecture

Test matrix (prompt-builder, không gọi model):

| Case | type + prompt | Expect in system |
|------|---------------|------------------|
| discussion | `discussion` / discuss both | discuss-both, other-view, favored-view, concession |
| one-sided | `agree or disagree` không extent | agree-disagree-one-sided, ideasPerBody 1, **không** concession bắt buộc |
| balanced | `to what extent` | agree-disagree-balanced, concession |
| outweigh | `outweigh` | advantages-disadvantages, heavier-side, **không** balanced |
| problem-solution | `problem-solution` | problem-solution, result |
| cause-effect | two-part + cause/effect | cause-effect |
| report | `report` | report-generic, không I agree |
| T1 | `line graph` | không TEMPLATE/FORBIDDEN |
| guide present | discussion + guide | "two idea clusters" / không invent |
| forbid | any T2 | `Firstly` nằm trong FORBIDDEN list |

Smoke (local/dev, 1 published / họ, sau bump):

1. GET sample-essay. **Không** pass chỉ vì 200 + 4 id. So `generatedAt` ≥ deploy **hoặc** confirm entry nằm dưới key version mới (admin GET / mongo). Legacy `sampleEssay` = fail smoke.
2. Prose: 0 stem cấm làm opener; có linking/reference.
3. Cause/solution nếu guide 2 ý cùng phía: **không** bịa policy mới.
4. Không chạy `prewarm:learning-content --apply` fleet. Storm T1+T2 = rủi ro đã chấp nhận (cùng class bump cũ); canary 1–2 câu trước khi tin traffic.

## Related Code Files

- Modify: `apps/api/src/writing-questions/sample-essay-prompt-builder.test.ts`
- Modify: `docs/project-changelog.md` (1 đoạn)
- Optional: `docs/system-architecture.md` 1 câu cạnh sample-essay note nếu có mục learning surfaces

## Implementation Steps

1. Sửa test neo: bỏ regex cũ `Develop EXACTLY its two body ideas`; lock "chỉ 2 ý guide" + ROLE.
2. Thêm case bảng trên.
3. `pnpm --filter @writebuddy/api test` (writing-questions + ielts-writing-framework) + `pnpm --filter @writebuddy/api typecheck`.
4. Changelog. Không roadmap trừ khi ship release.
5. Runbook ngắn trong phase này (không file ops mới).

## Todo

- [ ] Đổi test ANCHORING
- [ ] Lock template/CC/don'ts/T1
- [ ] Typecheck + unit test
- [ ] Changelog
- [ ] Smoke 6 họ sau deploy (ops)

## Success Criteria

- [ ] Test cũ không fail vì wording ANCHORING
- [ ] T1 tests image/hard-limit vẫn xanh
- [ ] 0 test gọi live model
- [ ] Changelog ghi version key mới

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Test quá chặt vào full sentence | Fragile | Match token ổn định (template id, FORBIDDEN, ROLE=) |
| Smoke hết quota | 503 | 1 câu/họ; dừng |
| Sample vẫn máy móc | Stem trong smoke | Chỉ siết prompt; không mở lint (lock 7) |

## Security Considerations

Smoke trên dev DB. Không paste essay học viên / PII vào report.
