# Scout: Task 2 sample-essay pipeline (templates + cohesive devices)

**Date:** 2026-08-18  
**Scope:** read-only. Current generate path only. Không impl.  
**Skills:** `.claude/skills` không tồn tại trong repo — scout native.

---

## Verdict (ranked)

| Rank | Approach | Khi nào | Risk |
|------|----------|---------|------|
| **1** | **Prompt-only** trên nhánh Task 2 của `sample-essay-prompt-builder.ts` + test lock. **Không** validator CC/template v1. **Phải bump** `IELTS_WRITING_FRAMEWORK_VERSION` nếu muốn cache hiện tại nhận template. | Default. KISS. | Prompt text **không** nằm trong hash — không bump = fleet cũ serve mãi. |
| 2 | Prompt + `buildGenerationRules('task2', type)` type-aware (type đã vào user msg nhưng **bị ignore**). | Template khác nhau theo `TASK2_ESSAY_TYPES`. | Vẫn cần bump version. Không đụng guide. |
| 3 | Prompt + issue code mới trong `validateWritingStructure` / parse. | Chỉ khi product bắt fail-closed (số linking words, counter-arg present). | Regex CC giòn; đụng 250–300 / 4–7 câu / đúng-2-ý; overlap validator với plan 2032/2012. |

**Không** nhét English teacher-templates vào `writing-guide-prompt-builder.ts` cùng change. Guide = scaffold VI; plan 1204 đang harden đúng file đó.

---

## 1. Pipeline GET → persist

```text
GET /writing-questions/:id/sample-essay          controller:86-99
  → SampleEssayService.getOrGenerateSampleEssay  service:26
    → find published writing_questions           :29-33 (invalid id / miss → null → 404)
    → version = IELTS_WRITING_FRAMEWORK_VERSION  :35  ('2026-08-16-v1', framework.ts:3)
    → currentEntry(question, version)            :36-37, :78-91
         hit  = sampleEssayFrameworks[version] tồn tại
                AND sourceHash === createSampleSourceHash(question)
                AND normalizeSampleEssaySections OK (đủ id, non-empty)
         → toResponse (normalize lại)            :94-103
    → miss → frameworkService.generateOnDemand   :41
         Task 1 fail → fallback overview sạch    :43-46
         Task 2 fail → legacy sampleEssay nếu normalize OK, else rethrow :48-59
    → mọi throw khác → 503                       controller:94-98
```

**Generate (`generateOnDemand` → `generateEntry`):**

1. `assertFrameworkVersion` `/^[A-Za-z0-9_-]{1,64}$/` — `framework.service.ts:363-364`
2. In-flight dedupe key `` `${questionId}:${version}` `` — `:98-107`
3. Cache check `resolveCurrentSampleEssayEntry` = hash **+ full** `parseGeneratedSampleEssay` (khác public GET) — `:351-360`
4. Stale-hash same-version → `$unset` trước pay — `:171-176`
5. `force` → `$unset` — `:178-181`
6. **Deps song song** — `:197-201`
   - `writingGuideService.getOrGenerateGuide` — **fail-closed** (throw)
   - `collocationService.getOrGenerateSuggestions` — **lenient** (warn, essay không neo vocab)
7. Re-read doc; hash lại sau deps — `:208-213`
8. Task 2: `imageUrl` không attach (`:215` chỉ task1)
9. `buildAnchors` từ `question.writingGuide.sections` + collocation an toàn — `:324-338`
10. Prompt: `buildSampleEssayMessages(question, imageUrl, repairIssues, anchors)` — `:237`
11. `runValidatedWritingGeneration`: initial + **1 repair**, rồi throw — verified test `validated-writing-generation.test.ts:9-31`
12. `validate`: `parseGeneratedSampleEssay` rồi floor colloc — `:245-252`
13. Persist CAS: `task+type+prompt+imageUrl` + entry absent **hoặc** `(sourceHashAtStart ∧ generatedAtAtStart)` — `:283-308`
14. Key persist: `sampleEssayFrameworks.${version}` = `{ sourceHash, sections, generatedAt }` — `:299-303`

**Cache key thực tế = 2 lớp:** (a) map key = `IELTS_WRITING_FRAMEWORK_VERSION`; (b) `sourceHash` bên trong entry.

---

## 2. `question.type` — giá trị + có vào sample prompt không

**Enum** `grading-contracts.ts:4-8,26-37`:

