# Advise — Nâng cấp chấm điểm Task 2 + đổi toàn bộ model grading sang `gpt-5.6-luna`

_Ngày: 2026-08-04 · Nguồn: `raw-data/teacher-granding-task2/` (1 bài band 6.0 + feedback giáo viên thật) · Branch: develop_

## Bối cảnh đã xác minh (evidence từ code)

- Model default `gpt-4o-mini`, env `OPENAI_MODEL` (dùng chung), `OPENAI_MODEL_TASK1` override cho Task 1 — [grading-openai-runtime.ts:12](../../apps/api/src/grading/grading-openai-runtime.ts).
- Prompt đã công phu: nhúng band descriptors 4–9, calibration rules, framework Task 2 (causal chain, concrete example, diagnostic gaps) — [grading-prompt-builder.ts](../../apps/api/src/grading/grading-prompt-builder.ts).
- Gọi model: `response_format: {type:'json_object'}` (KHÔNG json_schema strict), **temperature không set (=1.0)**, `max_completion_tokens: 8000` — [grading.service.ts:116](../../apps/api/src/grading/grading.service.ts).
- Output đã có: 4 tiêu chí (band integer 4–9), `subCriteria` 0–10, `errors[]` (text/correction/explanation/criterion/severity — mức **span**), `paragraphFeedback[]` (quote/comment/rewrite — mức **đoạn**), `strengthsSummary`, `vocabularyEnhancements`, `fullEssayRewrite` — [grading-contracts.ts:189](../../packages/contracts/src/grading-contracts.ts).
- THIẾU so với feedback giáo viên: (1) bảng **logic-chain** `Logic hiện tại → Vấn đề → Logic nên viết`; (2) bảng **sửa-theo-câu** `Original → Problem(tag) → Rewrite` (full-sentence, khác span-level `errors[]`).

## Reframing (đã xác nhận với user)

**Vấn đề:** Feedback Task 2 dừng ở paragraph-level, thiếu 2 khối giáo viên làm mạnh nhất (logic-chain + sửa-theo-câu). Muốn nâng chất lượng tiệm cận giáo viên người và đổi **toàn bộ model grading** (Task 1 + Task 2) sang `gpt-5.6-luna`.

**Yêu cầu:**
1. Toàn bộ grading gọi `gpt-5.6-luna` (OpenAI API), qua env, không hardcode; không để tiêu chí nào còn ở `gpt-4o-mini`.
2. Thêm first-class `logicAnalysis` (Task 2): currentLogic / problem / recommendedLogic.
3. Thêm `sentenceCorrections` bounded top-N: original / problem / criterion(TR·CC·LR·GRA) / rewrite.
4. Nâng chất lượng `paragraphFeedback` hiện có.
5. UI web render 2 khối mới.

**Goals:** Feedback Task 2 sâu như giáo viên; band sát giám khảo hơn (chủ quan — không đo).
**Non-goals:** Không dựng eval harness; không tối ưu chi phí/độ trễ; depth features (logic-chain + sentence rewrite) CHỈ Task 2 (giáo viên không đề cập Task 1); model swap = CẢ Task 1 + Task 2.
**Ràng buộc:** Chất lượng > chi phí & tốc độ; model OpenAI thật; giữ JSON output hợp lệ; **không giới hạn chi phí/bài** (tạm thời).

---

## ⚠️ CẬP NHẬT SAU PHỎNG VẤN — `gpt-5.6-luna` là REASONING HIGH model

User xác nhận (theo OpenAI) đây là **Reasoning model, effort High**. Điều này ĐẢO một số khuyến nghị bên dưới — đọc phần này trước:

- **KHÔNG set được `temperature`:** reasoning model thường TỪ CHỐI `temperature` (chỉ chấp nhận default). ⇒ **Bỏ** khuyến nghị "temperature 0.2–0.4". Đòn bẩy consistency giờ chỉ còn: `reasoning_effort` + **json_schema strict** + siết calibration prompt.
- **Dùng `reasoning_effort: 'high'`** thay cho temperature.
- **max_completion_tokens 8000 hiện tại QUÁ THẤP và NGUY HIỂM:** reasoning token (ẩn) TÍNH VÀO `max_completion_tokens`. Với effort High + 2 bảng mới, dễ bị **truncate → JSON hỏng → retry tốn kém**. ⇒ Nâng lên ~**16–25k**, và bắt buộc log/guard `finish_reason === 'length'`.
- **Độ trễ tăng mạnh** (reasoning High có thể 30–90s). Timeout hiện 120s → còn ổn nhưng sát; cân nhắc nâng. SDK `max_retries` + application retry (2 attempt) với reasoning High = RẤT tốn + chậm ⇒ ưu tiên json_schema strict để hầu như không phải retry; cân nhắc giảm retry.
- **Kiểm P0 thêm:** model có nhận `system` role không (một số reasoning model map sang `developer`), có hỗ trợ Structured Outputs (json_schema) không — code đang dựng system+user prompt.

