---
date: 2026-05-26
topic: mongodb-atlas-writing-question-importer
---

# MongoDB Atlas Writing Question Importer

## Context

Implemented the plan at `plans/260525-1534-mongodb-atlas-writing-question-importer/` for an API-local importer. Scope stayed narrow: local JSON input, MongoDB Atlas draft records, no web integration, no crawler, no publish flow.

## What Happened

- Added `apps/api` script `import:writing-questions`.
- Added importer modules for args parsing, env config, JSON parsing, normalization, deterministic hashing, MongoDB document mapping, indexes, repository upserts, and CLI orchestration.
- Added `.env.example` placeholders for `MONGODB_URI` and `MONGODB_DB_NAME`.
- Added synthetic fixture and Node test-runner coverage, including dry-run read-only behavior, draft-only documents, hash stability, pnpm argument separator handling, and MongoDB error redaction.
- Added the official `mongodb` driver and API-local `zod` dependency.
- Updated README, architecture, codebase summary, roadmap, changelog, code standards, deployment guide, and plan status.

## Decisions

- Dry-run still requires MongoDB so it can report existing-hash counts without writes.
- `--apply` is the only write mode.
- Documents are forced to `status: "draft"`.
- Hash input excludes sample answers and raw payloads.
- CLI output may include target metadata, aggregate counts, and sanitized validation issue paths, but not prompts, sample answers, raw payloads, or sensitive values.

## Verification

- `pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer`
- `pnpm --filter @ielts-writing-ai-grader/api typecheck`
- `pnpm run typecheck`
- `pnpm run check`
- Manual CLI checks for `-- --help` and missing `MONGODB_URI`

## Next

- Run a real user-provided export through dry-run before any apply.
- Use a least-privilege Atlas user and non-production collection for first smoke.
- Confirm redistribution rights before any future publish flow.
