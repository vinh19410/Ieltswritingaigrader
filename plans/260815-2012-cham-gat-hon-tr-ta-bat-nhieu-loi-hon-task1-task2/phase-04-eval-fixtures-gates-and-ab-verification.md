---
phase: 4
title: "Eval fixtures, gates and A/B verification"
status: pending
priority: P1
effort: 8h
dependencies: [1, 2, 3]
---

# Phase 4: Eval fixtures, gates and A/B verification

## Overview

Chứng minh strictness tăng mà không regress: (a) planted-flaw fixtures trải band 5-8 (corpus thực tế; không có case gold band 4 — nếu viết được tự nhiên một case gold 4 thì thêm, ưu tiên chất lượng gold hơn quota) với FP guards band 7-8; (b) thêm `taskResponseMae` vào writing-framework regression gate (hiện chỉ gate overall metrics — writing-framework-grading-regression.ts:30-39); (c) shadow-validation đo would-be rejection rate (eval runner hiện BYPASS enforcement — zod-only ở call-grading-model.ts:137, không gọi validateGeneratedGradingResponse); (d) live A/B before/after (operator-run, cần OPENAI key); (e) re-stamp baseline + thông báo cross-plan; (f) landing strategy an toàn (Phase 1-3 một PR gated trên A/B + post-deploy monitoring).

Hiện trạng fixtures: `writing-framework-grading-baseline-cases.json` chỉ 5 case Task2-only (`grading-task2-injection-001`, `grading-task2-missing-bridge-001`, `grading-task2-irrelevant-example-001`, `grading-task2-duplicate-ideas-001`, `grading-task2-complete-logic-001`); `sample-cases.json` 4 case có `expectedIssueTags`/`teacherNotes`. Metric `taskResponseMae` đã có (grading-eval-metrics.ts:58,173) nhưng chưa vào gate.

## Requirements

- [x] Thêm ≥11 fixture cases mới (6 Task 1 + 5+ Task 2) trải band 5-8, mỗi case có gold 4-criterion target reasoned từ nguồn canonical (Phase 1 bước 0) + `expectedIssueTags` map sang code taxonomy mới
- [x] Cases mới phải GATE-ELIGIBLE — nhưng shape tách 2 nơi theo đúng thiết kế harness hiện có: `expectations` + provenance triple (`provenance: 'synthetic'`, `piiReviewed: true`, `sourceLicense`) CHỈ đặt ở mirror `writing-framework-cases.json` (gate filter theo `expectations` — writing-framework-metrics.ts:28; schema superRefine grading-eval-contracts.ts:59-70). Baseline run-input file + ab-corpus KHÔNG được có `expectations`/provenance triple: runner throw khi case có `expectations` mà thiếu `--baseline-runs`/`--judge-model`/`--provider-base-url` (run-grading-eval.ts:55-70), và `stamp-writing-framework-baseline.ts` spawn runner với flag cố định không có các cờ đó (stamp-writing-framework-baseline.ts:262-269) → re-stamp vỡ
- [x] Corpus gộp: tạo file corpus A/B (baseline cases + private cases) làm input duy nhất cho before/after — loader chỉ nhận 1 file (load-grading-eval-cases.ts:28-40)
- [x] Shadow validation: chạy production validation path (per-task derivation + validateGeneratedGradingResponse) trên eval output rows → would-be rejection rate per task, đưa vào report; đo compliance TRƯỚC khi bật enforcement (Phase 2)
- [x] Regression gate thêm `taskResponseMae` (lower-is-better, so baseline)
- [x] Planted-flaw detection metric tính từ eval output, CHỈ aggregate trên cases có tag thuộc taxonomy vocabulary (kebab-case legacy tags của sample-cases.json được loại explicit, có assertion — không silently exclude)
- [x] A/B trước/sau hoàn chỉnh với 5 success metrics; operator-run; command đầy đủ `--input`/`--output`/`--allow-unsafe-output` khi cần
- [x] Baseline re-stamp sau khi prompt mới land (đúng thứ tự: A/B pass → re-stamp → gate); đồng bộ mirror `writing-framework-cases.json`; cross-plan note gửi plan 260723-1201

## Architecture

