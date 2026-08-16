# Research: Task 2 Academic — conclusion bắt buộc? Repo đã khóa chưa?

**Date:** 2026-08-16  
**Role:** Technical Analyst / researcher  
**Scope:** owner — Task 2 = Introduction + Body 1 + Body 2 + Conclusion; screenshot live thiếu conclusion  
**Method:** repo scout (framework / validator / guide / sample / rewrite / FE) + IELTS.org Writing format + May 2023 TR descriptors (quoted in-repo) + teaching Simon/Liz. IDP article URL 404; BC article fetch fail.  
**Not covered:** live Mongo dump của `writingGuide.sections`; screenshot file (không đính kèm); examiner interview

Owner lock (requested, không optional):

- Task 2 generated/teaching: **đúng 4 đoạn** Intro + Body1 + Body2 + Conclusion
- Conclusion **không** thêm luận điểm mới
- Task 1 **không** có conclusion (overview thay thế) — không trộn

---

## Summary

- Official TR **không** luật “đúng 4 đoạn / phải có heading Conclusion”. Band 7 = position rõ + ý phát triển. Band 6 = “**the conclusions drawn** may be unclear, unjustified or repetitive”. Band 5 = position có nhưng development yếu / format lệch. “Conclusions” = lập trường kết lại, **không** = inventory paragraph. Source: [IELTS.org Academic Writing format](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing); May 2023 PDF `ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf`; quoted `grading-prompt-builder.ts:11-17`.
- Official format page: Task 2 = thảo luận POV / argument / problem; ≥250 từ; “well-organised argument”; skills = present/justify opinion, compare, evaluate. **Không** nêu số đoạn.
- Teaching (IDP/BC classroom + Simon + Liz) **cứng hơn official:** Intro + 2 body + Conclusion. Conclusion = tóm tắt + restated position. **Cấm ý mới.** 5 đoạn (3 body) vẫn hợp lệ official; classroom VN/product chọn 4.
- Task 1 official + product: **cấm** conclusion. Overview = đoạn 2. Verified `ielts-writing-framework.ts:18-22`.
- Repo **đã khóa** 4 đoạn Task 2 trên mọi surface sinh (rubric, validator, sample ids, rewrite roles, guide `kind: conclusion` + `hasTask2Framework`, structured form, static fallback). **Không thiếu convention trong contract.**
- Screenshot thiếu conclusion **không** phải “chưa encode”. Lỗ thật: **cache serve không re-validate** + **FE không tự chèn conclusion** + rewrite **không gắn nhãn** đoạn 4. Generation path hiện tại **không** persist Task 2 thiếu conclusion (parser/validator chặn).

**Ranked product choice:** Giữ lock 4 đoạn + “conclusion restates, no new claims”. **Không** bump version riêng. Fix = read-time parity + FE fallback. Coordinate mọi bump với plan `260816-2012` (`2026-08-16-v1`).

---

## Official vs teaching

| Dimension | Official scoring (May 2023 TR/CC) | Partner/classroom teaching | WriteBuddy today |
|---|---|---|---|
| Phải có conclusion paragraph? | **Không luật.** Score “position” + “conclusions drawn”. Thiếu đoạn kết ≠ cap tự động | **Có.** Simon 4 đoạn; Liz: must conclude, no new ideas | **Có** trên generation. Grading **không** trừ band vì layout (`framework.ts:53-54`) |
| Đúng 4 đoạn? | Không. 5 đoạn (3 body) OK nếu CC/TR ổn | 4 đoạn = default VN | Hard lock 4 roles |
| Conclusion chứa gì? | Không được unjustified / repetitive (Band 6 wording) | Restate + summary; **cấm ý mới / số liệu bịa** | Rubric: “restate the position without adding new claims” `:10`. Schema: `summary` + `restate` |
| Task 1 conclusion? | Không. Overview mới là TA lever | Không conclusion | “Do not write a conclusion paragraph” `:22` |
| Sentence count conclusion | Không | Thường 1–2 câu | Sample hard limit 1–2 (`sample-essay-prompt-builder.ts:32`). **Validator không đếm** conclusion |

