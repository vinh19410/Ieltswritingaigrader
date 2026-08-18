# Redteam — Assumption Destroyer

Plan: `plans/260818-1204-fix-writing-guide-english-leak/`
Roles: Fact Checker + Contract Verifier
Date: 2026-08-18
Stance: skeptic. Load-bearing + breakable assumptions only.

Caller inventory (grep `*.{ts,tsx}`):

| Symbol | Production sites | Plan closed list |
|---|---|---|
| `parseGeneratedWritingGuide` | def `:23`; `isCached` `:83`; generate validate `writing-guide.service.ts:333`; admin GET `:82`; PATCH incoming `:143`; PATCH stored `:154` | generate + PATCH incoming only (wrapper). GET/stored/freshness giữ parse — khớp. Tests extra, OK. |
| `isCachedWritingGuideCurrent` | `writing-guide.service.ts:250`; prewarm apply `:162`; **prewarm inventory `:209`**; admin badge `:602` | Table ghi `:161-162` + `:601-602`. **Thiếu `:209`.** |
| Generate trigger `getOrGenerateGuide` | public GET `:57`; admin POST `:322`; prewarm apply `:166`; **essay dep `:198`** | Table không liệt kê essay. Cùng `validate` `:333` — không phải parser mới, nhưng là generate-path thứ 4. |
| Admin PATCH | `:143` incoming, `:154` stored | Khớp nếu wrapper chỉ `:143`. |

Không có caller trong `scripts/`.

---

## Finding 1: Force `$unset` rồi language-fail = lỗ cache + 503/token storm trên đúng URL prod

- **Severity:** Critical
- **Location:** Phase 3 force c2; persist invariant phase 1
- **Flaw:** Plan lock fail-closed + cấm serve-stale. Force **luôn** `$unset` trước AI. Gen EN 2 lần → throw **trước** `$set`. Cache trống. Public GET = `getOrGenerateGuide` → miss → trả 2 completion + 503. Không negative-cache. `retry: false` chỉ chặn React Query retry, không chặn visitor mới / remount / invalidate. Assumption "retry force 1 lần rồi xong" gãy khi Flash vẫn EN (đúng tình trạng c2 hôm nay).
- **Failure scenario:** Deploy phase 1. Force c2. Model copy HARD LIMITS EN (Finding 3). Repair cũng EN. `$unset` đã commit. `writeFilter` không chạy. Submit `.../submit/6a156b2648e1713b2ca370c2` mỗi page-load = 2 Flash calls + 503 + static fallback. Success "GET c2 teacher-hint VI" fail; Goal 2 "không 503 loop" chỉ cover cache EN còn stamp — không cover cache đã bị mình xóa.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:108-118` (miss → gen), `:294-297` (`$unset` trước AI), `:366-378` (`$set` chỉ sau validate OK), `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58-99` (initial+1 repair rồi throw), `apps/api/src/writing-questions/writing-questions.controller.ts:54-66` (mọi throw → 503), `apps/web/src/app/server-state-query-options.ts:43-44`, `apps/web/src/app/api-client.ts:81-86`, `plans/reports/researcher-01-vietnamese-guide-language-detector.md:29` (đã ghi "GET sau trả tiền lại")
- **Suggested fix:** Force **không** `$unset` đến khi wrapper OK (hoặc CAS swap). Hoặc serve-stale EN khi gen fail. Probe 1 dry generate (không `$unset`) trước force. Circuit-breaker: 1 fail/id → ngừng public retry AI trong N phút. Phase 3 abort nếu force #1 503 — không "để lazy-gen".

---

## Finding 2: Heuristic + repair **dạy** model lách — Goal 1 "không persist EN" không đứng

- **Severity:** High
- **Location:** Phase 1 heuristic bước 2+4; repair `not_vietnamese`; test list
- **Flaw:** Strip quoted 1–240 char rồi remainder `<8` chữ không dấu → SKIP. Field bọc ngoặc kép toàn bộ (hoặc chỉ quoted map) = PASS. Researcher-01 đã gọi đây là FN. Repair text **khuyến khích** quoted EN. Test phase 1 lock "quoted opener + hint VI = pass" / "c1 unquoted EN + dấu = pass" — **không** có case "cả field quoted EN → fail". Thêm: mọi field `<8` Latin (`p`/`ts`/`rise`/`overall`=7) SKIP. `VALID_SECTIONS` toàn stub ngắn sẽ **pass** checker nếu ai dùng làm output gen.
- **Failure scenario:** Repair: "Quoted English paraphrases … are allowed". Model sửa c2 thành `"Paraphrase the chart…"` trong quotes, remainder rỗng → persist EN stamp current. Goal 1 fail. Phase 3 "có dấu Việt" bắt được **nếu** operator đọc field; unit test không chặn merge.
- **Evidence:** `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:69-74` (strip + `<8` SKIP), `:108` (repair quoted allowed), `:179-185` (test matrix thiếu whole-quote fail), `plans/reports/researcher-01-vietnamese-guide-language-detector.md:119-120` (FN quoted-only → SKIP), `apps/api/src/writing-questions/writing-guide.service.test.ts:7-25` (`'p'`/`'ts'`/`'i'` — lý do skip tồn tại)
- **Suggested fix:** After strip: nếu remainder `<8` **và** original (unquoted) ≥8 chữ Latin không dấu → FAIL, không SKIP. Test bắt buộc: field nguyên quoted EN dài → `{ok:false}`. `<8` SKIP chỉ khi original cũng ngắn.

---

## Finding 3: Chẩn đoán "majority EN tokens thắng" — mitigation **giữ** majority EN

- **Severity:** High
- **Location:** Prompt harden phase 1; root cause plan.md
- **Flaw:** Researcher-02: leak vì majority tokens + user line + few-shot + repair = EN; 1 dòng OUTPUT LANGUAGE thua. Task 1 **đã** có OUTPUT LANGUAGE VI (`:16`) và **vẫn** bake c2 100% EN. Plan đổi user line + few-shot values, **cấm** dịch HARD LIMITS/PER-TYPE, repair mới vẫn English. Assumption "harden rồi force sẽ ra VI" không có bằng chứng mới — cùng class prompt đã fail trên đúng id.
- **Failure scenario:** Force sau deploy (Finding 1). Flash copy HARD LIMITS/PER-TYPE (vẫn EN, dài hơn few-shot VI). Initial+repair EN. Phase 3 success #1 fail; cache trống.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:16` (OUTPUT LANGUAGE VI sẵn), `:30-45` (HARD LIMITS + PER-TYPE EN), `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:36-41` (user EN), `:114-129` (repair EN), `plans/reports/researcher-02-guide-english-fix-options.md:20-21,34` (majority EN = cơ chế leak), `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:117-118` ("Không dịch hết HARD LIMITS/PER-TYPE"), `plans/260818-1204-fix-writing-guide-english-leak/plan.md:37`
- **Suggested fix:** Làm đúng Approach A của researcher-02: HARD LIMITS/PER-TYPE/repair VI (giữ keys/enum/JSON). Hoặc dry-run 1 generate trên staging **trước** `$unset` prod. Đừng claim force "sẽ" ra dấu Việt.

