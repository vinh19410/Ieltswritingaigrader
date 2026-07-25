# Research: PDF Email & De-AI Branding

**Date:** 2026-07-25  
**Scope:** Scope A Expansion — planning input only

---

## Topic 1: PDF Report Email to Student

### Current PDF Pipeline

| Layer | File | What it does |
|-------|------|-------------|
| Model builder | `apps/web/src/app/components/grading-result-pdf-export-model.ts` | Builds typed `PdfExportDocument` from grading result + question |
| Renderer + capturer | `apps/web/src/app/components/grading-result-pdf-export.ts` | Mounts `GradingResultPrintReport` off-screen, html2canvas-pro → jspdf → `doc.save()` (browser download) |
| Print template | `apps/web/src/app/components/grading-result-print-report.tsx` | React component @ 794px width, renders all criteria/errors |
| Export button | `apps/web/src/app/components/grading-result-export-button.tsx` | Calls `renderAndDownloadGradingPdf()`; visible only when `isSignedIn && hasExportableContent` |
| Notification service | `apps/api/src/notification/notification.service.ts` | Resend `^6.12.4`; `getUserEmail()` via Clerk; used for payment receipt + renewal reminder only |

**Key constraints:**
- PDF render is 100% client-side (html2canvas-pro + jspdf). No server path exists today.
- `doc.save()` triggers browser download; the blob is never persisted or uploaded.
- Resend already initialized with `fromEmail` and Clerk secret key in `NotificationService`.

---

### Approach Comparison

| | **A — Server generates PDF + emails** | **B — Client blob → API → email** | **C — Email link only** |
|---|---|---|---|
| **How** | NestJS endpoint renders grading data server-side with Puppeteer/playwright or a PDF lib (e.g. `@react-pdf/renderer`), attaches and sends via Resend | Client calls existing `renderAndDownloadGradingPdf()` → `canvas.toDataURL` or `jsPDF` → POST base64/Uint8Array to `/grading/email-pdf` → API attaches + Resend | API sends email with link to `/submissions/:id` or shared URL; no PDF attachment |
| **PDF fidelity** | Varies; needs headless Chromium for identical output or separate react-pdf template | Identical to current download (same renderer) | N/A — user opens app |
| **Infra cost** | +~150MB Docker image (Chromium); or cloud render service; cold-start latency 3–10s | Zero new infra; payload ~1–3MB base64 for a typical report | Zero new infra |
| **Resend attachment** | `content: Buffer` — fully supported, max 40 MB after B64 | `content: Buffer.from(base64Str, 'base64')` — same support | No attachment needed |
| **API changes** | New `GradingPdfService`, Puppeteer dep, Docker change | New `POST /grading/email-pdf` endpoint in grading module; `NotificationService.sendGradingReport()` | New `POST /grading/email-result` endpoint; simple email template |
| **Client changes** | "Send to email" button calls API with just `submissionId` | Button captures PDF blob, POSTs to API | Button calls API with `submissionId` |
| **Complexity** | High — server render stack, Chromium install, template parity maintenance | Medium — blob POST + new API method | Low |
| **Auto-email trigger** | After grading success: emit event or call after `GradingService.grade()` returns | Same hook, but client initiates after download state | Same |
| **Security** | Auth guard on endpoint; Clerk user lookup confirms owner | Same | Same |
| **Rate limit risk** | One Resend call per grade; add Redis counter with TTL to cap abuse | Same | Same |

**Recommendation: Approach B** — reuses existing client-side renderer (zero regression risk), zero new infra, straightforward API endpoint. Approach A is overkill for current scale and adds Chromium to production image. Approach C is viable as a stretch fallback if B attachment size becomes a concern.

---

### Implementation Notes for Approach B

**New API endpoint:** `POST /grading/email-pdf`
```ts
// Request body (contracts)
{ pdfBase64: string; filename: string }
// Guard: AuthGuard + rate-limit (suggest: 3 sends/user/day via Redis key)
```

**`NotificationService.sendGradingReport()`:**
```ts
await this.resend.emails.send({
  from: this.fromEmail,
  to: email,
  subject: 'WriteBuddy — Kết quả chấm bài IELTS Writing',
  html: gradingReportEmailTemplate({ username }),
  attachments: [{ filename, content: Buffer.from(pdfBase64, 'base64') }],
});
```

