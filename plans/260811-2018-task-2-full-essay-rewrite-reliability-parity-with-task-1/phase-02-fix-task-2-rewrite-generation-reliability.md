---
phase: 2
title: "Fix Task 2 rewrite generation reliability"
status: pending
priority: P1
effort: "1-1.5d"
dependencies: [1]
---

# Phase 2: Fix Task 2 rewrite generation reliability

## Overview

Tăng tỷ lệ generate+persist rewrite Task 2 thành công bằng stack ưu tiên: **repair code extraction → prompt recenter → collocation repair quality (nếu data) → gate soften gen-mode data-driven → extra repair chỉ khi residual**. Không gỡ collocation hard-gate. Không rollback alignment #141.

## Requirements

- Functional: framework repair instructions map đúng structure codes kể cả khi input là reason-string từ `parseGeneratedRewriteResponse`.
- Functional: prompt Task 2 giảm xung đột ceiling (word band an toàn, body sentence prefer mid-range, alignment “realize substance, fit 300”).
- Functional: nếu top mode = collocation_mismatch — repair prompt liệt kê **missing phrases**; optional post-process chỉ align `topicCollocations[].phrase` sang substring essay (không mutate essay body).
- Functional: gate soften **chỉ** `generationMode` và **chỉ** khi Phase 1 data ủng hộ (vd max gen 320 mirror floor 210; body gen 4–8).
- Non-functional: giữ `REWRITE_WALL_BUDGET_MS = 90_000`; collocation public contract vẫn đúng 10 verbatim; Task 1 path không đổi hành vi (trừ shared repair extractor nếu dùng chung — regression test).
- Non-functional: không thêm LLM call ngoài initial+repair hiện có trừ khi residual sau prompt/mapper và data đòi +1 repair trong budget.

## Architecture

```
generateValidatedGradingRewrite
  → buildFullEssayRewritePrompt (Task 2: body framework + alignment block)
  → model JSON
  → parseGeneratedRewriteResponse(enforceFramework: true)
       fail → issues/reason with codes
  → repair callModel(previousIssues)
       MUST extract bare structure codes before describeWritingStructureRepairs
  → persist fullEssayRewrite + 10 collocations + upgraded bands on success
```

### Fix order (lock after Phase 1; default if sparse logs)

1. **Repair mapper (ship luôn):** extract codes `word_over_max|word_under_min|body_sentence_count|introduction_sentence_count|overall_sentence_count|empty_paragraph|role_mismatch|...` from reason strings before `describeWritingStructureRepairs`.
2. **Prompt recenter Task 2:**
   - Target words **260–290** (tránh mép 250/300).
   - Body: prefer **5–6** sentences; hard 4–7 giữ nếu chưa nới gate.
   - Alignment: realize substance, do not expand past 300 / body ceiling.
   - `TASK_2_BODY_FRAMEWORK`: 2 ideas nhưng không bắt buộc 3 bước đầy đủ mỗi idea khi chạm ceiling.
3. **Collocation (if top mode):** inject missing phrase list into repair; optional phrase realign from essay text.
4. **Gate soften gen-only (data-driven):**
   - dominant `word_over_max` → gen max **320** (product copy still 250–300).
   - dominant body >7 → gen bound **4–8**.
5. **+1 repair attempt:** only after 1–2 and residual framework/collocation fails; still inside 90s wall.

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` — code extraction; Task 2 prompt recenter; collocation missing-phrase repair text.
- Modify: `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` — only if extractor belongs here (`describeWritingStructureRepairs` input contract).
- Modify (data-driven): `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts` — generationMode bounds only.
- Modify (optional residual): `apps/api/src/ielts-writing-framework/validated-writing-generation.ts` or rewrite-generation wrapper — second repair only if approved by data.
- Modify (optional collocation): `apps/api/src/grading/grading-generated-rewrite-response.ts` — phrase realign helper path if chosen.
- Tests: `grading-rewrite-prompt-builder` tests, structure validator tests, rewrite generation/parse tests.

## Implementation Steps

1. Implement structure-code extraction + unit tests with **real** parser reason strings.
2. Update Task 2 rewrite system/user prompt for word target + body prefer + alignment fit-300.
3. If Phase 1 collocation-dominant: add missing-phrases repair lines; consider safe phrase realign.
4. Apply gen-mode gate soften only if Phase 1 stop rule met after steps 1–2.
5. Re-run focused API rewrite/structure tests; optional live Task 2 smoke sample.
6. Document final knobs chosen (what softened vs not) in phase notes / report.

## Success Criteria

- [ ] Repair from framework reason-string emits specific shorten/body instructions (assert in unit test).
- [ ] Task 2 prompt contains safer word target / body prefer / fit-300 alignment guidance.
- [ ] Top Task 2 failure mode from Phase 1 addressed by corresponding fix layer.
- [ ] Collocation hard-gate semantics unchanged (still 10 verbatim or reject).
- [ ] Task 1 rewrite unit/smoke path green.

## Risk Assessment

- **Over-soften structure → eval/framework drift:** signal = sample/eval structure gates fail. Response: gen-mode only; keep non-gen product floors; reverse soften if Task1/eval break.
- **Prompt recenter insufficient:** signal = fail rate flat after mapper+prompt. Response: escalate to data-driven gen bounds then +1 repair — not collocation gate removal.
- **Phrase realign wrong substring:** signal = nonsense collocations. Response: only exact-case-insensitive substring match; no auto-invent phrases.
