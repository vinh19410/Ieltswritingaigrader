# Heuristic: writing-guide teacher field phải tiếng Việt

**Date:** 2026-08-18  
**Role:** researcher  
**Không implement.**  
**Scope:** phát hiện field teacher-scaffold Task 1/Task 2 viết English Latin-only. Không đụng grading/rewrite.

## Verdict (ranked)

1. **Tách generate-path vs read-path — CHỌN.** Module mới `checkGuideTeacherLanguage(sections)` cạnh `writing-guide-script-check.ts`. Gọi **sau** parse cấu trúc, **chỉ** generate validate + admin PATCH. **Không** nhét vào `parseGeneratedWritingGuide` / `isCachedWritingGuideCurrent`.
2. Parser + serve-stale (lazy-regen c2) — chỉ nếu owner bắt buộc auto-fix cache cũ. Guide **chưa** có serve-stale; collocation mới có. Phải thêm serve-stale **trước** khi gắn freshness.
3. Gắn thẳng vào `parseGeneratedWritingGuide` không serve-stale — **cấm**. Paid regen loop + public 503 + admin GET 404.

Không library (franc/cld3). Regex dấu + wordlist VN nhỏ.

---

## Context (verified)

| Fact | Source |
|---|---|
| c2 prod 100% English, `generatedAt=2026-08-18T04:46:33.198Z`, `version=2026-08-16-v1` | GET `/writing-questions/6a156b2648e1713b2ca370c2/writing-guide` |
| c0 mixed VN + quoted EN paraphrase | GET `...c0/writing-guide` |
| c1/c3/c4/c5/c6/c7/c8 + 2 Task 2 sample = VN có dấu | cùng public API, 2026-08-18 |
| Script-check chỉ cấm non-Latin/Cf | `writing-guide-script-check.ts:15-16` — English pass |
| Parser layers: json → missing_sections → `non_vi_script` → zod → framework | `writing-guide-model-output.ts:23-68` |
| Freshness = version + **full parser** | `isCachedWritingGuideCurrent` `:80-86`; `isFreshGuide` `writing-guide.service.ts:246-251` |
| Repair = initial + 1 lần | `validated-writing-generation.ts:58` |
| Gen fail → throw → public **503**, **không** persist, GET sau trả tiền lại | controller `:66`; `prewarmQuestion` `:147-149`; comment unsupported-task `:287-290` |
| Admin GET parse fail = **404** (không đọc được cache) | `admin-question-learning-content.service.ts:82-83` |
| Admin PATCH dùng cùng parser | `:143-146` |
| Guide **không** serve-stale (collocation có) | changelog + `collocation.service.ts` |
| Prompt: hint VI; terms IELTS EN; chains Task 2 EN; title `Body 1`/`Body 2` EN | `writing-guide-task1-system-prompt.ts:16-35`; `writing-guide-prompt-builder.ts:64-96` |
| Plan 260812 reject franc/cld3 | `plans/260812-2012-.../plan.md:37` |
| ~762 published questions | prewarm report `20260816-205049.md` |

---

## 1. Heuristic đề xuất

### Field matrix

| kind | CHECK (teacher Vietnamese) | SKIP |
|---|---|---|
| `t1-introduction` | `paraphraseHint` | — |
| `t1-overview` | `overviewHint` | `visualType` |
| `t1-body` | `dataGrouping`, `comparisonFocus` | `title` (`Body 1`/`Body 2` by contract) |
| `intro` | `paraphraseHint`, `thesisHint` | — |
| `body` | `topicSentence`, `ideas[].idea/explain/example/effect` | `title`, `connector` (`and`/`or`), `collocations.*` (strip lúc parse) |
| `conclusion` | `summary`, `restate` | — |
| `paraphrasing` | — | **cả `chains`** (EN by design) |
| `generic` | không tới đây trên generate path (framework fail) | toàn bộ |

Một field fail → issue `not_vietnamese`. Không nhét path/giá trị model vào repair prompt (cùng trust boundary với `structure` — `writing-guide-model-output.ts:51-56`).

### Algorithm (KISS, 0 dep)

Per checked field:

