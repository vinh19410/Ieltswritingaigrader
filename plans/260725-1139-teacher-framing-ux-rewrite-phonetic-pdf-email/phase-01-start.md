---
phase: 1
title: "Teacher framing loading + de-AI branding"
status: completed
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Teacher framing loading + de-AI branding

## Overview

Replace grading loading copy with teacher-delivery wording and remove AI from user-facing slogans, titles, SEO, and README tagline so the product reads as a personal IELTS teacher.

## Requirements

- Functional: VI overlay primary = `Bài viết đang được gửi đến giáo viên`; EN = `Your essay is being sent to your teacher`. Update Full Test / custom CTA strings to the same frame.
- Functional: Remove AI wording from `index.html` title/meta/og, nav tagline, auth landing/signup, onboarding entry desc, Full Test no-response copy, README tagline.
- Non-functional: Keep advisory disclaimer wording already approved (no AI). Do not invent new legal claims that WriteBuddy is a human teacher — frame as “giáo viên” product voice only.
- Expansion: Update `docs/marketing-overview.md` and `docs/project-overview-pdr.md` tagline rows to match (evergreen marketing surface).

## Architecture

Copy-only + static HTML. No API. Overlay reads `submission.gradingInProgress` / `gradingInProgressHint`; Full Test uses `common` keys; custom CTA uses `common` / `customQuestion` keys.

## Related Code Files

- Modify: `apps/web/src/i18n/locales/vi/submission.json`, `en/submission.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`, `en/common.json` (`gradingTask1/2`, `gradingFullTest`, `gradingCta`, `noResponseDescription`)
- Modify: `apps/web/src/i18n/locales/{vi,en}/nav.json`, `auth.json`, `onboarding.json`
- Modify: `apps/web/index.html`
- Modify: `README.md` (tagline only)
- Modify: `docs/marketing-overview.md`, `docs/project-overview-pdr.md` (tagline / elevator)
- **DO-NOT-TOUCH:** `apps/web/src/routes/terms.tsx`, `apps/web/src/routes/privacy.tsx` (keep AI/OpenAI disclosure — F6)
- Test: add/adjust i18n snapshot or string assertion tests if repo already has them (`apps/web/test/grading-advisory-disclaimer.test.ts` pattern)

## Implementation Steps

1. Update `submission.gradingInProgress` VI/EN to teacher-sent wording; keep hint about 1–2 minutes / keep screen open.
2. Align Full Test + custom CTA keys to teacher frame (not bare “Đang chấm…”).
3. Replace AI inventory from research Priority 1–3 (index.html, nav, auth, onboarding, no-response). Align meta timing away from false “30 giây” toward “phản hồi nhanh” / 1–2 phút consistency.
4. Update README + marketing/PDR tagline; scrub high-traffic “AI-powered” marketing docs only.
5. Grep `apps/web` for remaining **marketing** AI strings; **exclude** terms/privacy. Code comments / admin OK.
6. Run web typecheck + focused copy tests.

## Todo

- [x] Overlay + Full Test + CTA loading copy
- [x] SEO + nav/auth/onboarding de-AI
- [x] README + marketing docs tagline
- [x] Grep-clean + tests

## Success Criteria

- [x] Overlay shows teacher-sent message in VI/EN.
- [x] `rg` on `apps/web/src/i18n` + `index.html` finds no Priority-1/2 AI marketing strings.
- [x] README tagline has no “AI-powered”.

## Risk Assessment

- SEO CTR drop for “AI IELTS” queries — accepted under EXPANSION; mitigate with “chấm bài IELTS Writing” keywords retained.
- Legal: teacher voice is framing only; terms/privacy retain AI disclosure; never claim human Cambridge examiner.
