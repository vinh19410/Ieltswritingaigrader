---
type: brainstorm
date: 2026-07-20
---

# Brainstorm: Shared IELTS Submission Comments

## Summary

Add authenticated sharing for graded submissions from `/results` and `/submissions/:submissionId`, plus top-level review comments. The approved design uses a dedicated share collection referencing existing essay/grading data and a separate comments collection. The shared view remains anonymous for the author, supports per-comment public/anonymous identity, and is cached-only for rewrite content.

## Findings

### Existing boundaries

- Web uses React/Vite, TanStack Router/Query, Zustand, and Clerk. API uses NestJS, MongoDB, and shared Zod contracts.
- `GradingResults` is reused by `/results` and saved submission detail. Grading responses already carry `submissionId`; source data is persisted in `essays` and `grading_results`.
- Existing auth ownership pattern is `AuthGuard` plus `userId` filtering in `SubmissionsService`.
- There is no share/comment module or public submission read model today.
- The app-level `ProductDeviceGuard` blocks phone-sized product routes, so a shared link should use a separate authenticated, mobile-friendly layout.
- Current result UI deliberately does not render legacy `paragraphFeedback`/`vocabularyEnhancements`; shared content follows parity with the current result surface rather than reopening those UI decisions.

### Locked requirements

- Viewing a shared submission requires sign-in.
- Share entry points: `/results` and `/submissions/:submissionId`.
- Shared content: question, essay, visible scores/criteria feedback, annotations/errors, and cached rewrite/collocations/upgraded scores when available.
- Author is always anonymous.
- Comments are top-level only, plain text, maximum 2,000 characters, 20 items per page/window.
- Each commenter chooses public or anonymous identity per comment.
- Commenters can edit/delete their own comments only. The submission owner cannot delete other users' comments.
- Owner can enable/disable sharing. Replies, likes, notifications, moderation/report UI, file attachments, and realtime are deferred.

## Evaluated Approaches

### A — Dedicated share reference and comments collections (approved)

`submission_shares` stores an opaque token, owner, submission reference, status, and timestamps. `share_comments` stores the share token, commenter user ID, content, identity mode, optional public identity snapshot, and timestamps. Shared reads join live `essays` and `grading_results` data.

**Pros:** clear ownership boundary, no large data duplication, cached rewrite changes appear automatically, easy disable/re-enable, clean path for future moderation and reactions.

**Cons:** shared reads require a small join/aggregation and a response mapper.

### B — Embed share metadata in `essays`

Add share token/status directly to each essay and keep comments separate.

**Pros:** fewer collections and fewer reads initially.

**Cons:** mixes grading persistence with social lifecycle, makes token rotation/audit harder, and couples future sharing features to the essay document.

### C — Snapshot all shared content

Copy essay and grading data into a public-share document.

**Pros:** simple isolated reads and easy caching.

**Cons:** duplicates large feedback payloads, can become stale when rewrite data is generated, and complicates deletion/privacy handling.

## Recommended Design

### Data model

`submission_shares`

- `shareToken`: cryptographically random opaque token, at least 128 bits
- `submissionId`: unique reference to the essay document
- `ownerUserId`: internal ownership check
- `status`: `active` or `disabled`
- `createdAt`, `updatedAt`

`share_comments`

- `shareToken`
- `commenterUserId`: internal authorization only
- `content`: trimmed plain text, 1–2,000 characters
- `identityMode`: `public` or `anonymous`
- `displayName`/`avatarUrl` snapshot only when public
- `createdAt`, `updatedAt`

Indexes:

- unique `submission_shares.shareToken`
- unique `submission_shares.submissionId`
- `share_comments`: `(shareToken, createdAt, _id)` for stable 20-item pagination

Disable returns a not-found response to viewers. Re-enabling creates a fresh token so an old leaked link does not regain access. Existing comments remain attached to the share record.

### API surface

Owner endpoints:

- `GET /submissions/:submissionId/share`
- `PUT /submissions/:submissionId/share` with `{ enabled }`

Viewer endpoints (all authenticated):

- `GET /shared-submissions/:shareToken`
- `GET /shared-submissions/:shareToken/comments`
- `POST /shared-submissions/:shareToken/comments`
- `PATCH /shared-submissions/:shareToken/comments/:commentId`
- `DELETE /shared-submissions/:shareToken/comments/:commentId`

The shared response must not expose owner ID, commenter ID, email, or internal submission ID. It must not invoke the owner-only rewrite endpoint or consume grading quota.

### Web structure

- Add a share dialog/action to the reusable result actions so both approved entry points get the same behavior.
- Add a protected `/shared/$shareToken` route outside `/_app` to avoid the current phone/tablet device gate and onboarding flow.
- Add a shared read view that composes existing `GradingResults` in read-only mode and a `SharedCommentsSection`.
- Make the rewrite section support cached-only rendering when no owner `submissionId` is available.
- Add `/shared/` to the safe auth return URL prefixes.

### Permissions and identity

- Every share/comment read and write uses Clerk authentication.
- Owner mutations verify both submission ID and owner user ID.
- Comment edit/delete verifies the comment's commenter user ID; owner has no delete override.
- Public commenter identity is resolved server-side and never trusted from client-supplied names.
- Anonymous comments return a generic label and no identity fields.
- The author remains anonymous even when viewing or commenting on their own shared page.

## Security and Operational Risks

- Opaque tokens prevent enumeration; Mongo ObjectId/submissionId must not be used as the public token.
- React renders comment text as text; API validation must reject empty/oversized content and never accept HTML.
- Add a write-specific comment throttle in addition to the existing global throttle. It must not consume grading quota.
- Without report/moderation controls, the feature is suitable for beta or controlled sharing, not an unrestricted community launch. Admin removal/reporting is a later milestone.
- Shared page must never expose internal IDs or trigger AI generation for viewers.

## Acceptance and Validation

- Owner enables/disables sharing from both entry points and copies a valid link.
- Unauthenticated viewers are sent to sign-in and returned to the original shared route.
- Authenticated viewers see the same visible result sections as the owner, including any already-cached rewrite metadata.
- Author identity is never displayed.
- Public and anonymous comment modes work per comment.
- Comments enforce 2,000-character validation and 20-item pagination.
- A commenter can only edit/delete their own comment; the owner cannot delete another user's comment.
- Disabled shares return not-found and do not expose whether a submission exists.
- Shared reads do not call the rewrite-generation endpoint or reduce quota.
- API contract, ownership, token lifecycle, component, route, and authenticated E2E tests cover the above behavior, including mobile layout.

## Recommendations

1. Implement the approved collection-based design as a dedicated `shared-submissions` API/web feature.
2. Extract or reuse a server-side Clerk identity resolver instead of duplicating leaderboard identity logic.
3. Keep the first release read-only for AI feedback and cached-only for rewrite data.
4. Add report/admin removal before broad public community rollout.
5. Update `README.md`, `docs/project-overview-pdr.md`, `docs/system-architecture.md`, `docs/codebase-summary.md`, `docs/project-roadmap.md`, `docs/code-standards.md`, and `docs/project-changelog.md` after implementation because behavior and architecture change.

## Next Steps

- Create a phase-based implementation plan from this approved design.
- Plan contracts and indexes first, then API permissions, shared route/read model, comments UI, and focused tests.
- Preserve the current result UI decision: do not reintroduce hidden paragraph-feedback or legacy vocabulary sections as part of sharing.

## Unresolved Questions

- None for the approved MVP. Implementation assumptions: the owner may also post a comment while remaining anonymous; re-enabling sharing rotates the token; pagination uses a stable cursor with a 20-item window.
