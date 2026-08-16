---
phase: 2
title: "Sample public parse-on-read"
status: todo
priority: P1
effort: 1h
dependencies: [1]
---

# Phase 2: Sample public parse-on-read

## Overview

`SampleEssayService.currentEntry` hiện hash-only (`sample-essay.service.ts:50-54`). 3-part + hash đúng → `toResponse` → `normalizeSampleEssaySections` throw (`sample-essay-model-output.ts:30-35`) **trước** `try/catch` generate (`:35-36`) → controller 503 (`writing-questions.controller.ts:94-98`). Framework prewarm đã parse (`sample-essay-framework.service.ts:249-255`). Public GET phải cùng gate. Impl độc lập phase 1; **ship cùng PR**.

## Context links

- Surfaces: `plans/reports/researcher-2026-08-16-task2-missing-conclusion-surfaces.md` §B
- Public GET: `apps/api/src/writing-questions/sample-essay.service.ts:25-54,56-70` (`toResponse` hit `:36` **trước** `try` generate `:39-46`)
- Normalize (dùng trên read): `apps/api/src/writing-questions/sample-essay-model-output.ts:9-12,14-37`
- Full gen parser (không dùng trên public read): `:40-65` + `validateWritingStructure`
- Framework đã đúng: `apps/api/src/writing-questions/sample-essay-framework.service.ts:76-79,249-255`
- Tests hiện tại: `apps/api/src/writing-questions/sample-essay.service.test.ts:36-67` (4-part hit), `:95-117` (legacy 4-part)
- Version (không bump): `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:3` = `'2026-08-15-v1'`
- FE slot (không sửa): `getDefaultSections('task2')` luôn 4 ô gồm Conclusion

## Requirements

- Functional: `currentEntry` = `sourceHash` match **và** `normalizeSampleEssaySections(task, entry.sections)` không throw (đủ 4 id Task 2 + content non-empty). Fail → `undefined` → `generateOnDemand`. **Không** gọi `toResponse` trên 3-part cache.
- Functional: **không** gọi `parseGeneratedSampleEssay` / `validateWritingStructure` trên public read — word/sentence floor chỉ lúc generate. 4-part ngắn (205 từ / body 3 câu) **vẫn hit**. Red-team A4.
- Functional: legacy `question.sampleEssay` chỉ khi generate throw **và** `toResponse` thành công. Legacy 3-part / conclusion rỗng → **rethrow** lỗi generate (không nuốt thành format-error). Giữ shape compose-able cho 2012 figure-lint Task 1 trong cùng `if`.
- Functional: test 3-part current-version + hash đúng → `generateOnDemand` được gọi, không throw trước generator.
- Functional: test 4-part dưới word floor vẫn hit (không gọi generator).
- Non-functional: **không** bump `IELTS_WRITING_FRAMEWORK_VERSION`. Không sửa `sample-essay-framework.service.ts` (prewarm vẫn full parse). Không FE / admin / rewrite.

## Architecture

```text
GET /writing-questions/:id/sample-essay
  → getOrGenerateSampleEssay
      currentEntry(question, IELTS_WRITING_FRAMEWORK_VERSION)
        entry = sampleEssayFrameworks[version]
        sourceHash === createSampleSourceHash(question)
        try normalizeSampleEssaySections(task, entry.sections)
           → đủ 4 id Task 2, conclusion non-empty
           → KHÔNG validateWritingStructure
      ├─ ok  → toResponse(entry)   // normalize lần 2, 4-part pass
      └─ miss → generateOnDemand     // framework vẫn full parse lúc ghi
                 ├─ ok → toResponse(generated)
                 └─ throw → legacy sampleEssay chỉ khi toResponse OK
                            else rethrow generate error → 503
```

`SAMPLE_SECTION_IDS.task2` = `introduction, body1, body2, conclusion` (`sample-essay-model-output.ts:11`). Thiếu id hoặc content rỗng = miss.

Không persist trên read-hit. `toResponse` vẫn normalize để giữ contract public.

## Related Code Files

