---
issue: 130
branch: feat/issue-130-task2-grading-upgrade-luna
ship: develop
route: feature
status: in-progress
---

# Nâng cấp chấm điểm Task 2 (logic-chain + sửa-theo-câu) + swap model grading sang gpt-5.6-luna

## Outcome
Feedback Task 2 sâu như giáo viên người: thêm 2 khối first-class `logicAnalysis` (chuỗi lập luận TR) + `sentenceCorrections` (sửa full-sentence top-N), nâng chất `paragraphFeedback`, toàn bộ grading chạy `gpt-5.6-luna` qua env; UI web render 2 khối mới.

## Pre-flight (P0) — ĐÃ XÁC MINH bằng API call thật
- `gpt-5.6-luna` tồn tại ✅
- `response_format: json_object` ✅ · `json_schema` strict ✅
- `temperature ≠ 1` → **400 rejected** (reasoning model) ❌
- **Quyết định user:** giữ luna, BỎ temperature, dùng json_schema strict + siết calibration prompt làm đòn bẩy consistency.
- Fallback env `gpt-4o-mini` giữ nguyên qua `GRADING_DEFAULT_MODEL` (runtime đã env-driven).

## Constraints
- Chất lượng > chi phí/tốc độ. Model OpenAI thật, env-driven, KHÔNG hardcode. Giữ JSON output hợp lệ. Giữ cơ chế 2-attempt validation-retry.
- Không dựng eval harness (non-goal). Depth features = Task 2 only; model swap = cả 2 task.
- DRY: `sentenceCorrections` (full-sentence rewrite) tách bạch `errors[]` (span-level) — dedupe trong prompt.

## Non-goals
Eval harness; tối ưu chi phí/độ trễ; logic-chain/sentence table cho Task 1; render 2 khối mới trong email/PDF (giữ web-only trừ khi trivial).

## Acceptance criteria
- [ ] Grading gọi `gpt-5.6-luna` qua env; `grep` source = 0 hardcode tên model; đổi env về `gpt-4o-mini` vẫn chạy (fallback).
- [ ] Contracts: `logicAnalysis` (Task 2, currentLogic/problem/recommendedLogic) + `sentenceCorrections` (bounded cap N=8, original/problem/criterion∈{TR,CC,LR,GRA}/rewrite) là optional; Task 1 không emit.
- [ ] Prompt Task 2 emit 2 khối + nâng `paragraphFeedback`; ranh giới DRY vs `errors[]` nêu rõ.
- [ ] `max_completion_tokens` nâng ~10–12k.
- [ ] Giữ `json_object` + zod retry; 2 khối required-for-task2 (enforcement), strip cho task1; không regress Task 1.
- [ ] UI: 2 section mới (logic-chain gần khối TR/criteria; sentence table gần annotated essay), responsive + light/dark, i18n `t("grading.*")`.
- [ ] Bài mẫu `raw-data/teacher-granding-task2/student-essay.md` chạy pipeline mới → JSON hợp lệ, có `logicAnalysis` ≥3 dòng + `sentenceCorrections` 5–8 dòng, band ~6.0±0.5 (smoke mắt).
- [ ] `pnpm --filter @writebuddy/api test:grading`, `--filter @writebuddy/web test`, `pnpm check` xanh.

## Verified codebase facts (evidence)
- Model resolve env-driven: `apps/api/src/grading/grading-openai-runtime.ts:26` (`resolveModelForTask`), default fallback `gpt-4o-mini` L12.
- OpenAI call: `grading.service.ts:116` — `response_format:{type:'json_object'}`, `max_completion_tokens=GRADING_MAX_COMPLETION_TOKENS` (=8000, L37), KHÔNG set temperature, 2-attempt retry loop L114-158.
- Contracts: `packages/contracts/src/grading-contracts.ts` — `generatedGradingResponseSchema` L210 (AI output gate), `gradingResponseSchema` L189 (stored/served). `subCriteria: z.record(...)` L44; unions `strengths/suggestions` object|string L71/73. zod **v4** (`z.toJSONSchema()` native).
- Validation: `grading-response-validation.ts:42` → safeParse + `validateGeneratedGradingResponse` (Task 2 = **no-op**, `grading-generated-response-enforcement.ts:33`). Thêm field optional an toàn.
- Prompt: `grading-prompt-builder.ts` — JSON free-form, Task 2 branch L279-284; khối "Return ONLY valid JSON" L317-410 là template shape.
- Web: `GradingResult = Omit<GradingResponse,"essay">` (`app-flow-store.ts:15`) → thêm optional contract field tự có ở web. Renderer chính duy nhất `GradingResults.tsx` (dùng lại ở submission-detail, admin, shared route). Section pattern: `grading-paragraph-feedback-section.tsx`, i18n ở `grading-results-feedback-sections.tsx`.
- Test cmds: API `pnpm --filter @writebuddy/api test:grading`; web `pnpm --filter @writebuddy/web test`; `pnpm typecheck`/`pnpm check`.

## Format 2 khối (từ teacher-feedback.md — golden)
- **sentenceCorrections**: `Original Sentence | Problem (Criterion tag) | Rewrite`. Full-sentence verbatim, problem VN có tag TR/CC/LR/GRA, rewrite English band cao hơn. Cap N=8 theo severity.
- **logicAnalysis** (Task 2, TR): `Logic hiện tại (chuỗi →) | Vấn đề (VN) | Logic nên viết (chuỗi → dài hơn)`. ~3–6 dòng.

