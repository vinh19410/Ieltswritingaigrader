# WriteBuddy Full Rebrand Plan

**Status:** pending
**Created:** 2026-06-02
**Branch:** main

---

## Overview

Rename tất cả references từ "IELTS Writing AI Grader" / `@ielts-writing-ai-grader` sang "WriteBuddy" / `@writebuddy` trên toàn bộ codebase: UI text, npm scope, infra config, docs.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Rename npm packages & scope | pending |
| 2 | Update all imports | pending |
| 3 | Update user-facing UI text | pending |
| 4 | Update infra/deploy config | pending |
| 5 | Update docs & README | pending |
| 6 | Verify build & pnpm install | pending |

---

## Phase 1 — Rename npm packages & scope

**Files to modify:**

- `package.json` (root): `"name": "ielts-writing-ai-grader"` → `"name": "writebuddy"`
- `packages/contracts/package.json`: `"name": "@ielts-writing-ai-grader/contracts"` → `"name": "@writebuddy/contracts"`
- `apps/web/package.json`: `"name": "@ielts-writing-ai-grader/web"` → `"name": "@writebuddy/web"`
- `apps/api/package.json`: `"name": "@ielts-writing-ai-grader/api"` → `"name": "@writebuddy/api"` + dependency `"@ielts-writing-ai-grader/contracts": "workspace:*"` → `"@writebuddy/contracts": "workspace:*"`

---

## Phase 2 — Update all imports

Replace `@ielts-writing-ai-grader/contracts` → `@writebuddy/contracts` in all TypeScript source files.

**Known files:**

- `apps/web/src/app/api-client.ts` (×2)
- `apps/web/src/app/app-flow-store.ts`
- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/src/app/components/submission-history-list.tsx`
- `apps/web/src/app/components/EssaySubmission.tsx`
- `apps/web/src/app/components/submission-detail-view.tsx`
- `apps/web/src/app/components/question-selection.tsx`
- `apps/web/src/app/components/writing-questions.ts`
- `apps/web/src/app/components/SubscriptionPlans.tsx`
- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- `apps/web/src/routes/_app/submit.$questionId.tsx`
- `apps/api/src/**` (grep for any API imports of contracts)

**Method:** `grep -rn "@ielts-writing-ai-grader" apps/ packages/` → replace all.

---

## Phase 3 — Update user-facing UI text

Replace "IELTS Writing AI Grader" → "WriteBuddy" in displayed strings.

| File | Lines | Context |
|------|-------|---------|
| `apps/web/index.html` | 7, 10 | `<title>` and og:title |
| `apps/web/src/app/app-shell.tsx` | 38, 50 | Sidebar brand name |
| `apps/web/src/app/components/landing-page.tsx` | 9, 70 | Hero heading + footer |
| `apps/web/src/app/components/auth/custom-sign-in-form.tsx` | 86 | Sign-in subtitle |
| `apps/web/src/routes/terms.tsx` | 12, 22 | Terms page |
| `apps/web/src/routes/privacy.tsx` | 12 | Privacy page |
| `apps/web/src/routes/onboarding.tsx` | 37, 65 | Onboarding |
| `apps/web/src/routes/_fullscreen.tsx` | 25 | Fullscreen layout |

**Note:** Giữ subtitle/description "Chấm bài IELTS Writing bằng AI" — chỉ đổi brand name.

---

## Phase 4 — Update infra/deploy config

| File | Change |
|------|--------|
| Root `package.json` script `deploy:web` | `--project-name ielts-writing-ai-grader` → `--project-name writebuddy` |
| Cloudflare Pages dashboard | Rename project hoặc tạo mới (manual, note cho user) |

---

## Phase 5 — Update docs & README

| File | Change |
|------|--------|
| `README.md` | Title: keep "WriteBuddy — IELTS Writing AI Grader" (đã OK). Update pnpm filter commands from `@ielts-writing-ai-grader/api` → `@writebuddy/api` |
| `docs/codebase-summary.md` | 3 refs to `@ielts-writing-ai-grader/api` |
| `docs/system-architecture.md` | 1 ref to `@ielts-writing-ai-grader/api` |

---

## Phase 6 — Verify build

1. `pnpm install` — regenerate lockfile with new package names
2. `pnpm run typecheck` — ensure no broken imports
3. `pnpm run build` — confirm build passes
4. Manual spot check `pnpm run dev` — web + API start correctly

---

## Risks

| Risk | Mitigation |
|------|-----------|
| pnpm workspace resolution breaks | Run `pnpm install` immediately after phase 1+2 |
| Cloudflare deploy breaks | Update project name in dashboard before next deploy |
| Missed grep matches | Final `grep -r "ielts-writing-ai-grader"` verification pass |
| TypeScript compile errors | Run typecheck after import updates |

---

## Execution Notes

- Thực hiện phase 1→2→6(verify) trước để đảm bảo build không break
- Phase 3, 4, 5 có thể làm song song
- Commit message: `refactor: rebrand to WriteBuddy — rename npm scope and UI text`
- 1 atomic commit cho toàn bộ thay đổi