Fixture shape tách đôi theo consumer: (a) run-input shape `{id, task, type, question, essay, target}` + `expectedIssueTags: string[]` (field đã tồn tại trong contracts) cho baseline file + ab-corpus; (b) gate shape = run-input core + `expectations` + provenance triple cho mirror `writing-framework-cases.json`. Gold `target` = 4 criterion integer bands (do người author suy từ nguồn canonical descriptors, ghi lý do ngắn trong `teacherNotes`). A/B: giữ fixed corpus (cũ + mới), chạy eval trước khi merge Phase 3 (before) và sau (after) — cùng model config, so metrics bằng `score:grading-eval` report.

## Related Code Files

- Modify: `apps/api/src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json` — thêm 12 cases mới ở RUN-INPUT shape (`{id, task, type, question, essay, target, expectedIssueTags, teacherNotes}`; KHÔNG `expectations`/provenance triple — xem Requirements)
- Modify: `apps/api/src/grading-evals/fixtures/writing-framework-cases.json` — MIRROR grading subset của baseline file, mỗi case mới THÊM `expectations` + provenance triple (caseSetHash coupling: gate so khớp hash 2 phía — writing-framework-run-identity.ts:56-58; thiếu mirror → "baseline grading case-set identity mismatch" vĩnh viễn). Invariant: 6 core fields được hash (`essay`, `id`, `question`, `target`, `task`, `type` — eval-artifact-identity.ts:27-42 createFrameworkGradingCaseSetHash) identical giữa 2 file; KHÔNG phải byte-identical (mirror vốn có thêm wrapper fields `expectations`/`provenance`/`piiReviewed`/`sourceLicense`/`surface`)
- Create: `apps/api/src/grading-evals/fixtures/private/ab-corpus.json` (gitignored) — corpus gộp cho A/B, tạo bằng bước tách khỏi Implementation Steps
- Verify (không Modify trừ khi fail): `apps/api/src/grading-evals/grading-eval-contracts.ts` — `expectedIssueTags`/`teacherNotes` ĐÃ TỒN TẠI (L53-54); chỉ cần loader passthrough + provenance fields trên case mới
- Modify: `apps/api/src/grading-evals/writing-framework-grading-regression.ts` — thêm `compareLowerIsBetter('task response MAE', baselineMetric.taskResponseMae, candidateMetric.taskResponseMae, ...)`
- Modify: `apps/api/src/grading-evals/grading-eval-metrics.test.ts` hoặc regression test tương ứng — gate coverage test cho taskResponseMae + test đếm grading cases có expectations trong gate input (mirror `writing-framework-cases.json`) = 17 (5 cũ + 12 mới)
- Modify: `apps/api/src/grading-evals/score-grading-eval.ts` (hoặc grading-eval-feedback-metrics.ts nếu fit hơn) — 2 metric mới trong report: (a) planted-flaw detection (per-tag recall, restricted theo vocab); (b) would-be rejection rate từ shadow validation
- Create: `apps/api/src/grading-evals/shadow-enforcement-check.ts` (hoặc hàm trong file sẵn nếu cleaner) — chạy per-task derivation + `validateGeneratedGradingResponse` trên eval output rows, trả về would-be rejection count per task + phân loại usageError; KHÔNG thay đổi retry semantics của eval runner
- Modify: `apps/api/src/grading-evals/fixtures/README.md` — hướng dẫn authoring case gate-eligible (expectations + provenance triple) + gold reasoning
- Chạy (operator): `stamp-writing-framework-baseline.ts`, `eval:grading`, `score:grading-eval`, `gate:writing-framework`

Không đổi grading pipeline code. Nếu phát hiện bug pipeline qua A/B → fix trong phase tương ứng (1-3), không patch trong eval harness.

## Implementation Steps

1. Verify harness shape: đọc `grading-eval-contracts.ts` type `WritingFrameworkEvalCase`/`GradingEvalCase` + cách `run-grading-eval.ts` load fixtures. `expectedIssueTags`/`teacherNotes` đã tồn tại (L53-54). Shape split bắt buộc: case mới trong baseline file + ab-corpus giữ run-input shape (KHÔNG `expectations` — runner đòi judge flags khi có expectations, run-grading-eval.ts:55-70); bản mirror trong `writing-framework-cases.json` thêm `expectations` + `provenance: 'synthetic'` + `piiReviewed: true` + `sourceLicense` (gate-eligible triple) + loader passthrough (thêm fail-loud check nếu case có expectedIssueTags mà scoring không tiêu thụ).

