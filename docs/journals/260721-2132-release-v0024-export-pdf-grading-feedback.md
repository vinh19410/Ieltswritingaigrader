# Release v0.0.24 — Export PDF + Grading Feedback Enrichment (develop→main)

**Date**: 2026-07-21 21:32
**Severity**: Medium
**Component**: apps/web (PDF export, share dialog), grading feedback (Task 1/2)
**Status**: Resolved (shipped)
**Ship mode**: official (develop → main), patch 0.0.23 → **0.0.24**

## What Happened

Official promotion of `develop` to `main` as **v0.0.24**. Bundle landed offline PDF export of grading results (`html2canvas-pro` + `jspdf` HTML print report), inline export via share dialog with capture timeout/flush hardening, share-dialog action overflow fix, and Task 1/Task 2 grading feedback enrichment plus improved-essay body framework (issue #54 / PR #55). Also carried plans/research docs for PDF export and CF migrate research.

## The Brutal Truth

This is a fat patch release. PDF export + feedback enrichment in one bump is convenient for shipping, but it means if PDF capture flakes on a mid-range Android phone we now have to untangle that from the grading-prompt work. We knowingly shipped with 6 informational review notes — including a dead NotoSans font file and English-hardcoded PDF locale on a product that defaults to Vietnamese. That is not "polish later"; that is "we will get a support ping the first time a VI user opens a PDF and sees EN chrome."

The share-dialog overflow fix landing in the same release is the classic "we broke layout while adding a button" pattern. Frustrating because it is predictable: every new action in that dialog has historically needed a layout pass. We should have designed the action row for overflow first, not after the PDF button landed.

Still — gates were clean. 281 tests green. That is the real relief.

## Technical Details

**What shipped:**
1. Offline PDF export of grading results via `html2canvas-pro` + `jspdf` HTML print report
2. Inline export PDF entry in share dialog; PDF capture timeout + flush hardening
3. Share dialog action overflow fix
4. Task 1 / Task 2 grading feedback enrichment + improved-essay body framework (issue #54 / PR #55)
5. Plans/research docs for PDF export and CF migrate research

**Ship gates:**
- `pnpm test`: **281/281 pass**
- `pnpm run check` (build + typecheck): pass
- Pre-landing review: **0 critical**, 6 informational

**Informational review findings (not blocking, intentionally deferred):**
- Dead NotoSans font file still in tree
- PDF locale hardcoding EN (product default is VI)
- scale/memory risk on mobile capture
- page-break limits in long reports
- rewrite-prompt tension with enriched feedback body

## What We Tried

- Ran full ship gates before merge: tests + check both green — no last-minute gate thrash.
- Pre-landing review caught font/locale/mobile capture issues; chose ship-now + track-follow-ups rather than blocking the release for non-critical polish.
- Rejected holding the patch for PDF locale wiring — would have delayed feedback enrichment (#54/#55) for a pure-i18n PDF pass.

## Root Cause Analysis

No production incident. Root tension is scope coupling: PDF export (client capture stack) and grading-feedback enrichment (prompt/response shape) share a release train without sharing failure modes. That is a process choice, not a bug — but the dead font file and EN-hardcoded PDF locale are pure leftover debt from the PDF work landing incomplete on i18n. We optimized for "feature works for the happy path" and deferred the VI path we claim as primary market.

## Lessons Learned

- PDF capture on mobile is a known risk class (scale/memory, page-break). Ship is fine; treat first real-device report as P1, not "nice to have."
- Do not leave dead font assets in the tree "for later" — either wire them or delete them in the same PR.
- Share dialog action rows need overflow/design capacity *before* adding another primary action.
- Patch bumps can carry multi-feature trains, but call out deferred i18n explicitly so VI default does not silently regress in secondary surfaces (PDF).

## Decisions

- **Ship despite** informational font/locale/mobile/page-break/prompt notes; track as follow-ups.
- **Patch bump** 0.0.23 → **0.0.24** (not minor — no public API break, additive UX).
- **Mode**: official, target `main` from `develop`.

## Next Steps

| Item | Owner | When |
|------|--------|------|
| Wire PDF locale to active i18n (or explicit EN-only decision) | web | next patch train |
| Remove or actually embed dead NotoSans asset | web | next cleanup PR |
| Device-smoke PDF capture on mid-range Android + iOS Safari | web/QA | before marketing PDF as primary export |
| Revisit rewrite-prompt tension vs enriched feedback body | grading | when next prompt iteration opens |
| Page-break strategy for long Task 2 reports | web | if users report clipped PDFs |

## Verification (snapshot)

- Tests: 281/281
- Check: pass
- Review: 0 critical / 6 informational
- Version: **0.0.24** on main via official develop→main ship