**Client button flow:**
1. User clicks "Gửi PDF đến email" → renders PDF blob (existing `renderAndDownloadGradingPdf` variant that returns `Uint8Array` instead of triggering `doc.save`)
2. POST base64 to `/grading/email-pdf` with auth token
3. Toast success/failure

**Auto-email after grading:** Hook in `GradingController` after successful grading response — add `userPdfEmailPreference` check (user setting) before triggering. Default: opt-in prompt after first grading.

**Who receives:** `getUserEmail(clerkId)` already returns primary Clerk email. Same pattern as `sendPaymentReceipt`.

**Delivery failure handling:** Resend sends webhook events (`email.bounced`, `email.delivery_delayed`). For MVP: log error + return success to client (PDF was still generated). Stretch: store delivery status in `submissions` collection.

**Resend size constraint:** html2canvas-pro at scale=2 produces ~2–5MB base64 for a typical report. Well within 40MB limit.

---

### Trigger Decision

| Trigger | Recommendation |
|---------|---------------|
| Auto after every grading | No — noisy; respect user preference |
| Auto on first grading + ask for email preference | Yes — onboarding moment |
| Manual "Send PDF to my email" button | Yes — always present on results page |
| After rewrite/revision | Optional stretch; same endpoint |

---

## Topic 2: Remove AI from Slogan/Label/Title

### AI String Inventory

#### Priority 1 — SEO-critical (index.html)

| Element | Current (vi) | Current (en) |
|---------|-------------|-------------|
| `<title>` | `WriteBuddy - Chấm bài IELTS Writing bằng AI` | (same HTML file, no en variant) |
| `<meta name="description">` | `Chấm bài IELTS Writing bằng AI trong 30 giây. Nhận phản hồi chi tiết theo 4 tiêu chí IELTS.` | — |
| `og:title` | same as `<title>` | — |
| `og:description` | same as description | — |

**File:** `apps/web/index.html`

#### Priority 2 — High-traffic UI strings

| Key path | vi current | en current |
|----------|-----------|-----------|
| `nav.brand.tagline` | `AI Chấm Bài` | `AI Grader` |
| `auth.landing.headline` | `AI chấm bài IELTS Writing trong 30 giây` | `AI-powered IELTS Writing feedback in 30 seconds` |
| `auth.signUp.subtitle` | `Bắt đầu hành trình IELTS với phản hồi từ AI` | `Start your IELTS journey with AI-powered feedback` |
| `auth.landing.features.grading.title` | `Chấm điểm AI` | `AI Grading` |
| `auth.landing.features.grading.desc` | `Đánh giá theo 4 tiêu chí IELTS…` | `Scored across 4 IELTS criteria…` |

**Files:** `apps/web/src/i18n/locales/vi/nav.json`, `apps/web/src/i18n/locales/en/nav.json`, `apps/web/src/i18n/locales/vi/auth.json`, `apps/web/src/i18n/locales/en/auth.json`

#### Priority 3 — Onboarding + misc

| Key path | vi current | en current |
|----------|-----------|-----------|
| `onboarding.choosePath.entryTest.desc` | `…AI đánh giá chính xác trình độ của bạn (2–3 phút)` | `…AI accurately assesses your level (2–3 min)` |
| `fullTest.results.noResponseDescription` | `…không được gửi sang AI để chấm.` | `…was not sent for AI grading.` |

**Files:** `apps/web/src/i18n/locales/vi/onboarding.json`, `apps/web/src/i18n/locales/en/onboarding.json`, `apps/web/src/i18n/locales/vi/common.json`, `apps/web/src/i18n/locales/en/common.json`

#### Priority 4 — README / docs

| Location | Current |
|----------|---------|
| `README.md` line 3 | `> AI-powered IELTS writing feedback, instantly.` |
| `docs/marketing-overview.md` | Multiple "AI-powered", "AI grading" references |
| `docs/project-overview-pdr.md` | Frequent "AI" refs (internal doc — low urgency) |

---

### Loading/Grading Strings (no "AI" today but candidate for teacher framing)

