# Brainstorm: Sample Essay Mode Switch

**Date:** 2026-06-28
**Status:** Approved — ready for planning

---

## Problem Statement

Trang bài làm (`submit.$questionId`) cần một cơ chế cho phép user xem bài mẫu ngay trong giao diện nhập bài, mà không cần navigate ra ngoài. User có thể toggle on/off để tham khảo rồi quay lại bài của mình.

---

## Requirements

- Switch toggle trên top bar của `EssaySubmission`, chỉ hiện khi `selectedQuestion?.sampleSections?.length > 0`
- Toggle ON: snapshot user content → auto-fill sections với sample content → read-only mode
- Toggle OFF: restore user content từ snapshot
- Submit button disabled khi đang ở sample mode
- Question change: reset về user mode
- Scope: chỉ preselected question, không áp dụng cho custom mode

---

## Approaches Evaluated

| Approach | Verdict |
|----------|---------|
| Backend/API extends contract (`sampleSections`) | ✅ Chosen |
| Hardcode frontend map | ❌ Không scale |
| Separate `/questions/:id/sample` endpoint | ❌ Over-engineered |

---

## Final Solution

### Contract (`packages/contracts`)
Thêm `sampleSections?: Array<{ id: string; content: string }>` vào `WritingQuestion` response type.

### Backend
Populate `sampleSections` khi return question data.

### Frontend — 3 files

**`writing-questions.ts`**
- Thêm `sampleSections?: Array<{ id: string; content: string }>` vào `WritingQuestion` interface

**`structured-essay-form.tsx`**
- Thêm `readOnly?: boolean` prop
- Pass xuống `<Textarea disabled={readOnly} />` với styling phù hợp

**`EssaySubmission.tsx`**
- `isSampleMode: boolean` local state
- `userSectionsSnapshot: useRef<EssaySection[]>([])` để preserve user content
- Toggle logic: ON → snapshot → fill sample; OFF → restore snapshot
- Switch component trên top bar (conditional render)
- Submit disabled khi `isSampleMode`

---

## Risks

- `sampleSections[].id` phải khớp với `getDefaultSections()` section IDs (`introduction`, `body1`, `body2`, `conclusion`) — cần validation/mapping
- Backend cần seed sample data — nếu empty, switch không hiện (graceful degradation OK)

---

## Files to Touch

| File | Change |
|------|--------|
| `packages/contracts/src/grading-contracts.ts` | Extend WritingQuestion type |
| `apps/api/src/grading/grading.service.ts` (or question resolver) | Populate sampleSections |
| `apps/web/src/app/components/writing-questions.ts` | Add sampleSections to interface |
| `apps/web/src/app/components/essay-submission/structured-essay-form.tsx` | Add readOnly prop |
| `apps/web/src/app/components/EssaySubmission.tsx` | Switch UI + toggle logic |
