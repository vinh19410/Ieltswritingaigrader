# Researcher: Task 2 sample templates + cohesion (không máy móc Band 6)

Date: 2026-08-18
Scope: HOW gắn template giáo viên + cohesive devices vào sample Task 2. Không implement. Không Task 1 / grading rewrite / fleet prewarm.
Sources (độc lập, ≥3 cho claim chính):

| # | Source | Credibility | Dùng cho |
|---|--------|-------------|----------|
| 1 | `raw-data/Template_WT2_.md` (parse PDF giáo viên 2026-08-18) | Cao — canonical in-repo | Role map 6 template + gap Causes/Effects |
| 2 | Live product: `sample-essay-prompt-builder.ts`, `writing-guide-prompt-builder.ts`, `ielts-writing-framework.ts`, `grading-contracts.ts` `TASK2_ESSAY_TYPES` | Cao nhất — architectural fit | Constraint 4 đoạn / 250–300 từ / Body 2 favored / 2 ideas |
| 3 | IELTS public band descriptors Task 2 CC (ielts.org; cùng text IDP + British Council) | Cao — official; **không re-fetch URL phiên này** (hết tool budget). Wording dưới = bản public ổn định nhiều năm | Band 6 mechanical vs Band 7 range |
| 4 | Cambridge examiner-comment pattern (mechanical cohesive devices) | Trung — training lore, không fetch | Confirm “Firstly/Secondly mỗi ý” = trap Band 6 |

Claim khóa (verified 1+2+3): PDF dạy **role đoạn**; copy nguyên stem `Firstly/Secondly/The first argument given…` → CC Band 6 “faulty or mechanical”. Product sample đã neo guide. Inject template vào sample mà không type-aware hóa guide → conflict ý.

---

## 0. Official CC (Band 6 vs 7) — áp vào sample

Public descriptors (IELTS / IDP / BC, cùng bảng):

- **Band 6:** sắp xếp coherent, có progression; *uses cohesive devices effectively, but cohesion within and/or between sentences may be faulty or **mechanical***; referencing không luôn rõ; paragraphing không luôn logic.
- **Band 7:** logically organises; clear progression throughout; *uses a **range** of cohesive devices appropriately although there may be some under-/over-use*; **clear central topic within each paragraph**.
- Band 8: manages all aspects of cohesion well (không phải mục tiêu prompt; đừng nhồi linker).

Hệ quả product: sample “Band-7-style” **không** đạt bằng checklist token. Band 7 = **đúng chức năng** (additive / contrast / result / concession / reference) + **1 topic/đoạn**. Under-use nhẹ OK. Over-use `Firstly… Secondly… Thirdly…` = đúng mô tả Band 6.

PDF mục 2–7 **toàn stem máy móc**. Dùng PDF như **bản đồ vai trò đoạn** (Body 1 = causes / view kia / lesser side; Body 2 = solutions / favored / heavier side). **Cấm** dùng PDF như bank câu copy.

---

## 1. Map `TASK2_ESSAY_TYPES` → 1 PDF template

`TASK2_ESSAY_TYPES` verified `packages/contracts/src/grading-contracts.ts:26-37`.
PDF 4 họ + 6 skeleton: Opinion, Discussion, Adv/Disadv, Two-part (Cause&Solution, Problem&Solution). **Không** có Causes/Effects, Positive/Negative riêng, Outweigh riêng (`Template_WT2_.md` “Ghi chú map”).

