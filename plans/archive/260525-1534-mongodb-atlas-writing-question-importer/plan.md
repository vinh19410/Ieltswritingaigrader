---
title: "MongoDB Atlas writing question importer"
description: "Add a rerunnable API-local CLI that imports local writing-question exports into MongoDB Atlas as draft-only records."
status: completed
priority: P2
effort: 12h
branch: "main"
tags: [feature, backend, database, api]
blockedBy: []
blocks: []
created: "2026-05-25T08:34:19.020Z"
createdBy: "ck:plan"
source: skill
---

# MongoDB Atlas writing question importer

## Overview

Create a safe first-round importer for user-provided YouPass Writing Task 1/Task 2 local exports. The importer lives in `apps/api`, validates and normalizes local JSON, computes a deterministic `contentHash`, and writes only `draft` documents into MongoDB Atlas collection `writing_questions` when `--apply` is explicit.

No app integration, live crawl, Cloudflare bypass, auto-publish, or public sample-answer exposure in this plan.

## Context Links

- [Brainstorm report](../reports/260525-1404-mongodb-atlas-youpass-writing-importer-brainstorm.md)
- [README](../../README.md)
- [Code standards](../../docs/code-standards.md)
- [System architecture](../../docs/system-architecture.md)
- [Codebase summary](../../docs/codebase-summary.md)

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Define importer contracts and config](./phase-01-define-importer-contracts-and-config.md) | Completed |
| 2 | [Implement local import CLI pipeline](./phase-02-implement-local-import-cli-pipeline.md) | Completed |
| 3 | [Add MongoDB Atlas persistence and indexes](./phase-03-add-mongodb-atlas-persistence-and-indexes.md) | Completed |
| 4 | [Add verification fixtures and scripts](./phase-04-add-verification-fixtures-and-scripts.md) | Completed |
| 5 | [Update documentation and handoff](./phase-05-update-documentation-and-handoff.md) | Completed |

## Dependencies

- No unfinished overlapping implementation plan found. Existing Turborepo, pnpm, sidebar, TanStack Router, and navigation plans are complete.
- Keep this as a narrow `apps/api` CLI. Do not start the previously discussed NestJS migration here.
- Add `mongodb` only to the API workspace; keep Zod patterns aligned with `packages/contracts`.
- Real Atlas credentials stay local. Commit only `.env.example` placeholders.
- Phase dependency chain: 1 -> 2 -> 3 -> 4. Phase 5 starts after Phase 3 and can run alongside Phase 4.

## Out Of Scope

- Web UI reading from MongoDB.
- Replacing static `WRITING_QUESTIONS`.
- Auth, admin dashboard, upload flow, cron sync, or public publishing.
- Live YouPass crawler, browser automation, Cloudflare bypass, or scraped-session reuse.

## Success Criteria

- `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file>` defaults to dry-run.
- `--apply` writes draft-only documents to `writing_questions`.
- Reruns skip/upsert duplicates by deterministic `contentHash`.
- Logs report counts only and never print prompts, sample answers, raw payloads, or secrets.
- `pnpm run typecheck` and API importer tests pass.

## Handoff

Implement with:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260525-1534-mongodb-atlas-writing-question-importer/plan.md
```

## Unresolved Questions

None for implementation. Public redistribution rights remain outside this plan and must be confirmed before any future publish flow.