**Credibility:** IELTS.org format + May 2023 PDF > IDP/BC teaching pages (IDP slug 404 lúc fetch) > Simon/Liz. Tutorial “Band 9 = đúng 4 đoạn không thì 5” overclaim.

---

## Convention → contract map

| Convention | Surface | Encoded? | Path |
|---|---|---|---|
| 4 đoạn I/B1/B2/C | Rubric | Có | `TASK_2_GENERATION_RULES` `ielts-writing-framework.ts:5-11` |
| Cùng 4 roles | Validator | Có | `EXPECTED_ROLES.task2` `:34`; `role_mismatch` nếu thiếu/sai thứ tự |
| Cùng 4 roles | Sample | Có | `SAMPLE_SECTION_IDS.task2` `sample-essay-model-output.ts:11`; normalize **throw** nếu thiếu `conclusion` |
| Cùng 4 roles | Rewrite gen | Có | `grading-generated-rewrite-response.ts:64-66`; prompt `:289-293` |
| Cùng 4 ô | Structured form | Có | `getDefaultSections('task2')` `:36-41`; i18n “Kết bài” `vi/submission.json:80-82` |
| Guide scaffold | Contract | Có | `conclusionSectionSchema` `writing-question-contracts.ts:116-120`; `GUIDE_SCHEMA_VERSION = 2026-08-15-v2` |
| Guide gen | Prompt + parse | Có | 5 section: intro, body×2, **conclusion**, paraphrasing (`writing-guide-prompt-builder.ts:81-93`). `hasTask2Framework` bắt `conclusion === 1` (`writing-guide-model-output.ts:88-101`) |
| Guide FE AI | Render | Có **nếu** `kind === "conclusion"` | `ConclusionSectionView` `writing-guide-panel.tsx:171-172,258-269` |
| Guide FE static | Fallback | Có | `Task2Guide` luôn block “4. Conclusion” `:443-445` |
| Rewrite FE | 4 `<p>` **không heading** | Có đoạn 4, **không** nhãn Conclusion | `HighlightedRewrite` + plan `260713` |
| Grading student essay | Coaching ≠ band | Đúng official | Không trừ vì thiếu heading; `POSITION_UNCLEAR` = Band 6 “conclusions drawn…” |
| Task 1 no conclusion | Rubric + form + guide T1 | Có | Roles intro/overview/body1/body2 |

Guide **thêm** block 5 `paraphrasing` — đây là scaffold dạy, không phải đoạn essay thứ 5. Essay surfaces vẫn 4.

---

## Trade-off (nếu đụng convention)

| Option | Fit official TR | Fit owner 4-đoạn | Leak “thiếu C” | Grading fairness | Complexity |
|---|---|---|---|---|---|
| **A. Giữ lock 4 đoạn; fix cache-read + FE fallback; không bump version riêng** | Cao — layout ≠ band | Cao | Thấp | Cao | Thấp |
| **B. Nới 5 đoạn (3 body) cho generation** | Cũng hợp official | **Phá owner** | — | Neutral | Cao (4 lớp lock) |
| **C. Trừ TR nếu học viên thiếu đoạn kết** | **Over-strict** vs descriptor | Teaching-only | Thấp | **Rủi ro** Band 7 official bị 6 | Trung |
| **D. Chỉ sửa copy FE / nhãn rewrite** | Irrelevant | Che triệu chứng nếu payload thiếu C | Cache vẫn sống | Neutral | Rất thấp |