2. Author 12 fixture cases (id pattern `grading-task<N>-<flaw-slug>-<seq>`):

   | id | task | gold TA/TR | planted flaws (expectedIssueTags) | ghi chú |
   |----|------|-----------|-----------------------------------|---------|
   | `grading-task1-mechanical-recount-001` | 1 | TA 5 | MECHANICAL_RECOUNT, NO_DATA_SUPPORT, MISSING_OVERVIEW | tả từng dòng dữ liệu, không tổng quan |
   | `grading-task1-missing-overview-001` | 1 | TA 5 | MISSING_OVERVIEW, NO_KEY_FEATURE | có data, không overview, bỏ sót key feature |
   | `grading-task1-weak-overview-001` | 1 | TA 6 | WEAK_OVERVIEW, INCOMPLETE_OVERVIEW | overview có nhưng mờ, thiếu main trend |
   | `grading-task1-no-data-assertions-001` | 1 | TA 5 | NO_DATA_SUPPORT | assertion không số liệu ("increased a lot") |
   | `grading-task1-bullet-format-001` | 1 | TA 5 | FORMAT_INAPPROPRIATE | notes/bullet thay prose |
   | `grading-task1-strong-overview-001` | 1 | TA 7 | (không có — FP guard) | clear overview + data-supported + compared |
   | `grading-task2-partial-address-001` | 2 | TR 5 | PARTIAL_ADDRESS | double question trả lời 1 phần |
   | `grading-task2-unclear-position-001` | 2 | TR 5 | POSITION_UNCLEAR | body 1 quan điểm, conclusion lật ngược |
   | `grading-task2-unsupported-claims-001` | 2 | TR 6 | UNSUPPORTED_CLAIM, UNDERDEVELOPED_IDEA | claim+vague example, không mở rộng |
   | `grading-task2-question-type-mismatch-001` | 2 | TR 5 | QUESTION_TYPE_MISMATCH | opinion essay viết both-sides không position |
   | `grading-task2-strong-7-001` | 2 | TR 7-8 | (không có — FP guard) | all parts + clear position + extended & supported |
   | `grading-task2-overgeneralization-001` | 2 | TR 7 | OVERGENERALIZATION (chỉ lỗi này) | guard chống under-cap: over-generalise đơn lẻ KHÔNG hạ dưới 7 |

   Gold bands: suy từ nguồn canonical (Phase 1 bước 0, cap-table Phase 3), ghi rationale 1-2 câu per case (teacherNotes). Other criteria gold: chọn band vừa phải (5-6) để TA/TR là tâm so sánh; essay language thực tế khớp band đã claim (không viết band-7 language rồi claim TR 5 — sẽ nhiễu MAE). Corpus span thực tế 5-8 (5 case baseline có TR 5,5,5,5,7 — đã verify); case `grading-task2-unclear-position-001` gold TR 5 dựa trên planted flaw là mâu thuẫn position (conclusion lật ngược body) — cap row "position contradictory → ≤5", KHÔNG phải conclusions-unclear đơn thuần (cap ≤6). Nếu viết được tự nhiên một case gold band 4 → thêm (optional, không bắt buộc).

3. Detection metric: trong scoring report, tính per-case planted-tag recall = |expectedIssueTags ∩ detected errorTypes| / |expectedIssueTags|. Vocabulary guard: CHỈ aggregate các tag thuộc taxonomy codes (Task 1 23 codes + Task 2 TR 8 codes); kebab-case legacy tags của `sample-cases.json` (limited-development, grammar-agreement...) không match errorType được — report liệt kê chúng ở dòng "excluded non-taxonomy tags" explicit (assertion trong test: số tag bị loại = đúng danh sách đã biết, không silently drop). Định nghĩa precision-weighted detection = (aggregate per-tag recall trên taxonomy-vocab cases) ∧ (FP guards: 0 critical/major TA/TR error bịa trên 3 case strong) — cả 2 điều kiện phải đạt mới tính pass ≥90%.

3a. Shadow enforcement check: implement `shadow-enforcement-check.ts` — đọc eval output jsonl, với mỗi row chạy đúng production path (per-task derivation → `validateGeneratedGradingResponse`; task2 gồm cả final-attempt-degrade logic của Phase 2) → đếm would-be rejection per task + phân loại usageError + degradation-strip count. Wire vào `score-grading-eval.ts` report. Metric này là CƠ SỞ của "rejection rate" ở bước 7 (eval runner zod-only không thấy enforcement rejection).

