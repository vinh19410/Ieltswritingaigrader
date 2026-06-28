# Brainstorm: Submission History Feature

## Problem Statement
Users who submit essays for grading cannot review their past attempts for a given question. The data (essays + grading_results) is already persisted in MongoDB but no retrieval API or UI exists.

## Requirements
- **Entry points**: inline summary (last 3) on submit page + dedicated history page
- **Display**: full detail view — scores, essay content, AI feedback
- **Scope**: per-question history + global "My Submissions" page
- **Auth**: authenticated users only (Clerk)
- **Pagination**: 10 per page
- **No comparison**: simple chronological list, click to view detail
- **Navigation**: sidebar "My History" item + contextual links from question pages

## Data Strategy
- Existing collections: `essays` (userId, content, question, task, type, wordCount, submittedAt) + `grading_results` (userId, essayId, scores, gradedAt)
- **Change**: add `questionId` to essay doc on new submissions
- **Legacy fallback**: match by question text for old data without questionId
- No new collections needed — join essays + grading_results by essayId

## API Design (NestJS `submissions` module)

| Endpoint | Auth | Response |
|----------|------|----------|
| `GET /submissions?page&limit` | Yes | Paginated list items |
| `GET /submissions/question/:questionId?page&limit` | Yes | Filtered by questionId |
| `GET /submissions/:submissionId` | Yes | Full essay + grading result |

List item shape: `{ essayId, questionSnippet, questionId?, task, type, overallBand, subScores, submittedAt }`
Detail shape: `{ essay: full content, gradingResult: full scores + errors/feedback, submittedAt, gradedAt }`

## Web Routes

| Route | Component | Notes |
|-------|-----------|-------|
| `/submissions` | SubmissionHistoryList | Global paginated list |
| `/submissions/$submissionId` | SubmissionDetailView | Reuses GradingResults component |
| `/submit/$questionId` (existing) | +RecentAttemptsInline | Last 3 attempts, "View all" link |

## Contracts Changes
- Add optional `questionId: string` to `EssaySubmission` schema
- New types: `SubmissionListItem`, `SubmissionDetail`, `PaginatedResponse<T>`

## Implementation Considerations
- Reuse existing `GradingResults` component for detail view
- Index on `essays` collection: `{ userId: 1, questionId: 1, submittedAt: -1 }` for efficient per-question queries
- Index on `essays` collection: `{ userId: 1, submittedAt: -1 }` for global history
- Grading service must pass `questionId` through when creating essay doc

## Risks
- Legacy essays lack `questionId` — text-match fallback may break if question text was edited after submission
- Mitigation: one-time backfill script to populate questionId on existing essays by matching question text to writing_questions collection

## Success Criteria
- User can see past attempts inline on submit page (last 3)
- User can browse full paginated history globally and per-question
- Clicking a history item shows complete essay + grading feedback
- Navigation accessible from sidebar and question context

## Next Steps
- Create implementation plan with phases: contracts → API module → web routes → inline component → navigation
