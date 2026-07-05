---
title: "Auto lazy improved essay with collocation highlights"
type: "brainstorm-report"
created: "2026-07-04T19:39:00+07:00"
skill: "ck:brainstorm"
status: "approved-design"
---

# Auto Lazy Improved Essay With Collocation Highlights

## Summary

Replace result-side `Từ vựng đáng học` with an auto lazy `Bài viết cải thiện` section. Main grading result must render first. Improved essay generation starts after result is available and must not block score, criteria, inline errors, or result navigation.

Final direction: keep rewrite/collocation out of synchronous grading. Use the existing rewrite endpoint pattern, extend response with 10 collocations derived from the improved essay, then highlight those phrases inside the improved essay UI.

## Codebase Findings

| Area | Current fact |
| --- | --- |
| Result UI | `GradingResults` renders paragraph feedback, vocabulary enhancements, and improved essay sections in one shared surface for normal, saved, and Full Test results. |
| Vocabulary | `vocabularyEnhancements` is generated in the main grading prompt and shown as `Từ vựng đáng học`. |
| Rewrite | `Bài viết cải thiện` already has an authenticated on-demand endpoint and cached persistence. |
| Paragraph analysis | `Phân tích từng đoạn văn` is a separate UI component, so can be hidden without deleting backend data. |
| Full Test | Task 1 and Task 2 results both pass through shared `GradingResults`, so the lazy feature can cover both tasks by changing the shared component. |

## Requirements

| Requirement | Decision |
| --- | --- |
| Expected output | Result page auto lazy-loads `Bài viết cải thiện`; no manual generate button needed by default. |
| Coverage | Normal result, saved submission detail, Full Test Task 1, Full Test Task 2. |
| Blocking behavior | Score/criteria/errors render first; rewrite/collocation loading happens below and independently. |
| Vocabulary replacement | Remove/stop showing `Từ vựng đáng học`; use collocations derived from improved essay instead. |
| Collocation shape | `phrase`, `phonetic`, `meaningVi`; no example sentence. |
| Highlighting | Highlight each collocation phrase in the improved essay text. |
| Quota | Do not charge quota for rewrite/collocation generation while product is free-all. |
| Paragraph analysis | Hide `Phân tích từng đoạn văn` only on UI; keep data contract/backend for now. |

## Problem-First Notes

The proposed UI change points to a product problem: learners do not need a separate generic vocabulary drill right after grading; they need a better version of their own essay and reusable collocations anchored in that better essay.

Success means learners can scan the result quickly, then see a concrete improved essay and 10 reusable collocations without waiting longer for the main grade.

## Options Evaluated

| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| Keep current grading response and rename vocabulary | Fastest UI-only change | Still blocks grading; collocations not derived from improved essay | Reject |
| Add rewrite + collocations to grading prompt | One API call | High timeout/token risk; violates non-blocking requirement | Reject |
| Auto lazy endpoint after grading | Preserves fast result; reuses existing rewrite cache path; fits Full Test shared UI | Needs contract/API/UI changes | Recommended |

## Final Design

Use an additive response contract:

```ts
type ImprovedEssayResponse = {
  fullEssayRewrite: string
  collocations: Array<{
    phrase: string
    phonetic: string
    meaningVi: string
  }>
}
```

Implementation shape:

1. Contracts: add collocation item schema to rewrite response; keep old `fullEssayRewrite` compatibility if needed.
2. API: extend rewrite prompt/service to return improved essay plus exactly 10 collocations from that improved essay.
3. API quota: remove quota guard from rewrite endpoint or mark it zero-cost.
4. Persistence: cache `fullEssayRewrite` plus `improvedEssayCollocations` in `grading_results`.
5. Web query: use TanStack Query keyed by `submissionId`; enabled when result has `submissionId`.
6. UI: auto-load inside `GradingFullEssayRewriteSection`, show loading skeleton/status inside section only.
7. UI: render improved essay with highlighted collocation phrases and a compact list/table of 10 collocations below.
8. UI: remove `GradingVocabularyEnhancementsSection` from the result surface.
9. UI: hide `GradingParagraphFeedbackSection` from `GradingResults`; do not delete component/data yet.

## Acceptance Criteria

- Main result appears without waiting for improved essay generation.
- `Bài viết cải thiện` starts lazy loading by default when `submissionId` exists.
- Normal result, saved detail, Full Test Task 1, and Full Test Task 2 all use the same behavior.
- Rewrite endpoint does not reduce daily quota.
- Response returns exactly 10 collocations with `phrase`, `phonetic`, `meaningVi`.
- Collocation phrases are visibly highlighted in the improved essay when matched.
- `Từ vựng đáng học` no longer appears on result UI.
- `Phân tích từng đoạn văn` no longer appears on result UI, but stored data remains compatible.
- Cached rewrite/collocations replay without another OpenAI call.
- Typecheck/package checks pass; focused API tests cover cached and first-generation responses.

## Risks

| Risk | Mitigation |
| --- | --- |
| Collocation phrase not found in rewrite due casing/punctuation | Case-insensitive matching; render unmatched collocation in list only. |
| Auto-load duplicates calls in Full Test desktop/mobile layouts | TanStack Query key by `submissionId`; rely on cache/dedupe. |
| Rewrite endpoint currently returns plain text | Use JSON response format or robust parser; validate with shared schema. |
| Old saved submissions lack collocation cache | Lazy endpoint can generate on first view from stored essay. |
| Highlight markup splits text awkwardly | Use token-safe text segment rendering, not raw HTML. |

## Recommended Next Step

Move to implementation directly or create a short `/ck:plan` first. Because this touches shared contract, API prompt/service, quota guard, persistence, and common result UI, a short implementation plan is safer than an unplanned patch.

## Unresolved Questions

None.