- Modify: `apps/api/src/writing-questions/sample-essay.service.ts` — `currentEntry` + legacy fallback
- Modify: `apps/api/src/writing-questions/sample-essay.service.test.ts` — 3-part regen; 4-part ngắn hit; legacy 3-part rethrow
- Reuse (không sửa): `normalizeSampleEssaySections` trong `sample-essay-model-output.ts`
- Không sửa: `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` (version)
- Không sửa: `apps/api/src/writing-questions/sample-essay-framework.service.ts`

## Implementation Steps

1. Giữ import `normalizeSampleEssaySections` (đã dùng trong `normalizeSections` / `toResponse`). Không import `parseGeneratedSampleEssay` vào public service.
2. Đổi `currentEntry` — normalize-only, không full gen validator:

```ts
private currentEntry(question: WritingQuestionSampleDoc, version: string) {
  const entry = question.sampleEssayFrameworks?.[version];
  if (!entry || entry.sourceHash !== createSampleSourceHash(question)) return undefined;
  try {
    this.normalizeSections(question.task, entry.sections);
    return entry;
  } catch {
    return undefined;
  }
}
```

3. Legacy fallback `:41-45`:

```ts
} catch (error) {
  if (question.sampleEssay) {
    try {
      return this.toResponse(questionId, question.task, question.sampleEssay);
    } catch {
      throw error;
    }
  }
  throw error;
}
```

4. Tests (`sample-essay.service.test.ts`):
   - Giữ `:36-67` — 4-part current + hash → không gọi generator.
   - Thêm: Task 2 3-part (`introduction, body1, body2`) + `IELTS_WRITING_FRAMEWORK_VERSION` + hash đúng → `mock.calls.length === 1`; result = entry generator (không throw trước call).
   - Thêm: 4-part có conclusion nhưng dưới word floor (ví dụ 4 câu ngắn) + hash đúng → **không** gọi generator (chứng minh không kéo `validateWritingStructure`).
   - Thêm: generate throw + legacy 3-part → `rejects` `/provider down/` (không `/section ids/`).
   - Giữ `:95-117` legacy 4-part vẫn serve khi generate fail.
5. Không đụng `IELTS_WRITING_FRAMEWORK_VERSION`.

## Success Criteria

- [ ] `currentEntry` parse-on-read; 3-part không tới `toResponse` trước regen
- [ ] 3-part current-version gọi `generateOnDemand`
- [ ] 4-part ngắn vẫn hit; 3-part miss + `generateOnDemand`
- [ ] Legacy 3-part không che lỗi generate
- [ ] Framework version vẫn `'2026-08-15-v1'`
- [ ] `pnpm --filter @writebuddy/api test -- sample-essay.service.test.ts`

## Risk Assessment

| Risk | Signal | Response (pre-decided) |
|------|--------|------------------------|
| 3-part hit gọi `toResponse` trước miss | throw `:35-36` hôm nay | Parse trong `currentEntry`; test 3-part đếm `generateOnDemand` |
| `generateOnDemand` gọi `getOrGenerateGuide` trước rồi gen essay | framework `:145-156` | 1–2 AI. Guide fail throw, không legacy. Không claim 1 call |
| Legacy 3-part `toResponse` throw, nuốt provider error | `:41-45` | try/catch nội bộ; rethrow generate error |
| Plan 2012 sửa cùng catch + `validateWritingStructure` | `260816-2012` phase-01 `sample-essay.service.ts:25-53` | PR này trước; wrap giữ shape; 2012 thêm figure-lint Task 1 trong `if`. Gate read **không** bind validator — 2012 đổi overview 2–3 không fleet-regen sample T1 qua public GET |
| FE cache sample 5 phút 3-part cũ | staleTime sample | Không đổi FE. Toggle lại sau 5p / refresh |

## Rollback

Revert `currentEntry` + legacy wrap + tests. 3-part current-version lại 503. Không migration. Framework prewarm vẫn parse (không rollback).

## File ownership

Phase 2 only: `sample-essay.service.ts`, `sample-essay.service.test.ts`. Không overlap phase 1.
