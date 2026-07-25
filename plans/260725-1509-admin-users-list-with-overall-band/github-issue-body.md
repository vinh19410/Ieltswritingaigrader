## Branch

`develop`

## Plan summary

EXPANSION: thêm menu **Users** tại Admin Console → `/admin/users` dạng table (search + sort). Cột: identity, email, plan/subscription, last graded, **overall hiện tại** = latest graded `overallBand` từ `grading_results` (không dùng `user_settings.currentBand`).

- Default list: Clerk-first (`getUserList`)
- Sort theo band/ngày chấm: Mongo-first trên `grading_results`, rồi hydrate Clerk batch ≤100
- Auth: `AdminGuard` + `ADMIN_USER_IDS` hiện có
- User detail route: stretch (defer)

## Plan links

- Plan: `plans/260725-1509-admin-users-list-with-overall-band/plan.md`
- Phase 1: `plans/260725-1509-admin-users-list-with-overall-band/phase-01-start.md`
- Phase 2: `plans/260725-1509-admin-users-list-with-overall-band/phase-02-admin-users-api-contracts-and-service.md`
- Phase 3: `plans/260725-1509-admin-users-list-with-overall-band/phase-03-admin-users-web-table-and-nav.md`
- Scout: `plans/reports/scout-2026-07-25-admin-users-list.md`

Brainstorm report: None found

## Acceptance criteria

- [ ] Sidebar có Users; `/admin/users` table hiển thị displayName, email, plan, overallBand, lastGradedAt
- [ ] overallBand = latest graded (multi-grade fixture in tests)
- [ ] Search `q` + sort `createdAt|lastGradedAt|overallBand` hoạt động theo hybrid modes trong plan
- [ ] Non-admin 403; response có `universe: clerk|graded` để UI không nói dối total
- [ ] Focused contracts/API/web tests + web typecheck pass

## Open questions

None

## Notes

- Scope: EXPANSION (user chose A) + overall source (1) latest graded
- `--advice` / kongming: API limit during planning; self red-team applied in plan.md
