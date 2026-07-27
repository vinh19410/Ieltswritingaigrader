---
title: "Teacher framing, rewrite reliability, phonetic, PDF email"
description: "Teacher-framed UX/copy, harden improved-essay rewrite, mandatory IPA phonetics, email PDF reports via Resend (manual + opt-in auto), stretch server PDF."
status: completed
priority: P1
effort: "5d"
issue: 81
branch: "develop"
tags: [frontend, api, branding, grading, pdf, email, phonetic, expansion]
blockedBy: []
blocks: []
created: 2026-07-25
mode: hard
scope: expansion
---

# Teacher framing, rewrite reliability, phonetic, PDF email

## Overview

EXPANSION plan covering five user asks plus stretch items: (1) teacher-framed grading loading + full de-AI slogans/SEO, (2) fix frequent improved-essay rewrite failures at API, (3) mandatory slash-wrapped IPA phonetics with content checks, (4) email PDF report to student via Resend, (5) opt-in auto-email + stretch server-side PDF path.

Research: `plans/reports/researcher-2026-07-25-rewrite-retry-and-phonetic.md`, `plans/reports/researcher-2026-07-25-pdf-email-and-deai-branding.md`.

Prior completed work (no blockers; reuse patterns):
- Frontend rewrite retry UX — `plans/260721-1229-improved-essay-retry-and-custom-grading-loading` (#46)
- Phonetic slash normalize — `plans/260722-2015-issue-63-phonetic-field-standardization-and-advisory-disclaimer` (#63)
- Client PDF download — `plans/260721-2024-export-pdf-grading-result` (#56; email was explicit non-goal)

## Scope Challenge

- Mode: **EXPANSION** (user chose A)
- Existing: overlay i18n; rewrite API with weak collocation repair; `phoneticSchema` slash-only; client PDF; Resend receipts; AI marketing strings
- Minimum would skip auto-email + server PDF + SEO docs — EXPANSION keeps them as core (auto opt-in) or labeled stretch (server PDF)
- Complexity: 5 phases, multi-app; justified by independent product areas under one ship theme (“teacher framing”)

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Loading copy: essay is being sent to teacher (VI/EN, all grading overlays/CTAs) | P1 |
| 2 | Remove AI from user-facing slogan/title/tagline/SEO + README; teacher frame | P1 |
| 3 | Reduce improved-essay rewrite user-visible failures (collocation repair + tokens + structured logs) | P1 |
| 4 | Phonetic mandatory `/.../` with anti-respelling refine + repair hints + monitor | P1 |
| 5 | Manual “Gửi PDF đến email” (client blob → API → Resend attachment) | P1 |
| 6 | Opt-in auto-email after grading + user setting | P1 (expansion) |
| 7 | Stretch: server-side PDF path / Chromium eval — only if B insufficient | P3 stretch |

## Decisions (locked for cook)

| Topic | Decision |
|-------|----------|
| Loading VI | Primary: `Bài viết đang được gửi đến giáo viên` (+ hint 1–2 phút) |
| Loading EN | `Your essay is being sent to your teacher` |
| De-AI marketing | No “AI” in index.html title/meta/og, nav tagline, auth landing, onboarding, no-response, README tagline. Meta timing: drop false “30 giây” → align with 1–2 phút / “phản hồi nhanh” |
| Legal carve-out (F6) | **DO-NOT-TOUCH** `terms.tsx` + `privacy.tsx` AI/OpenAI disclosure. Teacher voice = product framing only. Results advisory keeps approved non-AI disclaimer; do not claim human Cambridge examiner |
| Rewrite fix | Collocation repair block; **gate** harmful unconditional “Expand to 260 words” to framework codes only; tokens 3000→4000; **90s total** rewrite wall budget; `failureCode` enum at validate site; frontend still 2 attempts |
| Phonetic | Keep `phoneticSchema` slash-normalize for cache/read. Add **`strictPhoneticSchema`** (respelling refine) **only** on generation paths. Log-only count before enabling hard reject if cache audit unknown |
| PDF email v1 | Client `renderGradingPdfToUint8Array` → **multipart** `POST /grading/email-pdf` (FileInterceptor, ≤8MB) + required `submissionId` ownership check + `%PDF-` magic + server-derived filename |
| Email recipient | Resolve Clerk **primary** verified email (`primaryEmailAddressId` + `verification.status === 'verified'`); else 422 |
| Rate limit | **Mongo** daily counter `{userId, dateKey}` unique (not Redis); 3/user/day → 429 + Retry-After |
| Resend errors | `sendGradingReport` **rethrows**; missing email 422; Resend fail 502 — never mirror receipt `.catch` swallow |
| Auto-email | Default off; settings `emailGradingPdf: boolean` + `emailGradingPdfPromptSeen: boolean`; server idempotency `{userId, submissionId}` |
| Server PDF | Stretch only; no Chromium unless Approach B blocked |
| Parallel cook | Serialize **2 → 3**. Phase 1 \|\| Phase 2 then 3 \|\| Phase 4; Phase 5 after 4. **Single contracts owner:** Phase 3 owns `phonetic*`; Phase 4 owns email DTO; Phase 5 owns settings — no simultaneous `packages/contracts` edits |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Teacher framing loading + de-AI branding](./phase-01-start.md) | Completed |
| 2 | [Rewrite reliability and monitoring](./phase-02-rewrite-reliability-and-monitoring.md) | Completed |
| 3 | [Phonetic mandatory IPA enforcement](./phase-03-phonetic-mandatory-ipa-enforcement.md) | Completed |
| 4 | [PDF email via Resend](./phase-04-pdf-email-via-resend.md) | Completed |
| 5 | [Auto-email opt-in + stretch server PDF](./phase-05-auto-email-opt-in-and-stretch-server-pdf.md) | Completed |

Dependencies: **2 before 3**; **4 before 5**. Phase 1 parallel with 2/4.

## Architecture (PDF email)

```text
Results UI (owner, !readOnly)
  → renderGradingPdfToUint8Array(doc)  // shared with download
  → multipart POST /grading/email-pdf { file, submissionId }
  → AuthGuard + ownership check + %PDF- magic + Mongo daily cap
  → NotificationService.sendGradingReport (await; rethrow)
  → Resend attachment to verified primary Clerk email
```

Rewrite harden:

```text
validate → { ok:false, code, reason }
  → repair prompt: framework OR collocation OR phonetic blocks (no false “expand” for collocation-only)
  → wall-clock budget 90s across attempts
  → log failureCode enum on final fail
```

## Success Criteria

- [ ] All grading loading surfaces use teacher-sent wording (overlay + Full Test + custom CTA).
- [ ] Marketing/SEO/i18n de-AI as listed; **terms/privacy AI disclosures unchanged**.
- [ ] Collocation-only repair prompt has collocation guidance and **no** unconditional expand-to-260 text; failureCode logged; 90s budget tested.
- [ ] `strictPhoneticSchema` on generation only; cache/read still uses loose normalize; `/fəˈnet.ɪk/` passes; respelling fails strict path.
- [ ] Owner emails PDF for own `submissionId`; guest/shared fail; 4th send/day → 429; Resend failure → non-success API + toast.
- [ ] Opt-in setting + server idempotent auto-send when enabled.
- [ ] Focused contracts/API/web tests + typecheck pass.

## Out of Scope (non-stretch)

- Changing official IELTS band scoring logic
- TTS / audio pronunciation
- Emailing rewrite separately as distinct product
- Public marketing site redesign beyond copy/SEO strings
- Changing Resend provider or from-domain DNS (reuse `noreply@writebuddy.vn` unless ops asks)

## Stretch (Phase 5)

- Server-side PDF with `@react-pdf/renderer` or headless Chromium for auto-email without client round-trip
- Resend delivery webhooks (`email.bounced`) → store status
- `teacher@writebuddy.vn` from-address (needs DNS)

## Cross-Plan Dependencies

None blocking. Completed plans above are historical records only.

## Open Questions

1. EU AI Act Art. 50 transparency for EU users — keep legal pages only, or also add short “chấm tự động” line on results? **Default until user overrides: legal pages only + teacher framing on marketing/loading.**
2. Stretch server PDF — **default: spike memo only.**

Resolved by red-team (locked): F4 Mongo counter; F8 90s budget; F11 8MB cap; F1 strict schema separate; F3 multipart; F2 primary verified email.

## Validation Log

### Verification Results (2026-07-25 vibe re-gate)
- Claims checked: 10
- Verified: 9 | Failed: 0 material | Unverified: 0
- Tier: Full (spot-check)
- Note: `renderGradingPdfToUint8Array` absent today — expected Phase 4 extract from `renderAndDownloadGradingPdf` / `doc.save()` (`grading-result-pdf-export.ts`). Not a plan error.
- Evidence report: `plans/reports/verifier-2026-07-25-plan-claims-teacher-framing-pdf-email.md`
- Prior red-team dispositions locked; open Q1/Q2 keep plan defaults (legal-only AI disclosure; stretch PDF = spike memo).
- Recommendation: proceed to cook.

### Whole-Plan Consistency Sweep
- No unresolved contradictions vs locked Decisions table / phase files.
- Re-confirmed: serialize 2→3; Phase 4 multipart before Phase 5 settings; terms/privacy DO-NOT-TOUCH.

## Red Team Review

Report: `plans/reports/red-team-2026-07-25-teacher-framing-ux-rewrite-phonetic-pdf-email.md`

| # | Sev | Disposition | Applied |
|---|-----|-------------|---------|
| F1 | Critical | Accept | `strictPhoneticSchema` generation-only |
| F2 | Critical | Accept | primary + verified email |
| F3 | High | Accept | multipart ≤8MB |
| F4 | High | Accept | Mongo daily counter |
| F5 | High | Accept | rethrow Resend errors |
| F6 | High | Accept (carve-out) | terms/privacy DO-NOT-TOUCH |
| F7 | High | Accept | serialize 2→3 |
| F8 | High | Accept | 90s wall budget |
| F9 | Medium | Accept | gate expand text |
| F10 | Medium | Accept | required submissionId + ownership |
| F11 | Medium | Accept | 8MB + log message id |
| F12–F18 | Med/Low | Accept | ownership, settings shape, naming, meta timing, report paths |

Rejected additions: Chromium PDF now, collocation soft-match, full IPA allowlist, quota refund, webhooks.

### Whole-Plan Consistency Sweep

- Zero unresolved contradictions after applying table above.
- Research “return success on Resend fail” superseded by F5.
- Production rewrite model default `gpt-4o-mini` (verified `grading-rewrite.service.ts`).

## Cook Handoff

```text
/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email/plan.md
```

Suggested order: Phase1 ∥ Phase2 → Phase3; Phase4 (after/with Phase1) → Phase5. Contracts: no parallel writers.

<!-- slug: teacher-framing-ux-rewrite-phonetic-pdf-email -->
