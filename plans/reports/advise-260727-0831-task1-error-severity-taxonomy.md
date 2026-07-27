# Advise — Task 1 error severity + taxonomy for actionable grading feedback

Date: 2026-07-27 | Type: advise (advisory only, no code changed)

## Input

Requirement điều chỉnh chấm điểm Task 1:
- Chỉ ra lỗi từng tiêu chí theo 4 mức: nghiêm trọng / trung bình / ít nghiêm trọng / lỗi nhỏ.
- Chấm sát band descriptor. Lỗi nhóm nghiêm trọng→trung bình **không lặp** giữa các tiêu chí.
- Mỗi lỗi highlight phải giải thích theo band descriptor + **bắt buộc câu viết lại** đúng yêu cầu đề Task 1.
- Tuyệt đối không giải thích chung chung.

## Scout findings (verified in code)

| Thứ | Vị trí | Trạng thái |
|---|---|---|
| Band descriptors 4–9, cả 4 tiêu chí | `apps/api/src/grading/grading-prompt-builder.ts:3-41` | đã nhúng trong prompt |
| Branch Task 1 (`Task Achievement`, sub-criteria, paragraph label có `overview`) | `grading-prompt-builder.ts:157-387` | đã có |
| Task 1 chart guidance (single-year → comparison, multi-year → trend, subject variety) | `grading-prompt-builder.ts:131-138` | đã có |
| `errors[].examples[]`: `text`/`correction`/`explanation`/`criterion`/`instructorGuidance`/`ieltsSuggestion` | `packages/contracts/src/grading-contracts.ts:92-109` | **không có severity** |
| `instructorGuidance`, `ieltsSuggestion` | cùng file | **optional** → model được phép bỏ |
| Dedupe lỗi | `apps/api/src/grading/grading-error-normalization.ts:11-27` | chỉ theo normalized span, **không xử lý lặp cross-criterion** |
| UI tab theo tiêu chí + highlight char-offset | `apps/web/src/app/components/grading-results-inline-errors-section.tsx`, `essay-annotation-view.tsx:50-138` | có, **chưa có severity sort/badge** |
| Shared result schema | `packages/contracts/src/shared-submission-contracts.ts:26-28` | có `.strict()` → field mới phải update cùng lúc |
| Eval harness (band MAE, quote-alignment, vocab presence) | `apps/api/src/grading-evals/` | có, + private teacher-scored baseline |
| Model runtime | `grading.service.ts:110`, `grading-openai-runtime.ts:3-5` | `gpt-4o-mini`, 8000 tokens, `json_object`, timeout 60s, `maxRetries: 0` |
| Calibration hiện tại | `docs/codebase-summary.md:31`, `docs/project-roadmap.md:100-101` | accepted-by-exception dù fail score/quote gate |

## Reframing (user confirmed)

**Problem:** Feedback Task 1 nêu lỗi nhưng học viên đọc xong không biết sửa gì. Nguyên nhân code: `instructorGuidance`/`ieltsSuggestion` optional nên model bỏ được; `criterion` do model tự tag → cùng câu đếm ở nhiều tiêu chí; không có severity → list phẳng, không ưu tiên.

**Requirements:**
1. Thêm severity 4 mức + `errorType` chọn từ taxonomy cố định.
2. Taxonomy Task 1 map 1-1 loại lỗi → tiêu chí → severity mặc định. Draft từ descriptor có sẵn, user hiệu đính.
3. Lỗi nghiêm trọng+trung bình không xuất hiện lại ở tiêu chí khác.
4. Mọi lỗi nghiêm trọng/trung bình bắt buộc câu viết lại + giải thích neo descriptor; không đạt → reject, không im lặng.
5. Coverage adaptive theo band: ≤6 chỉ nghiêm trọng+trung bình; ≥6.5 phủ cả 4 mức.
6. Nâng model riêng cho Task 1 + nới timeout.
7. UI nhóm/sắp theo severity trong tab tiêu chí.

**Goals:** học viên Task 1 biết sửa câu nào, sửa thành gì, vì sao theo descriptor, theo thứ tự ưu tiên.

**Non-goals:** Task 2; breaking schema redesign; backfill kết quả cũ; half-band.

**Constraints:** chỉ ship nếu band MAE + quote-alignment không tệ hơn baseline hiện tại trên private fixtures; schema mới optional để kết quả đã lưu vẫn parse.

## Verdict

Requirement đúng hướng nhưng nhắm lever phụ. Cái làm feedback chung chung **không phải** thiếu 4 mức severity — mà là `instructorGuidance`/`ieltsSuggestion` đang optional nên model hợp lệ khi bỏ trống, và không có gì check `correction` có khác `text` hay không. Severity + taxonomy là lớp tổ chức + chống lặp (đáng làm, và là cách duy nhất biến "không lặp giữa tiêu chí" thành sự thật), nhưng thứ trực tiếp chữa cái đau là **enforcement**.