| Key path | vi current | Proposed teacher-framed |
|----------|-----------|------------------------|
| `customQuestion.gradingCta` | `Đang chấm...` | `Giáo viên đang chấm bài...` |
| `fullTest.session.gradingTask1` | `Đang chấm Task 1...` | `Giáo viên đang chấm Task 1...` |
| `fullTest.session.gradingTask2` | `Đang chấm Task 2...` | `Giáo viên đang chấm Task 2...` |
| `fullTest.session.gradingFullTest` | `Đang chấm Full Test...` | `Giáo viên đang chấm Full Test...` |

English equivalents: "Your teacher is reviewing your essay..." / "Reviewing Task 1..."

---

### Proposed Teacher-Framed Copy

Consistent anchor: "bài viết đang được gửi đến giáo viên" → frame WriteBuddy as a personal writing teacher.

| Location | Proposed vi | Proposed en |
|----------|------------|------------|
| `<title>` | `WriteBuddy - Chấm bài IELTS Writing cùng giáo viên` | — |
| `<meta description>` | `Chấm bài IELTS Writing trong 30 giây. Nhận phản hồi chi tiết theo 4 tiêu chí IELTS chính thức.` | — |
| `og:title/description` | same as title/meta | — |
| `nav.brand.tagline` | `Giáo viên IELTS` | `IELTS Teacher` |
| `auth.landing.headline` | `Nhận phản hồi IELTS Writing từ giáo viên trong 30 giây` | `Expert IELTS Writing feedback in 30 seconds` |
| `auth.signUp.subtitle` | `Bắt đầu hành trình IELTS với giáo viên cá nhân của bạn` | `Start your IELTS journey with your personal writing teacher` |
| `auth.landing.features.grading.title` | `Chấm bài chuyên sâu` | `Expert Grading` |
| `onboarding.entryTest.desc` | `Viết 150–250 từ, giáo viên đánh giá chính xác trình độ của bạn (2–3 phút)` | `Write 150–250 words, your teacher assesses your level accurately (2–3 min)` |
| `fullTest.results.noResponseDescription` | `…không được gửi đến giáo viên để chấm.` | `…was not sent to your teacher for grading.` |
| `README.md` tagline | `> Expert IELTS Writing feedback, instantly.` | — |

**SEO note:** Removing "AI" from `<title>` and `<meta description>` may reduce click-through for users searching "AI IELTS grader". Consider A/B testing or keeping a softer reference like "chấm bài tự động" (automated grading) in meta description only. Docs (`marketing-overview.md`) can retain "AI" since they are not user-facing SEO surfaces.

---

## Recommendations Summary

### PDF Email
1. **Implement Approach B** (client blob → API → Resend attachment)
2. Add `NotificationService.sendGradingReport()` following same pattern as `sendPaymentReceipt`
3. New `POST /grading/email-pdf` with `AuthGuard` + Redis-backed rate limit (3/day/user)
4. Client: add "Send to email" button variant on `GradingResultExportButton`; reuse existing render path, return `Uint8Array` instead of `doc.save()`
5. Auto-email: prompt opt-in on first grading result page; do not default to auto
6. Stretch: Resend webhook handler for bounce/delay logging

### De-AI Branding
1. **Priority 1 (this sprint):** Update `index.html` title, meta description, og tags
2. **Priority 2 (this sprint):** Update `nav.json` tagline, `auth.json` headline/subtitle/feature title in both locales
3. **Priority 3 (next sprint):** Update `onboarding.json`, `common.json` no-response string, loading CTA strings if teacher framing is approved
4. **Priority 4 (selective):** `README.md` tagline; skip internal docs unless specifically requested
5. Preserve "AI" in internal/engineering docs; do not change `docs/project-overview-pdr.md`

---

## Open Questions

1. **Auto-email opt-in UX:** Show prompt on result page, or add to onboarding wizard step? Affects when to ask for preference.
2. **PDF blob upload privacy:** Base64 PDF contains full essay + grading data. Confirm no logging middleware captures request body on API.
3. **SEO tradeoff:** Does "AI" in `<title>` drive meaningful organic traffic today? Check GA4 before removing from meta title.
4. **Teacher framing depth:** Should landing page `features.grading.desc` also drop the "4 criteria" enumeration to a shorter teacher-voice line, or keep it?
5. **Email from address:** Current `noreply@writebuddy.vn` — should grading report emails use a different from address (e.g. `teacher@writebuddy.vn`) to reinforce teacher framing?
