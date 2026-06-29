---
title: "Fix inline error quote matching"
status: pending
priority: P1
created: 2026-06-29
---

# Fix Inline Error Quote Matching

## Overview
- Submitted essay content reaches the results screen and feeds `GradingResults`.
- Inline cards show `Không tìm thấy trong bài` when `EssayAnnotationItem.matched` is false.
- Current matcher exact-searches a whitespace-normalized quote inside a whitespace-normalized essay.
- API accepts `errors[].examples[].text` as any string, so AI can return truncated or non-verbatim text.

## Root Cause
- Prompt asks for a short quote but does not require verbatim contiguous essay text.
- API validates schema only, then persists AI error examples unchanged.
- Frontend cannot safely highlight quotes that contain ellipses, punctuation drift, or text copied from the question.

## Implementation
1. Add shared quote alignment helper in `packages/contracts`.
2. Use it in API after schema validation to keep only error examples whose text can be aligned to the submitted essay.
3. Tighten grading prompt: `examples[].text` must be exact contiguous text copied from the essay, no ellipses.
4. Use the same helper in the web annotation model so existing saved results can recover safe matches.
5. Keep schema shape unchanged.

## Verification
- Add regression coverage for exact, whitespace, ellipsis, punctuation/case drift, and true miss cases.
- Run contracts build/typecheck, API typecheck/build, web typecheck/build.
- Run browser or project-native frontend verification if available.

## Risks
- Too-loose matching could highlight the wrong span.
- Mitigation: no fuzzy edit-distance matching; only exact or safe normalized substring alignment.

## Success Criteria
- False `Không tìm thấy trong bài` no longer appears for alignable essay quotes.
- New API grading results contain inline error text copied from the essay.
- True non-existent quotes remain unmatched or are filtered from persisted API results.

## Unresolved Questions
- None.