---

## Finding 4: Closed list generate/validate **thiếu** caller — essay dep + prewarm inventory

- **Severity:** High
- **Location:** Phase 1 "Call sites (đủ, không update all)"; Contract Verifier
- **Flaw:** Wrapper chỉ wire `:333` + PATCH `:143`. Đúng cho symbol `parseGeneratedWritingGuide`. Sai cho claim "đủ generate-path". `SampleEssayFrameworkService` **bắt** `getOrGenerateGuide` trước essay; reject → throw, không nuốt. Cache trống (Finding 1) → mở sample / lazy essay = thêm 2 guide calls rồi 503 essay. Prewarm inventory `:209` dùng `isCachedWritingGuideCurrent` — plan table chỉ `:161-162`. Admin "regenerate all" force G→C→E không có trong plan; operator bấm nhầm = `$unset` c2 + force essay.
- **Failure scenario:** Force c2 fail. Học viên bấm bài mẫu. Essay `:198` gọi guide gen lần nữa, fail, essay không gen. Phase 3 "essay để lazy" giả định guide cache còn.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:184-201` (guide fail **throws**), `apps/api/src/writing-questions/learning-content-prewarm.service.ts:160-168` + `:207-214` (`isCached` lần 2), `apps/api/src/admin/admin-writing-questions.service.ts:599-603`, `apps/web/src/app/hooks/run-admin-question-regenerate-all-learning-content.ts:49-71` (`force: true` G→C→E), `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:93-102`
- **Suggested fix:** Bảng caller đủ: public GET, admin POST, prewarm apply+inventory, essay dep, regenerate-all. Phase 3 cấm regenerate-all trên c2. Essay dep: nếu guide 503, đừng trả 503 essay như "lazy".

---

## Finding 5: Phase 3 "GET public c0/c1/c3/c6" **là** generate-path — `generatedAt` không phải tín hiệu bất biến

- **Severity:** High
- **Location:** Phase 3 steps 4–5; architecture diagram
- **Flaw:** Public `GET /writing-questions/:id/writing-guide` = `getOrGenerateGuide`. Cache miss/stale (version lệch, framework parse fail) → **gen + `$set` + `generatedAt` mới**. Plan dùng "generatedAt không đổi" làm proof force không đụng neighbor. Admin GET mới là parse-only (EN = 200, miss = 404, 0 AI). Assumption "c0/c1/c3/c6 chắc current" chỉ từ spot-check ~10 câu, fleet ~762.
- **Failure scenario:** Spot-check public GET c3 lúc stamp/framework lệch. Harden live → gen VI, `generatedAt` đổi. Success "c0/c1/c3/c6 không đổi" đỏ dù force đúng 1 id. Hoặc: GET "ghi generatedAt trước force" vô tình regen neighbor.
- **Evidence:** `apps/api/src/writing-questions/writing-questions.controller.ts:54-57`, `apps/api/src/writing-questions/writing-guide.service.ts:108-118`, `apps/api/src/admin/admin-question-learning-content.service.ts:77-83` (GET parse-only, không gen), `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:53-57,73-76`, `plans/reports/researcher-01-vietnamese-guide-language-detector.md:35` (~762 published)
- **Suggested fix:** Snapshot `generatedAt` bằng admin GET hoặc `mongo` read. Cấm public GET để verify neighbor. Public GET chỉ c2 sau force thành công.

---

## Finding 6: Spec few-shot Task 2 không cover field CHECK — miss Task 2 → 503 sau deploy

- **Severity:** High
- **Location:** Phase 1 prompt step; field matrix
- **Flaw:** Checker **bắt** `ideas[].idea/explain/example/effect`. Few-shot hiện `"<=20 words"` / `"<=25 words"` **không** có chữ Vietnamese. Step 5 chỉ nói thay `"<=25 words Vietnamese"` — regex đó **không** match idea chain. Implementer làm đúng chữ plan → body ideas vẫn placeholder EN. Cùng language gate: 1 field EN dài không dấu → `not_vietnamese` → 1 repair → 503, không persist. Goal 1 giữ sạch; mọi Task 2 cache-miss sau deploy thành outage (Finding 1, không chỉ c2).
- **Failure scenario:** Question Task 2 stamp lệch / chưa có guide. Student GET. Model điền idea bằng EN theo few-shot. Wrapper fail. 503. Trước plan: persist EN, student vẫn thấy guide.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:72-78` (`idea`/`explain`/`example`/`effect` không ghi Vietnamese), `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:54-65` (những field đó CHECK), `:117` + `:154` (chỉ replace `"<=25 words Vietnamese"`), `apps/api/src/writing-questions/writing-guide.service.ts:332-343` (validate duy nhất trên mọi miss)
- **Suggested fix:** Mọi checked-field few-shot = hint VI thật, kể cả idea chain. Test assert không còn `"<=20 words"` trần trên `idea`/`explain`/`example`/`effect`.

