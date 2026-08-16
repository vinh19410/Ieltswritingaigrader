# Reviewer: issue #204 implementation

Date: 2026-08-16  
Plan: `plans/260816-1558-show-ipad-collocation-right-frame/`  
Scope: implementation (không review lại plan)

## Code Review Summary

### Scope
- Files: `apps/web/src/app/components/essay-submission/essay-submission-layout.ts` (new, 53), `apps/web/src/app/components/EssaySubmission.tsx`, `apps/web/test/essay-submission-layout.test.ts` (new, 63), `docs/design-guidelines.md` (+1)
- LOC: ~150 (helper+test mới + wiring nhỏ)
- Focus: pending/uncommitted vs `feat/204-ipad-collocation-right-frame` @ `5639cff` (branch = develop tip)
- Scout findings: consumer duy nhất `submit.$questionId.tsx`; exam pane Full Test độc lập; 122-size chỉ xảy ra nếu mount collo ≠ editor size — đã khóa 1 object `layout`

### Overall Assessment
Implementation khớp plan Decision + user lock. Helper thuần, 1 media query `lg`, mount + `defaultSize` cùng nguồn. Không thấy defect production. Kongming 22+78+22=122 không còn path.

**Score: 9.6 / 10**  
**critical_count: 0**  
**AUTO-APPROVE**

### Spec compliance

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 1 | Official ≥1024 → 3 cột, `#collocations` mount | PASS | `essay-submission-layout.ts:23-33`; `EssaySubmission.tsx:441-444` `layout.showCollocations` |
| 2 | Custom ẩn collo mọi width | PASS | helper `:24`; `isCustomQuestion` giữ `:144` `!selectedQuestion \|\| id === 'custom'` |
| 3 | Width <1024 chỉ editor | PASS | helper `:46-52`; `isLg ? 1024 : 1023` |
| 4 | Full Test exam pane không collo | PASS | `full-test-session.tsx` chỉ import payload type; pane 45/55; không `CollocationSuggestionsPanel` |
| 5 | Không ẩn collo `fullTestTask2Retry` | PASS | `EssaySubmission` không đọc flag; submit chỉ `enableSampleMode={fullTestTask2Retry !== true}` |
| 6 | `isXl` / `min-width: 1280px` khỏi `EssaySubmission.tsx` | PASS | grep 0; test source-read `:58-61` |
| 7 | Helper test Mini/Air/Pro × official/custom | PASS | 10-row matrix + sum 22+56+22 / 22+78 / 100 |
| 8 | Pattern `getProductDeviceGuardState` | PASS | pure fn + object args + node:test + source-read consumer |
| 9 | Không đổi DeviceGuard / minSize / AuthGuard / contracts | PASS | guard 768/1280 nguyên; minSize 15/40/15; không AuthGuard; `packages/contracts` không đụng |
| 10 | editorDefaultSize AND panel mount dùng helper | PASS | một `layout` cho `showGuide` / `showCollocations` / 3 `defaultSize`. Không ternary 56/78/100 sót |
| 11 | Docs 1 dòng sau grading `lg` | PASS | `design-guidelines.md:41`; DeviceGuard `:39` nguyên |

### Critical Issues
Không.

### High Priority
Không.

### Medium Priority
Không.

### Low Priority
Không (checklist suppress “assertion could be tighter”). Source-read không khóa chuỗi `getEssaySubmissionLayout` + `layout.showCollocations`; static read đã chứng minh. Không bắt thêm test.

### Edge Cases Found by Scout
- Dependents: chỉ `/_fullscreen/submit/$questionId` mount `EssaySubmission`. Exam pane không đi qua helper.
- Retry Task 2 → cùng layout submit. Collo hiện trên iPad ≥1024. **Intended** (user lock).
- `fallback-*` + `isCustomQuestion=false` → 3 cột + generic collo (query `enabled=false`). **Intended** (giữ predicate).
- `isLg ? 1024 : 1023` collapse width. Helper 1 ngưỡng 1024 → output ≡ matrix. Comment `:293` đúng.
- Không `autoSaveId` trên `ResizablePanelGroup` → `defaultSize` áp mỗi mount.
- CSR `useMediaQuery` đọc `matchMedia` lúc init — không SSR flash.
- GET collo public/gen-on-miss nở cohort iPad: ngoài scope; cùng path `xl` cũ.
- FAB 225px @1024: red-team reject; không reopen.

Verified non-issues: DeviceGuard không đổi; minSize không đổi; không AuthGuard.

### Positive Observations
Một `layout` object = hết class lỗi 122. Extract đúng chỗ, không abstraction thừa.

### Recommended Actions
1. Ship. Không blocker.
2. Optional sau merge: QA tay Chrome 1024 / 1180 (phase-02 Clerk redirect). Chỉ mở follow-up ratio nếu Mini không gõ nổi — **không** ẩn guide.

### Pre-Landing Review
Pre-Landing Review: No issues found.

Pass 1 (CRITICAL): không XSS/CSRF/injection/race/authz mới. Không endpoint mới.  
Pass 2 (INFORMATIONAL): không dead code; magic 1024/22/56/78 nằm helper constants; test cover matrix + invariant.

### Metrics
- Type Coverage: helper thuần, không `any`. `tsconfig` include `src` (helper typecheck được; `test/` vốn ngoài tsconfig — pre-existing).
- Test Coverage: helper 100% line/branch (tester `--experimental-test-coverage`). EssaySubmission JSX không execute — source-read + static review.
- Linting Issues: 0 thấy trong diff (không `any`, không eslint-disable mới).
- Tester cùng ngày: layout 12/12; `@writebuddy/web test` 157/157; `typecheck` exit 0. Session này không re-exec shell (tool không có Bash); đối chiếu source với output tester — khớp.

### Plan follow-up
- Phase 1/2: `plan.md` đánh Completed. YAML phase file vẫn `status: todo` (metadata, không phải thiếu code).
- Phase-02 QA tay checkbox vẫn mở (Clerk). Không block AC code.
- Docs impact: minor — 1 dòng guidelines. Không changelog/architecture.

### Unresolved Questions
- QA Mini Safari / FAB overlap đã làm chưa? Không ảnh hưởng AUTO-APPROVE (ngoài unit; user không khóa Safari bắt buộc).