| TASK2_ESSAY_TYPES | TASK1 (không scope) |
|---|---|
| `opinion` | `bar chart` |
| `agree or disagree` | `line graph` |
| `discussion` | `pie chart` |
| `causes, problems and solutions` | `table` |
| `advantages and disadvantages` | `map` |
| `advantages` | `process` |
| `two-part question` | `mixed` |
| `positive or negative development` | `unknown` |
| `problem-solution` | |
| `report` | |

**Đến prompt:** có.

- User: `serializeUntrustedWritingData('question-type', question.type)` — `sample-essay-prompt-builder.ts:50`
- System: `buildGenerationRules(question.task, question.type)` — `:40`

**Đến rule generation:** **không** (Task 2).

```33:34:apps/api/src/ielts-writing-framework/ielts-writing-framework.ts
export function buildGenerationRules(task: IeltsWritingTask, type: string): string {
  if (task === 'task2') return `- ${TASK_2_GENERATION_RULES}`;
```

`type` chỉ đổi rule Task 1 (map/process/chart) — `:36-47`. Test lock: `ielts-writing-framework.test.ts:22-29` gọi `buildGenerationRules('task2', 'discussion')` — cùng 1 block 250–300 / 2-câu intro.

**Đến hash:** có. `normalizeWritingQuestionType(type)` — `sample-source-identity.ts:36`. Đổi type → miss. Title/sourceUrl/updatedAt **không** hash — `sample-source-identity.test.ts:19-21`.

**Kết luận:** model *thấy* type trong untrusted user data; rubric **không** phân biệt discussion vs opinion vs 2-part. Template theo type = việc **mới** (rank 2).

---

## 3. Prompt yêu cầu vs không yêu cầu

Nguồn: `TASK_2_GENERATION_RULES` `ielts-writing-framework.ts:5-12` + hard limits / ANCHORING `sample-essay-prompt-builder.ts:30-33,59,72-85`.

### Có (Task 2)

| Requirement | Nơi |
|---|---|
| Band-7, 2 body ideas | prompt-builder `:59` |
| 250–300 words, đúng 4 đoạn intro/body1/body2/conclusion | framework `:6` + hard `:31` |
| Intro đúng 2 câu `.!?` | framework `:7` + hard `:32` |
| Mỗi body 4–7 câu, **đúng 2 main ideas** | framework `:8` |
| Topic → explain → example (khi hữu ích) → effect, không nhảy nhân quả | framework `:9` |
| Conclusion restate, **không claim mới** | framework `:10` |
| ≤1 hypothetical (`for example/for instance`); cấm bịa số | framework `:11` + hard `:33` |
| JSON đúng id `introduction,body1,body2,conclusion`; prose thuần, không heading/md | prompt-builder `:43-45`; ids `model-output.ts:11` |
| **ANCHORING** (khi có guide): guide = source of truth; **EXACTLY** 2 body ideas; body mở bằng `topicSentence`; phản `idea/explain/example/effect`; intro theo `paraphraseHint/thesisHint`; close theo conclusion hints; skeleton ≠ quota, nén vào word limit | prompt-builder `:72-75` |
| **VOCAB** (khi có colloc): ≥6 phrase verbatim/inflect, tự nhiên, không list | `:84-85` |
| Ignore injection / untrusted wrap | `:38-39`, `:49-55` |

### Không có

| Gap | Evidence |
|---|---|
| Teacher paragraph **templates** (câu khung EN theo type) | Không trong `TASK_2_GENERATION_RULES` hay prompt-builder (file 90 dòng, đọc đủ) |
| **Cohesive devices** / CC list / linking quota | 0 match. Task 1 mới có "clear signposting" (`framework.ts:25`) — Task 2 không |
| **Counter-argument / concession** | 0. Ngược: guide Body 2 = **"the side you favor"** (`writing-guide-prompt-builder.ts:80`) |
| Academic **don'ts** (contraction, informal, 1st person, rhetorical Q, cliché) | 0 trên sample. Academic register **chỉ** guide hints (`writing-guide-prompt-builder.ts:65`) |
| Type-specific TR shape (discuss both / to what extent / 2-part) | `buildGenerationRules` bỏ `type` |
| Language/script check trên essay | Essay = EN. `non_vi_script` / `not_vietnamese` = guide only |

Repair mapper cũng không có code template/CC — `describeWritingStructureRepairs` `framework.ts:75-107` (word, sentence, role, empty, colloc).

---

