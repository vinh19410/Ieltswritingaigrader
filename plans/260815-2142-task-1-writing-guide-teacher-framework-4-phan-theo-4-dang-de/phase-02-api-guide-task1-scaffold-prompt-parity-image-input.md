---
phase: 2
title: "API guide: task1 scaffold prompt + parity + image input"
status: pending
priority: P1
effort: 4h
dependencies: [phase-01]
---

# Phase 2: API guide — task1 scaffold prompt + parity + image input

## Overview

Rewrite prompt task1 từ 4 generic sections ngắn thành teacher scaffold giàu mirror rigor task2: JSON shape đúng 4 section kind mới đúng thứ tự, per-type guidance matrix theo 4 dạng đề, HARD LIMITS per-field, rubric inject, hints tiếng Việt. Thêm image input (lenient) cho guide generation + parity check task1 trong validator. Prompt builder vượt 200 dòng → tách system prompt task1 ra file riêng (kebab-case).

## Requirements

**Functional**
- `buildTask1System` mới (file tách riêng):
  - JSON shape: `{ "sections": [ { "kind": "t1-introduction", "paraphraseHint" }, { "kind": "t1-overview", "visualType", "overviewHint" }, { "kind": "t1-body", "title": "Body 1", "dataGrouping", "comparisonFocus" }, { "kind": "t1-body", "title": "Body 2", ... } ] }`
  - **Doctrine (owner 2026-08-16, red-team F7)**: `t1-introduction.paraphraseHint` = hướng dẫn paraphrase đề trong ĐÚNG 1 CÂU — Task 1 introduction là 1 câu paraphrase duy nhất (task2 introduction + overview giữ 2 câu)
  - **Mâu thuẫn rubric tạm thời**: rubric inject `buildGenerationRules('task1', ...)` HIỆN nói "The introduction must contain exactly 2 sentences" (`ielts-writing-framework.ts:14-21`) — phase 3 đổi rubric task1 sang 1 câu. Các phase PHẢI land cùng cửa sổ deploy để không tồn tại lâu trạng thái guide scaffold nói 1 câu mà rubric essay nói 2 câu
  - HARD LIMITS: đúng 4 section đúng thứ tự; paraphraseHint ≤25 từ VN và là 1 câu paraphrase duy nhất; overviewHint ≤30 từ VN; dataGrouping/comparisonFocus ≤25 từ VN mỗi field (mirror word limits task2 tại `writing-guide-prompt-builder.ts:60-86`)
  - `visualType` bắt buộc đúng 1 trong 4: `no-change` | `changes-over-time` | `map` | `process` — classify từ question text + image evidence (nếu có image trong user message)
  - **Single-time-point guard (red-team F14)**: prompt chứa nguyên văn "If the visual has a single time point, you MUST classify it as no-change regardless of wording."
  - Per-type guidance matrix (xem Implementation step 3)
  - Inject rubric `buildGenerationRules('task1', question.type)` (task2 đã làm tại `:52`)
  - Giữ OUTPUT LANGUAGE rule VN + non-Latin script guard (hiện có `:96`) + injection-ignore rule (`:95`)
- `buildWritingGuideMessages`: khi `question.imageUrl` hợp lệ → user message thành content parts array `[{type:'text'}, {type:'image_url'}]` (mirror `sample-essay-prompt-builder.ts:61-63`); không có → giữ plain string như cũ
- `writing-guide-model-output.ts`: parity task1 MỚI — đúng 4 kind đúng thứ tự, titles `'Body 1'`/`'Body 2'` **so sánh sau normalize (trim + toLowerCase)** — model có thể thêm whitespace/khác case (red-team F13: giữ strict về structure — đúng 4 section đúng thứ tự + visualType enum hợp lệ do zod enforce — nhưng title match qua normalize để không đẩy vào repair loop vì lý do cosmetic); sai → issue `missing_sections` (reuse repair code); task2 parity (`:61-63,85-98`) giữ nguyên
- **Bump `GUIDE_SCHEMA_VERSION` lần 2** trong `packages/contracts/src/writing-question-contracts.ts` → `'2026-08-15-v2'` (red-team F1 Critical): read gate `writing-guide.service.ts:100-107` chỉ so version string, không re-validate shape — guide generic có thể persist tại `'2026-08-15-v1'` (regen chạy giữa phase 1-2) và sẽ được serve VĨNH VIỄN nếu phase 2 không bump lại. Bump v2 ép regen với prompt scaffold. File này phase 1 đã sửa — phase 2 sửa sau khi phase 1 land (sequential, không song song)
- `writing-guide.service.ts`: `WritingQuestionDoc` thêm `imageUrl?: string`; validate image bằng `validateConfiguredMultimodalSource` (lenient — invalid/missing → text-only, KHÔNG throw, không hard-require như sample essay)

