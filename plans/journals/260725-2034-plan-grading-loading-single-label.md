# Grading loading single-label — plan session

**Date**: 2026-07-25 20:34
**Severity**: Low
**Component**: Web grading loading UX (`GradingInProgressOverlay`, Full Test session)
**Status**: Resolved (plan locked; cook pending)

## What Happened

`/ak:plan --github --fast` cho follow-up trivial: loading overlay khi chấm điểm chỉ còn **một** câu VI:

> Bài viết đang được gửi đến giáo viên. Vui lòng không tắt màn hình hoặc đóng trang.

Plan: `plans/260725-2033-grading-loading-single-label/`. Scout nhanh lộ ra sự thật khó chịu — `GradingInProgressOverlay` đã đúng copy (`submission.gradingInProgressHint`); gap chỉ nằm ở Full Test.

## The Brutal Truth

Đây là classic "scope creep disguised as inconsistency". Teacher framing đã ship (`plans/260725-1139-…`); phần loading vẫn để Full Test tự vẽ dual-line với `gradingFullTest` + `gradingFullTestHint` ("1-2 phút…") — copy khác hẳn overlay dùng chung. Cảm giác như nửa feature: essay path sạch, Full Test vẫn nói chuyện riêng. May mà `--fast` + scope reduction thắng được bản năng "rewrite mọi grading string".

## Technical Details

| Surface | State |
|---------|-------|
| Essay / custom / questions via `GradingInProgressOverlay` | OK — chỉ `t("gradingInProgressHint")` |
| `full-test-session.tsx` khi `isSubmitting` | **Bug UX**: hai dòng, hint khác |
| Button CTAs (`gradingInProgress`, `customQuestion.gradingCta`) | Out of scope |

Canonical source: `submission.json` → `gradingInProgressHint` (VI/EN). EN đối ứng hiện có: `Your essay is being sent to your teacher. Please keep this screen open.`

## What We Tried / Rejected

- Đổi copy hàng loạt mọi key grading → **rejected** (YAGNI; overlay essay đã đúng)
- Custom dual-line → single-line markup trong Full Test → **rejected** (duplication)
- Touch button CTA labels → **rejected** (không phải overlay)

## Root Cause

Full Test session không reuse component overlay đã chuẩn hóa sau teacher-framing rewrite. Dead i18n keys `fullTest.session.grading*` vẫn sống vì UI và test còn assert dual-line path.

## Decisions (locked)

1. Reuse `GradingInProgressOverlay` trong `full-test-session`
2. Dọn dead keys `fullTest.session.grading*` + cập nhật tests
3. Giữ nguyên button CTAs
4. Mode: fast, scope reduction; GitHub issue + label `ready to review`

## Lessons Learned

- Verify surface trước khi plan rewrite — "loading copy wrong" có thể chỉ là **một** consumer lệch.
- Prefer reuse existing overlay over parallel markup; dead i18n keys là smell của incomplete migration.

## Next Steps

1. Review/approve GitHub issue (`ready to review`)
2. Cook: `/ak:cook plans/260725-2033-grading-loading-single-label/plan.md`
3. Verify: overlay essay + Full Test = 1 câu; `pnpm --filter @writebuddy/web test` liên quan pass

**Docs impact**: none until cook lands user-visible copy change (then i18n/UX note nếu docs hiện mô tả loading copy).