## 4. Validators — fail-closed vs lenient

### Generate-time (`parseGeneratedSampleEssay` + colloc)

`model-output.ts:40-65` → JSON → `normalizeSampleEssaySections` → `validateWritingStructure({ generationMode: true })`.

| Check | Task 2 | Mode | Closed? |
|---|---|---|---|
| JSON parse | `invalid_json` | gen | fail-closed |
| Đủ 4 id đúng thứ tự, no dup/extra, content trim non-empty | throw → issue | gen + **public GET** | fail-closed |
| Roles | `role_mismatch` | gen | fail-closed |
| Words | gen floor **210** (không 250); max **300** | `structure-validator.ts:80-87` | fail-closed gen; **public GET bỏ qua** |
| Intro sentences | đúng 2 | `:101-107` | fail-closed gen |
| Body sentences | 4–7 / body | `:117-118` | fail-closed gen |
| Overview figures | Task 1 only | `:109-114` | n/a Task 2 |
| Colloc verbatim ≥ **3** (prompt đòi 6) | `framework.service.ts:30-32,248-250` | chỉ khi `phrases.length > 0` | fail-closed nếu có list; **lenient** nếu colloc fail/unparseable |
| 1+1 attempt | `runValidatedWritingGeneration` | gen | fail-closed sau 1 repair |
| Guide dep | throw | gen | fail-closed |
| Colloc dep | catch + essay không vocab | gen | lenient |
| Language / template / CC / counter-arg / academic don'ts | — | — | **không tồn tại** |

`generationMode` mềm word floor "mid-size models + 1 repair" — `structure-validator.ts:57-61,82`. Prompt vẫn quảng 250.

**Public GET `currentEntry`** (`sample-essay.service.ts:78-91`): hash + **normalize only**. Comment `:81-85` cố ý: 3-part = miss; essay ngắn nhưng đủ 4 id = **hit**. Không gọi `validateWritingStructure`.

**Prewarm/generate cache check** (`resolveCurrentSampleEssayEntry` `:351-360`): hash + **full parse** (word/sentence). Cùng entry có thể hit GET, miss prewarm.

**Serve-fail Task 2:** legacy `sampleEssay` nếu normalize OK — `service.ts:48-57`.

---

## 5. Cache invalidation

### `IELTS_WRITING_FRAMEWORK_VERSION = '2026-08-16-v1'`

`ielts-writing-framework.ts:3`. Key `sampleEssayFrameworks[version]`. Bump → key mới → mọi GET miss → lazy regen. Không big-bang `$unset`. `GUIDE_SCHEMA_VERSION` **cùng string** `'2026-08-16-v1'` (`writing-question-contracts.ts:62`) nhưng **const độc lập**. Bump 1 cái không đụng cái kia.

### `createSampleSourceHash` inputs

`sample-source-identity.ts:32-42`:

| Input | Hash? |
|---|---|
| `task` | có |
| `type` (normalized lower, `_/-` → space) | có |
| `prompt` (trim, collapse ws) | có |
| `imageUrl` (trim) | có (Task 2 thường rỗng) |
| `writingGuide` SHA256 JSON **hoặc** `'absent'` | có |
| `collocationSuggestions` SHA256 JSON **hoặc** `'absent'` | có |
| **Prompt text / hard limits / ANCHORING / framework rules** | **không** |
| `title` / `sourceUrl` / `updatedAt` | **không** — test `:19-21` |
| `IELTS_WRITING_FRAMEWORK_VERSION` | không trong hash (là map key) |

Absent ≠ present — `:27-29`. Đổi 1 field guide (`thesisHint`) → hash đổi — test `:44-46`.

### Chỉ đổi prompt text

1. Version không đổi + hash không đổi → `currentEntry` **hit** → fleet sample **cũ** serve.
2. Miss chỉ khi: 3-part / empty section / hash đổi (guide/colloc/prompt đề/type) / force / prewarm full-parse fail / chưa có entry.
3. Gen mới (cold / force / hash miss) dùng prompt mới.
4. Không bump + không force = **templates không bao giờ hiện** trên câu đã cache 4-part.

`GUIDE_SCHEMA_VERSION` comment (`writing-question-contracts.ts:54-60`): bump guide khi **prompt guide** đổi. Sample **không** có tương đương trừ `IELTS_WRITING_FRAMEWORK_VERSION`. Đổi prompt sample mà không bump = chấp nhận stale — đây là lỗ thiết kế, không phải bug.

