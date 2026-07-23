---
type: brainstorm
date: 2026-07-23
status: accepted
audience: admin/operator (not student)
next: plan not created yet — run /ak:plan when ready
---

# Brainstorm: Admin Ops Console Dashboard (Usage/Cost + Feedback Inbox)

## Summary

Init page dashboard cho phần website luyện writing **không phải** student home. Đây là **Admin Ops Console**: khu vực quản trị hệ thống cho operator.

**V1 đã chốt:** allowlist admin + gate + Usage/Cost dashboard + Feedback inbox.

Student shell (`/questions`, `/tracking`, `/submissions`, …) **không đổi** default post-login.

## Brainstorm contract

### Outcome

- Admin trong allowlist vào `/admin` (shell riêng) để:
  1. Xem **AI usage / cost** (calls, tokens, estimated USD theo ngày × model)
  2. Đọc **Feedback inbox** (list góp ý user đã POST qua FAB)
- Non-admin: không thấy UI admin, không gọi được API `/admin/*` (403)
- Vá lỗ hổng hiện tại: `GET /admin/usage-stats` chỉ `AuthGuard` → mọi user login đều gọi được

### Constraints

- Admin identity: **env allowlist** Clerk `userId` (vd. `ADMIN_USER_IDS` CSV)
- Fail-closed: allowlist rỗng / missing → **không ai** là admin
- Gate **API là source of truth**; client chỉ UX (ẩn nav / redirect)
- Tách route/shell admin khỏi student app shell
- Reuse stack: NestJS, Clerk JWT, TanStack Router/Query, `@writebuddy/contracts`, MongoDB, shadcn UI
- Reuse `AiUsageStatsService` + `GET /admin/usage-stats` + collection `feedback`
- Feedback message: **plain text only** (không `dangerouslySetInnerHTML`) — stored-XSS note từ release FAB
- Không đổi student post-login default (`/` signed-in → `/questions`)
- Design: functional ops console; không heavy enterprise student dashboard (design-guidelines)

### Non-goals

- Student practice hub / home dashboard
- Clerk `publicMetadata.role` (đã reject; chọn allowlist)
- Teacher multi-student / B2B classroom
- Question publish review UI, email leads admin, payment/subscription admin
- Feedback reply, notification, two-way support, status machine (read/archived) — **out of v1** trừ khi reopen
- Thay CLI importer/crawler/publish-draft scripts
- Landing/marketing redesign
- Export CSV / Metabase-level analytics

### Acceptance criteria

1. `AdminGuard` (sau `AuthGuard`) trên mọi `/admin/*`; non-admin → **403**
2. Config `ADMIN_USER_IDS` (comma-separated Clerk user ids); empty = fail-closed
3. Web `/admin/*` layout riêng; non-admin redirect/403; student nav **không** lộ admin
4. Usage/Cost UI: filter from/to/model; totals + table (và/hoặc chart nhẹ) từ API hiện có
5. Feedback inbox: admin `GET` list paginated — type, message, allowContact, context (path/locale/appVersion), createdAt, userId
6. Message render plain text
7. Tests: guard allow/deny; feedback list contract; typecheck pass
8. Docs deploy: document `ADMIN_USER_IDS` khi chạm env/deploy surface

## Current evidence (repo scout 2026-07-23)

### Đã có

| Surface | Path / note |
| --- | --- |
| Admin API (partial) | `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts` — `@Controller('admin')` + `GET usage-stats` |
| Stats service | `apps/api/src/ai-usage-log/ai-usage-stats.service.ts` — aggregate `ai_usage_logs` by date/model + `computeCost` |
| Contracts usage | `packages/contracts/src/usage-stats-contracts.ts` |
| Auth | `AuthGuard` verify Clerk JWT only — **no role/allowlist** |
| Feedback write | `POST /feedback` + `FeedbackService.create` → collection `feedback` |
| Feedback shape | `userId`, `type`, `message`, `allowContact`, `context{path,locale,appVersion}`, `createdAt` |
| Feedback contracts | `packages/contracts/src/feedback-contracts.ts` — create only; **no list schema** |
| Prior intent | `plans/reports/brainstorm-260528-1249-student-history-and-usage-tracking-report.md` — planned cost admin analytics |
| FAB note | release journal: future admin tool XSS risk if render unsafe |

### Chưa có

- Admin UI routes / shell
- `AdminGuard` / allowlist config
- `GET /admin/feedback` (hoặc tương đương)
- Client check “is admin?” endpoint
- Feedback list/pagination contracts
- Student vs admin IA separation on web

### Student entry (không đụng v1)

- Signed-in `/` → redirect `/questions` (`apps/web/src/routes/index.tsx`)
- Sidebar: questions, full-test, submissions, tracking

## Intent correction log

| Lượt | Hiểu sai / đúng | Hành động |
| --- | --- | --- |
| 1 | Dashboard = student practice hub | **Huỷ** — không plan/cook theo hướng này |
| 2 | User clarify: admin quản trị hệ thống | Reframe contract |
| 3 | Auth = allowlist; scope = Usage/Cost + Gate + Feedback inbox | **Accepted** |

## Evaluated approaches

### A — Admin Ops Console tối thiểu + inbox (approved)

Shell `/admin/*` + allowlist gate + Usage/Cost + Feedback list.

