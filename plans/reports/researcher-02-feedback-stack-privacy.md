# Researcher: product-feedback stack + privacy-safe `feedbackContext` delta

Date: 2026-08-22
Scope: read-only. Sources: live contracts/API/web + plan `plans/260721-1542-global-feedback-fab/plan.md` + changelog v0.0.22 + `docs/system-architecture.md`.
No new collection / no new endpoint. Ranked choice at §5.

## 1. Current data flow + stored shape

```
GlobalFeedbackFab (app-shell / fullscreen, hidden on active Full Test)
  → context = { path: useLocation().pathname, locale: i18n.language, appVersion: __APP_VERSION__ }
  → submitFeedback POST /feedback  (AuthGuard, Clerk userId)
  → createFeedbackRequestSchema.safeParse  (Zod strip unknown)
  → FeedbackService.create → Mongo `feedback`
  → Admin GET /admin/feedback (AuthGuard+AdminGuard) → listForAdmin
  → fetchAdminFeedback → AdminFeedbackInbox table
```

Verified client capture (`apps/web/src/app/components/global-feedback-fab.tsx:46,83-91`): **pathname only**. `search`/`hash` never sent. Tab on `/questions?tab=custom` already lost client-side, then stripped again server-side.

### Request contract (`packages/contracts/src/feedback-contracts.ts`)

`createFeedbackRequestSchema`: `type` enum `bug|improvement|grading_experience|other`, `message` trim 10–1000, `allowContact?`, `context?`.

`feedbackContextSchema` (all optional):

| field | max | notes |
|---|---|---|
| path | 500 | client pathname |
| locale | 32 | i18n language |
| appVersion | 64 | `__APP_VERSION__` |

No `userId`/`createdAt` on request. Zod `z.object` strips unknown top-level keys (`essay`, `question`, `userId`) — pinned by contracts test.

### Persist (`apps/api/src/feedback/feedback.service.ts`)

Collection: `feedback`. Index: `{ createdAt: -1 }` only.

Stored doc:

```
{ userId, type, message, allowContact, context: { path?, locale?, appVersion? }, createdAt: Date }
```

- `userId` + `createdAt` server-derived.
- `allowContact` defaults false.
- `normalizeContext`: copies **only** path/locale/appVersion. Path: `split(/[?#]/)[0]`, trim, slice 500. Empty context → `{}`.
- Second allowlist: even if schema later leaks a key, service drop unless explicitly copied.

### Admin read

- `GET /admin/feedback?page&limit` (page≥1, limit 1–50 default 20).
- Map: `_id→id`, `context: row.context ?? {}`, `createdAt` ISO.
- Inbox: 6 cols When / Type / Message (plain text, no HTML) / Contact / Context (path+locale+v) / User. No expand. No deep-link.

### Privacy rule (non-negotiable, 3 sources)

1. Plan.md: "Never send essay text, question content, uploads, or grading data." Allowlist: path (no query), locale, appVersion only.
2. Changelog v0.0.22: "PII-scrubbed (query/hash stripped, truncated to 500 chars)".
3. Arch note 2026-07-21: same allowlist.

Interpretation for this task: **content ban stays**. Opaque IDs + allowlisted screen enum = operational context (same class as path, which already embeds `/submit/:questionId` and `/submissions/:submissionId`). Expanding the 3-field allowlist is a product delta; it does not store essay/prompt/grading.

## 2. Tests that MUST be updated

Do not weaken existing strip/query tests.

| file | existing pin | required delta |
|---|---|---|
| `packages/contracts/test/feedback-contracts.test.ts` | valid request; trim; reject short/oversize/unknown type; no client identity fields; **strip `userId/createdAt/essay/question`**; admin query bounds; admin list with `{ path }` only | (a) accept new **optional** context fields; (b) **strip unknown nested context** (`questionTitle`, `essay`, `query`, `search`, `prompt`, `grading`); (c) reject oversize IDs / unknown `screen`/`tab`; (d) admin item with **missing new fields still parses** (old shape); (e) admin item with new fields parses |
| `apps/api/src/feedback/feedback.service.test.ts` | insert allowlisted only; **strip `?token=secret#panel` → `/results`**; empty context `{}`; list pagination/sort/id; clamp page/limit | (a) persist new allowlisted keys; (b) **do not persist title/query/essay** even if present on raw input (defense in depth — schema should already strip); (c) list maps new keys; (d) list of **legacy doc** `{ path }` does not throw / returns `{}` extras |
| FAB context payload test (if present; not in listed files — grep `global-feedback-fab` tests before cook) | currently sends pathname/locale/appVersion | send new fields from route params + known search key, **never `location.search` string** |