1. `NFC` normalize.
2. Strip quoted spans (ASCII + curly):  
   `/'[^']{1,240}'|"[^"]{1,240}"|'[^']{1,240}'|"[^"]{1,240}"/g`  
   Quoted EN paraphrase / academic opener là **hợp lệ** (prompt Task 2 `:65`).
3. `hasDiacritic` = remainder match bộ dấu Việt (không dùng toàn bộ Latin-1):  
   `ăâêôơưđ` + toàn bộ thanh `àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ` + hoa.  
   **Có dấu → PASS** (kể cả field ngắn).
4. `letterCount` = số chữ cái Latin còn lại.  
   `< 8` và không dấu → **SKIP** (không fail). Giữ fixture service `'p'`/`'ts'` không cháy nếu ai lỡ gọi nhầm.
5. Còn lại: có ≥1 VN function word (boundary, case-insensitive) → PASS.  
   Wordlist **có dấu**, tránh overlap EN:  
   `và, của, là, một, các, những, không, được, trong, với, để, khi, thì, này, đó, từ, đến, về, cho, như, nhưng, vì, nếu, hoặc, cũng, đã, sẽ, đang, bị, phải, nên, còn, hơn, nhất, giữa, sau, trước, theo, bằng, thành, thay, giữ, nêu, nhóm, viết, diễn, dùng, câu`.  
   **Không** thêm `so` / `va` / `de` / `la` / `do` (trùng EN).
6. Else → **FAIL** field.

Không đếm English stopword. Không strip IELTS terms trước khi chấm — term EN nằm trong câu VI vẫn PASS nhờ bước 3. Câu **chỉ** IELTS+EN (`Use whereas.`) FAIL ở bước 6 — đúng (phải có khung VI).

Không franc/cld3:

| Nguồn | Vì sao library kém fit |
|---|---|
| franc README: “easily confused on small samples”; default `minLength=10` | Hint guide ≤20–30 từ |
| cld3 archived 2024-06-15 | Abandonment |
| Plan 260812-2012 `:37` | Repo đã reject; `\p{Script}` đủ cho glyph, không đủ cho EN-vs-VI |

### Fixture (a) prod English c2 — phải FAIL

Quote-strip `paraphraseHint`:

> `Paraphrase  -> ,  -> ,  -> , and mention the three years (1994, 2004, 2013) in one sentence.`

Không dấu, dài, 0 VN word → FAIL.  
`overviewHint` / 2×`dataGrouping` / 2×`comparisonFocus` tương tự (toàn EN instruction).  
`title` Body 1/2 skip.  
**0 FN** trên 5 field check.

### Fixture (b) mixed VN c0 — phải PASS

`paraphraseHint` gốc:

> `Viết một câu duy nhất, đổi từ 'change in number of people engaged' thành 'how many Australians took part', thay 'various physical activities' bằng 'five sports', và giữ ba mốc thời gian 2001, 2005, 2009.`

Sau strip:

> `Viết một câu duy nhất, đổi từ  thành , thay  bằng , và giữ ba mốc thời gian 2001, 2005, 2009.`

Dấu `ế ộ ừ ả ữ ố` → PASS bước 3.  
3 field còn lại (overview/body) toàn VI có dấu → PASS.  
**0 FP.**

### FP / FN quanh 2 fixture

| Case | Kết quả | OK? |
|---|---|---|
| c1 `...club members và general public` (EN không quote) | có dấu → PASS | muốn |
| c5 `'biểu đồ' thay 'chart'` | có dấu → PASS | muốn |
| c7 `Paraphrase đề: mô tả...` | có dấu → PASS | muốn |
| Task 2 opener quoted + hint VI | strip quote, dấu còn → PASS | contract |
| Task 2 `paraphrasing.chains` EN | skip | contract |
| VN không dấu `Viet mot cau duy nhat...` | FAIL (không dấu, wordlist yêu cầu dấu) | FN chấp nhận; repair đòi dấu |
| Field chỉ quoted map, 0 khung VI (`'pie charts' -> 'circular graphs'`) | remainder ~0 chữ → SKIP | FN nhẹ; c2 không vậy (còn EN instruction) |
| Field ngắn `Tóm lại.` | có dấu → PASS | OK |
| Fixture test `'p'`/`'ok'` | skip | không cháy test nếu lỡ gọi |

---

## 2. Issue code + repair