Điểm hai: "không lặp giữa các tiêu chí" **không thể** giao cho prompt. Model tuân ~80-90% và không ai biết lần nào trượt. Taxonomy 1-1 biến việc này thành bất biến kiểm chứng bằng code.

## Nên làm

**Taxonomy là single source of truth, không phải văn bản trong prompt.**
File `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`, entry: `{ code, criterion, defaultSeverity, descriptorAnchor, viLabel }`. Dùng cho cả 3 việc: sinh prompt, validate response, map severity ở UI. Nếu chỉ nằm trong prompt thì code không enforce được.

**Enforce ở `GeneratedGradingResponseSchema`, KHÔNG ở `gradingResponseSchema`.**
Chi tiết quan trọng nhất về backward-compat: `gradingResponseSchema` là thứ đọc lại từ `grading_results`; thêm required field ở đó = hỏng toàn bộ kết quả đã lưu. Enforcement chỉ áp lên schema output AI (`grading-contracts.ts:205-214`) qua `superRefine`, chỉ khi `task === 'task1'`:
- `severity ∈ {critical, major}` → `correction`, `instructorGuidance` non-empty.
- `correction` phải khác `text` sau normalize (chống copy nguyên câu — đường genericness lọt lưới hiện nay).
- `errorType` thuộc taxonomy; `criterion` **derive từ `errorType`**, không đọc từ model.

Update `sharedGradingResultSchema` cùng commit — có `.strict()`, field mới sẽ vỡ trang shared.

**Chống lặp ở post-process, không ở prompt.**
Nâng `grading-error-normalization.ts:11-27`: key theo span, giữ **một** entry severity cao nhất. Vì `criterion` derive từ `errorType`, cùng câu không thể vào 2 tiêu chí trừ khi model gán 2 `errorType` khác nhau — rule "severity cao thắng" xử lý. Test được bằng unit test thuần, không gọi model.

**Coverage adaptive: filter ở server, không nhờ model tự kiềm chế.**
Band do chính response đó sinh ra → "nếu bạn chấm ≤6 thì chỉ báo lỗi nặng" là quy tắc tự tham chiếu, model tuân không đều, không test được. Thay vào: model luôn báo đủ, server dùng `overallBand` (`grading-band-scores.ts`) lọc `minor/low` khi band ≤6. Deterministic, đổi ngưỡng không chạm prompt. Giá: sinh token rồi bỏ — chấp nhận được vì đã chọn nâng model.

**Model riêng Task 1 + hạ tầng chịu được.**
`OPENAI_MODEL_TASK1` env riêng (không đổi model chung — Task 2 ngoài scope). Bắt buộc kèm: nới `timeout: 60_000` → 90–120s, `maxRetries: 1` (`grading-openai-runtime.ts:3-5`). Enforcement mới làm tăng schema-reject; giữ `maxRetries: 0` = mọi lần model quên `instructorGuidance` thành lỗi trắng cho học viên. Đây là điều kiện kèm của quyết định nâng model, không phải scope creep.

**Eval: thêm metric cho đúng thứ vừa hứa.**
`grading-eval-metrics.ts` hiện chỉ MAE + quote-alignment. Thêm: rewrite-presence rate ở severity cao, cross-criterion duplicate rate, severity stability (2 lần cùng bài).

## Không nên làm

- **Đừng đổi model và siết prompt cùng một commit.** Gate là "không tệ hơn baseline"; nếu MAE xấu đi mà 2 thay đổi đi cùng, không biết do đâu, mất một vòng bisect trên chính baseline đã accepted-by-exception. Hai commit, hai lần đo.
- Đừng để severity là free-text. Enum, có thứ tự so sánh.
- Đừng nhét rule chống lặp vào prompt rồi coi là xong. Prompt là gợi ý; taxonomy + dedupe là bảo đảm.
- Đừng backfill kết quả cũ. Lỗi lịch sử thiếu `severity` → UI nhóm trung tính, như cách `criterion` đang xử lý mềm ở `essay-annotation-view.tsx:70-72`.
- Đừng bỏ `.strict()` của shared schema cho nhanh.
- Đừng mở rộng sang Task 2 dù prompt builder dùng chung.

## Có thể hiệu quả hơn (effort-to-impact)

1. **`response_format` `json_object` → `json_schema` strict** (`grading.service.ts:110`). Effort rất thấp, giảm trực tiếp reject rate mà enforcement sinh ra. Làm cùng lúc với enforcement.
2. Cắt `improvedEssayCollocations` 10 → 6. Dự phòng nếu eval cho thấy chạm 8000 token.
3. Gộp `instructorGuidance` + `ieltsSuggestion` thành một field neo descriptor nếu UI hiển thị na ná — ít token, ít chỗ viết chung chung.

## Lộ trình