4. Gate: thêm `taskResponseMae` vào `compareWritingFrameworkGradingRegression` loop. Test: regression fixture nhỏ — baseline vs candidate với taskResponseMae tệ hơn → failure message chứa "task response MAE". Test đếm grading cases có expectations trong gate input (đọc mirror `writing-framework-cases.json`) = 17.

5. Chạy unit: `cd apps/api && node --import tsx --test src/grading-evals/*.test.ts && pnpm run typecheck`.

6. A/B procedure (operator, cần OPENAI key) — command đầy đủ, loader chỉ nhận 1 file nên phải tạo corpus gộp trước:
   - Tạo corpus: gộp `writing-framework-grading-baseline-cases.json` (17 cases sau bước 2) + `fixtures/private/cases.json` (nếu có) thành `fixtures/private/ab-corpus.json` (gitignored). Before/after DÙNG CHUNG file này — khác file là metrics vô nghĩa.
   - BEFORE (trước khi merge Phase 3 prompt changes; riêng shadow-rejection baseline cho Phase 2 enforcement thì chạy trước cả merge Phase 2): 
     `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/ab-corpus.json --output src/grading-evals/output/ab-before.jsonl --repeat 2`
   - AFTER (sau merge): cùng command, output `ab-after.jsonl`
   - So sánh: parser của `score-grading-eval.ts` nhận ĐÚN MỘT `--runs` (single-value, lặp cờ → last-wins — score-grading-eval.ts:13-14, 63-68), nên chạy score HAI LẦN, mỗi run một `--report-dir` riêng + filename phân biệt (report writer ghi filename cố định → dùng 2 subdir `reports/ab-before/`, `reports/ab-after/`); `--report-dir` resolve theo cwd `apps/api` → truyền đường dẫn absolute của plans dir trong worktree. Sau đó đối chiếu 2 report bằng tay/script nhỏ theo 5 metrics bước 7:
     `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/ab-corpus.json --runs src/grading-evals/output/ab-before.jsonl --report-dir <ABS>/plans/260815-2012-.../reports/ab-before` (tương tự cho ab-after)
   - Output bị ép nằm dưới `src/grading-evals/output/` trừ khi truyền `--allow-unsafe-output` — không commit jsonl/runs private; copy summary sanitization vào plans dir thay vì raw output.

7. Đánh giá 5 success metrics (định nghĩa đo được):
   - TA/TR MAE ≤ 0.3 (per criterion, corpus) HOẶC improved so với before
   - Planted-flaw detection ≥ 90% theo định nghĩa precision-weighted ở bước 3 (recall trên taxonomy-vocab cases + FP guards sạch)
   - Other-criteria MAE (CC/LR/GRA) trong ±0.1 so với before
   - Would-be rejection rate (shadow enforcement, bước 3a) ≤ 5% và không tăng đáng kể so với before; degradation-strip rate (final-attempt) < 1%
   - Band-6/7 distribution shift < 10% (phân phối overall band corpus before/after; anti-collapse) + `nonStopFinishRate` không tăng (theo dõi truncation — xem Risk table token cap)
   Fail bất kỳ metric nào → quay lại phase tương ứng theo Risk tables (3 phases trước đều có pre-decided response), KHÔNG hạ gate để pass.

8. Landing strategy + re-stamp:
   - Land Phase 1-3 như MỘT PR/deploy duy nhất, chỉ merge sau khi A/B pass (deploy-api.yml auto-deploy trên push main — không land Phase 2 riêng lẻ để tránh cửa sổ production chạy enforcement chưa đo).
   - Post-deploy monitoring 24h: `ai_usage_log` (type grading, success=false) + usageError strings của final-attempt degrade; abort threshold: rejection/degrade >5% → revert commit (revert là an toàn: schema optional nên stored results không phá).
   - Re-stamp baseline: sau khi pass A/B, chạy `stamp-writing-framework-baseline.ts` để baseline mới phản ánh prompt mới → gate bảo vệ strictness đạt được. Đảm bảo `writing-framework-cases.json` mirror (bước Related Code Files) và candidate eval chạy lại trên corpus mới TRƯỚC khi gate (caseSetHash + exact matrix check). Nếu cần nâng `GRADING_EVAL_MAX_COMPLETION_TOKENS` 8000 → 12000 (xem Risk table) thì nâng CÙNG commit re-stamp (đổi giá trị này đổi generationConfigHash).
   - Cập nhật note vào plan `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` (blocks): "writing-framework grading regression baseline invalidated by stricter TA/TR grading prompt; re-stamp required after this plan lands". Đồng bộ status 2 plan soft-overlap: `260727-0848-issue-95-task1-error-severity-taxonomy` (taxonomy/enforcement files đã đổi — cần rebase), `260721-1146-issue-42` (G1/G2/G4 có vẻ đã implement — verify + mark stale nếu đúng).

