---
phase: 3
title: "Admin inbox chips"
status: pending
priority: P2
effort: 1.5h
dependencies: [1, 2]
---

# Phase 3: Admin inbox chips

## Overview

Keep the existing 6-column inbox. Enrich the Context cell with compact chips for `screen` + truncated IDs. If `submissionId` is present, deep-link to the existing admin submission detail route. No new API, no N+1 title fetch, no new columns.

## Context links

- Inbox table: `apps/web/src/app/components/admin-feedback-inbox.tsx:85-126`
- Context cell today: lines 112-124 (`path`, `locale`, `v{appVersion}`, else `—`)
- List fetch (no Zod parse, extra JSON fields already arrive): `apps/web/src/app/api-client.ts:631-644`
- Admin submission route (exists): `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx:7`
- Link pattern: `apps/web/src/app/components/admin-user-detail.tsx:95-101`
- Badge primitive (optional): `apps/web/src/app/components/ui/badge.tsx`
- Types flow from `adminFeedbackItemSchema.context` = `feedbackContextSchema` (`feedback-contracts.ts:45`)
- Architecture 3-field sentence: `docs/system-architecture.md:56`

## Requirements

- Functional:
  - Keep columns: When, Type, Message, Contact, Context, User
  - Context cell still shows path / locale / `v{appVersion}` when present
  - Add chips under those lines: `screen`, then truncated `q:` `s:` `ft:` `t1:` `t2:`
  - Omit missing chips — legacy rows unchanged (still `—` if no path/locale/version **and** no chips)
  - Truncate IDs to first 8 chars; `title` attribute = full id
  - If `context.submissionId` present, wrap the `s:` chip in `Link` to `/admin/users/$userId/submissions/$submissionId` with `params: { userId: item.userId, submissionId }`
  - Do not fetch question/submission titles
- Non-functional:
  - No new endpoint, no join, no extra column
  - Plain text messages stay unsanitized HTML-free (existing)
  - If `admin-feedback-inbox.tsx` exceeds 200 lines after chips, extract a sibling component (`feedback-context-cell.tsx`) — kebab-case
  - One-sentence evergreen note on `docs/system-architecture.md:56` only

## Architecture

```
GET /admin/feedback (unchanged)
  → AdminFeedbackInbox items
  → Context cell:
       path
       locale
       v{appVersion}
       chips: screen, q:, s: (optional Link), ft:, t1:, t2:
```

Data in: `AdminFeedbackItem.context` (optional new keys). Transform: local render. Exit: DOM chips. No extra network.

Empty-state logic: `—` only when **none** of path/locale/appVersion/screen/ids are present.

Chip labels (fixed prefixes, no i18n required — admin UI is English today):

| field | chip |
|-------|------|
| `screen` | raw enum (`results`, `custom`, …) |
| `questionId` | `q:{first8}` |
| `submissionId` | `s:{first8}` (+ Link) |
| `fullTestSessionId` | `ft:{first8}` |
| `task1QuestionId` | `t1:{first8}` |
| `task2QuestionId` | `t2:{first8}` |

`custom` is 6 chars — show full. `title={fullId}` always.

Keep `max-w-[12rem]`; `flex flex-wrap gap-1` for chips. Do not add a 7th column.

Deep-link:

```tsx
import { Link } from "@tanstack/react-router"

<Link
  to="/admin/users/$userId/submissions/$submissionId"
  params={{ userId: item.userId, submissionId: item.context.submissionId }}
  className="underline underline-offset-2"
  title={item.context.submissionId}
>
  s:{item.context.submissionId.slice(0, 8)}
</Link>
```

Only when `submissionId` is a non-empty string. `userId` is already on the row (`admin-feedback-inbox.tsx:125`).

## Related Code Files

- Create: none unless inbox >200 lines → `apps/web/src/app/components/feedback-context-cell.tsx` + `apps/web/test/feedback-context-cell.test.ts` (pure chip list)
- Modify:
  - `apps/web/src/app/components/admin-feedback-inbox.tsx` — Context cell chips + Link
  - `docs/system-architecture.md` — one sentence at line 56
- Delete: none

Do **not** modify `api-client.ts`, admin controller, or add columns.

Prefer a tiny pure helper in the same file (or extracted file) so chips are unit-testable without rendering the table:

```ts
export function feedbackContextChipItems(context: FeedbackContext): Array<{
  key: string
  label: string
  title: string
  href?: { userId: string; submissionId: string }
}>
```

`href` only for `submissionId`; caller supplies `userId`.

## Implementation Steps

1. Add `feedbackContextChipItems` (same file or extracted). Map only allowlisted keys. Truncate with `slice(0, 8)`. No title/prompt fields exist on the type — do not add them.

2. Update Context cell (`admin-feedback-inbox.tsx:112-124`):
   - Keep path/locale/version lines
   - Render chips in a wrapping row (`Badge variant="outline"` or `<span>` with existing muted text styles — match inbox density; Badge is already in `ui/badge.tsx`)
   - `s:` chip uses `Link` when `submissionId` set
   - Expand the `—` condition to include new keys

3. Tests (`apps/web/test/feedback-context-cell.test.ts` or next to helper):
   - Legacy `{ path: "/results" }` → no chips (or only none); path still caller-rendered
   - Full context → screen + q/s/ft/t1/t2 labels, 8-char truncation, `title` full id
   - `submissionId` chip carries href payload; others do not
   - Missing keys omitted
   - Does not invent `questionTitle`

4. Docs: replace the parenthetical in `docs/system-architecture.md:56` so allowlisted context is `path`, `locale`, `appVersion`, plus optional `screen` and opaque exercise ids — still "no essay/grading data". Do not add a changelog entry.

5. Run:

```bash
pnpm --filter @writebuddy/web exec node --import tsx --test test/feedback-context.test.ts test/feedback-context-cell.test.ts
pnpm --filter @writebuddy/web typecheck
```

If the helper lives in `admin-feedback-inbox.tsx`, export it for the test. If that feels messy, extract `feedback-context-cell.tsx`.

## Success Criteria

- [ ] Still 6 columns.
- [ ] Legacy rows: path/locale/version only; no empty chip placeholders; `—` when context empty.
- [ ] New rows: screen + id chips; `s:` links to `/admin/users/$userId/submissions/$submissionId`.
- [ ] No question title fetch; no new API.
- [ ] Architecture sentence updated; no changelog.

## Risk Assessment

| Risk | L×I | Mitigation | Signal it broke | Pre-decided response |
|------|-----|------------|-----------------|----------------------|
| 7th column / layout break | Low×Low | Chips inside existing cell, wrap | Table grows a column | Revert column; keep wrap |
| N+1 title fetch "to be helpful" | Med×Med | Locked omit title | Network tab shows `/admin/questions/:id` per row | Delete fetch |
| Deep-link 404 for unsaved / bogus id | Low×Low | Route exists; optional link; admin already opens by id | Click 404 | Keep link; id still copyable via `title` |
| Stale-store ids displayed (phase 2 leak) | Med×High | Inbox renders what was stored; does not invent | Chip `q:` on a `/tracking` path | Fix phase 2 helper; do not special-case inbox |
| File >200 lines | Low×Low | Extract `feedback-context-cell.tsx` | Line count | Extract, keep inbox as table shell |

Rollback: revert inbox (+ extracted file if any) and the one architecture sentence. Stored context fields remain; admin just would not show chips.