---

## Finding 7: Citation fail→503 `writing-guide.service.ts:108-125` sai sự thật

- **Severity:** Medium
- **Location:** `plan.md` Root cause
- **Flaw:** `:108-125` là **cache-hit serve** + return generated. Không catch, không 503, không "không persist". 503 ở controller `:62-66`. Persist fail = throw từ `runValidatedWritingGeneration` **trước** `:366`. Implementer "sửa 503 tại 108-125" dễ nhét language vào freshness — đúng load-bearing risk plan tự cấm.
- **Failure scenario:** Dev đọc plan, gắn `checkGuideTeacherLanguage` cạnh `:108` "để khỏi 503". `isFreshGuide` false trên c2 EN → GET regen → 503 loop. Regress bắt buộc `isCachedWritingGuideCurrent === true` gãy.
- **Evidence:** `plans/260818-1204-fix-writing-guide-english-leak/plan.md:36`, `apps/api/src/writing-questions/writing-guide.service.ts:108-125` (success path), `:246-251` (freshness), `apps/api/src/writing-questions/writing-questions.controller.ts:62-66` (503 thật)
- **Suggested fix:** Sửa citation: fail = `validated-writing-generation.ts:95-99` + controller `:66`. `:108-116` = hit, cấm đụng.

---

## Finding 8: Phase 2 success "hết Introduction" không khớp UI còn lại; test w-16 không chứng minh

