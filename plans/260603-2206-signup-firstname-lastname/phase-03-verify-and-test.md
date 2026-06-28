---
phase: 3
title: "Verify and Test"
status: pending
effort: "10m"
dependencies: [2]
---

# Phase 3: Verify and Test

## Overview

Manually verify sign-up flow works end-to-end with name fields.

## Implementation Steps

1. Start dev server (`pnpm run dev`)
2. Navigate to `/sign-up`
3. Verify fields render correctly (responsive layout)
4. Attempt submit with empty names → expect validation error
5. Fill all fields → submit → verify OTP step works
6. After verification, check Clerk Dashboard user record shows first/last name

## Success Criteria

- [ ] Form renders with name fields
- [ ] Validation blocks empty names
- [ ] Successful registration stores firstName/lastName in Clerk user profile
