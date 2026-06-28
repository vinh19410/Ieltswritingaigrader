---
phase: 2
title: "Add Name Fields to Sign-Up Form"
status: pending
effort: "30m"
dependencies: [1]
---

# Phase 2: Add Name Fields to Sign-Up Form

## Overview

Add firstName/lastName state + input fields to `custom-sign-up-form.tsx`, pass them to `signUp.create()`.

## Related Code Files

- Modify: `apps/web/src/app/components/auth/custom-sign-up-form.tsx`

## Implementation Steps

1. Add state: `firstName`, `lastName`
2. Import `User` icon from lucide-react
3. Add two input fields (First Name, Last Name) above the email field — side by side on md+, stacked on mobile
4. Update validation: require firstName and lastName (non-empty)
5. Pass `firstName` and `lastName` to `signUp.create({ emailAddress, password, firstName, lastName })`
6. Run `pnpm run typecheck` to confirm no compile errors

## Architecture

```
Form fields order:
  [First Name] [Last Name]   ← NEW (grid-cols-2 on sm+)
  [Email]
  [Password]
  [Confirm Password]
  [Terms checkbox]
  [Submit]
```

## Success Criteria

- [ ] First name and last name inputs visible on sign-up form
- [ ] Validation rejects empty first/last name
- [ ] `signUp.create()` receives firstName + lastName
- [ ] Typecheck passes