---

## ⚠️⚠️ CẬP NHẬT 2 — `gpt-5.6-luna` dùng RESPONSES API (không phải Chat Completions)

Sample code chính thức từ OpenAI cho thấy model gọi qua `openai.responses.create(...)`. Code hiện tại gọi `this.openai.chat.completions.create(...)` tại [grading.service.ts:116](../../apps/api/src/grading/grading.service.ts). ⇒ **Đây là MIGRATION call-site, không phải đổi env.** Đây là hạng mục kỹ thuật lớn nhất, không phải P1 "nửa ngày".

**Điểm mấu chốt — MỘT call-path duy nhất:** Responses API chạy được CẢ model reasoning (`gpt-5.6-luna`) LẪN non-reasoning (`gpt-4o-mini`). ⇒ migrate call-site 1 lần, giữ được fallback `gpt-4o-mini` qua CÙNG path; chỉ bọc block `reasoning` theo capability model. KHÔNG fork 2 code path.

### Delta chính xác (Chat Completions → Responses API)

| Hiện tại | Mới |
|---|---|
| `openai.chat.completions.create` | `openai.responses.create` |
| `messages:[{role:'system'},{role:'user'}]` | `input:[{role:'developer'/'system'},{role:'user'}]` (P0 xác nhận role nào) |
| `response_format:{type:'json_object'}` | `text:{format:{type:'json_schema',name,schema,strict:true}}` ⇒ **được luôn strict schema** |
| `max_completion_tokens` | `max_output_tokens` (reasoning token tính vào đây ⇒ ~16–25k) |
| (không có) | `reasoning:{effort:'high'}` — **CHỈ gửi cho model reasoning**, KHÔNG gửi cho gpt-4o-mini |
| (không có) | `text.verbosity` (low/medium/high) — lever độ dài output cho feedback dài |
| `choice.message.content` | `response.output_text` |
| `usage.prompt_tokens/completion_tokens` | `usage.input_tokens/output_tokens` (+ `output_tokens_details.reasoning_tokens`) ⇒ **phải remap code log usage** ([grading.service.ts:127](../../apps/api/src/grading/grading.service.ts)) |
| `choice.finish_reason==='length'` | `response.status==='incomplete' && incomplete_details.reason==='max_output_tokens'` ⇒ **đổi guard truncate** |

### Privacy (QUAN TRỌNG — bài luận học viên)
Sample có `store:true` + `include:['reasoning.encrypted_content']`. Với dữ liệu bài luận học viên (PII nhẹ) khuyến nghị **`store:false`** và **bỏ `include`** (không cần cho grading single-shot) trừ khi có lý do lưu trữ rõ ràng. Bỏ `reasoning.summary:'auto'` (tốn token, không hiển thị cho học viên).

---

## ✅ QUYẾT ĐỊNH CUỐI (user, 2026-08-04 20:47) — GIỮ `chat.completions.create`, CHỈ đổi env model id

User chốt: **giữ nguyên hàm gọi AI** (`this.openai.chat.completions.create` tại [grading.service.ts:116](../../apps/api/src/grading/grading.service.ts)), **chỉ đổi env `OPENAI_MODEL` → `gpt-5.6-luna`**, không migrate Responses API, không đổi tham số call.

⇒ **"CẬP NHẬT 2 — Responses API" phía trên trở thành PHƯƠNG ÁN DỰ PHÒNG**, chỉ dùng nếu P0 smoke cho thấy Chat Completions từ chối model.

