# Email Capture Landing Page Redesign

**Date**: 2026-06-16 
**Severity**: Medium
**Component**: Landing page, email capture form, authentication flow
**Status**: Resolved

## What Happened

Consolidated email capture UI across the app by moving an orphaned form from the landing page into a real, discoverable location and eliminating dead code paths.

## The Brutal Truth

The EmailCaptureModal and EmailCaptureInline inside the authenticated app were dead code — they guarded on `!isSignedIn`, a condition that can never be true because Clerk gates the entire route. We were shipping code that never runs, maintaining components that serve no purpose, and fragmenting the email-capture logic across multiple files without a clear user journey. Getting this wrong means lead capture falls to near zero if the landing page form doesn't work.

## Technical Details

**Dead code found:**
- `email-capture-modal.tsx` — unused everywhere, guarded by impossible condition
- EmailCaptureModal in `GradingResults.tsx` — never renders
- EmailCaptureInline in `quota-blocked-view.tsx` — never renders (guarded by `!isSignedIn`)

**Root issue:** Clerk auth middleware prevents unauthenticated users from reaching protected routes. The `isSignedIn` check was defensive but made the component inaccessible.

**API contract tightened:**
- `email-leads.controller.ts` Zod schema expanded: `source: z.enum(['quota_blocked', 'landing_page', 'anonymous'])` — added landing_page to support new location

## What We Tried

Option 1 (rejected): Keep both inline forms, add conditional logic to enable modal in preview/demo mode.
- Trade-off: more complexity, fragmented behavior, harder to test real flow.

Option 2 (chosen): Delete dead code, move EmailCaptureInline to landing page with source differentiation.
- Trade-off: committed to landing page as primary capture point; if UX feedback emerges later, we've removed the "fallback in app" option.
- Mitigation: kept 'anonymous' source in enum for future anonymous tier without API schema breakage.

## Root Cause Analysis

Architecture assumed visitors would submit email during app usage (quota blocked, after grading). Reality: lead capture works best before friction occurs. App-resident forms were a safety net that was never used because Clerk gates early. We built UI for a flow that didn't exist.

Marker: commit d9c3bd5 verified landing page form submits to `/api/email-leads` with `source: 'landing_page'`.

## Lessons Learned

1. **Dead code is dead even when guarded by "impossible" conditions** — if a condition can never be true, delete the code or question why the condition exists. We maintained a component for 2 feature commits assuming it might matter.

2. **Auth boundaries reshape UI logic** — when Clerk gates a route, any `isSignedIn` check inside it is cosmetic. Move capture points outside the gate or accept they won't work.

3. **Source tracking is cheap UX data** — the enum-based source tracking (`landing_page`, `quota_blocked`, `anonymous`) costs nothing to maintain and gives product real conversion funnel visibility. Worth keeping.

4. **Form placement impacts intent** — landing page form placed after features (not under CTA) is intentional. Visitor sees proof first, higher-quality leads. No need for "or divider" modal copy.

## Next Steps

1. Monitor email lead conversion by source in next sprint — ensure landing_page leads are tracked and flowing to email list.
2. A/B test form placement (after features vs. hero CTA) if conversion drops below 2%.
3. Audit remaining conditional renders in protected routes for similar dead-code patterns.

Related files:
- `/apps/web/src/app/components/auth/email-capture-inline.tsx` — now has typed `source` prop
- `/apps/api/src/modules/email-leads/email-leads.controller.ts` — Zod schema accepts landing_page source
- `/apps/web/src/app/landing-page.tsx` — EmailCaptureInline rendered with source="landing_page"
- `/apps/web/src/i18n/locales/en/common.json` — i18n keys added for landing page form