- **Severity:** Medium
- **Location:** Phase 2 success + labeled-hint-wrap
- **Flaw:** Đổi title Introduction/Overview/… nhưng giữ `Câu 1 — Paraphrase đề`, `Thesis`, fallback `thiếu Overview`, optional `(Introduction)`. Success "AI panel không hiện Introduction/…" fail nếu đọc cả subtree. IdeaChain `w-16` lock cho "Idea"/"Explain". Label mới `Giải thích`/`Hiệu quả` + `uppercase` tràn 4rem. Test chỉ `assert.match` class — xanh dù layout vỡ. `label === "Ý"` đúng 1 chỗ; CSS `uppercase` không đổi so sánh.
- **Failure scenario:** Merge phase 2, test wrap xanh. Student/iPad 3-col: "GIẢI THÍCH" đè hint. Owner thấy "Paraphrase"/"Thesis"/"Overview" — success criteria tranh cãi.
- **Evidence:** `apps/web/src/app/components/essay-submission/writing-guide-section-views.tsx:65-67` (`Paraphrase đề`/`Thesis`), `:99-115` (`w-16` + `label === "Idea"`), `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:142-149` (`(Introduction)`/`thiếu Overview`), `:234-246`, `apps/web/test/writing-guide-labeled-hint-wrap.test.ts:48-51` (chỉ lock class), `apps/web/src/app/components/essay-submission/writing-guide-section-primitives.tsx:37` (`w-32` + uppercase)
- **Suggested fix:** Success list đủ string còn EN, hoặc chấp nhận Paraphrase/Thesis là chrome. Nới `w-16` → `w-24`/`w-auto`. Test source-lock `Giới thiệu` + `label === "Ý"` nếu đó là contract.

---

## Finding 9: "Leak không systemic" + force đúng 1 id — title plan không đạt nếu fleet còn EN

- **Severity:** Medium
- **Location:** plan.md overview/goals; phase 3 optional dump
- **Flaw:** Mẫu verified: c2 EN; c0 mixed; c1/c3/c6 VI; researcher thêm c4–c8 + 2 Task 2. Fleet ~762. Open Q1 ("% fleet EN") **không block merge**. Lock A: EN + stamp current **cố ý serve**. Goal 1 chỉ chặn gen mới. Product title "Fix writing-guide English leak" = 1 ObjectId + chrome. Prewarm dry-run đếm EN là `cached` — plan biết, rồi vẫn để dump optional.
- **Failure scenario:** 2% fleet EN (~15 câu) stamp current. Phase 3 xanh trên c2. Student câu khác vẫn 100% EN. Không signal nào trong CI.
- **Evidence:** `plans/260818-1204-fix-writing-guide-english-leak/plan.md:19,21-26,50-51,120-123`, `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:14,39,61`, `plans/reports/researcher-01-vietnamese-guide-language-detector.md:22-24,35`, `apps/api/src/writing-questions/learning-content-prewarm.service.ts:207-214` (inventory = parse, không language)
- **Suggested fix:** Dump dry-run 0 AI **trước** merge (local mongorestore). Gate: count FAIL > 1 → liệt kê id, quyết định force thêm — đừng optional. Sửa title/success: "chặn persist EN mới + sửa 1 cache" nếu owner chấp nhận serve EN còn lại.

---

## Extra fact-check (không đủ thành finding riêng)

| Claim | Verdict |
|---|---|
| `GUIDE_SCHEMA_VERSION` `:62` = `2026-08-16-v1` | Đúng. `packages/contracts/src/writing-question-contracts.ts:62` |
| Parser 23-68; `isCached` 80-86; script Latin allow 15-16 | Đúng |
| Repair 1 lần `:58` | Đúng |
| Admin PATCH `:143-146`; GET `:82-83` 404 nếu parse fail | Đúng. EN Latin parse OK → GET 200 |
| DeepSeek lock #5 không bump version | Đúng `plans/260817-2058-learning-content-deepseek-v4-flash/plan.md:46` |
| Colloc VI-first `:298` | Gần đúng — `buildPrompt` `:291-317`; Task 1 block `:293` |
| Essay digest `:39` | Đúng `sample-source-identity.ts:39` (`writingGuideDigest`) |
| Admin force route `:312-326` | Đúng. Throttle `limit: 2 / 60s` `:61` — force + retry 1 = trần |
| `VALID_TASK2` "đã VI" | Đúng có dấu (`writing-guide-model-output.test.ts:7-24`) |
| Task 1 checked fields = 5 | Sai. 6: `paraphraseHint` + `overviewHint` + 2×`dataGrouping` + 2×`comparisonFocus` |
| Docs impact none | Sai theo rule repo: chrome user-visible; admin PATCH thêm issue code |
| Single-replica VPS | `docs/system-architecture.md:224` — inFlight Map OK hôm nay; không nâng replica thành finding |

---

## Unresolved questions

1. Prod còn bao nhiêu guide EN stamp current ngoài c2? Dump chưa chạy trong review này.
2. Repair Flash success rate trên c2 — plan open Q2; Finding 1+3 phụ thuộc số này.
3. Owner có chấp nhận title = "chặn persist mới + sửa 1 id" không, hay yêu cầu 0 EN trên student GET?

Status: DONE
Summary: 9 findings. Load-bearing gãy: `$unset`+fail-closed tạo 503 storm; heuristic/repair cho persist EN quoted; harden không đụng majority EN tokens đã gây leak; closed list thiếu essay generate dep.
Concerns/Blockers: Phase 3 force c2 không an toàn đến khi có dry-gen không `$unset` + heuristic chặn whole-quote EN + few-shot idea VI.
