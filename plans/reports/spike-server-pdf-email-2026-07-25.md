# Spike: Server-side PDF generation for auto-email (stretch)

Date: 2026-07-25
Phase: 5 (auto-email opt-in), stretch item — evaluation only, no code shipped.

## Question

Should the grading-report PDF for auto-email be rendered server-side (e.g. headless Chromium)
instead of the current client-side render (Approach B: `html2canvas-pro` + `jspdf` in
`grading-result-pdf-export.ts`, uploaded as bytes to `POST /grading/email-pdf`)?

## Current approach (Approach B) is sufficient

Auto-email reuses the exact same client render + upload path as the manual "Email PDF" button
(Phase 4). The browser tab is already open and rendering the grading-success page when
`emailGradingPdf` is enabled, so:

- No new render surface is needed — the same `renderGradingPdfToUint8Array` call that powers
  the manual button also powers the auto-send.
- The API never needs to reconstruct a `PdfExportDocument` or a headless browser; it only
  validates and forwards bytes it already receives today (`GradingEmailService`, magic-byte +
  size checks already in place from Phase 4).
- Server idempotency (this phase) and the daily Resend cap (Phase 4) already bound the blast
  radius of a bad or duplicate render.

Approach B fails only if the tab closes before rendering completes (e.g. user navigates away
immediately after grading). This is an accepted gap: the toast soft-fails, the manual "Email
PDF" button remains available as a fallback, and per this phase's constraints, opt-in auto-email
must never block or delay the grading-success UX.

## What server-side (headless Chromium) would require

Evaluated options: `puppeteer`/`playwright` in a NestJS worker, `@sparticuz/chromium` (serverless
Chromium binary) on the existing VPS/Docker deploy, or a managed rendering API (e.g. Browserless).

Costs identified, none justified without an approved need:

1. **New runtime dependency**: a full Chromium binary (~300MB+) in the API's Docker image, or a
   separate rendering microservice — the API currently ships with no browser runtime.
2. **New render pipeline**: the `PdfExportDocument` → HTML report (`GradingResultPrintReport`) is
   a React component tree; server-side rendering it would need either (a) a headless React SSR +
   Chromium print pipeline duplicating the client capture logic (stylesheet inlining, `oklch`
   color support already worked around client-side via `html2canvas-pro`), or (b) a second,
   server-only HTML template kept in sync with the client one — both are meaningful duplication.
3. **Resource/ops cost**: Chromium processes are memory-heavy (~150–300MB per render) and slow to
   cold-start; the API is a single small VPS container (see `docs/system-architecture.md`), so
   concurrent renders would need a queue, timeout, and crash-recovery strategy that doesn't exist
   today.
4. **Security surface**: headless Chromium rendering user-influenced HTML (essay content, error
   examples) needs sandboxing against the same class of prompt/HTML-injection risks the app
   already treats essay content as untrusted for elsewhere.

## Recommendation

Do not build server-side PDF rendering now. Approach B (reuse Phase 4's client render + upload)
fully satisfies this phase's auto-email requirement with materially lower cost and risk. Revisit
only if a concrete need appears that Approach B cannot serve — e.g. a fully server-triggered send
with no client tab open (scheduled/batch reports), which is out of scope for this phase's opt-in,
post-grade auto-email.

## Unresolved questions

None.
