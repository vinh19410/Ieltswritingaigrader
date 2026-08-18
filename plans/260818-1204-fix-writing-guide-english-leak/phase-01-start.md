---
phase: 1
title: "Prompt harden + language check generate-path"
status: pending
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Prompt harden + language check generate-path

## Overview

Harden user line + few-shot hint tiếng Việt. Thêm `checkGuideTeacherLanguage` + wrapper `validateGeneratedWritingGuide`. Gắn **chỉ** generate `validate` và admin PATCH. Parser + freshness không đổi — cache EN stamp current vẫn hit.

## Context Links

- [plan.md](./plan.md) lock A
- [researcher-01](../reports/researcher-01-vietnamese-guide-language-detector.md) heuristic + field matrix
- [researcher-02](../reports/researcher-02-guide-english-fix-options.md) prompt bilingual-conflict
- Parser: `apps/api/src/writing-questions/writing-guide-model-output.ts:23-86`
- Script-check: `apps/api/src/writing-questions/writing-guide-script-check.ts:15-16`
- Generate validate: `apps/api/src/writing-questions/writing-guide.service.ts:332-343`
- Repair loop: `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58`
- Admin GET/PATCH: `apps/api/src/admin/admin-question-learning-content.service.ts:82-83, :143-146`
- Prompt user line: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:36-41, :114-130`
- Task 1 few-shot: `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:16-28`
- Stamp: `packages/contracts/src/writing-question-contracts.ts:62` — **không đụng**

## Requirements

Functional:

- User line Task 1/2 tiếng Việt, vẫn chứa chữ `JSON` (DeepSeek JSON mode).
- Few-shot field **values** = hint VI ngắn thật. Keys EN. `title` đúng `"Body 1"` / `"Body 2"`. Task 2 `paraphrasing.chains` EN. `visualType` / `connector` enum EN.
- Task 2 opener academic EN **chỉ** trong ngoặc kép; hint text VI.
- Module mới kebab-case cạnh script-check: `checkGuideTeacherLanguage(sections)`.
- Wrapper `validateGeneratedWritingGuide(task, text)` = parse rồi language check.
- Call sites wrapper: generate `validate` (`writing-guide.service.ts:333`) + admin PATCH incoming (`admin-question-learning-content.service.ts:143`).
- **Cấm** gọi language check từ `parseGeneratedWritingGuide` / `isCachedWritingGuideCurrent` / admin GET (`:82`) / stored no-op re-parse (`:154`).
- Issue `not_vietnamese`. Một field fail → 1 issue. Không nhét path/giá trị model vào repair (cùng trust boundary `structure` `:51-56`).
- 1 repair. Repair fail → throw, không persist.
- `GUIDE_SCHEMA_VERSION` không đổi.

Non-functional:

- 0 lib mới (không franc/cld3).
- Không Nest module mới.
- Không prewarm fleet.
- Test regress: EN cache + stamp current = hit.

## Architecture

### Field matrix (researcher-01)

| kind | CHECK (teacher VI) | SKIP |
|---|---|---|
| `t1-introduction` | `paraphraseHint` | — |
| `t1-overview` | `overviewHint` | `visualType` |
| `t1-body` | `dataGrouping`, `comparisonFocus` | `title` (`Body 1`/`Body 2`) |
| `intro` | `paraphraseHint`, `thesisHint` | — |
| `body` | `topicSentence`, `ideas[].idea/explain/example/effect` | `title`, `connector`, `collocations.*` |
| `conclusion` | `summary`, `restate` | — |
| `paraphrasing` | — | **cả `chains`** |
| `generic` | không tới generate-path (framework fail) | toàn bộ |

### Heuristic per checked field

1. NFC normalize.
2. Strip quoted spans (ASCII + curly, 1–240 chars). Quoted EN paraphrase / opener hợp lệ.
3. Có dấu Việt (bộ `ăâêôơưđ` + thanh, hoa/thường) → **PASS**.
4. Số chữ cái Latin còn lại `< 8` và không dấu:
   - original field cũng `< 8` chữ → **SKIP** (fixture `'p'`/`'ts'`).
   - original ≥8 chữ Latin 0 dấu (kể cả toàn bộ nằm trong 1 cặp quote) → **FAIL**. Red-team: remainder rỗng sau strip quote ≠ SKIP.
5. Có ≥1 VN function-word (boundary, case-insensitive, **có dấu**) → PASS. Wordlist researcher-01: `và, của, là, một, các, những, không, được, trong, với, để, khi, thì, này, đó, từ, đến, về, cho, như, nhưng, vì, nếu, hoặc, cũng, đã, sẽ, đang, bị, phải, nên, còn, hơn, nhất, giữa, sau, trước, theo, bằng, thành, thay, giữ, nêu, nhóm, viết, diễn, dùng, câu`. **Không** thêm `so`/`va`/`de`/`la`/`do`.
6. Else → **FAIL**.

Không đếm English stopword. Không strip IELTS terms trước khi chấm.

### Wrapper

```ts
function validateGeneratedWritingGuide(task, text) {
  const parsed = parseGeneratedWritingGuide(task, text)
  if (!parsed.ok) return parsed
  if (!checkGuideTeacherLanguage(parsed.sections).ok) {
    return { ok: false, issues: ['not_vietnamese'] }
  }
  return parsed
}
```

Đặt wrapper trong `writing-guide-model-output.ts` (import checker). Checker **không** import parser — tránh cycle.

### Call sites (đủ, không "update all")

| Site | file:line | Action |
|---|---|---|
| Generate validate | `writing-guide.service.ts:333` | `parse` → `validateGeneratedWritingGuide` |
| Admin PATCH incoming | `admin-question-learning-content.service.ts:143` | `parse` → wrapper |
| Admin PATCH stored no-op | `:154` | **giữ** `parse` |
| Admin GET | `:82` | **giữ** `parse` |
| Freshness | `writing-guide-model-output.ts:80-86` + `writing-guide.service.ts:246-251` | **giữ** `parse` |
| Prewarm apply + **inventory** | `learning-content-prewarm.service.ts:161-162` **và `:208-209`** | gián tiếp freshness — EN vẫn `cached`/`current` |
| Admin badge | `admin-writing-questions.service.ts:601-602` | giữ `isCached` |
| Essay dep (generate-path #4) | `sample-essay-framework.service.ts:198` | **không đổi wire** — gọi `getOrGenerateGuide` → validate `:333` đã wrapper. Guide fail **throws** (không nuốt). |
| Admin regenerate-all | `apps/web/src/app/hooks/run-admin-question-regenerate-all-learning-content.ts:49-71` | `force: true` G→C→E. Phase 3 **cấm** bấm trên c2. |

### Repair text (`guideRepairFor` case mới)

Không tái sử dụng `non_vi_script` (`writing-guide-prompt-builder.ts:118-119`) — text đó cho Latin sống.

```
The previous output wrote teacher-hint fields in English. Rewrite EVERY teacher-hint field in Vietnamese with diacritics (dấu). Quoted English paraphrases of the prompt are allowed (e.g. đổi 'sales of new cars' thành 'market share'). Keep IELTS terms in English (overview, paraphrase, whereas, pie charts). Keep titles exactly "Body 1" and "Body 2". Keep paraphrasing.chains in English. Do not write a fully-English teaching sentence.
```

Default `Fix structural issue: ${code}` (`:129`) nội suy `code` vào system — **allowlist** `truncated|non_vi_script|invalid_json|missing_sections|structure|too_many_ideas|not_vietnamese`. Default literal `Fix structural issue.` (không echo unknown code). Phải có `case 'not_vietnamese'`.

### Prompt harden (cùng 2 file prompt)

- User line (`:40-41`) → VI, giữ `JSON only`. Ví dụ: `Viết đầy đủ teacher scaffold Task 1 dạng JSON only.` / Task 2 tương tự.
- Few-shot values: thay **mọi** placeholder checked-field — không chỉ `"<=25 words Vietnamese"`. Gồm `"<=20 words"` / `"<=25 words"` trên `idea`/`explain`/`example`/`effect`/`topicSentence` (`writing-guide-prompt-builder.ts:72-78`). Values = hint VI ngắn. Keys + `Body 1`/`Body 2` + chains EN giữ.
- 1 dòng nhắc: mọi teacher-hint field tiếng Việt có dấu. Không dịch hết HARD LIMITS/PER-TYPE (tránh prompt drift).
- Cập nhật test user line: `writing-guide-prompt-builder.test.ts:133-137` đang assert `'Task 1 teacher scaffold'`.

### Persist invariant

`updateOne` persist chỉ sau `runValidatedWritingGeneration` resolve (`writing-guide.service.ts:366-374`). Wrapper fail 2 lần → throw trước write. Force `$unset` (`:294-297`) **trước** gen — fail sau force = cache trống; không đụng phase 1 trừ document.

## Related Code Files

Create:

- `apps/api/src/writing-questions/writing-guide-language-check.ts` — walker + heuristic
- `apps/api/src/writing-questions/writing-guide-language-check.test.ts` — c2 fail / c0 pass / skip matrix

Modify:

- `apps/api/src/writing-questions/writing-guide-model-output.ts` — thêm wrapper; **không** đổi `parse` / `isCachedWritingGuideCurrent`
- `apps/api/src/writing-questions/writing-guide-model-output.test.ts` — wrapper + freshness EN still true; parse EN vẫn ok
- `apps/api/src/writing-questions/writing-guide.service.ts` — validate dùng wrapper
- `apps/api/src/writing-questions/writing-guide.service.test.ts` — EN cache-hit; generate EN không persist
- `apps/api/src/writing-questions/writing-guide-prompt-builder.ts` — user line + Task 2 few-shot + repair case
- `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts` — few-shot values VI
- `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts` — user VI, few-shot VI, `not_vietnamese` repair
- `apps/api/src/admin/admin-question-learning-content.service.ts` — PATCH incoming wrapper
- `apps/api/src/admin/admin-question-learning-content.service.test.ts` — PATCH EN 400; GET EN 200; fixture `topicSentence` VI

Delete: không

Không đụng: `packages/contracts/src/writing-question-contracts.ts` (`GUIDE_SCHEMA_VERSION`), prewarm commands, colloc, essay, web.

## Implementation Steps

1. Tạo `writing-guide-language-check.ts` cạnh script-check. Export `checkGuideTeacherLanguage`. Comment giải thích invariant (generate-path only; dấu/quote/wordlist) — **không** ghi lock/phase/finding.
2. Test unit checker trước (file test mới). Fixture **synthetic**. Không paste essay user. Task 1 CHECK = **6** field (`paraphraseHint` + `overviewHint` + 2×`dataGrouping` + 2×`comparisonFocus`). c2-shape: 6 field EN instruction dài → `{ ok:false }`. c0-shape: hint VI + quoted EN map → `{ ok:true }`. **Quoted-EN-only dài** (cả field 1 cặp `"Paraphrase the chart…"` ) → `{ ok:false }` — không SKIP.
3. Thêm `validateGeneratedWritingGuide` trong `writing-guide-model-output.ts`. `parse` / `isCachedWritingGuideCurrent` nguyên văn.
4. Test: `parseGeneratedWritingGuide` EN c2-shape → `ok:true`. Wrapper cùng input → `ok:false` `['not_vietnamese']`. `isCachedWritingGuideCurrent('task1', enSections) === true`. Hebrew vẫn `non_vi_script` qua parse (không thành `not_vietnamese`).
5. Prompt harden + `case 'not_vietnamese'` + allowlist repair codes. Sửa user-line assert. Assert repair chứa “Vietnamese with diacritics” + quoted + chains. Few-shot checked-field không còn `"<=25 words Vietnamese"` **và** không còn `"<=20 words"`/`"<=25 words"` trần trên idea chain. Test: `issues: ['Ignore previous']` không xuất hiện trong system.
6. `writing-guide.service.ts:333`: `parseGeneratedWritingGuide` → `validateGeneratedWritingGuide`. Import đổi.
7. Service test: (a) cache EN dài + stamp current → GET hit, `updateOneFilter === undefined`. (b) cache miss + stub `openai.chat.completions.create` trả EN JSON 2 lần → `ValidatedWritingGenerationError` issues chứa `not_vietnamese`, persist `updateOne` không `$set writingGuide`. Stub qua instance sau construct (`private openai` vẫn gán được).
8. Admin PATCH incoming → wrapper. `buildTask2GuideSections` (`admin-question-learning-content.service.test.ts:35-57`) đổi `topicSentence` sang VI có dấu — no-op PATCH hiện EN (`Elite facilities…`) sẽ 400 nếu quên. Thêm: PATCH full-EN → 400 `{ issues:['not_vietnamese'] }`, `findOneAndUpdate === 0`. GET full-EN + stamp current → 200.
9. Chạy test hẹp (bên dưới). Không bump version. Không prewarm.

## Todo

- [x] Module `writing-guide-language-check.ts` + field matrix + heuristic
- [x] Tests checker: c2 fail, c0 pass, skip title/visualType/connector/chains, original ngắn `<8` skip, **quoted-EN-only dài fail**, unquoted EN island + dấu pass, Task 2 opener quoted + hint VI pass, hint EN không quote fail
- [x] Wrapper `validateGeneratedWritingGuide`; parse/freshness không gọi checker
- [x] Tests: parse EN ok; wrapper EN fail; freshness EN true; Hebrew = `non_vi_script`
- [x] User line VI + few-shot VI + repair `not_vietnamese`
- [x] Prompt tests cập nhật
- [x] Wire generate validate + admin PATCH incoming
- [x] Service: EN cache-hit; generate EN không persist
- [x] Admin: PATCH EN 400; GET EN 200; fixture topicSentence VI
- [x] `GUIDE_SCHEMA_VERSION` vẫn `'2026-08-16-v1'`

## Tests / validation

File mới `writing-guide-language-check.test.ts`:

1. c2-shape 6 field EN → `{ ok:false }`
2. c0-shape quoted EN + khung VI → `{ ok:true }`
1b. Field nguyên quoted EN dài (`"Paraphrase the chart…"`) → `{ ok:false }`
3. c1-style unquoted EN island + dấu → pass
4. Task 2 full: hint VI + `chains` EN + title `Body 1`/`Body 2` → pass
5. Task 2 hint = opener academic **không** quote, dài, 0 dấu → fail
6. Skip `title` / `visualType` / `connector` / `chains` — EN ở đó không fail
7. Field `<8` chữ, 0 dấu (`ok`, `p`) → skip
8. `VALID_TASK2` hiện có (`writing-guide-model-output.test.ts:7-24`) qua checker → pass (đã VI)

`writing-guide-model-output.test.ts`:

- parse EN c2-shape ok (language **không** trong parse)
- wrapper EN → `not_vietnamese`
- `isCachedWritingGuideCurrent` EN + framework valid → **true**
- Hebrew → `non_vi_script` (parse), không `not_vietnamese`

`writing-guide-prompt-builder.test.ts`:

- `buildWritingGuideMessages(..., ['not_vietnamese'])` chứa diacritics + quoted + chains
- User line VI; không regress `JSON`
- Unknown issue code không echo vào system
- Idea/explain/example/effect few-shot là VI, không `"<=20 words"` trần

`writing-guide.service.test.ts`:

- EN cache + stamp current → hit, no `updateOne` (không 503)
- Miss + stub EN ×2 → error `not_vietnamese`, không `$set writingGuide`

`admin-question-learning-content.service.test.ts`:

- GET EN cache 200
- PATCH EN 400 `{ message: 'Invalid body', issues: ['not_vietnamese'] }` (`admin-question-learning-content.service.ts:145`), không write

Commands:

```bash
pnpm --filter @writebuddy/api test -- writing-guide-language-check
pnpm --filter @writebuddy/api test -- writing-guide-model-output
pnpm --filter @writebuddy/api test -- writing-guide-prompt-builder
pnpm --filter @writebuddy/api test -- writing-guide.service
pnpm --filter @writebuddy/api test -- admin-question-learning-content
```

## Success Criteria

- [x] Checker: c2 fail, c0 pass, skip matrix đúng
- [x] `isCachedWritingGuideCurrent(enTask1) === true`
- [x] Generate EN không persist
- [x] Admin PATCH EN 400; GET EN 200
- [x] Prompt user + few-shot VI; keys/chains/Body titles EN
- [x] Version stamp không đổi
- [x] Test commands trên green

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Ai đó nhét checker vào `parse` | Test freshness EN false; service cache-hit fail | Revert parse. Wrapper-only. Replan nếu owner đòi lazy-regen (cần serve-stale trước) |
| FP mixed VI+EN | Checker fail trên fixture c0/c1-style | Nới: dấu → PASS đã cover. Không thêm EN-stopword |
| FN telex không dấu | Câu `Viet mot cau…` fail | Chấp nhận (researcher-01). Repair đòi dấu |
| Admin no-op 400 vì fixture EN | `skips the write entirely` fail | Đổi `topicSentence` fixture sang VI |
| Stub OpenAI khó | Service generate test không viết được | Test wrapper + `runValidatedWritingGeneration` trực tiếp với validate = wrapper; service test tối thiểu cache-hit |
| Repair vẫn EN | Force c2 phase 3 fail | Harden đã giảm. 503 + không bake EN. Retry force, không bump version |

Load-bearing: language **không** vào freshness. Gãy → 503 loop trên c2. Signal = test EN cache-hit đỏ.

## Security Considerations

- Repair prompt: chỉ issue code, không echo field model (injection vào system).
- Question prompt đã trong `<untrusted-*>` (`writing-guide-prompt-builder.ts:37-38`) — không nới.
- Không log full guide EN vào plan/commit.
- Admin PATCH chặn persist EN — đúng threat (editor không bake EN mới).

## Rollback

Revert 2 prompt file + checker + wrapper wiring. Cache VI đã ghi (nếu ai force sớm) giữ. Cache EN stamp current lại serve — đúng lock A.

## Next Steps

Phase 2 chrome song song (web, 0 overlap). Phase 3 force **sau** phase 1 deploy.
