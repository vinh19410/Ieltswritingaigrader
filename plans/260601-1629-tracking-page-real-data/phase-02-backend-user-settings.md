---
phase: 2
title: "Backend User Settings"
status: pending
priority: P1
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Backend User Settings

## Overview

NestJS module for user settings CRUD. Stores target band per user in `user_settings` collection.

## Requirements

- `GET /user-settings` — returns current user's settings (auth required)
- `PATCH /user-settings` — updates targetBand (validates 4.0–9.0 step 0.5, or null to unset)
- Creates default doc on first read if none exists (targetBand: null)
- Unique index on userId

## Architecture

```
UserSettingsController → UserSettingsService → MongoDB (user_settings collection)
```

## Related Code Files

- Create: `apps/api/src/user-settings/user-settings.module.ts`
- Create: `apps/api/src/user-settings/user-settings.controller.ts`
- Create: `apps/api/src/user-settings/user-settings.service.ts`
- Modify: `apps/api/src/app.module.ts` (import UserSettingsModule)
- Modify: `apps/api/src/database/ensure-indexes.service.ts` (add user_settings index)

## Implementation Steps

1. Create `user-settings.service.ts`:
   - Inject `MONGO_DB`
   - `getSettings(userId: string)`: findOne or return default `{ targetBand: null }`
   - `updateSettings(userId: string, data: UpdateUserSettingsRequest)`: upsert with `$set`

2. Create `user-settings.controller.ts`:
   - `@UseGuards(AuthGuard)` (from `../auth/auth.guard`) on both endpoints
   - `@UserId() userId: string` (from `../auth/user-id.decorator`) — NOT from request params
   - `GET /user-settings` → calls service.getSettings(userId)
   - `PATCH /user-settings` → manual validation with `updateUserSettingsRequestSchema.safeParse(body)`, throw `BadRequestException` on failure (matching `grading.controller.ts` pattern — no Zod pipe exists in codebase)

3. Create `user-settings.module.ts`:
   - Import nothing extra (DatabaseModule is global, AuthGuard uses direct file import + ConfigService which is global)
   - Provide service, export service (tracking module will need it)

<!-- Red Team: Fixed validation pattern, added @UserId spec, nullable targetBand, documented AuthGuard resolution -->

4. Register in `app.module.ts`

5. Add index in `ensure-indexes.service.ts`:
   ```ts
   await db.collection('user_settings').createIndex(
     { userId: 1 },
     { unique: true }
   );
   ```

## Success Criteria

- [ ] `GET /user-settings` returns `{ targetBand: null }` for new user
- [ ] `PATCH /user-settings` with `{ targetBand: 7.5 }` persists and returns updated settings
- [ ] `PATCH /user-settings` with `{ targetBand: null }` unsets target band
- [ ] Invalid values (3.5, 9.5, 6.3) rejected with 400
- [ ] Unauthenticated requests return 401