| `type` | PDF template | Body 1 role | Body 2 role (giữ invariant product: favored/heavier) | Gap? |
|--------|--------------|-------------|------------------------------------------------------|------|
| `discussion` | **§5 Discuss both + opinion** | View kia (steelman) | View ủng hộ | Không |
| `agree or disagree` | **§6 one-sided** hoặc **§7 balanced** (rule §2) | One-sided: reason 1. Balanced: concession/counter | Reason 2 / favored | Không |
| `opinion` | Giống `agree or disagree` (§6/§7) | idem | idem | Không — `opinion` ≈ AD family |
| `positive or negative development` | **§6/§7** (Opinion family). Thesis wording “positive/negative development”, không “I agree” | One-sided: 1 lý do pos **hoặc** neg. Balanced: phía kia rồi favored | Favored (pos **hoặc** neg) | **Nhẹ:** không skeleton riêng — reuse AD, đổi thesis lexicon |
| `advantages and disadvantages` | **§2 Adv & Disadv** | Không `outweigh`: Advantages. Có `outweigh`: **phía nhẹ hơn** | Không outweigh: Disadvantages (PDF order). Có outweigh: **phía nặng hơn** (lệch PDF Adv→Disadv; khớp guide Body 2 favored) | **Nhẹ:** outweigh = §2 + stance intro/conclusion, không phải §7 |
| `advantages` | **§2** (cùng họ) | như trên | như trên | Không — type hẹp, cùng skeleton |
| `problem-solution` | **§4 Problem & Solution** | Problems | Solutions | Không |
| `causes, problems and solutions` | Keyword → **§3** hoặc **§4** (hoặc Causes/Effects invented) | Causes **hoặc** Problems | Solutions (3 nhánh trong 2 body: **không** thêm đoạn 3 — framework 4 đoạn cứng) | **Có:** type gộp 3 nhánh; PDF tách §3 vs §4 |
| `two-part question` | Keyword → §3 / §4 / Causes-Effects invented / generic 2 câu | Câu 1 (thường causes/problems/Q1) | Câu 2 (solutions/effects/Q2) | **Có:** two-part ≠ 1 template |
| `report` | **Gap: không map PDF T2** | 2 nhóm thông tin / 2 sub-question nếu prompt 2-part | Phần còn lại | **Gap nặng.** `report` là T1-ish nằm list T2. Đừng gắn §5–§7. Fallback: generic 2-body trả lời đúng 2 phần prompt, + cohesion. Không bịa “opinion thesis” |

### Gap phải invent: Causes / Effects

PDF ghi chú đã chỉ hướng. Variant (cùng độ chi tiết §3, **không** copy stem):

- Intro: paraphrase + thesis “vài nguyên nhân → vài hệ quả” (2 câu).
- Body 1: **causes** (1–2 ý, explain/effect).
- Body 2: **effects** (không giải pháp). Topic = hệ quả, không “measures can be taken”.
- Conclusion: restates causes + effects, không thêm policy mới.

### Conflict ý-count (load-bearing)

| Lớp | Ý / body | Tổng ý |
|-----|----------|--------|
| Framework `TASK_2_GENERATION_RULES` | **exactly 2** / body | 4 |
| Sample user line | “two developed body ideas” | 2 |
| Guide | 1–2 / body | 2–4 |
| PDF §6 one-sided | 1 / body | 2 |
| PDF §2/§3/§4/§5/§7 | 2 / body | 4 |

Validator hiện (framework repair) check **câu** (intro 2, body 4–7, conclusion 1–2, 250–300 từ), không đếm “idea”. Nên sample **được** 1 ý/body nếu đủ 4–7 câu (explain + example + effect).

**Rule ý (prompt sample, không đụng framework/grading):**

- §6 one-sided + positive/negative one-sided → **1 reason / body**, triển khai 4–7 câu.
- Mọi template khác → **2 ý / body**, nén support (đã có “at most ONE hypothetical illustration”).

Không rewrite `ielts-writing-framework.ts` trong scope này (HOLD). Sample prompt **override wording** “exactly 2 distinct main ideas” khi chọn §6 — nếu không, 4 ý + stem + 6 collocation → >300 từ.

---

## 2. One-sided vs balanced (counter-argument)

User: “có thể dùng counter argument” = **MAY**, không MUST.
Official TR Band 7: *presents a clear position throughout*. Balanced OK **nếu** thesis + Body 2 + conclusion cùng phía. Balanced mơ hồ → TR thấp hơn CC.

Guide đã: Body 2 = “the side you favor” (`writing-guide-prompt-builder.ts:80`). Đúng §5/§7; **sai** nếu apply mù cho cause/solution (Body 2 = solutions, không phải “favored opinion”) và plain adv/disadv không hỏi stance.

### Rule deterministic (code-ready)

Normalize: `type` lower; `prompt` lower.

```
KW_EXTENT    = /\bto what extent\b/
KW_BOTH      = /\bdiscuss both\b|\bboth (views|sides)\b|\bboth these views\b/
KW_OUTWEIGH  = /\boutweigh\b/
KW_CAUSE     = /\bcause[s]?\b|\breason[s]?\b|\bto what .+ attributed\b|\bwhy (does|do|is|are)\b/
KW_EFFECT    = /\beffect[s]?\b|\bresult[s]?\b|\bconsequence[s]?\b|\bimpact[s]?\b/
KW_PROBLEM   = /\bproblem[s]?\b|\bissue[s]?\b|\bdrawback[s]?\b/
KW_SOLUTION  = /\bsolution[s]?\b|\bmeasure[s]?\b|\bhow can\b|\bwhat .+ done\b|\brecommend\b
```

