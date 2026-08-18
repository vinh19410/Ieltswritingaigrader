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
| discussion | `discussion` / discuss both | discuss-both, other-view, favored-view, concession+contrast+reference+additive |
| one-sided | `agree or disagree` không extent | agree-disagree-one-sided, ideasPerBody 1, **không** concession; `doesNotMatch` `/exactly 2 distinct main ideas/` và `/two developed body ideas/` và `/keeping two body ideas/` (khi có repair) |
| balanced | type `agree or disagree` + `to what extent` | agree-disagree-balanced, concession |
| outweigh | type AD + `outweigh` | advantages-disadvantages, heavier-side, **không** balanced; AD+discuss both+outweigh vẫn AD |
| problem-solution | enum `problem-solution` không keyword | problem-solution, result — không one-sided |
| cause-effect | two-part + cause/effect | cause-effect |
| two-part generic | `two-part question` không cause/problem/solution | two-part-generic, prompt-part-1/2 |
| report | `report` | report-generic, point-1/2, không I agree |
| T1 | `line graph` | không TEMPLATE/FORBIDDEN |
| guide present | discussion + guide | "two idea clusters" / không invent |
| forbid | any T2 | `Firstly` nằm trong FORBIDDEN list |

Smoke (local/dev, 1 published / họ, sau bump):

1. GET sample-essay. **Không** pass chỉ vì 200 + 4 id. So `generatedAt` ≥ deploy **và** mongo `sampleEssayFrameworks['2026-08-18-v1']`. Legacy `sampleEssay` = fail smoke. Admin GET không list key cũ — đừng dùng làm bằng chứng version.
2. Prose: 0 stem cấm làm opener; có linking/reference.
3. Cause/solution nếu guide 2 ý cùng phía: **không** bịa policy mới.
4. Không chạy `prewarm:learning-content --apply` fleet. Không admin "regenerate all" (G→C→E force). Canary 1 T2 + 1 T1 (T1 503 vì thiếu inventory = fail deploy, không "expected"). Storm T1+T2 = rủi ro đã chấp nhận.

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

- [x] Đổi test ANCHORING
- [x] Lock template/CC/don'ts/T1
- [x] Typecheck + unit test
- [x] Changelog
- [ ] Smoke 6 họ sau deploy (ops)

## Success Criteria

- [x] Test cũ không fail vì wording ANCHORING
- [x] T1 tests image/hard-limit vẫn xanh
- [x] 0 test gọi live model
- [x] Changelog ghi version key mới

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Test quá chặt vào full sentence | Fragile | Match token ổn định (template id, FORBIDDEN, ROLE=) |
| Smoke hết quota | 503 | 1 câu/họ; dừng |
| Sample vẫn máy móc | Stem trong smoke | Chỉ siết prompt; không mở lint (lock 7) |

## Security Considerations

Smoke trên dev DB. Không paste essay học viên / PII vào report.