**Pros:** đúng audience; vá security hole; reuse usage API; feedback đã persist từ FAB; YAGNI.

**Cons:** cần API list feedback mới; cần admin layout + env ops.

### B — Full Ops Suite (reject v1)

Usage + publish questions + leads + payments + users.

**Pros:** one-stop ops.

**Cons:** scope lớn; nhiều CRUD; security/PII surface rộng; chậm ship.

### C — API-only / no web UI (reject)

Harden admin API + curl/Metabase.

**Pros:** nhanh cho engineer.

**Cons:** không match “init page dashboard” web.

### Student hub approaches (reject)

Practice hub `/dashboard`, tracking-as-home, enrich `/questions` — **out of scope** cho request này.

## Approved direction

```text
Clerk JWT → AuthGuard → AdminGuard(allowlist ADMIN_USER_IDS) → /admin/*
  ├─ GET /admin/me              (optional but recommended — client nav)
  ├─ GET /admin/usage-stats     (existing; must attach AdminGuard)
  └─ GET /admin/feedback        (new; paginated list)
Web:
  routes/_admin layout (shell riêng)
  /admin              → Usage/Cost dashboard
  /admin/feedback     → Inbox table
```

### Auth model (locked)

- **Allowlist** env: `ADMIN_USER_IDS=user_xxx,user_yyy`
- Parse CSV → Set; membership = admin
- Empty/missing → no admins (fail-closed)
- **Not** Clerk org roles / publicMetadata for v1

### Client gate pattern (recommended KISS)

- **Không** nhúng allowlist lên browser
- Prefer `GET /admin/me` → 200 admin / 403 non-admin
- Hoặc: load admin route, 403 → redirect student home
- Nav admin entry: chỉ hiện khi `me` ok (ẩn với student)

### Feedback inbox v1 fields

Từ `FeedbackDocument` hiện có:

| Field | Source |
| --- | --- |
| id | Mongo `_id` string |
| userId | server-derived on create |
| type | bug \| improvement \| grading_experience \| other |
| message | plain text, max 1000 on create |
| allowContact | boolean |
| context.path / locale / appVersion | optional, path already scrubbed query/hash |
| createdAt | Date |

**Out of v1:** status, assignee, reply thread, delete, export.

### Usage/Cost v1 fields

Reuse `UsageStatsResponse`:

- `stats[]`: date, model, callCount, prompt/completion/total tokens, estimatedCostUsd
- `totals`: callCount, totalTokens, estimatedCostUsd
- Query: from, to, model (đã có schema)

## Suggested implementation slices (for future plan only — not a plan)

Order gợi ý khi `/ak:plan` / cook:

1. **Gate:** config allowlist + `AdminGuard` + gắn vào `AiUsageStatsController` + tests deny/allow
2. **Admin me:** optional thin endpoint cho web nav
3. **Usage UI:** `/admin` layout + fetch usage-stats + filter + totals/table
4. **Feedback API:** list contract + service find paginate + `GET /admin/feedback` + index `createdAt` nếu cần
5. **Feedback UI:** `/admin/feedback` table plain-text message
6. **Docs:** `ADMIN_USER_IDS` trong deploy/env notes nếu chạm operator surface
7. **Verify:** unit guard + contract tests + typecheck

> Report này **không** tạo `plans/<slug>/plan.md`. Plan = bước riêng khi user yêu cầu.

## Risks

| Risk | Severity | Mitigation |
| --- | --- | --- |
| `/admin/usage-stats` open to all signed-in users | High | AdminGuard trước/ship cùng UI |
| Allowlist misconfig empty in prod | Med | Fail-closed + deploy doc |
| Stored XSS in feedback message | Med | Text-only; never HTML |
| PII (userId + free text) in inbox | Med | Admin-only; no public log dump |
| Scope creep status/reply/CMS | Med | Hard non-goals; reopen contract nếu cần |
| Confuse student “dashboard” later | Low | Naming: Admin Ops / `/admin`; không `/dashboard` student |

## Open questions

None material cho v1.

Optional later (explicit reopen):

- Feedback read/archived flag
- CSV export usage
- Question draft publish UI
- Switch allowlist → Clerk metadata when team grows

## Decisions locked

| # | Decision | Choice |
| --- | --- | --- |
| 1 | Admin identity | Env allowlist `ADMIN_USER_IDS` |
| 2 | V1 modules | Gate + Usage/Cost + Feedback inbox |
| 3 | Audience | Admin/operator only |
| 4 | Student post-login | Unchanged (`/questions`) |
| 5 | Admin IA | Separate `/admin` shell, not student sidebar primary nav |
| 6 | Plan artifact | **Not created** in this session |

## Handoff

| Field | Value |
| --- | --- |
| Outcome | Admin Ops Console v1: gate + usage/cost + feedback inbox |
| Constraints | Allowlist fail-closed; separate shell; plain-text feedback; reuse usage API |
| Non-goals | Student hub; full CMS; reply workflow; Clerk roles |
| Acceptance | See contract above |
| Direction | Approach A |
| Next workflow | `/ak:plan` khi user yêu cầu — rồi `/ak:cook` |
| Report path | `plans/reports/brainstorm-260723-admin-ops-console-dashboard-report.md` |
