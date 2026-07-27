---
phase: 4
title: "UI + Documentation"
status: pending
priority: P1
effort: "3h"
dependencies: [3]
---

# Phase 4: UI + Documentation

## Overview

Add severity sort + badge rendering in existing criterion tabs. Implement neutral degradation for legacy results (soft parse of optional fields). Update `.env.example` and project docs. No schema changes, no model calls — UI feature + docs only.

**Goal**: Surface severity info to learners; prepare ops/users for new taxonomy.

## Requirements

- [ ] Severity sort in criterion error tabs (critical → major → minor → low)
- [ ] Severity badge color-coded near each error in inline view
- [ ] Neutral degradation: legacy results render without severity/errorType (no errors)
- [ ] **IMPORTANT #8 (email consumer)**: Verify `grading-email.service.ts` and `grading-report-email-breakdown.ts` consumption of `errors[]`. **Finding: `grading-report-email-breakdown.ts` exports band-score breakdown only; does NOT consume `errors[]`. Email service is safe from empty-errors impact. No work needed.** If future email template consumes errors, add test for graceful empty-array handling.
- [ ] `.env.example` documents `OPENAI_MODEL_TASK1` hook
- [ ] `docs/codebase-summary.md` updated: grading section notes taxonomy + severity filtering
- [ ] `docs/code-standards.md` or new doc: Task 1 error types + severity levels (reference for maintainers)

## Architecture

### UI Changes
- Existing `EssayAnnotationItem` already has optional `criterion?` (line 22, `essay-annotation-view.tsx`)
- Add optional `severity?: 'critical' | 'major' | 'minor' | 'low'` field
- Sort errors by severity (critical first) before rendering
- Badge color map: critical = red, major = orange, minor = yellow, low = gray

### Degradation
- Legacy results: `severity` field absent → render as "low" internally, display without badge (soft parse already exists in `essay-annotation-view.tsx` line 70)
- No breaking UI changes; learner experience unchanged

### Docs Update
- `.env.example`: add commented line `# OPENAI_MODEL_TASK1=gpt-5.4-turbo` with explanation
- `codebase-summary.md`: grading section → add bullet "Error severity taxonomy: critical/major/minor/low, Task 1 band-adaptive filtering"
- New: `docs/task1-error-taxonomy.md` (reference) listing all error types + default severities + criteria mappings

## Related Code Files

**Read (understand current):**
- `apps/web/src/app/components/essay-annotation-view.tsx:50-80` — how errors are parsed/rendered
- `apps/web/src/app/components/grading-inline-error-criterion-styles.ts` — criterion styling
- `apps/web/src/app/components/essay-grading-result-view.tsx` or similar — criterion tab rendering (find via grep)
- `packages/contracts/src/grading-contracts.ts:92-99` — schema with new optional fields
- `.env.example` — current template
- `docs/codebase-summary.md` — grading section
- `docs/code-standards.md` — maintainer guidelines

**Grep to find UI files:**
- `grep -r "criterion" apps/web/src --include="*.tsx" | grep -i "error\|tab"` — locate criterion error tabs

**Modify:**
- `apps/web/src/app/components/essay-annotation-view.tsx` — add severity sort + badge
- `apps/web/src/app/components/grading-inline-error-criterion-styles.ts` — add severity colors
- `.env.example` — add `OPENAI_MODEL_TASK1` comment
- `docs/codebase-summary.md` — update grading section
- **Create**: `docs/task1-error-taxonomy.md` — reference doc

## Implementation Steps (TDD)

### Step 1: Unit tests for severity sorting
Create `apps/web/src/app/components/essay-annotation-view.test.tsx` (or add to existing):
- [ ] Test `sortBySeverity(items)` returns critical → major → minor → low
- [ ] Test with mixed severities in random order
- [ ] Test with legacy items (no severity field) → treated as "low", sorted to end
- [ ] Test empty array, single item, all same severity

### Step 2: Unit tests for severity degradation
Edit existing test file for annotation view:
- [ ] Test `createEssayAnnotationModel` with legacy errors (no severity field) → no errors thrown
- [ ] Test rendering does not show badge for legacy items
- [ ] Test new items with severity → badge renders