**Bước 1 — chọn họ template (type + keyword thắng type nếu lệch):**

1. `KW_BOTH` **hoặc** `type === 'discussion'` → **§5** (luôn counter-view ở Body 1). Keyword thắng type mistag `opinion`.
2. `type` ∈ {`advantages and disadvantages`,`advantages`} **hoặc** `KW_OUTWEIGH` → **§2**. Không §7.
3. `type === 'problem-solution'` **hoặc** (`KW_PROBLEM` ∧ `KW_SOLUTION` ∧ ¬`KW_CAUSE`) → **§4**.
4. `type === 'causes, problems and solutions'` hoặc `two-part question`:
   - `KW_CAUSE` ∧ `KW_SOLUTION` → **§3**
   - `KW_PROBLEM` ∧ `KW_SOLUTION` → **§4**
   - `KW_CAUSE` ∧ `KW_EFFECT` ∧ ¬`KW_SOLUTION` → **Causes/Effects invented**
   - else two-part generic (2 câu theo thứ tự prompt)
5. `type === 'report'` → generic 2-body, không AD template.
6. Còn lại (`agree or disagree` | `opinion` | `positive or negative development`) → AD family §6/§7.

**Bước 2 — AD family only: one-sided vs balanced**

| Điều kiện | Template | Counter? |
|-----------|----------|----------|
| `KW_EXTENT` | **§7 balanced** | Có — Body 1 concession, Body 2 favored |
| Prompt có hedge rõ: `partly` / `to some extent` / `not entirely` (hiếm trong đề gốc) | **§7** | Có |
| Default AD / “Do you agree or disagree?” / “Is this a positive or negative development?” không `to what extent` | **§6 one-sided** | Không |

`outweigh` **không** mở §7. Stance nằm thesis + conclusion (“advantages outweigh…”); 2 body vẫn 2 phía. Body 2 = phía thắng (khớp guide favored).

**Không** random / “50% samples balanced”. Deterministic → sample ổn định theo `type`+prompt.

---

## 3. Ba option implement — worst case

Constraint sẵn (đừng phá): 4 đoạn; 250–300 từ; intro 2 câu; body 4–7 câu; ≤1 ví dụ giả định; neo guide + ≥6 collocation; guide VN, field ngắn.

### A — Prompt-only: type-template + cohesion list

Sửa `buildSampleEssayMessages` / `buildGenerationRules` (T2): chọn template ID + role 2 body + inventory chức năng + cấm stem.

| Chiều | Đánh giá |
|-------|----------|
| Perf / cost | 0 retry mới. Prompt dài hơn ít. |
| Complexity | Thấp. 1 file sample (+ optional tiny selector). |
| Maintenance | Keyword table sống trong prompt string — dễ lệch guide. |
| Worst case | Model **copy stem PDF** (“Firstly… Secondly… I completely agree for several reasons”) → CC Band 6 mechanical. Cùng opener mọi đề. **Conflict guide:** guide Body 1 = causes, sample nhét Adv/Disadv. 2 ý×2 body + stem + 6 collocation → **>300**, repair `word_over_max` cắt cohesion trước. Framework “2 ideas/body” vs §6. |

### B — A + fail-closed cohesion lint (list device, min N)

Post-gen: đếm token/category; thiếu → reject/retry.

| Chiều | Đánh giá |
|-------|----------|
| Perf / cost | +1–n lần gen (sample đã đắt). Fail-closed dễ loop. |
| Complexity | Trung–cao: inventory, counter, repair code mới (`describeWritingStructureRepairs`). |
| Maintenance | List cứng = model nhồi đúng token. False neg: reference/`this`/`such` tốt nhưng không nằm list. |
| Worst case | **Lint thưởng Band 6:** `Firstly/Secondly` đếm là additive → pass. Model thêm “However/Therefore/This” vô nghĩa. Câu linker đội 300 từ. Không chặn copy-paste stem. Trái official Band 7 (range + appropriate, under-use OK). |

### C — Sửa writing-guide scaffold trước; sample neo theo

Guide = source of truth (`sample-essay-prompt-builder.ts:72-76`). Type-aware hóa `buildTask2System`: Body 1/2 **role** (causes/solutions/view kia/favored/adv/disadv); thesis shape (§5/§6/§7/§2); **không** nhét English stem dài (field ≤20–25 từ VN).

