# Project Overview and PDR

Last updated: 2026-05-23

## Overview

IELTS Writing AI Grader is a client-only prototype for grading IELTS Writing Task 1 and Task 2 essays. The current repo is a Vite + React SPA built from a Figma Make export. It shows the full product story in the UI, but the underlying grading, progress, and pricing flows are still mock/demo implementations.

## Product Goal

- Let a learner paste an IELTS essay and get immediate feedback.
- Present band scores across the four IELTS criteria.
- Surface recurring errors and targeted practice drills.
- Show a subscription story for both students and educators.

## In Scope Today

- Essay submission form for Task 1 and Task 2 prompts.
- Mock grading result view.
- Static progress dashboard.
- Local drill exercises with answer feedback.
- Static pricing cards for B2C and B2B plans.

## Out of Scope Today

- Backend grading service.
- User authentication.
- Persistence or history storage.
- File upload processing.
- Payments or checkout.
- LMS, SSO, or enterprise integrations.
- Real analytics pipeline.

## Primary Users

- IELTS learners who want quick feedback on writing.
- Teachers or tutors who want a future batch-review workflow.
- Product/design stakeholders reviewing the demo experience.

## Functional Requirements

| ID | Requirement | Status |
| --- | --- | --- |
| FR1 | User can enter an IELTS prompt and essay text | Implemented |
| FR2 | User can switch between Task 1 and Task 2 | Implemented |
| FR3 | App generates a grading result after submit | Implemented, mock only |
| FR4 | App shows scores for the four IELTS criteria | Implemented, mock only |
| FR5 | App shows example errors and practice drills | Implemented, static data |
| FR6 | App shows plan cards for B2C and B2B | Implemented, static data |

## Non-Functional Requirements

| ID | Requirement | Target |
| --- | --- | --- |
| NFR1 | Fast local startup | Vite dev server |
| NFR2 | Clear UI on desktop and mobile | Current design should remain responsive |
| NFR3 | Simple code path | Keep client state shallow |
| NFR4 | No hidden production claims | Docs and UI must stay honest about mock behavior |

## Acceptance Criteria For This Repo

- README explains the prototype nature of the app.
- Docs reflect that grading is mock-based.
- Architecture docs match the real entry path and component tree.
- Deployment docs do not promise a live backend or hosted service.

## Current Gaps

- `generateMockGrading` is nondeterministic because it uses `Math.random`.
- `App.tsx` stores grading state with `any`.
- Progress and drill screens are not derived from submitted essays.
- `vite.config.ts` references `src/assets`, but no asset folder exists yet.
- Package-manager choice is ambiguous because `npm` commands exist but `pnpm-workspace.yaml` is also present.

## Open Questions

- Should the next product step be a real grading API or a richer offline prototype?
- Should the repo standardize on `npm` or `pnpm` before more work lands?
- Are the B2B plans only a placeholder, or should they be kept as part of the product story?
