---
phase: 6
title: Testing and verification
status: completed
priority: P1
effort: 1.5h
dependencies:
  - 3
  - 4
  - 5
---

# Phase 6: Testing and verification

## Overview

Run all existing tests, verify HTTP endpoints match previous behavior, and ensure CLI commands produce identical output. Fix any import path issues from the CJS migration.

## Requirements

- Functional: All existing unit tests pass, all endpoints return correct responses
- Non-functional: No regressions in importer behavior

## Implementation Steps

1. **Fix import paths:**
   - Remove all `.js` extensions from imports (CJS doesn't need them)
   - Update any `import type` that referenced `.js` extensions
   - Grep for `from '.*\.js'` and remove extensions

2. **Run unit tests:**
   ```bash
   pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer
   ```
   - Fix any failures from CJS migration (likely import path issues)

3. **Manual endpoint verification:**
   - Start API: `pnpm --filter @ielts-writing-ai-grader/api dev`
   - `curl http://localhost:9001/health` → `{ "ok": true, "service": "ielts-writing-ai-grader-api" }`
   - `curl -X POST http://localhost:9001/grading -H 'Content-Type: application/json' -d '{"essay":{"content":"test","question":"q","task":"task1","type":"bar chart"}}'` → 202
   - `curl http://localhost:9001/writing-questions?task=task1&limit=5` → `{ items: [...], total: N }`

4. **CLI verification:**
   - `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input local-export.json` → dry-run output
   - `pnpm --filter @ielts-writing-ai-grader/api crawl:youpass-task1 -- --output /tmp/test.json` → crawl output

5. **Full workspace verification:**
   - `pnpm run build` — all workspaces compile
   - `pnpm run typecheck` — no type errors
   - `pnpm run dev` — both web + API start, web can reach API

6. **CORS verification:**
   - From web app on localhost:9000, verify API calls succeed (no CORS errors in browser console)

7. **Cleanup:**
   - Remove `dist/` and rebuild to ensure clean output
   - Remove any leftover Hono-related files
   - Delete `apps/api/dist/` old declaration files that reference Hono types

## Success Criteria

- [ ] All importer unit tests pass
- [ ] `GET /health` returns expected response
- [ ] `POST /grading` validates and returns placeholder
- [ ] `GET /writing-questions` returns paginated data from MongoDB
- [ ] CLI importer works in dry-run and apply modes
- [ ] CLI crawler works
- [ ] `pnpm run build` succeeds for entire workspace
- [ ] `pnpm run typecheck` passes
- [ ] Web app can call API without CORS issues
- [ ] No Hono references remain in codebase

## Risk Assessment

- Test files use Node.js built-in test runner — should work unchanged with CJS
- If tests import from relative paths with `.js` extensions, bulk-remove them
- MongoDB integration test requires Atlas connection — may skip in CI if no env vars