**Non-functional**
- Image validate chỉ task1 cần ý nghĩa, nhưng áp cho mọi imageUrl present (task2 hiếm khi có) — KISS, một code path
- Token budget `MAX_COMPLETION_TOKENS = 12000` (`writing-guide.service.ts:28`) giữ nguyên — scaffold task1 nhỏ hơn task2
- Code comments KHÔNG tham chiếu plan artifact — giải thích invariant trực tiếp

## Architecture

Data flow: `WritingGuideService.generateAndPersistGuideUncached` (`writing-guide.service.ts:253-325`) → callModel callback build messages qua `buildWritingGuideMessages(question, repairIssues)` (`:268-271`, question là cả doc) → service validate `question.imageUrl` trước khi truyền (thêm bước validate trong callModel hoặc trước loop — step 6) → builder emit system (từ file task1 mới) + user (text hoặc text+image parts) → model JSON → `parseGeneratedWritingGuide(task, text)` (`writing-guide-model-output.ts:23-66`) zod parse từng section + parity task1 mới → repair loop (1 attempt) nếu fail → persist với version mới.

Version gate không đổi logic — bump ở phase 1 tự lo regen.

## Related Code Files

- **Create**: `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide-model-output.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide.service.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide-model-output.test.ts`
- **Modify**: `apps/api/src/writing-questions/writing-guide.service.test.ts`

## Implementation Steps

