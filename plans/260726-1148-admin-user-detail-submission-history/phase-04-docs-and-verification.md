---
phase: 4
title: "Docs and verification"
status: pending
priority: P2
effort: "1h"
dependencies: [3]
---

# Phase 4: Docs and verification

## Overview

Update evergreen docs for admin user detail surfaces; run focused + broadened verification before ship.

## Requirements

- Functional: Document new admin routes/APIs in architecture + codebase summary
- Non-functional: Claims match shipped code (paths, guards, read-only)

## Related Code Files

- Modify: `docs/system-architecture.md`
- Modify: `docs/codebase-summary.md`
- Optionally touch `docs/deployment-guide.md` only if admin env/docs need note (unlikely — same `ADMIN_USER_IDS`)

## Tests Before

N/A (docs phase). Confirm prior phase regression gates still green before doc edits.

## Refactor

1. Add short architecture note: admin user drill-down routes + AdminGuard endpoints
2. Update codebase-summary admin/web sections with new files/routes
3. Run verification suite

## Tests After / Verification

```bash
pnpm --filter @writebuddy/contracts test -- admin-users-contracts
pnpm --filter @writebuddy/api test -- admin-users
pnpm --filter @writebuddy/api test -- submission-query-helpers
pnpm --filter @writebuddy/web test -- admin-nav-active
pnpm --filter @writebuddy/api typecheck
pnpm --filter @writebuddy/web build
pnpm --filter @writebuddy/web typecheck
```
<!-- Updated: Red Team RT-F3 -->

Manual (when env allows): admin click list → history → detail; non-admin blocked.

## Implementation Steps

1. Update docs to match implementation
2. Run verification commands
3. Fix any doc/code mismatches

## Todo

- [x] system-architecture admin detail
- [x] codebase-summary routes/API
- [x] Verification commands green

## Success Criteria

- [x] Docs mention three APIs + two web routes + read-only constraint
- [x] Focused test/typecheck gates green

## Regression Gate

Same verification block above.

## Risk Assessment

Docs drift: verify endpoint paths against `admin.controller.ts` before writing.