Nice-to-have, not blocking: inbox render of optional chips. Controller has no dedicated test file; Zod 400 stays on `createFeedbackRequestSchema` — contracts tests cover it.

`adminFeedbackItemSchema.context` **reuses** `feedbackContextSchema`. One schema change covers POST + GET. No endpoint change.

## 3. Backward-compat for old Mongo docs

Already true in live code:

- All context fields optional today.
- `listForAdmin` uses `row.context ?? {}`.
- Inbox renders each of path/locale/appVersion only if present; else "—".
- Mongo schemaless; index does not constrain fields.
- Zod default strip: old clients sending 3-field context still valid after schema add (new keys optional).
- New clients hitting **old API** (before cook): extra keys stripped at Zod — no crash, just no persist. Ship contracts + `normalizeContext` + FAB **together**.

Do **not** backfill. Do **not** migration. Do **not** make new fields required on `adminFeedbackItemSchema` (would 500 old rows if a future parse were strict-required). Keep `context` object required on admin item (already `{}` for empty).

## 4. Privacy / PII risks of candidate fields

Threat model: feedback collection must not become a copy of essay/prompt/upload/grading. Admin already can open `GET /admin/users/:userId/submissions/:submissionId` (essay lives there). Linking ≠ copying.

| candidate | persist in `feedback`? | risk | why |
|---|---|---|---|
| **questionId** | **yes, optional opaque** | Low | ID, not prompt. Path already has it on `/submit/:questionId`. Admin question CRUD exists. Cap length. |
| **submissionId** | **yes, optional opaque** | Low–Med | Pointer to essay **elsewhere**. Does not copy essay into `feedback`. Same as path `/submissions/:id`. Enables inbox deep-link. Do not fetch/embed grading on write. |
| **search tab** as raw query/`location.search` | **no** | High | Existing test exists **because** `?token=secret` was the threat. Changelog: query stripped. |
| **search tab** as allowlisted enum | **yes, optional** | Low | Only way to recover `/questions?tab=custom` after pathname-only + server strip. Enum, not free string. |
| **fullTestSessionId** | **yes, optional opaque** | Low–Med | Opaque session key. FAB hidden on active Full Test (`feedback-visibility.ts`); useful on results only. Do not persist answers. |
| **question title** | **no** | **High — violates original rule** | Title **is** question content. Plan + changelog + arch all forbid. Admin can resolve title via questionId later. |

Also reject: essay body, prompt/question text, uploads, scores, rewrite, paragraphFeedback, raw hash, full URL.

`userId` already stored (Clerk). That is identity, not new PII surface.

## 5. Recommended schema delta (ranked)

**Rank 1 (do this):** extend `feedbackContextSchema` in place. Copy the new keys in `normalizeContext`. FAB fills from route params + known search enum. Same `POST /feedback` + same `GET /admin/feedback`. KISS/DRY.

```ts
export const feedbackScreenSchema = z.enum([
  'questions',
  'custom',
  'submit',
  'results',
  'submissions',
  'full_test',
  'full_test_results',
  'other',
])

export const feedbackContextSchema = z.object({
  path: z.string().trim().min(1).max(500).optional(),
  locale: z.string().trim().min(1).max(32).optional(),
  appVersion: z.string().trim().min(1).max(64).optional(),
  screen: feedbackScreenSchema.optional(),          // NEW
  questionId: z.string().trim().min(1).max(64).optional(),      // NEW
  submissionId: z.string().trim().min(1).max(64).optional(),    // NEW
  fullTestSessionId: z.string().trim().min(1).max(64).optional(), // NEW
})
```

All new fields **optional**. Max 64 on IDs (ObjectId 24 hex + UUID headroom). No regex lock unless live IDs are proven ObjectId-only (not verified here).