---

## 6. Tension: neo guide VI vs template EN

**Guide (scaffold VI, không phải essay):**

- OUTPUT LANGUAGE Vietnamese; IELTS terms EN — `writing-guide-prompt-builder.ts:64`
- Academic register trên **hint**, opener quoted EN hợp lệ — `:65`
- Body 2 = **"the side you favor"** — `:80`
- 1–2 ideas / body; fields ngắn — `:94-96`
- `paraphrasing.chains` **EN** — `:95`
- `question.type` vào user (`:38`) nhưng `buildTask2System` **không** nhận type — 1 scaffold cho mọi type

**Sample neo guide:**

- "teacher guide … source of truth … Develop **EXACTLY** its two body ideas" — prompt-builder `:74`
- User nhét **toàn bộ** `anchors.guide.sections` JSON (VI hints + topicSentence + idea chain) — `:51-52`
- Essay output = EN Band 7, 250–300, 4–7 câu/body

**Nếu chỉ inject English templates vào sample prompt:**

| Xung đột | Vì sao |
|---|---|
| Template thêm câu khung | Đụng trần 4–7 câu + 300 từ → gen fail-closed `body_sentence_count` / `word_over_max` |
| Template counter-arg / both-views | Guide Body 2 = **favored side**, không concession. Sample "EXACTLY 2 body ideas" từ guide. Concession = ý thứ 3 hoặc phá favored-side |
| Template discussion vs opinion | `type` không đổi rule. 1 template generic + 10 type trong user blob = model tự quyết, không test lock |
| Template EN vs skeleton VI | Model phải dịch idea VI → prose EN **và** nhét câu khung. Guide student vẫn VI, không thấy template → sample ≠ "làm theo hướng dẫn" |
| "compress … word limit" vs template expansion | ANCHORING `:75` bảo nén. Template bảo đủ slot. Repair 1 lần dễ 503 |
| Academic don'ts chỉ trên sample | Guide không dạy don'ts. Student copy guide → lệch sample |
| CC list prompt-only | Không validator. Model có thể bỏ. Không fail-closed |
| Guide đổi (1204 force c2, 2032 regen thiếu conclusion) | `writingGuideDigest` đổi → sample hash miss → **public GET trả tiền essay** (red-team 1204 Finding 4) |

**Không gãy ngay:** JSON shape, 4 id, untrusted wrap, colloc floor. Gãy = chất lượng lập luận + budget câu/từ + lệch guide/sample.

---

## 7. File ownership

### Prompt-only (rank 1)

| File | Việc |
|---|---|
| `apps/api/src/writing-questions/sample-essay-prompt-builder.ts` | HARD LIMITS / ANCHORING Task 2 |
| `apps/api/src/writing-questions/sample-essay-prompt-builder.test.ts` | lock template/CC/don'ts; giữ test neo guide `:41-58` |
| `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` | chỉ nếu template vào `TASK_2_GENERATION_RULES` (rewrite + sample share) |
| `apps/api/src/ielts-writing-framework/ielts-writing-framework.test.ts` | lock rules Task 2 |
| **Bump** `IELTS_WRITING_FRAMEWORK_VERSION` cùng file framework.ts | bắt buộc nếu muốn cache cũ regen |

Không đụng: controller, service persist, validator, contracts `TASK2_ESSAY_TYPES`, guide prompt.

### Prompt + type-aware rules (rank 2)

Thêm nhánh `buildGenerationRules('task2', type)` + test per `TASK2_ESSAY_TYPES`. Vẫn bump version.

### Prompt + validator (rank 3)

| File | Việc |
|---|---|
| Tất cả rank 1 | |
| `ielts-writing-structure-validator.ts` | issue code mới |
| `ielts-writing-framework.ts` `describeWritingStructureRepairs` | repair text |
| `sample-essay-model-output.ts` | chỉ nếu parse khác structure |
| `sample-essay-framework.service.ts` | chỉ nếu check ngoài structure (như colloc) |
| `sample-essay.service.ts` | **chỉ** nếu muốn GET fail-closed theo rule mới — **cấm** nếu giữ lock 2032 "floor chỉ lúc gen" |
| `sample-essay-framework.service.test.ts` | repair 1 lần + fail sau repair |
| `sample-essay.service.test.ts` | GET vẫn hit essay ngắn 4-part |

Không đụng FE. Contracts không cần trừ khi expose issue code.

---

