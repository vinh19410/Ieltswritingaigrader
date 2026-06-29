# Research Report: MVP Tech Stack For IELTS Writing AI Grader

---
type: research
created: 2026-05-24 13:09 Asia/Ho_Chi_Minh
scope: MVP technology stack decision
status: complete
---

## Executive Summary

Recommendation: keep current pnpm/Turborepo + Vite/React + Hono + Zod monorepo. Do not migrate to Next.js, NestJS, Firebase, or a custom auth stack for MVP. The repo already has the correct boundary: web app, API service, shared contracts.

MVP should add only what makes grading real: OpenAI structured JSON response behind the Hono API, strict Zod validation, request persistence in Postgres/Supabase, and basic anonymous or email auth only when essay history is required. Payment, teacher workflow, LMS, upload pipeline, analytics, queue, and multi-model routing should stay post-MVP.

Brutal call: the fastest credible MVP is not "full SaaS". It is "paste essay -> real AI grading -> save result -> view history". Anything beyond that risks delaying validation.

## Research Methodology

- Sources consulted: repo docs/code + official framework docs.
- Date range: repo state 2026-05-23 to 2026-05-24; external docs checked 2026-05-24.
- Key terms: Hono Node adapter, Supabase Auth, Supabase RLS, Drizzle ORM TypeScript, OpenAI structured outputs, Vite deployment.
- Gemini: disabled by `.claude/.ck.json`.
- Docs-seeker: attempted for Hono/Supabase/Drizzle/OpenAI; Context7 returned no docs, fallback to official web/docs.

## Current Repo Baseline

Verified local stack:

- Workspace: pnpm 11 + Turborepo.
- Web: Vite 6, React 18, Tailwind v4, Radix/shadcn-style components, Recharts.
- API: Hono on Node via `@hono/node-server`.
- Contracts: Zod schemas in `packages/contracts`.
- Current gap: mock grading, no persistence, no auth, web not wired to API.

Relevant files:

- `README.md`
- `docs/project-overview-pdr.md`
- `docs/system-architecture.md`
- `docs/project-roadmap.md`
- `apps/api/src/index.ts`
- `packages/contracts/src/grading-contracts.ts`

## Recommended MVP Stack

| Layer | Recommendation | Why |
| --- | --- | --- |
| Package manager | pnpm | Already canonical; workspace exists. |
| Monorepo | Turborepo | Already works; enough for web/api/contracts. |
| Frontend | Vite + React | Fast MVP; current app already built. |
| UI | Existing Tailwind v4 + Radix/shadcn-style wrappers | Avoid UI rewrite. |
| API | Hono on Node | Already scaffolded; small surface; good for AI API boundary. |
| Contracts | Zod shared package | Already present; use for request/response validation. |
| AI grading | OpenAI Responses API with structured JSON output | Best fit for deterministic response shape. |
| DB | Supabase Postgres | Fast hosted Postgres + Auth/RLS path when history starts. |
| ORM/query | Drizzle ORM | Lightweight TypeScript SQL model; less ceremony than Prisma for MVP. |
| Auth | Supabase Auth, email magic link later | Add only when saving user history. |
| Hosting | Vercel for web, Railway/Fly/Render for Node API, Supabase for DB | Minimal ops. Choose one API host after deployment decision. |
| Testing | Vitest for units, Playwright later for core flow | No need for heavy test stack yet. |

## MVP Architecture

```mermaid
flowchart TD
  User[User] --> Web[Vite React Web]
  Web --> API[Hono API]
  API --> Contracts[Zod Contracts]
  API --> OpenAI[OpenAI Structured Output]
  API --> DB[(Supabase Postgres)]
  DB --> API
  API --> Web
```

## Feature Scope By Phase

### Phase 1: Real Grading, No Accounts

- Web calls `POST /grading`.
- API validates request via shared Zod contract.
- API calls OpenAI with strict JSON schema.
- API returns band score, criterion scores, issues, suggestions, drill seeds.
- Store optional server logs only if needed for debugging; no user account yet.

This is the smallest useful MVP.

### Phase 2: Essay History

- Add Supabase Postgres tables: `grading_submissions`, `grading_results`.
- Add anonymous session id or Supabase Auth.
- Persist essay, prompt, score JSON, created timestamp.
- Web shows history/progress from real data.

### Phase 3: Account And Limits

- Add Supabase Auth.
- Add RLS policies on user-owned rows.
- Add quota counters before billing.
- Payment only after users prove willingness to return.

## Data Model Minimum