- **Phase 1 — taxonomy + schema, không đổi model.** Draft taxonomy từ descriptor `grading-prompt-builder.ts:3-41`, user hiệu đính. Thêm `severity`/`errorType` optional, derive `criterion`, upgrade dedupe, filter theo band. Unit test dedupe + filter (không gọi model).
- **Phase 2 — enforcement + strict json_schema.** `superRefine` chỉ Task 1. Chạy eval → số đo của prompt+validation.
- **Phase 3 — nâng model Task 1.** Env riêng, nới timeout, `maxRetries: 1`. Chạy eval lại → delta thuộc model. **Gate ở đây.**
- **Phase 4 — UI + docs.** Sort/badge severity trong tab tiêu chí đã có; cập nhật docs grading + `.env.example`.

## Benefits

- "Không lặp giữa tiêu chí" thành bất biến code, test được, không phụ thuộc model.
- Severity ổn định giữa các lần chấm vì neo taxonomy tĩnh, không phải suy luận model.
- Học viên có thứ tự ưu tiên + mỗi lỗi nặng có câu viết lại cụ thể.
- Không phá kết quả đã lưu, không cần migration.

## Trade-offs

- Phải hiệu đính ~20–30 entry taxonomy một lần; draft suy từ descriptor, không từ kinh nghiệm chấm thật → severity mặc định gần như chắc chắn cần sửa.
- Taxonomy cố định sẽ bỏ sót lỗi lạ. Cần `errorType: 'other'` severity thấp + theo dõi tần suất; `other` cao = taxonomy thiếu.
- Chi phí/latency Task 1 tăng (quyết định của user); rủi ro timeout đã xử bằng nới timeout + 1 retry.
- Coverage filter server-side sinh token rồi bỏ — kém tối ưu chi phí, đổi lấy deterministic.
- Gate "không tệ hơn baseline" có thể block ship dù feedback tốt hơn thật, nếu model mới dịch band. Lúc đó là quyết định recalibrate của user.

## Work checklist

- [ ] Draft `task1-error-taxonomy.ts` (code, criterion, defaultSeverity, descriptorAnchor, viLabel) từ descriptor có sẵn; gửi user hiệu đính
- [ ] Thêm `severity` (enum) + `errorType` optional vào `grammarErrorExampleSchema`
- [ ] Update `sharedGradingResultSchema` (`.strict()`) cho field mới
- [ ] Derive `criterion` từ `errorType` ở server; bỏ tin `criterion` model trả
- [ ] Upgrade `grading-error-normalization.ts`: dedupe theo span, giữ severity cao nhất
- [ ] Filter coverage theo `overallBand` (≤6: bỏ minor/low) ở post-process
- [ ] Sinh phần prompt Task 1 từ taxonomy (không hardcode lần hai)
- [ ] `superRefine` Task 1: severity cao ⇒ `correction` + `instructorGuidance` non-empty, `correction ≠ text`
- [ ] `response_format` → `json_schema` strict
- [ ] Unit test: dedupe, band-filter, derive criterion, superRefine reject cases
- [ ] Thêm 3 metric vào `grading-eval-metrics.ts`
- [ ] Chạy eval sau Phase 2, ghi số
- [ ] `OPENAI_MODEL_TASK1` env + nới timeout + `maxRetries: 1`
- [ ] Chạy eval sau Phase 3, so baseline → gate
- [ ] UI: sort + badge severity trong tab tiêu chí
- [ ] Cập nhật `docs/` grading + `.env.example`

## Success metrics

| Metric | Target | Đo bằng |
|---|---|---|
| Rewrite-presence ở severity critical+major | 100% | eval metric mới |
| `correction == text` (copy nguyên câu) | 0% | eval metric mới |
| Cùng span ở ≥2 tiêu chí | 0 case | unit test + eval |
| Severity stability (2 lần cùng bài) | ≥90% trùng | eval chạy đôi |
| Band MAE private baseline | ≤ baseline hiện tại | `eval:grading` |
| Quote-alignment rate | ≤ baseline hiện tại | `eval:grading` |
| `errorType: 'other'` | <10% tổng lỗi | eval metric mới |
| Schema-reject rate Task 1 | <2% | log grading service |
| p95 latency Task 1 | < timeout mới | eval latency |
| Kết quả lịch sử parse lại | 100% | test replay `gradingResponseSchema` |

## Unresolved questions

1. Ngưỡng band cho coverage: user nói "4–6" và "6–8", chồng nhau ở 6. Giả định `overallBand ≤ 6.0` = tập trung, `≥ 6.5` = phủ hết. Cần xác nhận.
2. Model cụ thể cho Task 1? Repo đã tham chiếu `gpt-5.4-mini` ở judge — dùng cái đó hay khác?
3. Private teacher-scored baseline hiện có pass gate không? Docs ghi accepted-by-exception; cần số hiện tại mới định nghĩa được "không tệ hơn".
4. Lỗi nhỏ ở band ≤6 nên ẩn hẳn hay hiện dạng list gọn có thể mở?
