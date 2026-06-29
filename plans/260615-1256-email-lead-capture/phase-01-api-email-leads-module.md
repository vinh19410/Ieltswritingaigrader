---
phase: 1
title: "API email-leads module"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: API email-leads module

## Overview

Create a minimal NestJS module (`email-leads`) with a single public `POST /email-leads` endpoint. Upserts the email into MongoDB `email_leads` collection with source/context metadata.

## Requirements

- Functional:
  - Accept `{ email, source }` where source is `"post_grading"` or `"quota_blocked"`
  - Upsert by email (no duplicates)
  - Record `createdAt`, `updatedAt`, `submissionCount`
  - Return `{ success: true }` always (no leak of existence)
- Non-functional:
  - No auth required (public endpoint)
  - Rate-limited by existing ThrottlerGuard
  - Basic email format validation via Zod

## Architecture

```
POST /email-leads  →  EmailLeadsController  →  EmailLeadsService  →  MongoDB email_leads
```

MongoDB document shape:
```ts
{
  _id: ObjectId,
  email: string,          // indexed, unique
  source: string,         // first capture source
  sources: string[],      // all sources seen
  submissionCount: number,
  createdAt: Date,
  updatedAt: Date,
}
```

## Related Code Files

- Create: `apps/api/src/auth/public.decorator.ts` — `@Public()` decorator + `IS_PUBLIC_KEY`
- Create: `apps/api/src/email-leads/email-leads.module.ts`
- Create: `apps/api/src/email-leads/email-leads.controller.ts`
- Create: `apps/api/src/email-leads/email-leads.service.ts`
- Modify: `apps/api/src/auth/auth.guard.ts` — check `IS_PUBLIC_KEY` reflector to skip auth
- Modify: `apps/api/src/app.module.ts` — import EmailLeadsModule

## Implementation Steps

1. Create `apps/api/src/email-leads/email-leads.service.ts`:
   - Inject `MONGO_DB`
   - `upsert(email, source)`: `db.collection('email_leads').updateOne({ email }, { $set: { updatedAt }, $setOnInsert: { createdAt, source }, $addToSet: { sources: source }, $inc: { submissionCount: 1 } }, { upsert: true })`
   - Return `{ success: true }`

2. Create `apps/api/src/auth/public.decorator.ts`:
   - `export const IS_PUBLIC_KEY = 'isPublic'`
   - `export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)`
   - Update `apps/api/src/auth/auth.guard.ts` to check reflector: if `IS_PUBLIC_KEY` is true, return `true` without verifying token

3. Create `apps/api/src/email-leads/email-leads.controller.ts`:
   - `@Public()` decorator from step 2
   - `@Post()` with Zod body validation: `{ email: z.string().email(), source: z.enum(['post_grading', 'quota_blocked']) }`
   - Call service, return result

4. Create `apps/api/src/email-leads/email-leads.module.ts`:
   - Import `DatabaseModule` (already global — just inject `MONGO_DB`)
   - Provide `EmailLeadsService`, declare `EmailLeadsController`

5. Register in `apps/api/src/app.module.ts`: add `EmailLeadsModule` to imports array

6. Add MongoDB index in `apps/api/src/database/ensure-indexes.service.ts`:
   - `db.collection('email_leads').createIndex({ email: 1 }, { unique: true })`

## Success Criteria

- [ ] `POST /email-leads` with valid body returns `{ success: true }` (201)
- [ ] Duplicate email upserts instead of erroring
- [ ] Invalid email returns 400
- [ ] Index created on `email_leads.email`
- [ ] No auth token required to call endpoint

## Risk Assessment

- ThrottlerGuard applies globally — at 60 req/min it's fine for a modal submit
- Email uniqueness enforced at DB level (index) as safety net even if app-level upsert has a race
