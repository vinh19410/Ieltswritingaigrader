# Tech Stack Decision: React, NestJS, Clerk, MongoDB

---
type: brainstorm-report
created: 2026-05-24 13:44 Asia/Ho_Chi_Minh
scope: MVP technical stack decision
status: accepted
---

## Summary

Accepted stack:

- Monorepo: pnpm, Turborepo, TypeScript
- Web: React, Vite, Tailwind v4, Radix/shadcn-style components
- Routing: TanStack Router
- Server state: TanStack React Query
- Local state: Zustand
- Auth: Clerk
- API: NestJS
- Database: MongoDB Atlas with NestJS Mongoose integration
- Contracts: shared Zod schemas in `packages/contracts`
- AI grading: server-side OpenAI structured JSON output

This supersedes earlier MVP recommendation to keep Hono/Supabase. Do not silently revert this without user approval.

## Findings

| Area | Current repo | Decision impact |
| --- | --- | --- |
| Web app | Vite + React already exists | Keep, add router/query/store providers |
| Routing | Tab state inside `App.tsx`; `react-router` dependency exists | Move to TanStack Router when adding real pages |
| Local state | React local state only | Add Zustand for auth-adjacent UI/session workflow state, draft state, grading UI state |
| API | Hono scaffold only | Migrate to NestJS before real grading endpoint grows |
| DB | None | Add MongoDB when history/persistence starts |
| Auth | None | Add Clerk before protected history/quota flows |
| Contracts | Zod package exists | Keep as cross-app runtime boundary |

## Recommended Stack Details

### Web

- `@tanstack/react-router` for typed routing and app route structure.
- `@tanstack/react-query` for API calls, caching, retries, loading/error states.
- `zustand` for local UI/product state not owned by server.
- `@clerk/clerk-react` for auth UI/session.
- `react-hook-form`, `zod`, `@hookform/resolvers` for forms.

### API

- `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`
- `@nestjs/config` for env config.
- `@nestjs/mongoose`, `mongoose` for MongoDB.
- Clerk backend verification through request guard/middleware.
- OpenAI SDK only in API, never in web.
- Rate limiting for grading endpoint.

### Persistence

MongoDB collections, minimum:

- `users`: Clerk user mirror, optional cached profile fields.
- `grading-submissions`: prompt, essay, task type, user id, timestamps.
- `grading-results`: submission id, structured scores, feedback JSON, model metadata.
- `usage-events`: grading usage/quota tracking.

Keep rich grading payload as nested JSON. Extract fields only when query need proven.

## Product Gate Decisions

- Login required before grading. No anonymous first grading in MVP.
- MongoDB included in first migration phase. Do not defer persistence until after the grading endpoint.

## State Boundary

Use React Query for server truth:

- current user profile from API
- grading submissions/results
- usage/quota
- plan/subscription status

Use Zustand for local app state:

- current draft essay before submit
- selected task type, tabs, wizard progress
- transient grading UI status
- unsaved preferences

Do not duplicate persisted server data in Zustand.

## Recommended First Migration Order

1. Replace Hono scaffold with NestJS scaffold, preserve `/health` and `/grading`.
2. Keep shared Zod contracts package; API validates request/response shape.
3. Add Clerk providers and protected route gate before grading.
4. Add MongoDB connection and persistence models.
5. Add TanStack Router provider and route tree.
6. Add React Query provider and API client.
7. Add Zustand stores only for local workflow state.

## Risks

- NestJS adds ceremony compared with current Hono scaffold. Worth it only if API will grow.
- Clerk + MongoDB means user identity lives in Clerk, product data in MongoDB. Need stable `clerkUserId` indexing.
- Zustand can become a dumping ground. Rule: no server-owned data in Zustand.
- TanStack Router migration should be route-driven, not just wrapping the current tab shell.

## Validation Criteria

- Root `pnpm run check` passes.
- Web can route between real screens without losing draft state unexpectedly.
- Grading request uses React Query mutation.
- API rejects unauthenticated protected requests.
- API validates request and response schema.
- Mongo records are scoped by Clerk user id.

## Next Steps

- Create implementation plan for stack migration.
- Plan phase 1 around NestJS, Clerk auth, MongoDB, and protected grading.

## Unresolved Questions

None.
