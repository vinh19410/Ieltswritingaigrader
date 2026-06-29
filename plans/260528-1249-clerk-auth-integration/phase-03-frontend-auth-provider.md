---
phase: 3
title: "Frontend Auth Provider"
status: done
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 3: Frontend Auth Provider

## Overview

Wrap the React app in ClerkProvider, add sign-in and sign-up routes, and create a user button in the app shell.

## Architecture

```
main.tsx
  └─ ClerkProvider (publishableKey)
       └─ QueryClientProvider
            └─ RouterProvider
                 ├─ /sign-in → SignIn component
                 ├─ /sign-up → SignUp component
                 └─ /* → Protected app routes
```

## Related Code Files

- Modify: `apps/web/src/main.tsx` (wrap with ClerkProvider)
- Create: `apps/web/src/routes/sign-in.tsx`
- Create: `apps/web/src/routes/sign-up.tsx`
- Modify: `apps/web/src/app/app-shell.tsx` (add UserButton)

## Implementation Steps

1. Modify `main.tsx`:
   - Import `ClerkProvider` from `@clerk/clerk-react`
   - Read `VITE_CLERK_PUBLISHABLE_KEY` from `import.meta.env`
   - Wrap entire render tree in `<ClerkProvider publishableKey={key}>`

2. Create `/sign-in` route:
   - Use Clerk's `<SignIn />` component
   - Center on page, redirect to `/questions` after sign-in

3. Create `/sign-up` route:
   - Use Clerk's `<SignUp />` component
   - Redirect to `/questions` after sign-up

4. Modify app shell:
   - Import `UserButton` from `@clerk/clerk-react`
   - Add `<UserButton />` to sidebar header/top area
   - Show user avatar when signed in

5. Verify TanStack Router file-based routing picks up new route files

## Success Criteria

- [ ] ClerkProvider wraps the app
- [ ] `/sign-in` renders Clerk sign-in UI
- [ ] `/sign-up` renders Clerk sign-up UI
- [ ] UserButton visible in sidebar when authenticated
- [ ] Typecheck passes
