---
title: "Logic Analysis Redesign plan + GitHub issue #170"
date: 2026-08-11
summary: "Planned 3-col logicAnalysis redesign + optional flawType field, published issue #170"
---

# Logic Analysis Redesign plan + GitHub issue #170

## What happened

Scouted Stitch export `stitch-exports/logic-analysis-redesign/` — design yêu cầu 3-cột ngang (Current Logic | Problem | Recommended Logic), numbered badge, arrow connectors, optional "flaw type" tag. Current UI (`grading-logic-analysis-section.tsx`) render 2-col grid, 3 stacked blocks/card.

Analyzed contract + API prompt via scout: `logicAnalysisItemSchema` (grading-contracts.ts:168) có 3 fields, Task 2-only, prompt builder ở grading-prompt-builder.ts:155-171 sinh keyword chains ("A → B → C"). Không có count cap cho logicAnalysis (intentional).

User quyết: thêm field `flawType` (optional, 8-label taxonomy) + scope chỉ component logic-analysis.

## Decision

- 3 phases: (1) contract + API prompt thêm flawType, (2) frontend 3-col redesign, (3) tests + verification.
- `flawType: z.string().optional()` — backward-compat với existing data.
- Fixed 8-label taxonomy (Slippery Slope, Overgeneralization, ...) thay vì free-form — consistent UI + LLM dễ pick.
- Map Stitch dark palette sang project shadcn tokens (destructive #d4183d, primary #030213).
- Xóa `lg:col-span-2` (code hygiene, GradingResults flex-col container).
- Kongming advice: GO. Biggest risk = LLM ignore flawType → Phase 3 smoke test.

## Next steps

- `/ak:cook plans/260811-2021-logic-analysis-redesign` để implement.
- Watch LLM compliance trong Phase 3 smoke test.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