| Chiều | Đánh giá |
|-------|----------|
| Perf / cost | 0 lint. Guide prompt dài hơn. Sample không đổi contract JSON. |
| Complexity | Trung. Selector type+keyword **một nơi** (nên share module, không copy 2 prompt). |
| Maintenance | Đúng kiến trúc hiện tại (guide → sample). Sửa 1 lần, 2 bề mặt. |
| Worst case | Guide VN không chứa inventory English → sample vẫn dump Firstly. Two-hop: guide sai role → sample neo sai. Không đủ “ALL samples must add cohesive devices” nếu **chỉ** C. Field ngắn ≠ chỗ nhồi template sentence. |

### Worst-case matrix (rút)

| Rủi ro | A | B | C |
|--------|---|---|---|
| Template-speak / copy stem | Cao | Cao (lint không bắt) | Trung (role đúng, stem vẫn do sample) |
| Mechanical Firstly/Secondly | Cao | **Rất cao** nếu count token | Trung |
| Conflict ý với guide | Cao | Cao | Thấp |
| Vượt 300 từ | Cao | Cao hơn (thêm linker) | Thấp hơn (nén từ skeleton) |
| Retry / cost | Thấp | Cao | Thấp |
| `report` / two-part mistag | Trung | Trung | Trung — cần fallback rõ |

---

## 4. Khuyến nghị (xếp hạng)

**#1 — C rồi A mỏng (recommended).** Không B mặc định.

Vì:

1. Sample **đã** “guide = source of truth”. A-only = layer 2 chống layer 1 khi `type` không phải discussion (guide luôn “Body 2 = favored” — sai §3/§4/plain §2).
2. User muốn **cả** template theo loại đề **và** mọi sample có cohesive devices. C gánh **role/stance**. A mỏng gánh **cohesion function + cấm stem** trên sample prompt. Tách đúng chỗ: guide field quá ngắn cho inventory English.
3. B fail-closed **mâu thuẫn** descriptor Band 7 (under-use OK) và thưởng đúng hành vi Band 6. Adoption risk cao, maintenance list, đốt retry. Chỉ cân nhắc **sau** nếu telemetry cho thấy sample thiếu liên kết — và chỉ soft-check **category**, cấm (không thưởng) `Firstly/Secondly/Thirdly` đầu đoạn.

**A mỏng (sample) gồm đúng 4 lệnh, không dán full PDF:**

- Template ID + 1 dòng role Body1/Body2 (output selector, không paste 5 bullet stem).
- “Treat teacher skeleton as paragraph roles, not sentences to copy.”
- Cohesion: mỗi essay phải **thể hiện ≥3 function** (trong 5: additive, contrast, result, concession, reference) bằng wording **khác nhau**; paraphrase opener/thesis theo đề.
- Forbid list (§5).

**#2 — A-only.** Chỉ nếu bị cấm đụng guide. Nhanh, nhưng conflict Body-2-favored vs cause/solution là bug thật.

**#3 — B.** Không làm ở phase này.

Selector type+keyword: **một module** dùng chung guide + sample. Không nhân đôi regex.

Không đụng: Task 1, grading rewrite, framework version, fleet prewarm. Override “2 ideas/body” **chỉ** trong sample prompt khi §6.

---

## 5. Inventory cohesive devices

Mục tiêu Band 7: **function coverage + variation**, không quota token.

### Require (chức năng — ví dụ, không phải stem bắt buộc)

| Function | Việc phải làm | Ví dụ **xoay vòng** (model chọn 1, không lặp mọi đề) |
|----------|---------------|------------------------------------------------------|
| Additive | Ý 2 cùng phía, không đánh số | `a further concern is` / `beyond that` / `this is compounded by` / `in addition` |
| Contrast | Chỉ khi 2 phía thật (§2/§5/§7) | `however` / `by contrast` / `that argument overlooks` |
| Result | Cầu cause→effect (framework đã đòi “no causal jump”) | `as a result` / `this in turn` / `consequently` / `so that` |
| Concession | Bắt buộc §5 thesis + §7 Body 1; optional elsewhere | `while` / `although` / `even if` / `despite` |
| Reference | Thay lặp noun — đây là chỗ Band 6 hay fail (“may not always use referencing clearly”) | `this` / `these` / `such` / `the former` / `the latter` / `it` |

Minimum **prompt** (không lint): ≥3 function khác nhau / bài. §5/§7 **phải** có concession + contrast. §3/§4/Causes-Effects **phải** có result. Mọi bài **phải** có reference (không lặp full noun phrase 4 lần).