`normalizeContext` must allowlist-copy the 4 new keys **after** Zod parse. Path strip query/hash **unchanged**. Never copy unknown.

Client: derive `screen` from pathname + `search.tab` **if** tab ∈ allowlist (map `custom` → `screen: 'custom'`). Read `questionId`/`submissionId` from route params when present. Read `fullTestSessionId` only if already in route/state as an ID (not from essay store). Still send `path` (pathname, no search).

**Rank 2 (only if enum set is unknown at cook):** `tab: z.string().trim().min(1).max(32).optional()` instead of `screen` enum — still not raw query, but weaker than enum. Prefer Rank 1.

**Rank 3 (reject):** persist `search`/`query` string; add `questionTitle`; new collection; new admin endpoint; join/embed grading on insert.

### Trade-off matrix

| option | trace | privacy | complexity | maint | cost | fit |
|---|---|---|---|---|---|---|
| **1. optional IDs + screen enum** | High | keeps content ban | 1 schema + copy + FAB derive + tests | low | near-zero | exact current stack |
| 2. free-string tab | Med | ok if max 32 | same | tab drift | near-zero | weaker |
| 3. parse IDs from path only, no new fields | Med | best | inbox parser | brittle routes | zero write | fails `/questions?tab=` and full-test session |
| 4. raw query | High | **fails original rule** | none | token leak | — | reject |
| 5. question title | High | **fails original rule** | none | content copy | — | reject |
| 6. new collection/endpoint | High | same as 1 | high | extra surface | waste | YAGNI |

**Adoption risk:** low. Schema additive, optional, same package already imported by API+web. Zod strip + service copy = two gates. Breaking-change history: original FAB shipped v0.0.22 as additive API; this is the same pattern. No index change unless later filter-by-questionId (out of scope).

**Architectural fit:** contracts package is the allowlist. Nest `FeedbackService` already the persist gate. Admin item schema shares context. Inbox already optional-renders context. Team already ships Zod-at-boundary. No new deps.

## 6. Admin inbox display

Current Context cell is `max-w-[12rem]`, 3 lines, already tight. Message column already shows full 1000-char body. **Do not add columns.**

**Do (ranked):**

1. Keep 6 columns. Enrich Context cell with compact chips under path: `screen`, then truncated `q:` / `s:` / `ft:` (first 8 chars + title attr = full id). Missing chips omitted — old docs unchanged.
2. Optional: if `submissionId` present, link to existing ` /admin/users/:userId/submissions/:submissionId ` (admin users surface already exists). Cheap, no new API.
3. Expandable row / dialog: only if chips overflow. Not needed for 3 short IDs. YAGNI unless QA shows wrap.

Do not show question title. Do not fetch question/submission on inbox list (N+1, and would pull content into the feedback UI). Admin traces via ID + existing CRUD/history.

## Limitations

- Did not dump live Mongo `feedback` docs (shape inferred from insert + tests).
- Did not enumerate every TanStack route `search` schema; `tab=custom` from changelog/roadmap only. Cook must map real tab values to `feedbackScreenSchema`.
- Did not confirm `fullTestSessionId` is available on results route (grading-contracts has the field; FAB hide during active session). If not in URL/state, omit rather than scrape essay store.
- Did not open FAB unit tests (may not exist; visibility/form helpers mentioned in original plan).
- Exact ID alphabet (ObjectId vs UUID vs slug) not proven — hence max 64 not `.regex(/^[a-f0-9]{24}$/)`.

## Unresolved questions

1. Canonical tab values on `/questions` (and any other `?tab=`) — need route search schema before freezing `feedbackScreenSchema`.
2. Is `fullTestSessionId` on the results URL/state when FAB is visible? If no, drop field until it is.
3. Should inbox deep-link submission (option 6.2) in the same PR, or chips only?

---

Status: DONE
Summary: Same `feedback` collection + same POST/GET. Extend `feedbackContextSchema` with optional `screen` enum + opaque `questionId`/`submissionId`/`fullTestSessionId`; copy in `normalizeContext`; never persist title/query/essay. Inbox: chips in existing Context cell, not new columns.
Concerns/Blockers: none for the privacy design. Screen-enum members need a 2-min route-search grep at cook time.
