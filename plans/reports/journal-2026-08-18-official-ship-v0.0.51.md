# Journal report — official ship v0.0.51

**Date:** 2026-08-18  
**Role:** engineering-diarist  
**Journal:** `plans/journals/260818-1906-ship-232-task2-sentence-corrections-ui-suppression.md`  
**CLI:** `ak journal create` + `ak journal validate` OK  
**AgentWiki:** skipped

Ship develop → main **v0.0.51** (issue #232): Task 2 result UI **ẩn bảng sentence corrections** — display-only. Gate `GradingSentenceCorrectionsSection` sau `question?.task !== "task2"` (fail-open) tại `GradingResults.tsx`, render site duy nhất cho 5 surface (live, submission detail, admin detail, shared view, Full Test panels). Data vẫn generate/persist/feed vào full-essay rewrite.

Commits: **bea4a4d** (gate UI), **ef619df** (docs +1 câu), **e0e9e93** (guard test source-composition mới — regex guard cũ không bắt được gate removal). Version root `0.0.50 → 0.0.51`.

Gate: typecheck clean; **1359/1359** unit (web 202, contracts 120, api 1037); guard focus **5/5**. Review pre-landing **0 critical / 4 informational**.

## Unresolved questions

- Product-intent (đã surface trong PR, chờ owner): admin view strip `fullEssayRewrite` by policy + shared view không rewrite cache → Task 2 giờ **neither table nor rewrite**. Chấp nhận hay cần fallback?
- 3 informational còn lại của review: theo PR, không code change cửa sổ này.
