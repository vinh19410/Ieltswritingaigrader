---
type: brainstorm-report
date: 2026-05-25
topic: mongodb-atlas-youpass-writing-importer
status: agreed
---

# MongoDB Atlas YouPass Writing Importer Brainstorm

## Summary

Build an importer pipeline, not a Cloudflare-bypass crawler.
Input comes from a user-provided local export or manual capture from YouPass Writing Task 1 and Task 2 pages.
Importer normalizes records, dedupes by content hash, then inserts into MongoDB Atlas with `status: "draft"`.

## Problem

Current app has only static writing prompts in `apps/web/src/app/components/writing-questions.ts`.
User wants a rerunnable script to update a question bank from YouPass Writing Task 1 and Task 2 sources.
Direct CLI requests to YouPass returned Cloudflare `403` challenge, and content rights are not confirmed.

## Requirements

| Area | Decision |
| --- | --- |
| Output | Rerunnable importer script/pipeline |
| Source | Local JSON export/manual capture only for first round, not live bypass crawl |
| Storage | MongoDB Atlas |
| Config | `MONGODB_URI` in `.env.example`; real value provided by user locally |
| Collection | `writing_questions` |
| Insert status | All newly imported rows use `draft` |
| Data fields | `task`, `type`, `title`, `prompt`, `sourceUrl`, `imageUrl`, `difficulty`, `tags`, `sampleAnswer`, raw payload |
| Sample answers | Store for internal reference only; keep draft-only until rights are confirmed |
| Safety | No Cloudflare bypass, no auto-publish, no secrets committed |
| App integration | Out of scope for first round |

## Evaluated Approaches

| Approach | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| Local export importer | Stable, auditable, safest with unclear rights, easy rerun | Requires user to provide source file | Recommended |
| Browser automation with user session | More automatic | Brittle, terms/copyright risk, may still be blocked | Defer |
| Official feed/API/permission | Clean production path | Requires third-party agreement | Best long-term |

## Recommended Design

Create a TypeScript CLI under the API workspace or root scripts area.
It should accept a JSON input file via `--input` and optional `--source-name youpass`.
It parses local data, validates each record with Zod, transforms into MongoDB documents, computes `contentHash`, then upserts/skips duplicates.

Suggested command shape:

```bash
pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input ./data/youpass-writing.json
```

Collection: `writing_questions`.

Suggested document shape:

```ts
{
  task: "task1" | "task2",
  type: string,
  title: string,
  prompt: string,
  sourceName: "youpass",
  sourceUrl: string,
  imageUrl?: string,
  difficulty?: string,
  tags: string[],
  sampleAnswer?: string,
  status: "draft",
  contentHash: string,
  rawPayload: unknown,
  crawledAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Recommended indexes:

- Unique index on `contentHash`.
- Non-unique index on `{ task: 1, status: 1 }`.
- Optional non-unique index on `sourceUrl`.

## MongoDB Atlas Considerations

- Store connection string in `.env.local` or deployment secret, never git.
- Use a least-privilege database user scoped to the app database.
- Add `.env.example` with `MONGODB_URI=` and optional `MONGODB_DB_NAME=ielts_writing_ai_grader`.
- Use database name from `MONGODB_DB_NAME` when present; otherwise use the database name embedded in the Atlas URI.
- Use dry-run mode before writing.
- Log counts only; avoid dumping full copyrighted content in terminal logs.

## Validation

Importer is done when:

- Accepts local input file.
- Validates all supported fields.
- Inserts valid new records as `draft`.
- Skips duplicates by `contentHash`.
- Reports inserted/skipped/invalid counts.
- Fails fast on missing MongoDB config.
- Does not require bypassing Cloudflare.

## Risks

| Risk | Mitigation |
| --- | --- |
| Copyright/terms unclear | Keep records draft, require user-provided export, preserve `sourceUrl` |
| Data shape changes | Validate via Zod and store `rawPayload` |
| Duplicate prompts | Stable normalized `contentHash` |
| Atlas secrets leak | Env-only config, no `.env` commit |
| UI assumes hardcoded questions | Keep UI integration out of first round |

## Next Steps

1. Create implementation plan for MongoDB Atlas importer.
2. Add MongoDB dependency and config only if plan approved.
3. Define input fixture format.
4. Add importer script with dry-run and write modes.
5. Update docs after implementation.

## Unresolved Questions

None.