1. **Tạo `writing-guide-task1-system-prompt.ts`** — export `buildTask1GuideSystemPrompt(type: string, repairIssues: string[]): string`. Nội dung (tiếng Việt giữ thuật ngữ IELTS Anh, mirror tone `buildTask2System` `:46-89`):
   - Role: giáo viên IELTS Writing xây scaffold Task 1 (hints, không viết thay essay)
   - Injection-ignore + rubric: `buildGenerationRules('task1', type)` từ `../ielts-writing-framework/ielts-writing-framework`
   - OUTPUT LANGUAGE + script guard (copy rule `:96`)
   - JSON shape block (```json fence trong prompt) đúng 4 kind như Overview
   - HARD LIMITS block: đúng 4 sections thứ tự `t1-introduction → t1-overview → t1-body(Body 1) → t1-body(Body 2)`; word caps; `t1-introduction.paraphraseHint` phải dạy paraphrase đề trong ĐÚNG 1 CÂU (doctrine 2026-08-16); `visualType` enum đúng 1 giá trị; classify từ question text + image evidence nếu có; thêm dòng guard: "If the visual has a single time point, you MUST classify it as no-change regardless of wording."; DO NOT wrap JSON in markdown fences
   - Per-type matrix (bảng 4 dòng dạng bullet):
     - `no-change` (static, single time point): OVERVIEW biggest/smallest/most notable — KHÔNG dùng trend language; BODY split nhóm theo category — Body 1 nhóm nổi bật nhất, Body 2 phần còn lại
     - `changes-over-time` (multi time point): OVERVIEW main trends overall (rise/fall đáng chú ý nhất); BODY split theo category hoặc hướng thay đổi
     - `map`: OVERVIEW most notable changes (xuất hiện/mất đi/chuyển đổi); BODY split theo khu vực hoặc 2 mốc thời gian
     - `process`: OVERVIEW số stages + start→end + linear/cyclical; BODY split stages đầu (Body 1) / stages sau (Body 2)
   - Body guidance chung: `dataGrouping` = cách gộp dữ liệu vào nhóm (group relevant figures, avoid listing every number); `comparisonFocus` = điểm so sánh chính (superlatives, "twice as many", "whereas", "by contrast")
   - Repairs block: nhận `repairIssues` map qua helper dùng chung (export `describeGuideRepairs` từ file chính hoặc nhận chuỗi repairs đã build — chọn: truyền `string[]` repairs text vào để file mới không phụ thuộc file cũ, tránh circular)
2. **Sửa `writing-guide-prompt-builder.ts`**:
   - `WritingGuideQuestion` interface (`:7-11`) thêm `imageUrl?: string`
   - Xóa `buildTask1System` cũ (`:91-109`), thay bằng import + gọi `buildTask1GuideSystemPrompt(question.type, repairIssues)`; `describeGuideRepairs` (`:112-121`) vẫn ở file này — gọi trước rồi truyền text vào builder task1 (hoặc builder task1 nhận issueCodes và tự gọi — chọn cách nào cũng được, một chỗ duy nhất)
   - `buildWritingGuideMessages` (`:22-44`): khi `question.imageUrl` → user content là parts array `[{ type: 'text', text }, { type: 'image_url', image_url: { url: question.imageUrl } }]`; ngược lại giữ string. User text giữ nguyên serialize untrusted + instruction đổi thành "Write the full Task 1 teacher scaffold as JSON only."
   - `guideRepairFor` (`:123-140`) update 2 codes:
     - `missing_sections` (`:132`): thêm "...; four scaffold sections for Task 1 (t1-introduction, t1-overview, t1-body Body 1, t1-body Body 2)"
     - `structure` (`:136`): thêm shape fields mới vào mô tả (t1-introduction: paraphraseHint; t1-overview: visualType+overviewHint; t1-body: title+dataGrouping+comparisonFocus)
   - File sau tách còn ~150 dòng (buildWritingGuideMessages + buildTask2System + repairs) — dưới ngưỡng 200
3. **Sửa `writing-guide-model-output.ts`** — thêm `hasTask1Framework(sections)` mirror `hasTask2Framework` (`:85-98`):
   ```
   const normalizedTitle = (s: string) => s.trim().toLowerCase()
   sections.length === 4
   && sections[0].kind === 't1-introduction'
   && sections[1].kind === 't1-overview'  (visualType enum đã do zod enforce)
   && sections[2].kind === 't1-body' && normalizedTitle(sections[2].title) === 'body 1'
   && sections[3].kind === 't1-body' && normalizedTitle(sections[3].title) === 'body 2'
   ```
   Gate tại `:61-63`: `if (task === 'task1' && !hasTask1Framework(...)) return { ok: false, issues: ['missing_sections'] }`. Lưu ý (red-team F13): title compare sau normalize (trim + toLowerCase) — model có thể thêm whitespace/khác case; strict còn lại giữ nguyên: đúng 4 section đúng thứ tự + visualType enum hợp lệ.
   Cùng bước: bump `GUIDE_SCHEMA_VERSION` trong `packages/contracts/src/writing-question-contracts.ts` (`:59`) → `'2026-08-15-v2'` + update doc comment (lý do: task1 scaffold prompt chính thức; bump thứ 2 tự chữa guide generic có thể bake tại v1 trong cửa sổ deploy — read gate `writing-guide.service.ts:100-107` chỉ so version). File này phase 1 đã sửa — chỉ bump sau khi phase 1 land.
4. **Sửa `writing-guide.service.ts`**:
   - `WritingQuestionDoc` (`:30-42`) thêm `imageUrl?: string`
   - Thêm private `validateGuideImage(imageUrl: string | undefined): string | undefined` mirror `validateTask1Image` (`sample-essay-framework.service.ts:238-246`): `validateConfiguredMultimodalSource(imageUrl, { configuredHosts: configService.get('SAMPLE_ESSAY_IMAGE_HOSTS'), defaultHosts: ['cms.youpass.vn'], r2PublicUrl: configService.get('R2_PUBLIC_URL') })`; `policy.ok ? policy.url : undefined`
   - Trong `generateAndPersistGuideUncached` callModel (`:266-274`): build messages với `{ ...question, imageUrl: this.validateGuideImage(question.imageUrl) }` (hoặc validate 1 lần ngoài callModel — validate ngoài loop, trước `runValidatedWritingGeneration`, gọn hơn)
5. **Update tests `writing-guide-prompt-builder.test.ts`** (convention: node:test, assert/strict, `String(messages[1].content)`):
   - UPDATE test `:45-50` ("Task 1 system uses generic kind + short-guide limits") → đổi thành: system mentions 4 kind mới (`"kind": "t1-introduction"`, `"kind": "t1-overview"`, `"kind": "t1-body"`), mentions 4 giá trị visualType, KHÔNG còn `"kind": "generic"`
   - ADD: task1 system carries rubric inject (assert includes output của `buildGenerationRules('task1', ...)` fragment, ví dụ 'single-year or multi-year' branch hoặc map branch theo type truyền)
   - ADD: task1 per-type matrix keywords xuất hiện (ví dụ: 'biggest', 'trend', 'spatial', 'stage' — theo nội dung matrix)
   - ADD: khi `imageUrl` hợp lệ truyền vào question → `messages[1].content` là array có part `type: 'image_url'`; khi không có → content là string (cast narrow qua type guard hoặc `typeof === 'string'`)
   - ADD: hard limits — system chứa 'Body 1' + 'Body 2' và word-cap markers ('25'/'30')
   - ADD (red-team F7): system nói paraphraseHint/1 câu — assert chứa "exactly 1 sentence" (hoặc wording tương đương về 1-câu paraphrase doctrine)
   - ADD (red-team F14): single-time-point guard — assert system chứa "single time point" + "no-change"
   - Giữ nguyên các test còn lại (suite hiện 11 tests: 1 test task1 bị update, 10 tests kia giữ nguyên — red-team F15 đếm lại)
6. **Update tests `writing-guide-model-output.test.ts`**:
   - ADD: `VALID_TASK1_NEW` fixture — 4 section kind mới đúng thứ tự, titles đúng → parse ok
   - ADD: sai thứ tự (overview trước introduction) → `{ ok: false, issues: ['missing_sections'] }`
   - ADD: title body sai (`'Body 1'`/`'Body 2'` đảo hoặc sai text) → `missing_sections`
   - ADD (red-team F13): title `' body 1 '` (whitespace + thường hóa case) → vẫn parse OK (parity normalize trim + toLowerCase)
   - ADD: thiếu 1 section (3 sections) → `missing_sections`
   - ADD: visualType không hợp lệ → `structure` (zod reject)
   - UPDATE test `:42-47` ("parses a valid Task 1 generic guide") → task1 giờ phải FAIL parity: generic sections → `{ ok: false, issues: ['missing_sections'] }` (behavior change có chủ đích: model mới sinh task1 phải là scaffold; cached cũ không qua validator)
7. **Update tests `writing-guide.service.test.ts`**: ADD image lenient cases (mock pattern theo 12 tests hiện có):
   - doc có `imageUrl: 'https://cms.youpass.vn/chart.png'` → messages gửi cho OpenAI mock chứa image_url part (assert qua captured messages)
   - doc có imageUrl invalid (private host / http) → vẫn generate thành công, user content là string (không image part), KHÔNG throw
   - doc không có imageUrl → generate thành công text-only (đây là default của 12 tests hiện có — chỉ cần 1 assert tường minh)
8. Chạy theo thứ tự: `pnpm --filter @writebuddy/api test -- writing-guide` → rồi `pnpm --filter @writebuddy/api test` (writing-questions + framework suites; contracts suite cũng chạy vì phase 2 bump version) → `pnpm run typecheck`.
9. **Post-deploy smoke assertions (red-team F1/F13/F14)** — sau khi phase 1+2 land CÙNG cửa sổ với phase 3:
   - Check doc thật của ít nhất 1 question task1 đã access: `sections[0].kind === 't1-introduction'` (chứng không còn guide generic bake tại version mới — F1)
   - 1 case static chart (single time point) bắt buộc vào smoke: visualType phải `no-change` — enum hợp lệ ≠ semantics đúng, case này là gate tối thiểu cho guard single-time-point (F14)
   - Tripwire ai-usage-log: theo dõi ratio `success=false` type `writing_guide` task1 sau deploy — parity fail = paid retry MỖI request (read gate mismatch → regen → parity fail → throw → request sau thử lại), không có circuit breaker; ratio tăng bất thường → phản ứng bằng cách nới parity (đã có normalize) hoặc fix prompt ngay

## Success Criteria

- [ ] Prompt task1 mới: 4 kind đúng thứ tự + visualType enum + per-type matrix + rubric inject + hard limits + paraphraseHint ĐÚNG 1 CÂU (doctrine 2026-08-16) + single-time-point guard — có test assert từng nhóm
- [ ] Image lenient: có imageUrl hợp lệ → multimodal message; invalid/missing → text-only không fail
- [ ] Parity task1 chặn sai shape/order/titles (title compare sau normalize trim + toLowerCase); task2 parity không đổi
- [ ] `GUIDE_SCHEMA_VERSION === '2026-08-15-v2'` sau phase 2 (bump tự chữa guide generic bake tại v1)
- [ ] Test task1 generic cũ update đúng behavior mới
- [ ] File `writing-guide-prompt-builder.ts` ≤ ~160 dòng sau tách; file mới kebab-case tự-documenting
- [ ] `pnpm --filter @writebuddy/api test` xanh toàn bộ (37 tests hiện nhóm guide + mới); typecheck pass
- [ ] Post-deploy smoke bước 9 pass: doc thật `sections[0].kind === 't1-introduction'`, static chart → `no-change`, ai-usage-log task1 success ratio bình thường

## Risk Assessment

| Risk | L | I | Mitigation |
|------|---|---|---|
| Model trả visualType sai semantics (no-change vs changes-over-time) | M | M | Prompt yêu cầu classify từ question text + image evidence + matrix định nghĩa rõ dấu hiệu mỗi dạng; parity chỉ chặn enum hợp lệ. Signal: smoke question thực — visualType sai dạng. Response định trước: tinh chỉnh matrix wording (prompt-only change, bump GUIDE_SCHEMA_VERSION nếu cần regen); không thêm auto-corrector |
| Model sinh trùng `title` body hoặc sai thứ tự → repair loop 1 attempt vẫn fail → guide fail (FE fallback static Task1Guide); parity fail = paid retry MỖI request vì read gate không persist → request sau thử lại (red-team F13: không circuit breaker) | M | M | Likelihood L→M (red-team F13): parity task1 strict hơn precedent — task2 parity KHÔNG check title (`writing-guide-model-output.ts:85-98`); mitigation: title compare sau normalize trim + toLowerCase (đã vào bước 3), repair text `missing_sections` update rõ 4 kind. Signal: ai-usage-log `writing_guide` success=false ratio task1 (tripwire bước 9). Response: nới parity title (bỏ hẳn title check, chỉ chặn kind + thứ tự) trước khi tighten lại |
| Image part làm tăng latency/cost guide gen task1 | H | L | Chỉ task1 có image; cùng mô hình multimodal đã dùng cho sample essay; vẫn trong MAX_COMPLETION_TOKENS 12000 |
| Test service mock OpenAI không capture messages shape mới (content array) | L | L | Mock hiện capture call args (pattern `mock.calls[0]` — `sample-essay.service.test.ts:91` tương tự); assert messages trực tiếp |
| Old cached doc tại version mới (regen giữa phase 1-2, xem phase 1 risk) serve shape generic khi FE chờ scaffold | M | L | FE generic fallback render an toàn; phase 2 land xong lần regen kế tiếp ra scaffold đúng version đã đúng |

Rollback: revert phase 2 commit → prompt về generic; cached docs có kind mới vẫn parse (union phase 1) nhưng parity cũ không chặn → serve scaffold-kind docs bằng code cũ OK (zod union đã có kind mới sau phase 1; nếu revert cả phase 1 thì version gate mismatch tự regen về generic — đợt regen này TRẢ PHÍ on-demand, xem rollback plan.md).

## Deploy Note (red-team F1/F7 — MANDATORY)

Land phase 1+2 trong CÙNG PR — không còn "tùy operator". Lý do: (1) deploy gap phase 1→2 + prewarm/read regen giữa 2 lần land sẽ bake guide generic tại `'2026-08-15-v1'` và serve vĩnh viễn (read gate `writing-guide.service.ts:100-107` chỉ so version — bump v2 ở phase 2 là self-heal, nhưng cùng PR thì không cần cửa sổ nào cả); (2) mâu thuẫn prompt tạm thời: scaffold task1 (phase 2) dạy introduction 1 câu trong khi rubric `buildGenerationRules` còn nói 2 câu cho đến khi phase 3 đổi — phase 1+2+3 phải land cùng MỘT cửa sổ deploy để trạng thái mâu thuẫn không tồn tại lâu. Prewarm guide CHỈ chạy sau khi cả 3 phase land.
