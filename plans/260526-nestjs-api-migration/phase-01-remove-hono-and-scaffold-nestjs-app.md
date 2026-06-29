---
phase: 1
title: Remove Hono and scaffold NestJS app
status: completed
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Remove Hono and scaffold NestJS app

## Overview

Strip Hono dependencies and create a fresh NestJS application structure inside `apps/api`. Set up tsconfig for NestJS (CJS, decorators), install NestJS core packages, and create the bootstrap entry point.

## Requirements

- Functional: NestJS app boots and listens on port 9001
- Non-functional: CJS module output, decorator metadata enabled, strict mode off (match current)

## Architecture

```
apps/api/
├── nest-cli.json
├── tsconfig.json          (rewritten for NestJS CJS)
├── tsconfig.build.json
├── package.json           (updated deps)
├── src/
│   ├── main.ts            (NestJS bootstrap)
│   ├── app.module.ts      (root module)
│   └── app.controller.ts  (health endpoint placeholder)
```

## Related Code Files

- Delete: `src/index.ts` (Hono entry)
- Delete: `src/writing-questions/get-writing-questions-route.ts` (migrated in phase 3)
- Create: `src/main.ts`, `src/app.module.ts`, `src/app.controller.ts`
- Modify: `package.json`, `tsconfig.json`

## Implementation Steps

1. Remove Hono dependencies from `package.json`:
   - Remove `hono`, `@hono/node-server`
   - Remove `"type": "module"` field (switch to CJS)

2. Install NestJS dependencies:
   ```
   @nestjs/common @nestjs/core @nestjs/platform-express
   @nestjs/config @nestjs/cli
   reflect-metadata rxjs
   ```
   Dev deps: `@nestjs/cli @nestjs/testing @types/express`

3. Rewrite `tsconfig.json`:
   ```json
   {
     "compilerOptions": {
       "module": "commonjs",
       "target": "ES2022",
       "lib": ["ES2022"],
       "declaration": true,
       "removeComments": true,
       "emitDecoratorMetadata": true,
       "experimentalDecorators": true,
       "allowSyntheticDefaultImports": true,
       "esModuleInterop": true,
       "sourceMap": true,
       "outDir": "./dist",
       "rootDir": "./src",
       "baseUrl": "./",
       "incremental": true,
       "skipLibCheck": true,
       "strictNullChecks": true,
       "forceConsistentCasingInFileNames": true,
       "noFallthroughCasesInSwitch": true
     },
     "include": ["src"],
     "exclude": ["node_modules", "dist"]
   }
   ```

4. Create `tsconfig.build.json`:
   ```json
   {
     "extends": "./tsconfig.json",
     "exclude": ["node_modules", "dist", "**/*.test.ts", "**/*.spec.ts"]
   }
   ```

5. Create `nest-cli.json`:
   ```json
   {
     "$schema": "https://json.schemastore.org/nest-cli",
     "collection": "@nestjs/schematics",
     "sourceRoot": "src",
     "compilerOptions": {
       "deleteOutDir": true
     }
   }
   ```

6. Create `src/main.ts`:
   ```typescript
   import { NestFactory } from '@nestjs/core';
   import { AppModule } from './app.module';

   async function bootstrap() {
     const app = await NestFactory.create(AppModule);
     app.enableCors({ origin: ['http://localhost:9000'] });
     await app.listen(process.env.PORT ?? 9001);
   }
   bootstrap();
   ```

7. Create `src/app.module.ts` with empty imports array (filled in later phases).

8. Create `src/app.controller.ts` with `GET /health` returning `{ ok: true, service: 'ielts-writing-ai-grader-api' }`.

9. Delete `src/index.ts`.

10. Verify: `npx nest build` compiles without errors.

## Success Criteria

- [ ] `hono` and `@hono/node-server` removed from package.json
- [ ] `"type": "module"` removed
- [ ] NestJS app compiles with `nest build`
- [ ] `nest start` boots and `GET /health` returns expected JSON on port 9001
- [ ] No `.js` extension imports (CJS doesn't need them)

## Risk Assessment

- Contracts package is ESM — `esModuleInterop: true` handles this for CJS consumers
- If contracts fail to import, may need to add `"exports"` field with CJS fallback to contracts package