**Rủi ro của quyết định này (ghi nhận, KHÔNG lật — thuộc quyền user):**
1. **Nhị phân sống/chết:** sample OpenAI cho thấy model phục vụ qua Responses API. Nếu model **Responses-only**, `chat.completions.create` sẽ **fail toàn bộ grading** (model_not_found / unsupported). Chưa chắc chắn — P0 smoke 5' giải quyết.
2. **`max_completion_tokens: 8000` GIỮ NGUYÊN = rủi ro #1 thực tế:** reasoning token (ẩn) tính vào ngân sách này. Reasoning model + **cộng thêm 2 bảng mới (logic-chain + sentence rewrite)** ⇒ gần như **chắc chắn truncate → JSON hỏng → retry đốt 1 call đắt → 500**. Đây là mâu thuẫn trực tiếp: "giữ nguyên 8000 tokens" + "thêm output dày" + "reasoning model" khó cùng tồn tại. **Khuyến nghị tối thiểu tôi vẫn giữ:** nâng `max_completion_tokens` (điểm duy nhất tôi xin push, vì nếu không thì feature depth có thể không bao giờ trả về đủ).
3. **Không set `reasoning_effort`** qua call ⇒ dùng effort mặc định của model (không chắc là "High"); mất đòn bẩy chất lượng.
4. `response_format: json_object` giữ ⇒ **không có json_schema strict** ⇒ vẫn phụ thuộc retry khi JSON lệch.
5. Latency reasoning ↑ ⇒ timeout 120s có thể sát.

## 1. Verdict (thẳng)

Việc THÊM 2 khối feedback (logic-chain + sentence rewrite) là **đáng làm** — đó chính là khoảng cách thật giữa app và giáo viên người, và giá trị TR cao nhất nằm ở logic-chain. NHƯNG kỳ vọng "đổi model → band chính xác hơn" là **kỳ vọng sai chỗ**: model to hơn cải thiện diễn đạt feedback, không tự sửa độ chính xác band nếu prompt/tham số không đổi. Đòn bẩy accuracy thật (đã điều chỉnh cho reasoning model): **json_schema strict**, **`reasoning_effort` phù hợp**, **siết calibration prompt** (temperature KHÔNG dùng được với reasoning model). Rủi ro #1 hiện tại: `gpt-5.6-luna` chưa kiểm chứng được tồn tại/hỗ trợ json_object — vì giờ ĐỔI CẢ HAI task, nếu tên sai thì **toàn bộ grading sập**, không chỉ Task 2. Phải pre-flight trước khi merge và giữ fallback.

## 2. Nên làm (theo thứ tự)

1. **Pre-flight model** trước mọi thứ: smoke-call `gpt-5.6-luna` xác nhận (a) tồn tại, (b) chấp nhận `response_format:{type:'json_object'}`, (c) có nhận `temperature` không (nếu là reasoning model có thể bị từ chối). Giữ `gpt-4o-mini` làm fallback env để tên sai không hạ prod.
2. **Đổi model qua env, không hardcode:** set `OPENAI_MODEL=gpt-5.6-luna`, bỏ/đồng bộ `OPENAI_MODEL_TASK1` để không tiêu chí nào kẹt ở model cũ. Runtime đã env-driven sẵn — chỉ đổi giá trị + cập nhật doc env.
3. **`reasoning_effort: 'high'`** (KHÔNG set temperature — reasoning model từ chối). Consistency dựa vào json_schema strict + calibration prompt.
4. **Nâng `max_completion_tokens` ~16–25k** (reasoning token ẩn tính vào đây + 2 bảng mới); guard `finish_reason === 'length'` để bắt truncate.
5. **Mở rộng schema (zod contracts):** thêm `logicAnalysis` (Task 2) + `sentenceCorrections` (bounded). Cập nhật prompt Task 2 để emit — framework đã có "missing causal bridge", chỉ cần yêu cầu xuất chain tường minh.
6. **UI:** thêm 2 section render, đặt logic-chain gần phần TR, sentence table gần annotated essay.

## 3. KHÔNG nên làm

- **Đừng hardcode** `gpt-5.6-luna` trong source — giữ env, để rollback bằng đổi env.
- **Đừng thêm bảng sửa-câu thứ 3 chồng lấn** `errors[]` + `paragraphFeedback[]`. Vi phạm DRY. Định ranh giới rõ: `errors[]` = span rời (grammar/lexical), `sentenceCorrections` = full-sentence rewrite cho N câu nặng nhất; dedupe trong prompt.
- **Đừng sửa-từng-câu cho MỌI câu** (bài 250 từ → 15–20 dòng, ngộp học viên band 6). Cap top-N theo severity (đề xuất N=8–10).
- **Đừng bỏ** cơ chế validation-retry hiện có (2 attempt) khi đổi model.
- **Đừng gộp** đổi model + 2 feature + nâng token vào một lần deploy chưa pre-flight.
- **Đừng "bán" độ chính xác band** mà bạn không đo được — mô tả phần accuracy là "cải thiện consistency" (đo được: temp, strict schema), tách khỏi "đúng band giám khảo" (không đo được nếu thiếu gold data).