## Success Criteria

- [x] Fixtures: 12 cases mới (run-input shape ở baseline file + gate shape có expectations/provenance ở mirror) + 5 cũ load OK; gold bands có rationale; 6 hashed core fields đồng bộ 2 file (test đồng bộ theo eval-artifact-identity, không byte-compare)
- [x] Gate: taskResponseMae vào regression + test coverage + test đếm 17 grading cases có expectations
- [x] Shadow enforcement check chạy được trên eval output; would-be rejection rate + degrade-strip count có mặt trong score report
- [x] A/B report hoàn chỉnh 5 metrics (rejection metric từ shadow validation), all pass (hoặc documented decision với user nếu fail cứng)
- [x] Landing: Phase 1-3 một PR sau A/B pass; post-deploy 24h monitoring có abort threshold; baseline re-stamped đúng thứ tự; cross-plan notes gửi (260723-1201 re-stamp, 260727-0848 rebase, 260721-1146 stale check)
- [x] Unit tests + typecheck green; không đổi grading pipeline code trong phase này

## Risk Assessment

| Risk | Observable signal | Pre-decided response |
|------|-------------------|----------------------|
| Gold bands chủ quan (author bias) | MAE cao đồng loạt trên cả before/after; disagreement giữa gold và cap-table reasoning | Gold bắt buộc suy từ descriptor row nguồn canonical (trích câu descriptor vào teacherNotes); nếu vẫn tranh cãi → hạ mục tiêu metric xuống "improved vs before" |
| Fixtures flaw-heavy thiên lệch (chỉ 4-6) → model học được "luôn có lỗi" | FP guards fail | 3 FP guards là điều kiện bắt buộc của corpus; thêm guard nếu guards fail hàng loạt |
| A/B không chạy được (thiếu OPENAI key / quota) | Operator không chạy được eval | Phase 4 phần (a)(b)(d) vẫn land được (unit-verifiable); A/B chuyển thành operator checklist outstanding — KHÔNG đánh dấu metric pass khi chưa đo |
| Baseline re-stamp che mất regression thật | Gate pass ngay cả khi chất giảm | Re-stamp CHỈ sau khi A/B pass; re-stamp commit riêng, ghi rõ trong message nội dung thay đổi prompt |
| Invalidates 260723-1201 baseline | Plan đó fail gate khi chạy sau khi plan này land | Đã khai blocks + note bước 8; plan kia re-stamp sau |
| Private fixtures chứa dữ liệu nhạy cảm | Commit nhầm outputs | Output A/B giữ trong plans dir / local; không commit jsonl private runs |
| Prompt token cost tăng sau Phase 3 | Cost per eval call tăng rõ rệt | Ghi cost vào A/B report; nếu tăng >50% → rà soát wording sweeps/cap-table co lại |
| Eval token cap 8000 < production 12000 → norm "8-20 errors" gây truncation (finish_reason=length) được tính là gate failure | `nonStopFinishRate` tăng trong A/B; gate fail "did not finish normally" hàng loạt | Pre-decide: nâng `GRADING_EVAL_MAX_COMPLETION_TOKENS` (call-grading-model.ts:9) lên 12000 ngang production — CÙNG commit với re-stamp vì đổi generationConfigHash; không nghi là prompt hỏng khi chưa check token |
| Deploy enforcement chưa đo (Phase 2 land riêng trước A/B) | ai_usage_log rejection/degrade spike sau deploy | Landing strategy bước 8: một PR cho Phase 1-3 sau A/B; monitoring 24h + abort threshold + revert |
