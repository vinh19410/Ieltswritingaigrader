---
type: brainstorm
date: 2026-07-08
topic: grading-ux-device-guard-rewrite-score
status: approved-design
modes: [markdown]
---

# Brainstorm: Grading UX, Device Guard, Rewrite Score

## Summary

Approved direction: implement one cohesive grading UX/backend pass. Scope covers criterion tab colors, essay-click tab navigation, app device support guard, deterministic duplicate-error cleanup, full-sentence contextual corrections, and improved essay overall score.

Final approach: **Cohesive B** — contract/backend/frontend together, with tests. UI-only patch rejected because it cannot reliably prevent duplicate AI errors or show rewrite score fields already dropped by backend.

## Problem-First Diagnosis

User-visible pain is not only visual polish. The deeper issue: grading feedback feels inconsistent when colors change only on active tabs, essay highlights do not drive criterion context, mobile/tablet layout can break learning flow, AI repeats the same mistake across criteria, corrections are too phrase-level, and improved essay lacks an overall post-improvement score.

Underlying product problem: learners need each feedback item to map clearly to IELTS criteria and see an actionable, trustworthy path from original essay -> corrected sentence -> improved essay score.

## Requirements

| Area | Decision |
| --- | --- |
| Expected output | Product app shows criterion-consistent colors, click-linked essay/errors, device guard, deduped inline errors, full-sentence corrections, and improved essay overall score. |
| Acceptance criteria | Inactive criterion tabs keep faint criterion color; active tabs use stronger color + border; clicking an essay error opens the matching criterion tab; phone shows unsupported message; tablet portrait asks rotate; duplicate inline spans appear once; correction is full sentence; rewrite card shows overall after improvement. |
| Scope | Product app routes, fullscreen app flows, grading prompt, backend dedupe, rewrite response/persistence, contracts, focused tests. |
| Out of scope | Landing/auth/legal pages device lock, original score-calculation change, broad results redesign, durable Full Test history, new dependencies. |
| Constraints | Keep pnpm/Turborepo stack; use existing Radix/Tailwind patterns; preserve legacy cached results; no fake data; no plan IDs in code artifacts. |
| Touchpoints | `packages/contracts/src/grading-contracts.ts`, `apps/api/src/grading/grading-prompt-builder.ts`, `apps/api/src/grading/grading.service.ts`, `apps/api/src/grading/grading-rewrite.service.ts`, `apps/web/src/app/components/GradingResults.tsx`, `grading-results-score-sections.tsx`, `essay-annotation-view.tsx`, Full Test/session route surfaces. |

## Codebase Findings

- Repo is WriteBuddy monorepo: Vite/React web, NestJS API, MongoDB, OpenAI, shared Zod contracts.
- Criterion styling exists in `grading-inline-error-criterion-styles.ts`, but main criterion tabs only color active state.
- Inline error list can scroll to essay highlight; essay highlight click does not open the matching criterion tab yet.
- Full Test uses split layout and `min-width: 1024px`; no app-wide phone/tablet orientation guard exists.
- Grading prompt already includes dedupe/diversity guidance, but no deterministic backend dedupe after alignment.
- Rewrite prompt and contract include `upgradedBands` + `wordCount`, but rewrite service currently returns/persists only `fullEssayRewrite` and collocations.

## Evaluated Approaches

### A. UI-only + prompt tweak

Pros:
- Fastest visible change.
- Low backend risk.

Cons:
- Duplicate AI errors can still ship.
- Rewrite score still unreliable because backend drops fields.
- Treats symptoms, not grading trust issue.

Verdict: reject.

### B. Cohesive contract/backend/frontend pass

Pros:
- Fixes visible UX and data-quality causes together.
- Backend dedupe makes AI output stable enough for demo/product trust.
- Reuses existing contracts, tests, Radix/Tailwind components.
- Legacy cached results can degrade gracefully.

Cons:
- Touches more files.
- Needs focused API + web typecheck.

Verdict: approved.

### C. Strict fail/retry AI output

Pros:
- Strongest validation posture.
- Forces model compliance.

Cons:
- Higher latency and failure rate.
- Too strict for prototype/product demo path.

Verdict: reject for now.

