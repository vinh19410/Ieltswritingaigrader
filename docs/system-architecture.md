# System Architecture

Last updated: 2026-05-24

## Overview

The repo is a pnpm/Turborepo workspace. The user-facing product flow still runs in the browser through the Vite/React web app. A small Hono API scaffold and shared contracts package now exist, but the web app does not call the API yet. There is no database, queue, auth, persistence, or external grading service.

## Architecture Diagram

```mermaid
flowchart TD
  R[Root package.json] --> T[turbo.json]
  T --> W[apps/web]
  T --> API[apps/api]
  T --> C[packages/contracts]
  W --> A[apps/web/index.html]
  A --> B[apps/web/src/main.tsx]
  B --> S[App.tsx]
  S --> Q[QuestionSelection]
  S --> D[EssaySubmission]
  S --> E[GradingResults]
  S --> F[ErrorTracking]
  S --> G[DrillExercises]
  S --> H[SubscriptionPlans]
  Q --> D
  D --> I[generateMockGrading]
  I --> E
  API --> C
```

## Runtime Layers

### Bootstrap Layer

- `apps/web/index.html` provides the root DOM node and imports the Vite entry module.
- `apps/web/src/main.tsx` mounts the React app and loads global styles.

### App Shell Layer

- `apps/web/src/app/App.tsx` owns the active tab state.
- The Results tab stays disabled until a grading result exists.
- The initial Questions section moves the app into Submit after a prompt is selected.
- Submit moves the app into the Results tab after grading.

### Feature Layer

- `QuestionSelection` displays Task 1 and Task 2 prompt options.
- `EssaySubmission` captures the selected prompt, task type, essay type, and essay body.
- `GradingResults` renders the band score breakdown and error examples.
- `ErrorTracking` renders the static progress dashboard with Recharts.
- `DrillExercises` renders the local practice flow.
- `SubscriptionPlans` renders pricing cards.

### Mock Data Layer

- `generateMockGrading` creates the grading object from the essay payload.
- Scores depend on word count plus random variance.
- Error categories, drill content, and pricing plans are hardcoded.

### API Scaffold Layer

- `apps/api/src/index.ts` creates a Hono server.
- `GET /health` returns a basic health payload.
- `POST /grading` validates the shared request schema and returns a placeholder response.
- Local development defaults the API to port `9001`.
- The route is intentionally not wired to a real grader.

### Contracts Layer

- `packages/contracts/src/grading-contracts.ts` exports Zod schemas and inferred TypeScript types.
- API request validation imports the contract package.
- The web app does not depend on the contracts package yet because it still uses local mock grading.

### Styling Layer

- `apps/web/src/styles/index.css` imports fonts, Tailwind, and theme CSS in order.
- `apps/web/src/styles/tailwind.css` configures Tailwind v4 scanning.
- `apps/web/src/styles/theme.css` defines CSS variables, dark mode values, and base element rules.
- `default_shadcn_theme.css` is a reference bundle artifact, not the active runtime theme source.

## Data Flow

1. User chooses a prompt in `QuestionSelection`.
2. `App` stores the selected question and opens `EssaySubmission`.
3. User writes the essay against the selected prompt.
4. Component validates that prompt and content are non-empty.
5. `App` calls `generateMockGrading`.
6. Result state is stored in `App`.
7. `GradingResults` renders the synthetic output.
8. User can move to drills or back to a new question.

## API Data Flow

1. API receives `POST /grading`.
2. Request JSON is parsed and validated by `gradingRequestSchema`.
3. Invalid requests return a `400` payload with validation issues.
4. Valid requests return a `202` placeholder grading response.

## External Dependencies In Use

- Radix UI primitives for form and tab behavior.
- shadcn-style wrappers for reusable controls.
- lucide-react for icons.
- Recharts for charts and progress visuals.

## Current Architectural Constraints

- A backend boundary exists as a scaffold, but it is not product-integrated yet.
- No persistence boundary exists yet.
- API contracts exist for the placeholder grading payload only.
- No auth or payment boundary exists yet.
- No file-upload pipeline exists yet.

## Design Tradeoffs

- The current design optimizes for demo clarity over data realism.
- Mock data keeps the flow interactive without external services.
- Static progress and plan screens reduce implementation complexity, but they should not be mistaken for live analytics or billing.

## Open Questions

- Should the API scaffold become the real grading service boundary?
- Should the web app stay client-only until product direction is confirmed?
- Should static demo modules become data-driven once a backend exists?