Lexical cohesion (paraphrase chains guide + collocation) **tính** — đừng bắt thêm linker nếu reference/substitution đã rõ.

### Forbid (máy móc Band 6 + copy-paste)

- `Firstly` / `Secondly` / `Thirdly` / `First of all` / `The second reason is that` **đầu đoạn hoặc đầu mỗi ý**. PDF dạy cái này — product **cấm làm default**.
- Cùng 1 opener/thesis mọi câu hỏi: `It is a common belief that` / `I completely agree with this view for several reasons` / `Opinions are divided on whether` / `There are several benefits of`.
- Bộ máy: Firstly… Secondly… On the other hand… In conclusion… trên **mọi** type.
- `On the other hand` khi không có 2 phía (one-sided §6, hoặc 2 causes).
- Đánh số device / “use however here” lộ scaffolding.
- Contractions, extreme words, rhetorical questions — PDF §8; đã là academic hygiene, không phải CC, nhưng sample phải giữ.

`In conclusion` 1 lần = chấp nhận được (convention T2). Lặp `In conclusion` + `To conclude` = thừa.

---

## 6. Load-bearing assumptions

1. Sample T2 luôn 4 đoạn / 250–300 từ / neo guide khi guide có — verified `sample-essay-prompt-builder.ts:30-33, 72-76`. Template = **role**, không thêm đoạn.
2. Guide Body 2 favored = đúng §5/§7; **phải** type-aware hóa cho §2/§3/§4 — verified `writing-guide-prompt-builder.ts:80`.
3. Framework T2 **không** type-specialize (`buildGenerationRules` bỏ `type` với task2) — verified `ielts-writing-framework.ts:33-34`. Selector mới không cần đụng grading.
4. Validator sample bắt **câu + từ**, không bắt idea-count hay cohesion — repair map không có code cohesion. B = scope mới; C+A không cần.
5. `TASK2_ESSAY_TYPES` gồm `report` + `advantages` + `opinion` trùng họ — mistag có thật; keyword thắng type khi `discuss both` / `outweigh`.
6. User MAY counter-argument ≠ 50/50. Default one-sided trừ `to what extent` / discussion / outweigh-structure.
7. Official CC wording = bản public ổn định; không fetch lại 2026-08-18. Nếu IELTS đổi bảng, chỉ claim Band 6 “mechanical” / Band 7 “range… under-/over-use” cần re-verify.
8. HOLD: không T1, không đổi descriptor grading, không prewarm. Ý-count §6 override **prompt sample only**.

---

## 7. Limitations (nghiên cứu này không cover)

- Không đọc corpus sample hiện có / telemetry CC band trên sample thật.
- Không đọc validator sample chi tiết ngoài repair map (hết 5 tool).
- Không fetch ielts.org PDF descriptors phiên này.
- Không đếm tần suất `type` mistag trong DB.
- Không thiết kế JSON schema guide mới (vẫn 5 section). Role = wording trong `title`/`topicSentence` hint, không field mới — trừ khi implement quyết định thêm `bodyRole` (ngoài scope research).

---

## Unresolved questions

1. `report` có đang được admin gán cho câu T2 thật không? Nếu 0 hàng DB → map fallback đủ; nếu có → cần rule riêng hay dọn type.
2. Có chấp nhận sample §6 **1 ý/body** (lệch chữ framework “exactly 2”) miễn 4–7 câu? Khuyến nghị: có. Cần lead confirm vì đụng generation rule, không đụng grading.
3. Plain adv/disadv (không outweigh): Body 2 = disadvantages (PDF) hay vẫn “favored”? Khuyến nghị PDF order + conclusion không claim “I favor”.
4. Two-part 2 câu không related (vd advantages + opinion): generic 2-body, không ép §2+§6.
5. Có muốn share selector với writing-guide **cùng PR** hay 2 phase (C rồi A)? Khuyến nghị cùng PR nhỏ, 1 module — tránh window sample/guide lệch.

---

```
Status: DONE
Summary: Map đủ 10 TASK2 types → PDF §2–§7 + invent Causes/Effects; `report` = gap. Default one-sided; balanced/counter chỉ discussion, `to what extent`, hoặc outweigh-as-§2-with-stance. Recommend C rồi A mỏng (role trên guide, cohesion function + cấm stem trên sample). Reject fail-closed lint B — thưởng đúng Band 6 mechanical.
Concerns/Blockers: Descriptors official nhớ, không re-fetch. Conflict 1 vs 2 ý/body chưa confirm với lead. `report` usage trong DB chưa scout.
```