## 8. Cross-plan overlap

| Plan | Status | Overlap file | Block? |
|---|---|---|---|
| `260818-1204-fix-writing-guide-english-leak` | pending (`plan.md:4`) | Guide prompt/service/parser. **Non-goal** essay trừ cascade hash 1 câu c2 (`plan.md:60`). | **No-block** prompt sample. **Runtime cascade:** force c2 đổi `writingGuide` → sample hash miss → GET public trả tiền essay (red-team Finding 4). Đừng bump `IELTS_WRITING_FRAMEWORK_VERSION` cùng cửa sổ force c2. |
| `260816-2032-task-2-missing-conclusion` | pending; phase-2 `todo` | Phase 1 guide parse-on-read. Phase 2 `sample-essay.service.ts` | **No-block prompt-only.** **Rebase nếu sửa serve-path.** Live code **đã** normalize-on-read (`sample-essay.service.ts:78-91`) = phase-2 spec. Plan stale vs #210. Đụng `currentEntry` = đụng lock "không full parse trên GET". |
| `260818-1218-task-1-image-grounded-learning-content` | pending, goals TBD (`plan.md:4-21`) | `sample-essay-prompt-builder.ts` (nhánh task1 `:24-28,77-80`), `sample-essay-framework.service.ts` image `:215-216,340-348` | **Soft-block cùng file.** Task 2 arm (`:30-33,72-76`) tách được nếu không reformat cả file. Không sửa Task 1 hard limits / image. |

`blockedBy`/`blocks` của 1204 và 2032 đều `[]`. 2012 (figure-lint Task 1) từng collide `sample-essay.service.ts` + `validateWritingStructure` — nếu rank 3, rebase 2012.

---

## Trade-off (options trên)

| Dim | 1 Prompt-only + bump version | 2 + type rules | 3 + validator |
|---|---|---|---|
| Hiệu lực cache | Bump = lazy fleet regen ($$) | như 1 | như 1 |
| Complexity | thấp | trung | cao |
| Maintenance | prompt drift vs guide | 10 type × template | regex CC vs idiom |
| Cost | 1 regen / câu published khi GET | như 1 | + tỷ lệ 503 (1 repair) |
| Fit kiến trúc | khớp "prompt đòi / validator floor" (colloc 6 vs 3) | dùng `type` đang chết | phá "GET không floor" nếu lỡ nhét parse-on-read |
| Adoption | thấp | thấp | cao — shared validator = rewrite + sample |

---

## Limitations

- Không đọc teacher-template source (ngoài pipeline). Chưa biết template thật dài/bố cục.
- Không đo token / 503 rate fleet ~762.
- Không đọc `sample-essay.service.test.ts` đủ (phase-2 2032 cite `:36-67`).
- `validated-writing-generation.ts` suy từ test + caller, không đọc full file lần này.
- Skills catalog project trống.

---

## Unresolved questions

1. Source-of-truth teacher templates? (file ngoài / docs giáo viên / chưa có.) Per-type hay 1 generic?
2. Product: sample có **counter-arg** không, dù guide Body 2 = favored?
3. Bump `IELTS_WRITING_FRAMEWORK_VERSION` cùng PR prompt — chấp nhận lazy regen $$ — hay chấp nhận cache cũ?
4. Template vào `TASK_2_GENERATION_RULES` (rewrite cũng ăn) hay chỉ `buildSampleEssayMessages`?
5. 2032 còn cook không, hay #210 đã xong? Ai sở hữu `sample-essay.service.ts`?
6. Cửa sổ force c2 (1204 phase 3) — có khóa public sample-essay không?
7. CC enforce: prompt-only (như colloc 6) hay fail-closed (như colloc 3)? Floor bao nhiêu thì không đụng 4–7 câu?

---

```
Status: DONE
Summary: Scout xong pipeline Task 2 sample (GET → hash+normalize → guide-required/colloc-optional → prompt → 1-repair validate → CAS persist). Type vào user message nhưng không đổi rubric. Prompt không có templates/CC/counter-arg/academic-don'ts. Đổi prompt không invalidate cache trừ khi bump IELTS_WRITING_FRAMEWORK_VERSION.
Concerns/Blockers: Rank 1 = prompt-only + bump version; đừng đụng guide prompt (1204) hay GET parse-on-read (2032/#210). Inject template EN chỉ vào sample sẽ lệch scaffold VI + favored Body 2 + trần 250–300/4–7.
```