## 4. Có thể tốt/hiệu quả hơn (xếp theo effort→impact)

- **json_schema strict (Structured Outputs)** thay `json_object`: model mạnh + schema strict = giảm mạnh retry do JSON hỏng, tự ép đủ field mới. Effort trung bình, impact cao — nên làm cùng lúc mở rộng schema.
- **Tái dùng thay vì thêm mới:** enrich `errors[]` mang thêm `sentenceContext` + `rewrite` để render kiểu bảng giáo viên, giảm 1 cấu trúc song song. DRY.
- **Golden-essay smoke check (5 phút, KHÔNG phải harness):** dù bạn chọn "không đo", vẫn nên chạy đúng bài `raw-data` này qua pipeline mới và kiểm mắt band có ~6.0 + có logic-chain/sentence table không. Chi phí gần 0, bắt được lỗi to. Đây là bản "đo nhẹ" tôi khuyến nghị bất chấp non-goal.
- **json_schema strict + reasoning_effort là ROI accuracy cao nhất**, cao hơn nhiều so với chỉ đổi model (temperature không khả dụng với reasoning model).

## 5. Ý tôi & lộ trình

Đi theo phase nhỏ, verify từng bước (không dựng harness, chỉ smoke mắt trên bài mẫu):

- **P0 Pre-flight (30–60'):** smoke `openai.responses.create` với `gpt-5.6-luna` — xác nhận `text.format:json_schema` strict, `reasoning.effort:'high'`, role (`developer` vs `system`), `output_text`, `usage.input/output_tokens`, đo latency thực. Chốt fallback env. Fail → dừng, KHÔNG merge.
- **P1 Migrate call-site → Responses API (1–2 ngày, KHÔNG phải nửa ngày):** đổi `chat.completions.create`→`responses.create`; map delta ở bảng trên; bọc `reasoning` block theo capability model (không gửi cho gpt-4o-mini fallback); remap usage log; đổi guard truncate; `store:false`. Chạy bài mẫu → JSON hợp lệ + band ~6.0. Đây là 1 call-path phục vụ cả 2 model.
- **P2 Schema + prompt (1–1.5 ngày):** thêm `logicAnalysis` + `sentenceCorrections` (cap N=8) vào zod; nâng `paragraphFeedback`; chuyển sang json_schema strict; cập nhật prompt Task 2. Chạy bài mẫu → 2 bảng xuất hiện, khớp format giáo viên.
- **P3 UI (1 ngày):** 2 section mới; responsive; light/dark.
- **P4 (khuyến nghị) Golden smoke:** lưu bài mẫu + kỳ vọng band 6.0 làm 1 test tay tái lặp.

## 6. Benefits

- Feedback Task 2 tiệm cận giáo viên: có logic-chain (TR) + sửa-theo-câu — đúng khoảng cách thật.
- Model env-driven + fallback = rollback an toàn, không lệ thuộc 1 tên model.
- Temperature thấp + json_schema strict = band ổn định hơn, ít retry JSON hỏng (đo được).
- Cap top-N giữ feedback dày mà không ngộp học viên band 6.

## 7. Trade-offs (thật)

- **Không đo accuracy (quyết định của user):** không thể xác nhận "band chính xác hơn"; chỉ cải thiện được consistency. Đây là rủi ro sản phẩm cốt lõi bạn chấp nhận mang.
- **Đổi cả 2 task sang model chưa kiểm chứng:** blast radius = toàn bộ grading. Pre-flight + fallback là bắt buộc, không phải tùy chọn.
- **Chất lượng > chi phí (quyết định của user):** token/bài tăng nhiều lần (model to + 2 bảng + token cap cao) trên sản phẩm thị trường VN nhạy giá — unit economics xấu đi; cần theo dõi sau này.
- **2 bảng mới dễ chồng lấn** dữ liệu cũ nếu không định ranh giới DRY.

## 8. Work checklist & success metrics

### Work checklist
- [ ] P0 (BẮT BUỘC): smoke `chat.completions.create` với `model:'gpt-5.6-luna'` + `response_format:json_object` + `max_completion_tokens:8000` — xác nhận (a) model có chạy qua Chat Completions không, (b) `finish_reason` có `length` (truncate) không, (c) latency thực. Fail ở (a) → BÁO USER (model có thể Responses-only) → dùng phương án dự phòng "CẬP NHẬT 2".
- [ ] P1: set env `OPENAI_MODEL=gpt-5.6-luna`; đồng bộ/bỏ `OPENAI_MODEL_TASK1` (không tiêu chí nào ở model cũ). KHÔNG đổi hàm gọi AI.
- [ ] P1 (khuyến nghị mạnh, tối thiểu): nâng `max_completion_tokens` (const `GRADING_MAX_COMPLETION_TOKENS`) đủ cho reasoning token + 2 bảng, nếu không depth feature dễ truncate. — _điểm duy nhất tôi đề nghị vượt "giữ nguyên"._
- [ ] P1: giữ/tài liệu hóa fallback `gpt-4o-mini` qua env để rollback nhanh.
- [ ] P2: thêm `logicAnalysis` (Task 2) vào zod `grading-contracts.ts`.
- [ ] P2: thêm `sentenceCorrections` bounded (cap N=8–10, có tag criterion) — định ranh giới DRY vs `errors[]`.
- [ ] P2: nâng chất lượng `paragraphFeedback` trong prompt.
- [ ] P2: chuyển `response_format` sang json_schema strict.
- [ ] P2: cập nhật `grading-prompt-builder.ts` phần Task 2 để emit 2 bảng.
- [ ] P3: 2 UI section mới (logic-chain gần TR, sentence table gần annotated essay), responsive + light/dark.
- [ ] P4: lưu bài `raw-data` làm golden smoke, kỳ vọng band ~6.0.

### Success metrics (verifiable)
- Grading trên bài mẫu trả **JSON hợp lệ 5/5 lần**, 0 retry do parse fail (kiểm log).
- Output có `logicAnalysis` ≥ 3 dòng và `sentenceCorrections` 5–10 dòng cho bài mẫu.
- Band overall bài mẫu = **6.0 ± 0.5** so với giáo viên (smoke mắt).
- `grep` source: **0 chỗ hardcode** tên model; tất cả qua env.
- Đổi env về `gpt-4o-mini` → grading vẫn chạy (fallback verified).
- Sentence table **≤ N** dòng (không ngộp).

## Câu hỏi đã giải quyết (cập nhật 2026-08-04 20:19)
- ✅ `gpt-5.6-luna` = **Reasoning High** (theo OpenAI) ⇒ bỏ temperature, dùng `reasoning_effort:'high'`, nâng token + guard truncate. Xem phần "CẬP NHẬT SAU PHỎNG VẤN".
- ✅ Depth features (logic-chain + sentence rewrite) **chỉ Task 2**; model swap **cả Task 1 + Task 2**.
- ✅ **Không giới hạn chi phí/bài** (tạm thời).

## Câu hỏi đã giải quyết (cập nhật 2 — 2026-08-04 20:35)
- ✅ `gpt-5.6-luna` gọi qua **Responses API** (`openai.responses.create`), KHÔNG phải Chat Completions ⇒ MIGRATE call-site. Xem "CẬP NHẬT 2".
- ✅ json_schema strict hỗ trợ qua `text.format`. `reasoning.effort` qua block `reasoning`.

## Câu hỏi đã giải quyết (cập nhật 3 — 2026-08-04 20:47)
- ✅ Quyết định cuối: GIỮ `chat.completions.create`, CHỈ đổi env model id. Responses API migration = phương án dự phòng.

## Câu hỏi chưa giải quyết (chốt lúc P0 smoke)
- Model `gpt-5.6-luna` có chạy được qua **Chat Completions** không, hay Responses-only? (Nếu Responses-only, quyết định "chỉ đổi env" bất khả thi → phải dùng dự phòng CẬP NHẬT 2.)
- `max_completion_tokens: 8000` có bị truncate khi cộng reasoning token + 2 bảng không? (Gần như chắc có ⇒ cân nhắc nâng.)
- Timeout 120s có đủ ở tải thực không?