**Code:** `not_vietnamese`  
Cùng họ `non_vi_script`. Không dùng `structure` (mơ hồ). Không nhét raw text.

`guideRepairFor` (`writing-guide-prompt-builder.ts:114`):

```
The previous output wrote teacher-hint fields in English. Rewrite EVERY teacher-hint field in Vietnamese with diacritics (dấu). Quoted English paraphrases of the prompt are allowed (e.g. đổi 'sales of new cars' thành 'market share'). Keep IELTS terms in English (overview, paraphrase, whereas, pie charts). Keep titles exactly "Body 1" and "Body 2". Keep paraphrasing.chains in English. Do not write a fully-English teaching sentence.
```

**Cấm** tái sử dụng text `non_vi_script` (`:118-119`): “only Latin” **không** bắt VI — repair đó để English sống.

Default `Fix structural issue: ${code}` (`:129`) yếu. Phải có `case 'not_vietnamese'`.

---

## 3. Gắn parser hay tách path?

### Call sites hiện tại của `parseGeneratedWritingGuide`

| Site | Nếu thêm language vào parser |
|---|---|
| Generate `validate` | Good — chặn persist EN |
| `isCachedWritingGuideCurrent` / 4 cửa `isFreshGuide` | c2 + mọi cache EN → miss → lazy regen mỗi GET |
| Admin GET | c2 **404**, admin không mở sửa |
| Admin PATCH | 400 — chấp nhận nếu muốn chặn save EN |

### Ranking

| Option | Perf/cost | Complexity | Maintenance | Adoption risk | Fit |
|---|---|---|---|---|---|
| **A. Tách generate-path** | 0 regen storm; c2 vẫn serve EN đến khi force | +1 module + 1 call generate + 1 call PATCH | thấp | thấp | khớp fail-fast unsupported-task `:287-290` |
| B. Parser + serve-stale | lazy-fix c2; 1–2 call/câu EN | freshness + serve-stale mới + admin GET special-case | trung | trung | copy collocation, nhưng guide 503 hôm nay |
| C. Parser only | **mỗi GET c2 = 2 AI call** đến khi repair ra VI | thấp code, cao ops | — | **cao: loop + 503** | trái invariant “fail không persist / GET retry” |

**Chọn A.** Wrapper:

```
validateGeneratedWritingGuide(task, text):
  parsed = parseGeneratedWritingGuide(task, text)
  if !parsed.ok return parsed
  if !checkGuideTeacherLanguage(parsed.sections).ok
    return { ok:false, issues:['not_vietnamese'] }
  return parsed
```

Generate + admin PATCH dùng wrapper.  
`isCachedWritingGuideCurrent` + admin GET giữ parser cũ (structure + script).

**Fix c2 (ops, không qua freshness):** admin force-regen, hoặc CLI one-shot scan heuristic rồi force các id FAIL. Không bump `GUIDE_SCHEMA_VERSION` — bump = regen ~762 câu.

**Phase 2 (không làm v1):** sau khi dry-run 0 FP trên corpus cache VN, mới cân nhắc B. Điều kiện: serve-stale guide + admin GET không 404.

---

## 4. Test tối thiểu

File mới `writing-guide-language-check.test.ts` (không nhét language vào `writing-guide-model-output.test.ts` nếu chọn A).

1. **c2 fixture** (5 field EN) → `{ ok:false }`
2. **c0 fixture** (quoted EN + khung VI) → `{ ok:true }`
3. c1-style unquoted EN island + dấu → pass
4. Task 2 full: hint VI + `chains` EN + title `Body 1`/`Body 2` → pass
5. Task 2 hint = academic opener **không** quote, dài, 0 dấu → fail
6. Skip `title` / `visualType` / `connector` / `chains` — EN ở đó không fail
7. Field `<8` chữ, 0 dấu (`ok`, `p`) → skip, không fail cả guide nếu field khác PASS
8. `non_vi_script` vẫn riêng — Hebrew không thành `not_vietnamese`
9. Prompt: `buildWritingGuideMessages(..., ['not_vietnamese'])` chứa “Vietnamese with diacritics” + “quoted” + “chains”
10. Generate-path: stub model trả c2 shape → 1 repair; repair vẫn EN → `ValidatedWritingGenerationError` issues `['not_vietnamese']`, **không** `updateOne`
11. Read-path: cache c2 + version current → `isCachedWritingGuideCurrent` **vẫn true** (A). Regression: không 503.
12. Admin PATCH EN → 400 `{ issues:['not_vietnamese'] }`; admin GET EN cache vẫn 200.

