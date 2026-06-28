---
phase: 2
title: "Add CLI command and script entry"
status: pending
priority: P2
effort: "10m"
dependencies: [1]
---

# Phase 2: Add CLI command and script entry

## Overview

Register the Task 2 crawler as a NestJS CLI command and add a package.json script entry, mirroring the Task 1 command pattern.

## Related Code Files

- Create: `apps/api/src/commands/crawl-youpass-task2.command.ts`
- Modify: `apps/api/src/commands/commands.module.ts` (register new command)
- Modify: `apps/api/package.json` (add script entry)

## Implementation Steps

1. Create `crawl-youpass-task2.command.ts`:
   - Import `crawlYoupassTask2` from the crawler script
   - `@Command({ name: 'crawl-youpass-task2', description: 'Crawl YouPass Task 2 writing questions' })`
   - Same `-o, --output <path>` option, default `local-export.json`
2. Register in `commands.module.ts` — add to providers array
3. Add script in `apps/api/package.json`:
   ```json
   "crawl:youpass-task2": "npx nest start --entryFile cli -- crawl-youpass-task2"
   ```

## Success Criteria

- [ ] Command file compiles
- [ ] Command registered in module
- [ ] `pnpm --filter @ielts-writing-ai-grader/api crawl:youpass-task2` invokes the crawler