## Approved Design

### Criterion Colors

- Move inactive/active tab classes into a shared criterion style map.
- Inactive state: faint criterion background/text/border.
- Active state: stronger background/text and visible border.
- Keep count badges readable and not color-only.

### Essay Click -> Criterion Tab

- Make criterion tabs controlled by `GradingResults`.
- `EssayAnnotationView` receives `onAnnotationSelect`.
- On essay highlight click:
  - find matching annotation item by id
  - set active criterion tab from `item.criterion`
  - scroll or focus related error row if practical
  - preserve current active highlight behavior
- Legacy missing criterion falls back to neutral/uncategorized behavior, not fake grammar mapping.

### Device Guard

- Apply to product app surfaces, not public landing/auth/legal.
- Phone `<768px`: show unsupported mobile app message.
- Tablet portrait `>=768px` and portrait orientation: show rotate-landscape message.
- Tablet landscape and desktop: render app normally.
- Full Test and submit split layouts should use tablet-landscape-or-desktop readiness, not only generic desktop assumptions.

### Duplicate Error Control

- Keep prompt dedupe/diversity rule.
- Add backend deterministic cleanup after quote alignment:
  - normalize aligned essay span
  - keep first occurrence/model-selected criterion
  - remove duplicate same-span examples across categories/criteria
  - recompute category counts
  - drop empty categories
- Do not infer or reassign criteria on frontend.

### Full-Sentence Contextual Correction

- Prompt requires `correction` to be a complete English sentence with enough context, not a short phrase.
- Error `text` remains exact quote for highlight.
- UI label can stay same; content becomes sentence-level.
- Avoid adding a second field unless later data shows old compact correction is needed.

### Improved Essay Overall Score

- Extend rewrite response with optional `upgradedOverallBand`.
- Compute `upgradedOverallBand` in backend from `upgradedBands`, rounded nearest 0.5, instead of trusting model arithmetic.
- Persist and return `upgradedBands`, `wordCount`, and `upgradedOverallBand`.
- Rewrite card displays:
  - prominent `Overall sau cải thiện`
  - 2x2 criterion upgraded bands
  - word count
  - improved essay + collocations
- Cached legacy rewrites without these fields render rewrite/collocations only; regenerated rewrites fill new fields.

## Risks And Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Guard blocks too much app | Users cannot browse content on phone | Limit to product app routes; keep public/auth/legal accessible. |
| Backend dedupe removes useful duplicate context | Less feedback volume | Dedupe only exact/normalized aligned span; keep distinct spans. |
| Correction full sentence makes panel tall | Dense UI | Keep compact typography and collapse only if later needed. |
| Cached rewrites miss scores | Some old rows lack post-score | Optional fields + graceful UI fallback; regenerate on cache invalid if needed. |
| Tailwind dynamic classes missed | Colors not generated | Use explicit class strings in source, no constructed class names. |

## Success Metrics

- Four criterion tabs always show criterion color, inactive and active.
- Clicking an essay highlight opens the matching criterion tab.
- Phone app route shows mobile unsupported message.
- iPad/tablet portrait shows rotate-landscape message.
- iPad Air landscape and desktop show split app UI.
- Same aligned essay span appears in only one inline error example.
- New inline correction is a complete contextual sentence.
- Improved essay card shows upgraded overall band when rewrite API returns upgraded bands.
- Focused API tests and web typecheck pass.

## Recommended Next Plan

Use `/ck:plan --tdd` because this changes shared contracts, prompt behavior, backend normalization, rewrite persistence, and UI flow.

Suggested plan title:

`Grading UX Device Guard Rewrite Score`

Suggested phases:

1. Contract and backend scoring/rewrite persistence.
2. Grading prompt and duplicate-error normalization.
3. App device guard and responsive split rules.
4. Criterion tab color and essay-click navigation.
5. Tests, typecheck, visual verification, docs impact.

## Stakeholder Message

We should not solve this as cosmetic CSS only. The visible UX problems come from both UI state and grading output quality. A cohesive pass costs more than a quick patch, but it prevents repeated AI errors, makes correction text more usable, and lets the improved essay show a real post-improvement score.

## Unresolved Questions

None.
