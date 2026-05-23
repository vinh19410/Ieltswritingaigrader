# System Architecture

Last updated: 2026-05-23

## Overview

The app is a single-page React frontend. All product flows currently run in the browser. There is no server process, database, queue, or external API in the current snapshot.

## Architecture Diagram

```mermaid
flowchart TD
  A[index.html] --> B[src/main.tsx]
  B --> C[App.tsx]
  C --> D[EssaySubmission]
  C --> E[GradingResults]
  C --> F[ErrorTracking]
  C --> G[DrillExercises]
  C --> H[SubscriptionPlans]
  D --> I[generateMockGrading]
  I --> E
```

## Runtime Layers

### Bootstrap Layer

- `index.html` provides the root DOM node and imports the Vite entry module.
- `src/main.tsx` mounts the React app and loads global styles.

### App Shell Layer

- `src/app/App.tsx` owns the active tab state.
- The Results tab stays disabled until a grading result exists.
- Submit moves the app into the Results tab after grading.

### Feature Layer

- `EssaySubmission` captures prompt, task type, essay type, and essay body.
- `GradingResults` renders the band score breakdown and error examples.
- `ErrorTracking` renders the static progress dashboard with Recharts.
- `DrillExercises` renders the local practice flow.
- `SubscriptionPlans` renders pricing cards.

### Mock Data Layer

- `generateMockGrading` creates the grading object from the essay payload.
- Scores depend on word count plus random variance.
- Error categories, drill content, and pricing plans are hardcoded.

### Styling Layer

- `src/styles/index.css` imports fonts, Tailwind, and theme CSS in order.
- `src/styles/tailwind.css` configures Tailwind v4 scanning.
- `src/styles/theme.css` defines CSS variables, dark mode values, and base element rules.
- `default_shadcn_theme.css` is a reference bundle artifact, not the active runtime theme source.

## Data Flow

1. User types a prompt and essay into `EssaySubmission`.
2. Component validates that prompt and content are non-empty.
3. `App` calls `generateMockGrading`.
4. Result state is stored in `App`.
5. `GradingResults` renders the synthetic output.
6. User can move to drills or back to a new essay.

## External Dependencies In Use

- Radix UI primitives for form and tab behavior.
- shadcn-style wrappers for reusable controls.
- lucide-react for icons.
- Recharts for charts and progress visuals.

## Current Architectural Constraints

- No backend boundary exists yet.
- No persistence boundary exists yet.
- No API contract exists yet.
- No auth or payment boundary exists yet.
- No file-upload pipeline exists yet.

## Design Tradeoffs

- The current design optimizes for demo clarity over data realism.
- Mock data keeps the flow interactive without external services.
- Static progress and plan screens reduce implementation complexity, but they should not be mistaken for live analytics or billing.

## Open Questions

- What service boundary should host real grading logic later?
- Should the app stay client-only until the product direction is confirmed?
- Should static demo modules become data-driven once a backend exists?
