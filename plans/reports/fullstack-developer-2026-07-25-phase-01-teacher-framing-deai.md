# Phase 1 Implementation Report — Teacher framing loading + de-AI branding

## Executed Phase
- Phase: phase-01-start (Teacher framing loading + de-AI branding)
- Plan: plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email
- Status: completed

## Files Modified
- apps/web/src/i18n/locales/vi/submission.json (2 lines)
- apps/web/src/i18n/locales/en/submission.json (2 lines)
- apps/web/src/i18n/locales/vi/common.json (6 lines: fullTest.session x4, results.noResponseDescription, customQuestion.gradingCta)
- apps/web/src/i18n/locales/en/common.json (6 lines: same keys)
- apps/web/src/i18n/locales/vi/nav.json (tagline)
- apps/web/src/i18n/locales/en/nav.json (tagline)
- apps/web/src/i18n/locales/vi/auth.json (signUp.subtitle, landing.headline, features.grading.title, features.speed.desc)
- apps/web/src/i18n/locales/en/auth.json (same keys)
- apps/web/src/i18n/locales/vi/onboarding.json (choosePath.entryTest.desc)
- apps/web/src/i18n/locales/en/onboarding.json (same key)
- apps/web/index.html (title, meta description, og:title, og:description)
- README.md (tagline blockquote line only)
- docs/marketing-overview.md (Tagline row only)
- docs/project-overview-pdr.md (Tagline row only)
- apps/web/test/grading-teacher-framing-copy.test.ts (new, 13 tests)

Did not touch: terms.tsx, privacy.tsx, any API/contracts code, any non-tagline README/docs content.

## Tasks Completed
- [x] Overlay + Full Test + CTA loading copy → teacher-sent frame in VI/EN
- [x] SEO + nav/auth/onboarding de-AI
- [x] README + marketing docs tagline
- [x] Grep-clean + tests (see below)

## Key copy changes
- `submission.gradingInProgress`: VI = `Bài viết đang được gửi đến giáo viên`, EN = `Your essay is being sent to your teacher` (exact AC match). Hint kept 1-2 min framing.
- `fullTest.session.gradingTask1/2/gradingFullTest` + hint: teacher-sent frame both locales.
- `fullTest.results.noResponseDescription`: "gửi sang AI" → "gửi đến giáo viên" / "sent for AI grading" → "sent to your teacher for grading".
- `customQuestion.gradingCta`: "Đang chấm..." → "Đang gửi bài đến giáo viên..." / "Grading..." → "Sending your essay to your teacher...".
- `index.html`: title/meta/og de-AI'd, dropped false "30 giây" claim, replaced with teacher framing + honest "1-2 phút".
- `nav.brand.tagline`: "AI Chấm Bài"/"AI Grader" → "Giáo viên IELTS"/"IELTS Teacher".
- `auth.json`: signUp subtitle, landing headline, features.grading.title de-AI'd; features.speed.desc timing corrected from false "30 giây"/"30 seconds" to "1-2 phút"/"1-2 minutes".
- `onboarding.choosePath.entryTest.desc`: "AI đánh giá" → "giáo viên đánh giá" (both locales).
- README/marketing-overview/project-overview-pdr tagline: "AI-powered IELTS writing feedback, instantly" → "Expert IELTS Writing feedback, instantly".

## Tests Status
- Type check: N/A for touched files (JSON/HTML/MD only, not TS). `pnpm typecheck` in apps/web pre-existing FAILS due to unbuilt `@writebuddy/contracts` workspace package (missing `dist/index.js`) — verified via `git stash` that this failure predates this phase's changes; zero touched files appear in the error list.
- Unit tests (new + related): PASS — `node --import tsx --test test/grading-teacher-framing-copy.test.ts test/grading-advisory-disclaimer.test.ts` → 13/13 pass.
- Full web suite (`pnpm test`): 94/102 pass; 8 pre-existing failures, all `ERR_MODULE_NOT_FOUND` for `@writebuddy/contracts/dist/index.js` (same unbuilt-package root cause as typecheck) — reproduced identically with `git stash` before this phase's edits. Not a regression.

## Issues Encountered
- None — no file-ownership conflicts. Followed TDD: wrote `grading-teacher-framing-copy.test.ts` first (confirmed red), then implemented copy, then confirmed green.

## Grep-clean findings (out of file-ownership scope, NOT modified)
Two remaining user-facing "AI" marketing strings exist outside this phase's allowed file list:
- `apps/web/src/app/components/writebuddy-logo.tsx:57` — hardcoded wordmark tagline `"IELTS Writing AI"` (rendered in UI, not i18n-keyed).
- `apps/web/src/app/app-shell.tsx:76` — footer text `"AI-powered IELTS Writing assessment | Band scores calibrated to official IELTS criteria"`.

Excluded per plan: `apps/web/src/routes/privacy.tsx:30` (AI disclosure — DO-NOT-TOUCH, F6), `apps/web/src/app/components/admin-usage-dashboard.tsx:65` (admin surface, OK per plan), `apps/web/src/app/components/essay-annotation-view.tsx:21` (code comment, OK per plan), `apps/web/test/grading-result-print-report.test.tsx:37` (test fixture string, not user-facing).

## Next Steps
- Recommend a small follow-up task/phase to de-AI `writebuddy-logo.tsx` and `app-shell.tsx` footer (not in this phase's file-ownership list, so intentionally left untouched to avoid ownership violations).
- Phase 2+ (rewrite reliability, phonetic IPA, PDF email) are unblocked and independent of this phase's scope.

## Unresolved Questions
None.

Status: DONE
Summary: Teacher-framed grading overlay/Full Test/CTA copy (VI+EN) and de-AI'd index.html/nav/auth/onboarding/README/marketing docs tagline, all within file-ownership scope; added 13 new focused tests (TDD, red→green) plus verified 94/102 existing suite passes (8 pre-existing unrelated failures from unbuilt contracts package, confirmed via git stash before my changes).
