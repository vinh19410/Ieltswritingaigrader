---
phase: 4
title: Convert CLI scripts to NestJS commands
status: completed
priority: P2
effort: 2h
dependencies:
  - 2
---

# Phase 4: Convert CLI scripts to NestJS commands

## Overview

Convert the writing-question importer CLI and YouPass crawler into NestJS standalone commands using `nest-commander`. This gives CLI scripts access to the same DI container (MongoDB, config) as the HTTP app.

## Requirements

- Functional: Same CLI behavior — `import:writing-questions` and `crawl:youpass-task1` produce identical output
- Non-functional: Reuse DatabaseModule, ConfigModule from the app

## Architecture

```
src/
├── cli.ts                              (standalone CLI bootstrap)
├── commands/
│   ├── commands.module.ts
│   ├── import-writing-questions.command.ts
│   └── crawl-youpass-task1.command.ts
├── writing-question-importer/          (keep existing logic files, remove CLI entry)
│   ├── run-writing-question-import.ts
│   ├── parse-writing-question-import-file.ts
│   ├── normalize-writing-question-record.ts
│   ├── create-writing-question-content-hash.ts
│   ├── build-writing-question-document.ts
│   ├── ensure-writing-question-indexes.ts
│   ├── writing-question-repository.ts
│   ├── writing-question-import-schema.ts
│   ├── load-writing-question-import-config.ts
│   ├── parse-import-writing-questions-args.ts
│   ├── create-mongodb-client.ts
│   └── *.test.ts (keep all tests)
├── writing-question-crawler/
│   └── crawl-youpass-task1.ts          (keep logic, remove CLI bootstrap)
```

## Related Code Files

- Create: `src/cli.ts`
- Create: `src/commands/commands.module.ts`
- Create: `src/commands/import-writing-questions.command.ts`
- Create: `src/commands/crawl-youpass-task1.command.ts`
- Delete: `src/writing-question-importer/import-writing-questions-cli.ts` (replaced by command)
- Modify: `src/writing-question-crawler/crawl-youpass-task1.ts` (extract logic from CLI bootstrap)

## Implementation Steps

1. Install `nest-commander`:
   ```
   pnpm --filter @ielts-writing-ai-grader/api add nest-commander
   ```

2. Create `src/cli.ts` (standalone NestJS app for CLI):
   ```typescript
   import { CommandFactory } from 'nest-commander';
   import { CommandsModule } from './commands/commands.module';

   async function bootstrap() {
     await CommandFactory.run(CommandsModule, ['warn', 'error']);
   }
   bootstrap();
   ```

3. Create `src/commands/commands.module.ts`:
   - Import `ConfigModule.forRoot()`, `DatabaseModule`
   - Provide both command classes

4. Create `src/commands/import-writing-questions.command.ts`:
   - Use `@Command({ name: 'import', description: '...' })`
   - Options: `--input <path>`, `--apply`, `--source <name>`, `--collection <name>`
   - Inject `MONGO_DB` or use existing `runWritingQuestionImport()` function
   - Keep existing importer logic files unchanged — just wire them into the command
   - Print same summary format as current CLI

5. Create `src/commands/crawl-youpass-task1.command.ts`:
   - Use `@Command({ name: 'crawl-youpass', description: '...' })`
   - Options: `--output <path>` (default: `local-export.json`)
   - Extract crawl logic from `crawl-youpass-task1.ts` into an exported function
   - Command calls the function and prints results

6. Delete `src/writing-question-importer/import-writing-questions-cli.ts`.

7. Refactor `src/writing-question-crawler/crawl-youpass-task1.ts`:
   - Export `crawlYoupassTask1(output: string): Promise<void>` function
   - Remove the `parseArgs` + top-level execution at bottom

8. Update `package.json` scripts:
   ```json
   "import:writing-questions": "nest start --entryFile cli -- import",
   "crawl:youpass-task1": "nest start --entryFile cli -- crawl-youpass"
   ```

9. Verify: run both CLI commands, confirm identical output.

## Success Criteria

- [ ] `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file>` works (dry-run)
- [ ] `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file> --apply` works
- [ ] `pnpm --filter @ielts-writing-ai-grader/api crawl:youpass-task1` works
- [ ] All existing importer unit tests pass unchanged
- [ ] CLI commands have access to DI (MongoDB, config)

## Risk Assessment

- `nest-commander` adds a dependency — lightweight, well-maintained, official NestJS ecosystem
- Existing test files import from relative paths — keep file locations stable, only remove CLI entry point
- Crawler uses top-level await pattern — refactor to exported async function
