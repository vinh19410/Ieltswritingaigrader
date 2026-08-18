# Researcher-02 — Sửa writing-guide English sau DeepSeek V4 Flash

Date: 2026-08-18  
Scope: public GET `/writing-questions/:id/writing-guide` → `WritingGuideService.getOrGenerateGuide`. Task 1 + Task 2. Không grading / rewrite / colloc / essay (trừ cascade hash).  
Docs impact: none (research only)  
Không implement.

**Khuyến nghị #1: Approach D (hybrid).** Prompt harden + language validator trên parser (không bump `GUIDE_SCHEMA_VERSION`) + `force=true` câu `6a156b2648e1713b2ca370c2`. UI chrome localize **cùng PR** (rẻ, cùng panel) nhưng **không** là blocker của leak.

Rank: **D > B > A > C**. C phá lock #5 của plan DeepSeek mà leak không systemic.

---

## 1. Chẩn đoán (verified)

| Fact | Source |
|---|---|
| Cache hit = stamp `GUIDE_SCHEMA_VERSION='2026-08-16-v1'` **và** `isCachedWritingGuideCurrent` = re-parse `parseGeneratedWritingGuide` | `writing-guide.service.ts:246-251`, `writing-guide-model-output.ts:80-86` |
| Parser chỉ chặn: JSON / missing sections / **foreign script** / zod / scaffold parity. **Không** chặn English Latin | `writing-guide-model-output.ts:11-68`, `writing-guide-script-check.ts:15-16` |
| Task 1: 1 dòng `OUTPUT LANGUAGE: Vietnamese`; HARD LIMITS + PER-TYPE + user `"Write the full Task 1 teacher scaffold as JSON only."` English; example values `"<=25 words Vietnamese"` không có mẫu VI thật | `writing-guide-task1-system-prompt.ts:16-45`, `writing-guide-prompt-builder.ts:36-41` |
| Task 2 tương tự + academic opener EN trong ngoặc + `paraphrasing.chains` **bắt buộc English** | `writing-guide-prompt-builder.ts:57-96` |
| Repair texts toàn English (`truncated`, `non_vi_script`, …) | `writing-guide-prompt-builder.ts:114-130` |
| 1 repair loop (`initial` → `repair`) | `validated-writing-generation.ts:58` |
| Colloc (cùng Flash) prompt **VI-first** + mẫu `"nghĩa tiếng Việt ngắn gọn"` | `collocation.service.ts:291-317` — control nội bộ: cùng model, khác prompt language |
| Plan DeepSeek lock #5: không bump 3 version; cache cũ serve đến force/prewarm | `plans/260817-2058-learning-content-deepseek-v4-flash/plan.md:46` |
| Prod: `6a156b2648e1713b2ca370c2` EN 100% hôm nay; 4 Task 1 cùng ngày VI. Leak **không** 100% systemic | brief (không audit fleet) |
| UI chrome AI panel: "Introduction"/"Overview"/"Paraphrasing"/Idea-Explain-Example-Effect EN. Fallback static Task 1: `Giới thiệu (Introduction)` | `writing-guide-section-views.tsx:65-147`, `writing-guide-task1-section-views.tsx:20-56`, `writing-guide-panel.tsx:142` |
| Regen guide đổi `writingGuideDigest` → sample essay `sourceHash` miss | `sample-source-identity.ts:32-42` |
| Published fleet ~762 (prewarm 2026-08-16) | `plans/reports/prewarm-learning-content-20260816-205049.md` |
| Public GET 503 → FE `retry:false` → static fallback | `writing-questions.controller.ts:54-67`, `server-state-query-options.ts:43-44` |
| Admin `POST .../generate-writing-guide?force=true` đã có | `admin-writing-questions.controller.ts:312-326` |
| Precedent parse-on-read **không bump**: missing Task 2 conclusion / issue #210 | `docs/system-architecture.md` v0.0.47 |

**Cơ chế leak (không phải “Flash hỏng tiếng Việt”):** prompt bilingual-conflicted. Majority tokens + last user line + JSON example + repair = English. `OUTPUT LANGUAGE` 1 dòng thua few-shot. Flash stochastic → 1/5 Task 1 cùng ngày EN.

