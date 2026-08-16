# Red-team re-run — Execution-readiness gate

- Ngày: 2026-08-15
- Worktree: `feat/197-stricter-tr-ta-grading` @ `7f4c4df0` (= base develop, merge-base khớp — không có code drift từ branch movement)
- Phạm vi: drift check file:line · mâu thuẫn nội bộ chưa giải · execution blockers. KHÔNG re-adjudicate 15 findings trong bảng disposition plan.md ( section "Red Team Review").

## 1. Drift check — kết quả

Worktree HEAD = `7f4c4df0` = đúng commit plan viết chống lại. Toàn bộ tham chiếu file:line verify trực tiếp contre code hiện tại:

| Tham chiếu plan | Kết quả |
|---|---|
| grading-prompt-builder.ts L4-18 (2 descriptor blocks), L44-71 (SCORING_CALIBRATION_RULES), L59 (cap line), L138 (TASK_1_FEEDBACK_GUIDANCE guard), L197-229 (buildTask1ErrorInstruction), L257 (call site), L388-392 (criterion routing), L393 ("up to 10" #1), L465-466 (`<optional for Task 2>` template), L491-492 ("up to 10" #2 + rule line) | KHỚP hết |
| grading.service.spec.ts:201 (`/up to 10 distinct, genuine error examples/`) | KHỚP (thực tế L201-203, L205 — xem finding 3) |
| call-grading-model.ts:137 (zod-only, không gọi validateGeneratedGradingResponse), :9 (`GRADING_EVAL_MAX_COMPLETION_TOKENS = 8000`) | KHỚP — lưu ý file nằm ở `apps/api/src/grading-evals/` (plan không ghi nhầm path, chỉ không kèm thư mục) |
| grading-rewrite-prompt-builder.task2-prompt-snapshot.json tồn tại | KHỚP |
| grading-error-normalization.ts L41-86 (dedupe), L98-118 (applyTask1ErrorCriterionDerivation) | KHỚP |
| grading-response-validation.ts L172-193 (derivation + enforcement call), L196-218 (sanitizer final-attempt degrade precedent) | KHỚP |
| grading.service.ts L255-257 (pipeline per-task; call thật ở L256 trong prepareGradingErrors L251-258) | KHỚP |
| task1-error-taxonomy.ts: 17 entries hiện có; helpers L171/L181; OTHER L153-159 | KHỚP (17+6=23 ✓) |
| contracts: enforcement task2 branch no-op với errors[] (chỉ logicAnalysis + sentenceCorrections rồi return); grammarErrorExampleSchema errorType/severity optional | KHỚP |
| Eval harness: writing-framework-grading-regression.ts:30-39 (chỉ gate overall); grading-eval-metrics.ts:58,173 (taskResponseMae), 247-274, 282-334, nonStopFinishRate:48/163; writing-framework-metrics.ts:28 (filter expectations); grading-eval-contracts.ts:53-54, 59-70; load-grading-eval-cases.ts:28-40 (loader 1 file); writing-framework-run-identity.ts:56-58 (case-set identity) | KHỚP |
| Fixtures: baseline file đúng 5 case Task2-only TR 5,5,5,5,7; sample-cases.json 4 case kebab-case tags; mirror 16 case | KHỚP |
| UI: essay-annotation-view.tsx L82-89 soft-parse undefined severity/errorType → badge-less | KHỚP |
| Scripts/CI: eval:grading, score:grading-eval, gate:writing-framework, baseline:writing-framework, root typecheck, deploy-api.yml push main paths apps/api/** | KHỚP |

## 2. Contradiction sweep — kết quả

Đã re-read plan.md + 4 phase files, đối chiếu chéo: số codes (23/8), bảng severity 3 chiều vs severity từng code (Phase 1 6 codes + Phase 2 8 codes — suy lại hết theo bảng, không lệch), dependency phases (frontmatter = bảng plan.md), cap rows Phase 3 vs taxonomy, FP guards (3 case), band span 5-8, thứ tự A/B → re-stamp → gate, "17 = 5 cũ + 12 mới" (hợp lệ VỚI ĐIỀU KIỆN expectations nằm ở mirror — xem finding 1). Không phát hiện mâu thuẫn nội bộ mới ngoài các findings dưới.

## 3. Findings

| # | Finding | Severity | Evidence | Disposition đề xuất |
|---|---------|----------|----------|---------------------|
| 1 | Phase-4 yêu cầu case mới "đầy đủ shape gate-eligible" (expectations + provenance triple) ngay trong `writing-framework-grading-baseline-cases.json` sẽ làm VỠ cả 2 luồng chạy: (a) A/B command bước 6 — runner throw ngay tại arg validation vì corpus có case mang `expectations` → đòi `--baseline-runs` (không tồn tại stamped artifact cho ab-corpus) + `--judge-model` + `--provider-base-url`; (b) re-stamp bước 8 — `runSourceBaseline` spawn runner với flag CỐ ĐỊNH (không có judge/baseline/provider flags) → throw, không có CLI override. Thiết kế repo hiện tại chứng minh intent: 5 case cũ trong baseline file KHÔNG có expectations, bản copy trong mirror CÓ — expectations là gate-input concern, không phải run-input concern | **Critical** | run-grading-eval.ts:53-65 (needsBaseline/needsJudge checks); stamp-writing-framework-baseline.ts:260-279 (fixed spawn flags); phase-04 Related Files ("thêm cases mới (đầy đủ shape gate-eligible)" vào baseline file) + bước 6 ("17 cases sau bước 2" merge vào ab-corpus); diff thực tế 2 fixture file: mirror copies có thêm surface/expectations/provenance/piiReviewed/sourceLicense mà baseline copies không có | **Accept** — sửa phase-4: expectations + provenance triple CHỈ đặt trong mirror `writing-framework-cases.json`; baseline file + ab-corpus giữ run-input shape (không expectations). "Test đếm 17" đếm trên mirror (5 cũ đã có expectations + 12 mới = 17, vẫn đúng). Đây là hướng duy nhất khả thi: thêm flags không救 được stamp path |
| 2 | Command so sánh A/B bước 6 dùng 2 cờ `--runs` (`--runs ab-before.jsonl --runs ab-after.jsonl`) nhưng parser của score-grading-eval là single-value Map (last-wins) → lệnh chạy OK nhưng report chỉ chứa ab-after, KHÔNG có so sánh before/after. Ngoài ra: report writer ghi filename CỐ ĐỊNH (grading-eval-report.md) → chạy score 2 lần vào cùng report-dir sẽ overwrite report before; và `--report-dir plans/...` chạy qua `pnpm --filter @writebuddy/api` resolve theo cwd apps/api (README precedent dùng `../../plans/...`) → sẽ tạo `apps/api/plans/...` sai chỗ | Medium | score-grading-eval.ts:13-14 (SCORE_VALUE_FLAGS) + 63-68 (parse, Map last-wins); write-grading-eval-report.ts:23-27 (mkdir reportDir + fixed filenames); fixtures/README.md:26 (precedent `--report-dir ../../plans/...`) | **Accept** — viết lại bước so sánh: 2 lần chạy score riêng (mỗi bên 1 report-dir riêng, path `../../plans/...`), diff 2 report bằng tay/script |
| 3 | Phase-3 Modify list cho grading.service.spec.ts chỉ nêu L201, nhưng L202 ("fewer than 10 real issues"), L203 ("never invent, pad"), L205 ("1-2 examples each") cũng assert đúng chuỗi wording sẽ bị thay ở L393/L491 — và grep bước 8 (`"up to 10\|no clear overview"`) KHÔNG bắt được các chuỗi này. Mở rộng của disposition #10 với evidence mới | Low | grading.service.spec.ts:201-205; phase-03 Related Files (chỉ "L201") + bước 8 grep pattern | **Accept** — mở rộng Modify list thành L201-203 + L205, thêm grep patterns "fewer than 10 real issues", "never invent, pad", "1-2 examples each" |
| 4 | Invariant "grading cases trong 2 file byte-identical" (phase-04 Related Files) đã SAI ngay tại base commit: bản copy 5 case cũ trong mirror có thêm 5 wrapper fields (surface/expectations/provenance/piiReviewed/sourceLicense) mà baseline file không có. Cái thật sự load-bearing là 6 core fields được hash trong createFrameworkGradingCaseSetHash. Áp dụng nguyên văn byte-identical (copy wrapper fields vào baseline file) chính là trigger của finding 1 | Low | eval-artifact-identity.ts:28-40 (hash chỉ gồm essay/id/question/target/task/type, filter surface); field-diff baseline vs mirror (5 fields chỉ có ở mirror); phase-04 Related Files (invariant byte-identical) | **Accept** — diễn đạt lại invariant: "6 core fields (essay/id/question/target/task/type) identical giữa 2 file; wrapper gate fields chỉ nằm ở mirror" |

## 4. Verdict

**FAIL** — 1 Critical mới (finding 1) cần sửa plan trước khi cook: phase-4 phải tách rõ gate-input shape (mirror, có expectations) khỏi run-input shape (baseline file + ab-corpus, không expectations), nếu không cả A/B lẫn baseline re-stamp đều throw ở bước đầu tiên.

Findings 2-4 là sửa wording/thủ tục, chỉnh cùng một lần edit plan.

Không có finding nào phủ nhận 15 findings trong bảng disposition — toàn bộ vẫn đứng nguyên với code hiện tại.
