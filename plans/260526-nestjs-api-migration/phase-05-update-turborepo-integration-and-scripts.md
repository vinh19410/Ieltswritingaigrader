---
phase: 5
title: Update Turborepo integration and scripts
status: completed
priority: P2
effort: 1h
dependencies:
  - 1
  - 3
  - 4
---

# Phase 5: Update Turborepo integration and scripts

## Overview

Update `package.json` scripts, Turborepo pipeline config, and root-level commands to work with the NestJS app structure.

## Requirements

- Functional: `pnpm run dev` starts both web + API via Turborepo, `pnpm run build` compiles API
- Non-functional: Same DX — API on port 9001, hot reload on file changes

## Related Code Files

- Modify: `apps/api/package.json` (scripts)
- Modify: `turbo.json` (if needed)
- Modify: root `README.md` (update API scaffold description)

## Implementation Steps

1. Update `apps/api/package.json` scripts:
   ```json
   {
     "scripts": {
       "build": "nest build",
       "dev": "nest start --watch",
       "start": "node dist/main.js",
       "start:prod": "node dist/main.js",
       "typecheck": "tsc --noEmit",
       "import:writing-questions": "nest start --entryFile cli -- import",
       "crawl:youpass-task1": "nest start --entryFile cli -- crawl-youpass",
       "test": "node --test dist/**/*.test.js",
       "test:writing-questions-importer": "node --test dist/writing-question-importer/*.test.js"
     }
   }
   ```

2. Verify `turbo.json` still works:
   - `build` task with `dependsOn: ["^build"]` — NestJS `nest build` outputs to `dist/`
   - `dev` task with `persistent: true` — `nest start --watch` is persistent
   - No changes needed if output pattern `dist/**` matches

3. Ensure contracts builds before API:
   - Current: `"dev": "pnpm --filter @ielts-writing-ai-grader/contracts run build && tsx watch src/index.ts"`
   - New: Turborepo `^build` dependency handles this automatically for `build`
   - For `dev`: NestJS watch mode + Turborepo `dependsOn: ["^build"]` on dev task
   - May need: add `"dependsOn": ["^build"]` to dev task in turbo.json

4. Update root `README.md`:
   - Change "API scaffold: `apps/api/src/index.ts`" → "API: `apps/api/src/main.ts` (NestJS)"
   - Update project structure section

5. Test full workflow:
   - `pnpm install` (new deps)
   - `pnpm run build` (both workspaces)
   - `pnpm run dev` (both workspaces in parallel)
   - Verify web app still proxies to API on port 9001

## Success Criteria

- [ ] `pnpm run dev` starts API with hot reload on port 9001
- [ ] `pnpm run build` compiles API to `dist/`
- [ ] `pnpm run typecheck` passes for API workspace
- [ ] Turborepo correctly orders contracts build before API build
- [ ] Root test commands still work

## Risk Assessment

- `nest start --watch` uses `tsc --watch` internally — may be slower than `tsx watch` but more reliable for NestJS decorators
- If contracts ESM import fails at runtime, add `"dependsOn": ["^build"]` to dev task