---

## 2. Nguồn ngoài (credibility)

| # | Claim | Source | Weight |
|---|---|---|---|
| 1 | JSON mode: prompt **phải** có chữ `json` + **example shape**; model copy example | [DeepSeek JSON Output](https://api-docs.deepseek.com/guides/json_mode) — official. Sample hệ thống/user/output **toàn English** | Cao |
| 2 | Few-shot examples steer format **và tone**. Match prompt style ↔ output style | [OpenAI Prompt engineering](https://developers.openai.com/api/docs/guides/prompt-engineering); [Anthropic prompting](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) | Cao |
| 3 | Specificity + examples; nói việc **cần làm** hơn cấm | [PromptingGuide / DAIR](https://www.promptingguide.ai/introduction/tips) | Trung |
| 4 | Flash = text-generation, không vision; thinking default on (adapter đã `disabled`) | [HF DeepSeek-V4-Flash](https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash); plan researcher-01 | Cao (vision **không** giải thích language leak) |
| 5 | `franc`/trigram **dễ nhầm trên sample ngắn** (default minLength 10; guide field 20–30 từ, mixed IELTS) | [wooorm/franc README](https://github.com/wooorm/franc) | Cao → **không** thêm lib |
| 6 | Repo đã reject franc/cld3 cho script check; `\p{Script}` đủ | `plans/260812-2012-scrub-non-vietnamese-scripts-from-grading-output/plan.md:37` | Nội bộ, sticky |

---

## 3. Approaches

### A — Prompt-only harden

**Làm:** User line VI. JSON example field values = hint VI thật (không `"<=25 words Vietnamese"`). HARD LIMITS / PER-TYPE / repair dịch VI hoặc dual. Giữ schema keys English. Giữ `paraphrasing.chains` English explicit. Task 2: opener EN chỉ trong `<example>` + “hint text vẫn tiếng Việt”.

**Files:** `writing-guide-prompt-builder.ts`, `writing-guide-task1-system-prompt.ts`, `writing-guide-prompt-builder.test.ts`. Không contracts. Không parser.

**Token:** +80–200 prompt tokens / call. Cache cũ **0**. Fleet 0.

**Rollback:** revert prompt; cache mới (nếu đã gen sau deploy) không tự về EN.

**Lock #5:** không phá.

**Rủi ro:** cache EN `c2` vẫn serve đến force. Flash vẫn có thể leak (prompt-only không fail-closed). Sửa prompt đổi prefix → DeepSeek KV cache miss 1 lần rồi ổn.

**Adoption:** thấp. Pattern colloc đã chứng minh VI-first.

---

### B — Language validator + repair (không bump; English cache stale qua parser)

**Làm:** Heuristic **không lib** trên **hint fields only**. Fail → issue `not_vietnamese` → 1 repair. `isCachedWritingGuideCurrent` reuse parser → cache EN miss → lazy regen.

**Phải skip:** `kind`, `title` (`Body 1/2`), `visualType`, `connector`, `paraphrasing.chains`. Cho phép thuật ngữ IELTS + opener trong ngoặc.

**Heuristic đề xuất (KISS, field-level):** fail khi field **không** có dấu VI **và** không có stopword VI **và** (≥2 EN stopword **hoặc** ≥6 Latin words). Pass mixed `"Paraphrase đề: nêu 1 câu…"`. Fail `"Paraphrase the prompt in one sentence."`.

**Files:** module mới cạnh `writing-guide-script-check.ts` (vd `writing-guide-language-check.ts` + test); `writing-guide-model-output.ts` (+test); `guideRepairFor` trong prompt-builder; **không** bump contracts.

**Token:** chỉ cache EN + false-positive. 1 câu ≈ $0.001–0.003 Flash off-peak (1–2 call, ~3k in + 0.5–1.5k out; `model-pricing.ts` $0.22/$0.66). 40 câu ≈ $0.05–0.12. 762 (nếu heuristic rộng) ≈ $1–3 **cộng** essay cascade.

**Rollback:** revert parser; cache đã regen không revert. Binary rollback = parser cũ lại **serve** cache EN còn stamp current.

**Lock #5:** không phá. Cùng pattern #210.

**Rủi ro:**
- False positive → regen guide VI tốt + **essay hash miss** (`sample-source-identity.ts:39`).
- Admin GET EN → 404 (`admin-question-learning-content.service.ts:82-83`) — không edit được, phải generate.
- Admin PATCH EN → 400 (đúng).
- Public GET miss = AI call; fail = 503 = FE fallback static (Task 1 VI — **tốt hơn** guide EN).
- VN không dấu (telex) có thể fail — ít gặp ở hint có dấu.
- 1 repair có thể vẫn EN → persist fail → 503 (không bake EN mới). Tốt.

**Adoption:** thấp. Mirror `non_vi_script`. Không franc.

---

### C — Bump `GUIDE_SCHEMA_VERSION` + prewarm

**Làm:** `'2026-08-16-v1'` → stamp mới. Mọi cache current stamp miss. Prewarm `--apply` (guide phase). Essay tự miss theo digest.

**Files:** `packages/contracts/src/writing-question-contracts.ts` + comment; rebuild contracts; test fixtures; operator prewarm.

**Token:** 762 × guide ($1–3 off-peak, peak ×2) + essay regen nếu prewarm/public GET sample ($2–5). Cộng latency public GET storm nếu không prewarm trước release.

**Rollback:** revert const → **mọi** doc stamp mới miss lại → regen vòng 2. Guide 1 slot (không giữ stamp cũ như essay map).

**Lock #5:** **phá**. Lock: “Không bump trừ khi cần”. Need = schema/prompt shape đổi **hoặc** fleet majority sai. Evidence: leak không systemic → **không đủ** need.

**Rủi ro:** đốt cache luna/Flash VI tốt. 503 storm nếu prewarm bỏ. Trái non-goal plan DeepSeek (“Mega-regen fleet khi deploy”).

**Adoption:** thấp kỹ thuật, **cao chính trị** (đụng decision đã lock).

---

### D — Hybrid (prompt + validator; force `c2`; UI optional)

**Làm:** A + B + operator `POST /admin/questions/6a156b2648e1713b2ca370c2/generate-writing-guide?force=true` ngay sau deploy. Không prewarm fleet. Không bump.

**Files:** union A+B + (optional) 2–3 file web labels. Không contracts version.

**Token:** A (ongoing nhỏ) + B (chỉ EN) + 1 force `c2` (~$0.002). Essay cascade **1 câu**.

**Rollback:** revert prompt+parser độc lập. Force `c2` không hoàn tác trừ force lại / PATCH tay.

**Lock #5:** không phá. Force 1 id = đúng cửa lock (“cache serve đến force”).

**Rủi ro:** cùng B (heuristic) nhưng blast radius nhỏ vì prompt giảm leak mới. `c2` hết EN ngay, không chờ student GET.

**Adoption:** vừa. 1 PR API + test; UI tách được.

---

## 4. Trade-off matrix

| Dim | A prompt | B validator | C bump+prewarm | **D hybrid** |
|---|---|---|---|---|
| Chặn gen mới EN | Trung (stochastic) | Cao (fail-closed) | Cao sau regen | **Cao** |
| Sửa cache EN đã bake | Không | Lazy, mọi EN | Toàn fleet | Lazy + force `c2` |
| Token / $ | ~0 | Thấp (unknown % EN) | Cao (~762+essay) | Thấp |
| Phá lock #5 | Không | Không | **Có** | Không |
| Cascade essay | Không | Chỉ EN miss | Toàn bộ hash | `c2` + EN miss |
| Complexity | Thấp | Trung (heuristic) | Thấp code / cao ops | Trung |
| Rollback | Dễ | Parser revert; cache đã ghi giữ | Nguy hiểm (2-way miss) | Dễ từng lớp |
| False-positive regen | 0 | Có | N/A (regen hết) | Có, hẹp |
| Public 503 risk | 0 | Chỉ miss EN | Fleet nếu không prewarm | Thấp |
| Maintenance | Prompt drift | Heuristic drift | Stamp semantics loãng | Cả hai, chấp nhận |

---

## 5. Architectural fit

- Stack sẵn: `runValidatedWritingGeneration` + issue code + parse-on-read. D cắm vào, 0 Nest module, 0 lib.
- Team đã reject franc; script-check regex là precedent. Heuristic cùng kiểu.
- Colloc VI-first = bằng chứng nội bộ Flash **làm được** VI khi prompt khớp.
- Cache không chứa model (lock #5 chủ đích). Language ≠ model id → không nhét model vào stamp.
- Host official vs gateway: **không** đổi language path. Flatten chỉ mất `image_url`. Leak EN xảy ra trên text fields.
- FE `staleTime` 30 phút: sau force `c2`, client cũ giữ JSON EN tối đa 30p.

---

## 6. UI labels — cùng PR?

**Nên, hẹp.** Chrome EN trên panel VI làm leak **trông** tệ hơn (student thấy “Introduction” + hint EN). Nhưng chrome EN **không phải** root cause; fallback static cũng mixed (`Giới thiệu` vs Task 2 `"1. Introduction"`).

| Làm cùng PR | Không cùng PR |
|---|---|
| Hardcode student: Introduction→Giới thiệu, Overview→Tổng quan, Paraphrasing→Diễn đạt lại, Idea/Explain/Example/Effect→Ý/Giải thích/Ví dụ/Hiệu quả. `writing-guide-section-views.tsx`, `writing-guide-task1-section-views.tsx`. Align fallback `writing-guide-panel.tsx` Task 2 titles | Full i18n `submission.json` (guide section keys chưa tồn tại; chỉ `guide.title`) |
| | Admin editor labels (đã nửa VI: “Paraphrase đề”) |
| | `Body 1`/`Body 2` (schema + parser normalize English titles) |

Nếu tách PR: ship D API trước (chặn nội dung EN); UI follow. Không block.

---

## 7. Plan thi công D (cho implementer — không làm ở report này)

1. Prompt: user VI; 1 example JSON đầy đủ VI (Task 1 + Task 2); repair `not_vietnamese` VI rõ “viết lại mọi hint field bằng tiếng Việt; chains giữ English”.
2. `checkGuideHintsNotEnglish` sau script-check, trước/sau zod (sau zod an toàn hơn — đã biết kind).
3. Tests: fixture `VALID_TASK2` hiện **đã VI** (`writing-guide-model-output.test.ts:7-24`) — không vỡ. Thêm case EN-only fail; mixed IELTS pass; chains EN pass; `isCachedWritingGuideCurrent` EN → false.
4. Không đổi `GUIDE_SCHEMA_VERSION`. Không prewarm fleet.
5. Deploy API → admin force `c2` → spot-check 4 Task 1 VI cùng ngày vẫn hit.
6. Optional: UI labels cùng PR web.

**Không:** bump version “cho chắc”; franc; LLM-as-judge repair; big-bang `$unset`.

---

## 8. Limitations

- Không audit Mongo fleet (không secret / không prod query). % EN unknown → cost B/D là band.
- Không biết prod `LEARNING_CONTENT_BASE_URL` official hay gateway. Không đổi khuyến nghị language.
- Không A/B live Flash với prompt mới.
- Không đo token thật từ `ai_usage_log` (ước từ cap + pricing table).
- Không cover colloc/essay language (colloc đã VI-first).
- Heuristic chưa lock trên data prod — implementer phải fixture từ `c2` nếu có copy (không paste PII).

---

## Unresolved questions

1. Fleet % guide EN? Operator dry-run (script đọc Mongo, không AI) trước merge B/D nếu muốn bound cost. Không block D vì force `c2` + lazy.
2. Prod host official hay gateway? Chỉ ảnh hưởng Task 1 visual, không language.
3. Có câu EN khác ngoài `c2`? Force từng id hoặc để lazy. Không cần bump.
4. User có muốn UI labels cùng PR không? Default: có, hẹp (mục 6).

---

Status: DONE  
Summary: Leak = prompt English-majority + few-shot, parser không chặn Latin EN. Chọn D: harden prompt + validator parse-on-read + force 1 câu; không bump version.  
Concerns/Blockers: % fleet EN chưa đo; heuristic false-positive có thể cascade essay — giữ ngưỡng chặt, skip chains.
