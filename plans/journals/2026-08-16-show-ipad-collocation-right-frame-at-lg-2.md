---
title: Show iPad collocation right frame at lg
date: 2026-08-16
summary: "Hạ breakpoint collocation xl→lg 1024; helper+tests; ship beta #204"
---

# Show iPad collocation right frame at lg

## What happened
Issue #204: iPad Mini/Air/Pro landscape thấy writing guide nhưng mất panel Collocations vì gate `isXl` 1280. Extract `getEssaySubmissionLayout`, `EssaySubmission` chỉ còn `isLg` 1024, mount + defaultSize cùng helper (22/56/22). Tests matrix Mini/Air/Pro + source-read xóa `isXl`. Một dòng `docs/design-guidelines.md`.

## Decision
Giữ `isCustomQuestion`, ratio 22/56/22, không AuthGuard, không ẩn collo trên Full Test retry. Red-team security/prewarm/fallback predicate reject vì đảo lock #204 hoặc đụng API sẵn có. Skip bump `package.json` — repo version qua release commit.

## Evidence
Web 157/157, typecheck OK, cook review 9.6 / pending 0 Critical. Playwright QA Clerk hết hạn → sign-in.

## Next steps
PR beta vào develop, review-pr, merge, watch CI.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