### Step 3: Implement severity sorting
Edit `apps/web/src/app/components/essay-annotation-view.tsx`:
- [ ] Add `SEVERITY_ORDER = { critical: 0, major: 1, minor: 2, low: 3, undefined: 3 }`
- [ ] Add `sortBySeverity(items)` helper function
- [ ] Call sort in `createEssayAnnotationModel` before returning items

### Step 4: Implement severity badge styling
Edit `apps/web/src/app/components/grading-inline-error-criterion-styles.ts`:
- [ ] Add `SEVERITY_BADGE_COLORS = { critical: '#dc2626', major: '#ea580c', minor: '#eab308', low: '#9ca3af' }`
- [ ] Add `getSeverityBadgeClass(severity)` function

### Step 5: Render severity badge in UI
Edit `apps/web/src/app/components/essay-annotation-view.tsx` (or the component that renders annotations):
- [ ] Add conditional badge render near error text
- [ ] If `severity` exists and is not "low", show colored badge
- [ ] Badge text: first letter uppercase (e.g., "C" for critical)

### Step 6: Update documentation
Edit `.env.example`:
- [ ] Add line: `# OPENAI_MODEL_TASK1=gpt-5.4-turbo  # Optional: override model for Task 1 grading (defaults to OPENAI_MODEL)`

Edit `docs/codebase-summary.md`:
- [ ] In grading section, add bullet: "Error Severity: Task 1 errors tagged with severity (critical/major/minor/low); band-adaptive filtering applies at server → errors ≤band 6.0 show only critical+major"

Create `docs/task1-error-taxonomy.md`:
- [ ] Title + intro: "Task 1 Error Taxonomy Reference"
- [ ] Table with columns: Error Code | Criterion | Default Severity | IELTS Principle | Example
- [ ] ~8-12 rows from the taxonomy (SVA, TENSE, ARTICLE, etc.)
- [ ] Note: "This taxonomy is the source of truth for error type → criterion mapping and default severity assignment."

### Step 7: Run tests
```bash
pnpm --filter @writebuddy/web test -- essay-annotation-view.test.tsx
pnpm --filter @writebuddy/web test
pnpm run typecheck
```

### Step 8: Visual verification (manual)
- [ ] Start dev server: `pnpm run dev`
- [ ] Submit Task 1 essay
- [ ] Verify errors appear sorted by severity (critical first)
- [ ] Verify critical/major errors show badge
- [ ] Submit legacy full-test result (if available) and verify no errors, no badge

## Success Criteria

- [ ] `pnpm --filter @writebuddy/web test` passes for annotation view tests
- [ ] Severity sort correctly orders errors
- [ ] Legacy results render without errors or badges
- [ ] Severity badge visible in UI with correct colors
- [ ] `.env.example` documents `OPENAI_MODEL_TASK1`
- [ ] `docs/codebase-summary.md` updated
- [ ] `docs/task1-error-taxonomy.md` created and readable
- [ ] No type errors: `pnpm run typecheck` passes
- [ ] Manual visual test: Task 1 errors sorted, badges visible

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| Severity badge misaligned or hard to see | Medium | Low | CSS review; test on mobile viewport |
| Legacy result rendering broken | Low | High | Comprehensive test with old sample results |
| Docs incomplete or hard to find | Medium | Low | Link new docs from main codebase-summary.md |

## Rollback Plan

1. Revert `essay-annotation-view.tsx` to remove sort + badge render
2. Revert `grading-inline-error-criterion-styles.ts` to remove severity colors
3. Revert `.env.example`, `docs/codebase-summary.md`
4. Delete `docs/task1-error-taxonomy.md`
5. Restart web app
6. UI renders errors in original order, no badges; docs revert to pre-severity state

---

**Phase 4 is complete when**: Severity sort tested, badge renders correctly, legacy results degrade gracefully, docs updated and linked, and all manual visual tests pass. Plan execution is done; ready for PR + eval gate (external blocker).