```sql
create table grading_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  task_type text not null,
  prompt text not null,
  essay text not null,
  created_at timestamptz not null default now()
);

create table grading_results (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references grading_submissions(id) on delete cascade,
  overall_band numeric(2,1) not null,
  result_json jsonb not null,
  model text not null,
  created_at timestamptz not null default now()
);
```

Keep JSONB for the rich grading payload. Extract columns only when querying needs prove real.

## AI Grading Contract

Use a strict structured output shape:

```ts
const gradingResultSchema = z.object({
  overallBand: z.number().min(0).max(9),
  criteria: z.object({
    taskAchievement: z.number().min(0).max(9),
    coherenceCohesion: z.number().min(0).max(9),
    lexicalResource: z.number().min(0).max(9),
    grammarRangeAccuracy: z.number().min(0).max(9),
  }),
  summary: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  corrections: z.array(z.object({
    original: z.string(),
    corrected: z.string(),
    reason: z.string(),
  })),
  drills: z.array(z.object({
    skill: z.string(),
    prompt: z.string(),
  })),
})
```

## Comparative Analysis

| Option | Verdict | Reason |
| --- | --- | --- |
| Keep Vite + Hono | Choose | Least rewrite; matches repo. |
| Move to Next.js full-stack | Reject for MVP | Rewrite cost; no current need for SSR/RSC. |
| NestJS API | Reject | Too heavy for one grading boundary. |
| Firebase | Reject | Fast auth, but weaker fit for relational essay history and analytics. |
| Supabase | Choose | Postgres + Auth + RLS gives clean growth path. |
| Prisma | Maybe later | Mature, but more generated-client ceremony. |
| Drizzle | Choose | Typed SQL, good for small TypeScript API. |
| Queue system | Defer | Grading can be synchronous first; add queue only if latency/cost requires. |
| Stripe | Defer | Billing before retention is premature. |

## Security Considerations

- Keep OpenAI key server-side only in `apps/api`.
- Never call LLM provider directly from web.
- Validate body size; IELTS essays do not need huge payloads.
- Add per-IP or per-session rate limit before public launch.
- Store model output as untrusted data; sanitize before rendering if rich text ever allowed.
- When using Supabase Auth, enable RLS and scope rows to user id.
- Do not store `.env` in git.

## Performance Insights

- Synchronous API grading is acceptable for MVP if timeout UX is clear.
- Add background jobs only when real latency exceeds user tolerance.
- Keep prompt small and rubric-specific to control token cost.
- Cache nothing initially; repeated essay grading has low cache hit rate and high correctness risk.
- Save raw model/version metadata for evaluation.

## Implementation Recommendations

1. Wire web to existing `POST /grading`.
2. Replace placeholder response schema with real grading result schema.
3. Add OpenAI server client in API.
4. Add deterministic validation and graceful fallback errors.
5. Add Supabase/Drizzle only when saving history starts.
6. Add tests for contracts and API validation.
7. Update docs to say grading is real only after API is wired.

## Common Pitfalls

- Rewriting to Next.js because it is popular. Not needed.
- Adding auth before saved history. Not needed.
- Building teacher/B2B flow before learner grading works. Too broad.
- Trusting LLM output without schema validation. Unsafe.
- Treating IELTS score as exact truth. Product copy should say AI estimate.
- Storing only final text feedback; keep structured criteria for future analytics.

## Resources & References

- Hono Node.js adapter: https://hono.dev/docs/getting-started/nodejs
- Supabase Auth: https://supabase.com/docs/guides/auth
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Drizzle ORM overview: https://orm.drizzle.team/docs/overview
- OpenAI Structured Outputs: https://platform.openai.com/docs/guides/structured-outputs
- Vite guide: https://vite.dev/guide/
- Turborepo docs: https://turbo.build/repo/docs

## Final Recommendation

Adopt this MVP stack:

```text
pnpm + Turborepo
Vite + React + Tailwind/Radix
Hono Node API
Zod contracts
OpenAI structured outputs
Supabase Postgres
Drizzle ORM
Supabase Auth later, only for saved history
```

## Next Steps

1. Create implementation plan for Phase 1: real grading endpoint.
2. Define final grading response schema in `packages/contracts`.
3. Implement OpenAI adapter in `apps/api`.
4. Wire `apps/web` submit flow to API.
5. Add contract/API tests.
6. Decide whether history is part of MVP v1 or MVP v1.1.

## Unresolved Questions

- Should MVP require login before grading, or allow first grading without account?
- Which deployment target preferred for Node API: Railway, Fly.io, Render, or Vercel serverless?
- Do we store essays immediately for product learning, or only after user consent/history feature?
