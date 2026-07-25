# Ship journal: admin users list (beta)

- Issue: #84
- Branch: feat/admin-users-list-overall-band
- Version: 0.0.31-beta.2
- Delivered: GET /admin/users + /admin/users UI with hybrid Clerk/Mongo list, universe field, latest overallBand from grading_results
- Tests: contracts 55, admin-users service 5, AdminGuard 5, web 148; web+api typecheck green
- Notes: Clerk @clerk/backend 3.4.13 supports orderBy/query on getUserList; used orderBy=-created_at
