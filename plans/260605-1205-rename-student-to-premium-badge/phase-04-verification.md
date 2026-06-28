---
phase: 4
title: "Verification"
status: pending
priority: P1
effort: "20min"
dependencies: [2, 3]
---

# Phase 4: Verification

## Overview

End-to-end verification: full build, comprehensive grep audit (API + Web + docs), visual check of badge.

## Implementation Steps

1. Full monorepo build:
   ```bash
   pnpm build
   ```

2. Grep audit — scan ALL source directories for stale references:
   ```bash
   # Quoted string literals
   grep -rn "'student'" packages/ apps/ --include="*.ts" --include="*.tsx" | grep -v node_modules | grep -v migrate
   grep -rn '"student"' packages/ apps/ --include="*.ts" --include="*.tsx" | grep -v node_modules | grep -v migrate

   # Unquoted "Student" label — scan FULL tree including apps/api/
   grep -rn "Student" packages/ apps/ --include="*.ts" --include="*.tsx" --include="*.html" | grep -v node_modules | grep -v migrate

   # camelCase variable names (studentTier, studentPrice, etc.)
   grep -rn "student[A-Z]" apps/ --include="*.ts" --include="*.tsx" | grep -v node_modules
   ```

3. Rename "Student" in docs/:
   ```bash
   grep -rn "Student" docs/ --include="*.md"
   ```
   Update all occurrences in: `docs/marketing-overview.md`, `docs/marketing-funnel.md`, `docs/customer-personas.md`

4. Type check all packages:
   ```bash
   pnpm --filter=@writebuddy/contracts exec tsc --noEmit
   pnpm --filter=web exec tsc --noEmit
   pnpm --filter=api exec tsc --noEmit
   ```

5. Visual check (dev server):
   - Start web: `pnpm --filter=web dev`
   - Verify badge appears for subscribed user
   - Verify free user sees no badge
   - Verify pricing page shows "Premium"
   - Verify subscription status card shows "Premium" in all states (active, expired, free)

6. DB sanity check — verify migration ran:
   ```bash
   # Should return nothing if migration succeeded
   # Run against production or staging DB
   db.users.findOne({ tier: 'student' })
   db.subscriptions.findOne({ tier: 'student' })
   db.throttle_config.findOne({ plan: 'student' })
   ```

7. Update related plan `260604-1942-sepay-payment-integration`:
   - Change `tier: 'student'` → `tier: 'premium'` references in that plan's phase files

## Success Criteria

- [ ] `pnpm build` passes zero errors
- [ ] Zero quoted `'student'`/`"student"` references (except migration script source values)
- [ ] Zero unquoted `Student` label in API or web source
- [ ] Zero `student[A-Z]` camelCase variables (studentTier, studentPrice, studentPeriod)
- [ ] docs/ marketing files updated
- [ ] All packages pass type check
- [ ] Badge renders correctly in dev
- [ ] DB: no documents with `tier: 'student'` in any collection
- [ ] SePay plan updated with new tier name
