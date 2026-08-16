# Reviewer: show iPad collocation right frame

Date: 2026-08-16
Plan: `plans/260816-1558-show-ipad-collocation-right-frame/`
Role: Fact Checker + Assumption Destroyer + Scope Auditor
Tier: Light (plan review, no lint/build/test)

## Verdict

Plan không cook được như viết. AC Full Test tự mâu thuẫn với retry path. Mitigation prewarm là giả. Test matrix không chứng minh wiring.

## Findings

### 1. AC Full Test vs retry → EssaySubmission — Critical
Phase: plan Acceptance Criteria + Out of Scope; phase-01 "Không sửa Full Test"
Exam pane (`full-test-session.tsx`) không mount `EssaySubmission`. Retry Task 2 (`full-test-results.tsx:81-88`) navigate `/submit/:id?fullTestTask2Retry=true` — consumer duy nhất của `EssaySubmission`. Hiện Air/Mini `isXl=false` nên retry không có collo. Hạ xuống `lg` → cả cohort iPad thấy panel. `enableSampleMode` đã special-case retry; collo thì không. AC "Full Test không có panel" và "không đụng Full Test" không đồng thời thỏa.

### 2. "Prewarm đã có" sai với production — High
Phase-01 risk + phase-02 "prewarm đã có. Không block ship."
`assertLocalOnlyRun()` ném khi `NODE_ENV=production`. Không cron. GET `/collocations` = `getOrGenerateSuggestions`. Version `2026-08-15-v1`. Panel lỗi → "Gợi ý chung". QA local (DB có cache) ≠ first-open iPad prod.

### 3. Test Mini/Air/Pro là phantom — High
Phase-01 step 2: `width: isLg ? 1024 : 1023`. Phase-02 matrix 1133/1180/1194/1366 không bao giờ chạy trên production. Source-read `isXl` optional. Helper xanh + quên xóa `isXl` = AC 3 cột fail nếu QA tay bị skip.

### 4. `isCustomQuestion` ≠ official — High
Gate copy `!selectedQuestion || id === 'custom'`. Query/sample loại `fallback-*`. `questions.tsx:32-34` + `revision-flow.test.ts:36-46` đưa fallback vào `/submit/fallback-*`. Sau plan: Mini/Air 3 cột + generic collo. AC chỉ official vs custom — thiếu hàng thứ 3.

### 5. FAB đè panel 225px — Medium
`GlobalFeedbackFab` `fixed bottom/right` trên `/submit`. 22% của 1024 ≈ 225px. Label "Góp ý"/"Feedback". QA 1024 không check overlap. "Thấy frame" vẫn tick dù đáy panel bị che.

### 6. Goal "mọi iPad landscape" vs Split View — Medium
DeviceGuard: landscape 768–1023 = `supported`. Split View / Stage Manager <1024 = 1 cột. Out of scope thừa nhận; Goal 1 / issue body không. User landscape 2/3 Air vẫn "mất frame".

### 7. GET collo public + gen AI — Medium
Controller không AuthGuard. Global throttle 60/60s. Security section "Không đổi auth/API" bỏ qua việc mở gen cho cả cohort iPad cold-cache.

### 8. QA Chrome DevTools optional Safari — Medium
Bug là iPad Safari. Phase-02: Mini Safari optional. Chrome 1024 `pointer: fine`, không chrome Safari, không keyboard landscape. Ratio 22/56/22 bị khóa sau QA giả.

## Scout

- `EssaySubmission` chỉ import từ `submit.$questionId.tsx`
- Exam pane 2 cột riêng, không collo
- Retry/revision/fallback đều vào cùng component
- Không `autoSaveId` trên ResizablePanel — defaultSize áp lại mỗi mount
- Claim dòng `EssaySubmission` 100–101 / 144 / 293 / 322 / 437: đúng

## Validation log plan

Claim 10/10 VERIFIED. Thiếu: retry path, prewarm local-only, fallback, FAB, test/prod width collapse.

## Recommended before cook

1. Sửa AC: "exam pane only" **hoặc** `hideCollocations` khi `fullTestTask2Retry`
2. `showCollocations` dùng cùng predicate với `canFetchSampleEssay` (loại fallback)
3. Helper API boolean `isLg` **hoặc** truyền `window.innerWidth`; source-read `isXl` bắt buộc
4. Gạch "dựa prewarm"; AC nêu rõ cold-cache = skeleton/generic; QA 1 câu hỏi chưa cache
5. QA bắt buộc Mini Safari + check FAB
6. Goal 1 thu hẹp: fullscreen, width trong matrix, không Split View

## Unresolved

- Full Test retry trên iPad: có được phép hiện collo không? Plan vừa cấm đụng vừa AC cấm panel.
- Prod Mongo đã có `collocationSuggestions.version === 2026-08-15-v1` cho phần lớn đề chưa? Plan giả định có; code không chứng minh.

Status: DONE
Summary: Plan fact về layout hiện tại đúng; assumption load-bearing về Full Test, prewarm, và test matrix sai. Không cook đến khi gỡ contradiction AC.
Concerns/Blockers: Finding 1 Critical — AC Full Test không thỏa được với scope hiện tại.