**Ranked: A.** B đảo owner. C phá decision “framework ≠ band” (verified `framework.ts:53-54`, plan `260723` #7). D không đủ nếu cache thiếu `kind: conclusion`.

---

## Gap vs owner

| Owner muốn | Repo | Gap |
|---|---|---|
| I + B1 + B2 + C | Đã khóa generation | **Không** thiếu luật |
| Conclusion không ý mới | Rubric 1 dòng; schema summary/restate | **Không** lint “ý mới”; `z.string()` **không** `min(1)` — summary/restate rỗng vẫn pass parse |
| Thấy conclusion trên live | Static fallback luôn có. AI guide chỉ render khi kind đúng | Cache hit **không** gọi lại `hasTask2Framework` (`writing-guide.service.ts:102-108`) |
| Sample/rewrite có C | Persist mới bắt buộc C | Rewrite cache chỉ check 4 đoạn + 10 collocation — **không** check role (`grading-rewrite-cache.ts:23-81`). Rewrite UI **giấu** role |
| Đừng trộn Task 1 | T1 không có C | OK |

`hasTask2Framework` chỉ chạy lúc **ghi**. GET version-match tin sections. FE `res.json()` không zod. Payload thiếu `kind: "conclusion"` → không có `ConclusionSectionView`; 4 block còn lại (intro + 2 body + paraphrasing) nhìn như “đủ 4 phần” nhưng **không phải** 4 đoạn essay.

Write path hiện tại: parse fail nếu thiếu conclusion → không `$set` cache. Changelog v0.0.43: prewarm abort, lazy GET. Fail gen → 503 → static `Task2Guide` **có** Conclusion. Vậy “Theo đề bài” mà không có heading Conclusion = cache hiện `2026-08-15-v2` lệch parity (hiếm nếu parser đã chạy) **hoặc** screenshot cắt dưới fold / nhầm Task 1 / nhầm rewrite không nhãn.

---

## Bug class: generation / cache / UI?

| Layer | Có thể thiếu C trên live? | Vì sao |
|---|---|---|
| Generation **mới** | **Không** (sample/guide/rewrite) | 4 lớp: rubric + validator roles + sample ids + `hasTask2Framework` / rewrite `role_mismatch` |
| Cache guide | **Có** | Serve nếu `version === GUIDE_SCHEMA_VERSION`, không re-parity |
| Cache sample | Khó silent | `toResponse` → `normalizeSampleEssaySections` **throw** nếu thiếu id `conclusion` → 503, không trả 3 đoạn |
| Cache rewrite | Semantic, không structural | 4 đoạn unlabeled; đoạn 4 có thể không “kết” |
| UI guide | **Có** | Không inject conclusion; skeleton 4 khối; paraphrasing chiếm slot “thứ 4” nếu C vắng |
| UI form | Không giấu ô | `getDefaultSections` luôn 4 ô; thiếu content thì ô Kết bài **rỗng** (vẫn có label) |
| UI rewrite | Perception | 4 `<p>` không heading — owner có thể bảo “không thấy conclusion” |

**Verdict: cache leak + UI-only (cả hai). Không phải generation leak trên code path hiện tại.**  
Không “all three” trừ khi chứng minh persist bỏ qua parse (không thấy trong `generateAndPersistGuideUncached`).

Screenshot **không** đính kèm. Prior surface (giảm dần):

1. Guide AI (`Theo đề bài`) — 4 block Intro/Body/Body/Paraphrasing, không heading Conclusion  
2. Rewrite / sample prose — đoạn 4 không nhãn  
3. Nhầm Task 1 (đúng là không có C)

---

## Version-bump collision với `260816-2012`

Live (verified):

| Const | Value | File |
|---|---|---|
| `IELTS_WRITING_FRAMEWORK_VERSION` | `2026-08-15-v1` | `ielts-writing-framework.ts:3` |
| `GUIDE_SCHEMA_VERSION` | `2026-08-15-v2` | `writing-question-contracts.ts:59` |
| `COLLOCATION_PROMPT_VERSION` | `2026-08-15-v1` | `collocation.service.ts:20` — **không** đụng |

Plan `260816-2012-task-1-overview-qualitative-no-figures` (pending):

- Phase 1: framework → **`2026-08-16-v1`** (sample GET regen; Task 2 rules **byte-unchanged**)
- Phase 2: GUIDE → **`2026-08-16-v1`** (regen **cả** Task 2 guides)
- Rewrite cache **không** invalidate
- Landmine: sửa HARD LIMITS shared → gãy snapshot Task 2

| Nếu Task 2 conclusion cũng bump | Rủi ro |
|---|---|
| Cùng string `2026-08-16-v1` sau khi Task 1 đã ship | **Không regen lần 2** — prompt Task 2 mới không bao giờ lazy-run |
| Cùng string song song 2 PR | Last merge wins; 1 phía tưởng đã invalidate |
| Framework bump “chỉ để chắc sample có C” | Thừa — sample **đã** bắt C; tốn regen mọi sample T1+T2, đụng phase 1 Task 1 |

**Khuyến nghị:** Task 2 conclusion **không** bump version. Làm A (revalidate + FE). Mọi bump đi qua **một** PR với `260816-2012`, hoặc sau plan đó dùng `2026-08-16-v2`. Không đụng `COLLOCATION_PROMPT_VERSION`.

---

## Adoption / architectural fit

Stack đã đúng shape: 4 roles, guide discriminated `conclusion`, sample/rewrite/form đồng bộ, grading tách layout. Fit cao — **không** thêm abstraction.

| Fix A piece | Fit | Risk |
|---|---|---|
| Cache GET: `hasTask2Framework` fail → regen như version-miss | Cùng pattern versioned cache | 1 GET đắt nếu cache bẩn; in-flight dedupe đã có |
| FE Task 2: không có `kind===conclusion` → append static conclusion hoặc `Task2Guide` | Cùng fallback error path | Rollout skew: hiện generic renderer cố ý |
| `summary`/`restate` `.min(1)` | Đồng bộ t1 fields đã `min(1)` | Cần GUIDE bump **nếu** muốn regen cache rỗng — **để sau** 260816-2012 |
| Gắn nhãn “Conclusion” trên rewrite | Phá quyết định 260713 “no headings” | Chỉ làm nếu screenshot là rewrite **và** owner muốn nhãn |

---

## Ranked recommendation

1. **Ship A, không bump.** Read-time parity + FE không render guide Task 2 thiếu conclusion như “đủ 4 phần”.  
2. Giữ generation lock 4 đoạn; giữ “no new claims”.  
3. **Không** trừ TR học viên vì thiếu heading conclusion.  
4. **Không** thêm conclusion vào Task 1.  
5. Version: nhường `2026-08-16-v1` cho plan overview Task 1.

---

## Limitations

- IDP `/prepare/article-ielts-writing-task-2` → 404. BC article fetch fail. Teaching “no new ideas” dựa Simon/Liz + product rubric, không phải PDF official.
- Không đọc prod Mongo — không đếm guide `2026-08-15-v2` thiếu `kind: conclusion`.
- Không có file screenshot — class bug suy từ code path, không từ pixel.
- Official sample scripts (Cambridge) đôi khi 5 đoạn; không recount corpus.

---

## Unresolved questions

1. Screenshot là guide / sample form / rewrite / Task 1? (đổi fix)  
2. Badge “Theo đề bài” hay “Hướng dẫn chung”? (cache vs static — static **có** C)  
3. Owner có muốn nhãn Conclusion trên improved-essay (đảo 260713) không?  
4. `summary`/`restate` min(1) — chờ bump chung với 260816-2012 hay YAGNI?  
5. Prod: bao nhiêu Task 2 guide version-match nhưng `conclusion !== 1`? (1 query Mongo)

---

Status: DONE  
Summary: Official không bắt 4 đoạn; teaching + owner + repo đã khóa Intro/B1/B2/Conclusion. Bug live = cache-serve không re-validate + UI không chèn C; không phải generation leak. Đừng bump version — đụng `260816-2012` `2026-08-16-v1`.  
Concerns/Blockers: Screenshot không đính kèm; IDP/BC page không fetch được. Confirm surface trước khi cook.