## Quyết định P2 — response_format strategy (CHỐT: bỏ strict, theo kongming; user xác nhận)
**Giữ `json_object` + zod 2-attempt retry** (đã ổn định prod). KHÔNG làm json_schema strict — strict chỉ đảm bảo shape (luna đã trả đúng qua json_object) chứ không cải thiện scoring consistency; chi phí cao + regress Task 1. Đòn bẩy consistency thật = calibration prompt.
- 2 khối `logicAnalysis`, `sentenceCorrections`: **optional trong cả `generatedGradingResponseSchema` + `gradingResponseSchema`**.
- **Enforcement per-task** (`grading-generated-response-enforcement.ts`): task2 → require cả 2 khối non-empty (thiếu = `GradingResponseRejection` → tốn 1 attempt retry, đúng cơ chế hiện có); task1 → không đòi.
- **Sanitize** (`grading-response-validation.ts:72-82`, cùng chỗ xử lý strengthsSummary): task1 → delete 2 field; task2 → truncate `sentenceCorrections` về 8 (không hard-reject `.max(8)`).
- `criterion` dùng lại `inlineErrorCriterionSchema` (taskResponse/coherenceCohesion/lexicalResource/grammaticalRange).
- Validate mềm, sanitize cứng: KHÔNG đặt `.min()` chặt trên khối mới (mỗi refinement fail = 1 attempt bị đốt).
- Prompt task2: spec JSON 2 khối + nâng paragraphFeedback + **calibration anchors** (đòn bẩy consistency chính).
- Rủi ro regress #1 = Task 1 vạ lây qua prompt/schema chung → instruction 2 khối CHỈ trong nhánh task2; schema optional; task1 strip; test task1-không-emit / task1-emit-bị-strip / task2-thiếu-bị-reject.
- Rủi ro #2 (thực tế hơn) = truncation do reasoning tokens → nâng `max_completion_tokens` 12–16k, verify bằng bài dài.

## Phases
### P1 — Model + params (code + env doc)
- Nâng `GRADING_MAX_COMPLETION_TOKENS` → 12000 (`grading.service.ts:37`). Reasoning model tiêu token reasoning → cần headroom cho 2 bảng.
- `.env.example`: cập nhật doc `OPENAI_MODEL=gpt-5.6-luna` + note fallback `gpt-4o-mini`, đồng bộ `OPENAI_MODEL_TASK1`. (giá trị `.env`/`.env.prod` là ops của user — không commit secrets.)
- KHÔNG set temperature (đã đúng — không có sẵn).

### P2 — Schema + prompt (contracts + api)
- `grading-contracts.ts`: thêm `logicAnalysisItemSchema`, `sentenceCorrectionItemSchema` (criterion dùng lại `inlineErrorCriterionSchema`). Thêm optional `logicAnalysis`, `sentenceCorrections` (`.max(8)`) vào cả `generatedGradingResponseSchema` + `gradingResponseSchema`.
- `grading-prompt-builder.ts`: Task 2 branch — instruction emit 2 khối + template JSON; siết `paragraphFeedback` (comment sâu hơn, gắn TR logic); ranh giới DRY vs `errors[]`.
- `response_format`: theo Quyết định P2.
- Validation: safeParse tự cover field mới; không cần sửa trừ khi strict schema builder cần.

### P3 — UI web
- 2 component mới: `grading-logic-analysis-section.tsx`, `grading-sentence-corrections-section.tsx` (Card, i18n, responsive, light/dark). Chỉ render khi có data (optional → null guard).
- Cắm vào `GradingResults.tsx`: logic-analysis gần `CriteriaTabsSection`/TR; sentence-corrections gần `AnnotatedEssaySection`.
- i18n keys `en/vi common.json`.

### P4 — Golden smoke (khuyến nghị)
- Chạy `student-essay.md` qua pipeline mới (script tay, không harness), kiểm mắt band ~6.0 + 2 bảng xuất hiện + JSON hợp lệ.

## Files
- `apps/api/src/grading/grading.service.ts` (token, response_format)
- `packages/contracts/src/grading-contracts.ts` (schema)
- `apps/api/src/grading/grading-prompt-builder.ts` (prompt Task 2)
- `apps/web/src/app/components/grading-logic-analysis-section.tsx` (new)
- `apps/web/src/app/components/grading-sentence-corrections-section.tsx` (new)
- `apps/web/src/app/components/GradingResults.tsx` (compose)
- `apps/web/src/i18n/locales/{en,vi}/common.json` (labels)
- `apps/api/.env.example` (doc)
- tests: contracts + prompt-builder + web section tests

## Risks / rollback
- Blast radius model swap = toàn bộ grading. Rollback = đổi env `OPENAI_MODEL` về `gpt-4o-mini` (fallback đã verify khả thi).
- Strict schema regress Task 1 → mitigate theo counsel; giữ 2-attempt retry.
- Token cap cao → chi phí tăng (user chấp nhận, quality > cost).

## Unresolved
- Có render 2 khối trong email/PDF không (hiện web-only; ngoài scope P3).
