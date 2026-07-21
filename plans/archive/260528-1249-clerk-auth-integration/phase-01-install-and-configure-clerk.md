---
phase: 1
title: "Install and Configure Clerk"
status: done
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Install and Configure Clerk

## Overview

Install Clerk SDK packages in both apps and configure environment variables.

## Requirements

- Functional: Clerk packages installed, env vars configured, apps compile without errors
- Non-functional: Pinned package versions for reproducibility

## Related Code Files

- Modify: `apps/web/package.json`
- Modify: `apps/api/package.json`
- Create: `apps/web/.env.local` (gitignored)
- Create: `apps/web/.env.example`
- Create: `apps/api/.env.example`
- Modify: `apps/api/.env` (add Clerk keys)

## Implementation Steps

1. Install frontend SDK:
   ```bash
   pnpm --filter @ielts-writing-ai-grader/web add @clerk/clerk-react
   ```
2. Install backend SDK:
   ```bash
   pnpm --filter @ielts-writing-ai-grader/api add @clerk/backend
   ```
3. Add env vars to `apps/web/.env.local`:
   ```
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_xxx
   ```
4. Add env vars to `apps/api/.env`:
   ```
   CLERK_SECRET_KEY=sk_test_xxx
   CLERK_PUBLISHABLE_KEY=pk_test_xxx
   ```
5. Verify both apps compile: `pnpm typecheck`

## Success Criteria

- [ ] `@clerk/clerk-react` in web dependencies
- [ ] `@clerk/backend` in api dependencies
- [ ] Both apps pass typecheck
- [ ] Env vars documented in README or .env.example