Không cần e2e / không đụng rewrite tests.

---

## 5. Rủi ro infinite regen

Chuỗi hiện tại nếu language nằm trong parser:

```
GET c2 → isFreshGuide false → generate (2 AI) → vẫn EN
  → throw → 503, không persist
GET lại → lặp
```

Verified: `getOrGenerateGuide` không serve stale (`:108-125`); controller 503 (`:66`); in-flight dedupe **không** chặn request sau khi promise reject (`finally` xóa key `:273-276`).

Thêm rủi ro:

- Detector chặt (cấm mọi token EN, không strip quote) → c0/c1/c5/c7 FAIL → **hàng loạt** published GET trả tiền. Sample 9 Task 1 lân cận c2: **1 EN / 8 VN mixed**. 762 câu = blast radius nếu FP.
- Repair 1 lần. Model hay viết EN khi user message là “Write the full Task 1 teacher scaffold as JSON only.” (`prompt-builder.ts:40`) — system VI, user EN. Repair có thể fail lần 2.
- `non_vi_script` repair “Latin only” nếu chạy cùng lúc **không** kéo về VI.

**Mitigation (A):** language không vào freshness → 0 loop trên GET. Generate fail = 503 **chỉ** cache-miss/force (hành vi cũ). Ops force c2 có kiểm soát.

Nếu owner chọn B: bắt buộc (1) serve-stale khi gen fail, (2) cooldown/`lastLanguageFailAt` hoặc cấm public lazy-regen language (chỉ prewarm/admin), (3) dry-run heuristic trên dump trước ship.

---

## Trade-off matrix (detector)

| Approach | Bắt c2 | Giữ c0 | Complexity | FP mixed | Cost |
|---|---|---|---|---|---|
| **Dấu + quote-strip + VN wordlist (chọn)** | có | có | ~40 LOC | thấp trên sample | 0 lib |
| Chỉ dấu, không strip quote | có | có (dấu ngoài quote) | thấp hơn | OK sample; yếu hơn nếu 100% quote | 0 |
| EN stopword ratio | có | rủi ro c1 | cao hơn | FP mixed | 0 |
| franc / cld3 | không chắc trên 20–30 từ | không chắc | dep + native | cao short text | lib + abandon (cld3) |

---

## Architectural fit

- KISS/DRY: 1 walker field-allowlist, song song script-check, không đụng contracts/zod.
- Không bump `GUIDE_SCHEMA_VERSION`.
- Không grading rewrite.
- Team: regex + wordlist, không ML.
- Sửa c2 = admin/CLI, không phụ thuộc user GET.

---

## Limitations

- Không scan 762 cache prod — chỉ c2 + 8 Task 1 lân cận + 2 Task 2. Tỉ lệ EN thật unknown. Dry-run heuristic trên dump trước force hàng loạt.
- Không đo repair success rate model hiện tại (DeepSeek/gpt-5.6-luna) trên c2.
- Không cover VN telex không dấu (FN có chủ đích).
- Quote-strip không bắt `«»` / backtick — chưa thấy trên fixture.
- Không audit prompt user-EN (`Write the full Task 1...`) — có thể là root cause c2; ngoài scope detector.

---

## Unresolved

1. Owner có bắt buộc lazy-regen c2 trên public GET (option B) hay chấp nhận serve EN đến khi admin force (A)?
2. Ai chạy dry-run + force c2 — admin UI hay CLI local (prewarm cấm `NODE_ENV=production`)?
3. Có siết prompt user message Task 1 sang tiếng Việt cùng PR detector không (giảm nhu cầu repair)?

---

Status: DONE  
Summary: Chọn heuristic dấu+quote-strip+VN wordlist trên teacher fields; issue `not_vietnamese`; gắn generate/PATCH, không gắn parser/freshness — tránh 503 loop. c2 FAIL, c0 PASS.  
Concerns/Blockers: Tỉ lệ EN trên 762 cache chưa đo. Nếu owner đòi auto-regen c2 phải có serve-stale trước.
