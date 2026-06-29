---
phase: 2
title: Implement MongoDB module and config
status: completed
priority: P1
effort: 1.5h
dependencies:
  - 1
---

# Phase 2: Implement MongoDB module and config

## Overview

Create a custom NestJS module wrapping the native MongoDB driver (v7). Use `@nestjs/config` for env-based configuration. Provide `MongoClient` and `Db` as injectable tokens with proper lifecycle management.

## Requirements

- Functional: MongoDB connection available via DI throughout the app
- Non-functional: Graceful shutdown (close client on app destroy), configurable via `.env`

## Architecture

```
src/
├── config/
│   └── database-config.ts         (config factory)
├── database/
│   ├── database.module.ts         (global module)
│   ├── database.providers.ts      (MongoClient + Db providers)
│   └── database.constants.ts      (injection tokens)
```

## Related Code Files

- Create: `src/config/database-config.ts`
- Create: `src/database/database.module.ts`
- Create: `src/database/database.providers.ts`
- Create: `src/database/database.constants.ts`
- Modify: `src/app.module.ts` (import DatabaseModule, ConfigModule)

## Implementation Steps

1. Create `src/database/database.constants.ts`:
   ```typescript
   export const MONGO_CLIENT = 'MONGO_CLIENT';
   export const MONGO_DB = 'MONGO_DB';
   ```

2. Create `src/config/database-config.ts` using `registerAs`:
   ```typescript
   import { registerAs } from '@nestjs/config';

   export const databaseConfig = registerAs('database', () => ({
     uri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017',
     dbName: process.env.MONGODB_DB_NAME ?? 'ielts_writing_ai_grader',
     appName: 'ielts-writing-ai-grader-api',
     serverSelectionTimeoutMs: Number(process.env.MONGODB_TIMEOUT_MS) || 10000,
   }));
   ```

3. Create `src/database/database.providers.ts`:
   - Async provider for `MONGO_CLIENT`: creates `MongoClient`, connects, returns client
   - Async provider for `MONGO_DB`: injects `MONGO_CLIENT`, calls `client.db(dbName)`
   - Both use `ConfigService` to read database config namespace

4. Create `src/database/database.module.ts`:
   - `@Global()` module
   - Imports `ConfigModule.forFeature(databaseConfig)`
   - Registers async providers
   - Exports `MONGO_CLIENT` and `MONGO_DB` tokens
   - Implements `OnModuleDestroy` to close MongoClient

5. Update `src/app.module.ts`:
   - Import `ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })`
   - Import `DatabaseModule`

6. Verify: app boots and connects to MongoDB (check logs).

## Success Criteria

- [ ] `MONGO_CLIENT` and `MONGO_DB` injectable across the app
- [ ] Connection uses env vars from `.env`
- [ ] Graceful shutdown closes MongoDB connection
- [ ] App boots without MongoDB if env var is missing (lazy connect pattern or fail-fast — choose fail-fast for now)

## Risk Assessment

- MongoDB Atlas may reject connections if IP not whitelisted — existing constraint, unchanged
- If `.env` missing, app should fail fast with clear error message
