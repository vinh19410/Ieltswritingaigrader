# Red-Team: Results Page v2 — Access-Control & Data-Exposure Adversary

Plan: `plans/260804-1034-results-page-v2-high-fidelity-dashboard-ui/` (plan.md + phase-01..05)
Lens: client-side access-control / owner-only affordance / data-exposure regression from the UI redesign.
Verdict: **No currently-exploitable share/action leak** — the two readOnly surfaces strip `submissionId` (and admin strips rewrite fields) at the caller, so a broken sticky header cannot surface a working Share/Revise/New action. BUT the plan introduces a **parallel action-rendering path** whose safety silently depends on caller-side data stripping the plan never documents. Findings below, most-severe first.

---

## H1 — New sticky header is a second, independent gating implementation; plan passes it a RAW `submissionId`, not the gated value
Severity: **High** (structural / latent regression)

Claim: Phase 1 gives `GradingResultsStickyHeader` a raw `submissionId?` prop and a separate `readOnly` prop, and tells the implementer to render "Share dialog, Revise, New essay … mirroring `ResultActionsSection`" — i.e. reimplement the gating instead of reusing the single derivation.

Evidence:
- `plans/.../phase-01-start.md:35` — `Props: result, question?, onNewEssay?, onReviseEssay?, submissionId?, readOnly, shareActions?`.
- `phase-01-start.md:38` — "Right: actions (Share dialog, Revise, New essay) mirroring `ResultActionsSection`."
- Current single source of truth: `GradingResults.tsx:91-94` computes `showShareActions = shouldShowResultShareActions({ submissionId: result.submissionId, readOnly })`; `:98-99` gates `ResultShareTopBar`; `:143-148` passes `submissionId={showShareActions ? result.submissionId : undefined}` to `ResultActionsSection`, which additionally hard-guards `if (readOnly) return null` (`grading-results-feedback-sections.tsx:157`).

Exposure scenario: an AI implementer wires `submissionId={result.submissionId}` (raw) into the sticky header and relies on the header's own `readOnly` handling. On `/results` (readOnly=false) this looks correct and passes happy-path tests. The defense-in-depth (`showShareActions` pre-gating + `if (readOnly) return null`) is now gone; the header's own logic becomes the ONLY guard. Any later refactor that fumbles the `readOnly` short-circuit re-exposes Share on a non-owner surface.

Plan fix: mandate the header receive the ALREADY-GATED value `showShareActions ? result.submissionId : undefined` (never `result.submissionId` raw), and internally reuse `shouldShowResultShareActions` + an `if (readOnly) return null` guard for the action cluster. Add a phase-01 Todo/Success line: "sticky header derives share visibility ONLY via `shouldShowResultShareActions`; no raw `submissionId`."

## H2 — Plan does not document that admin/shared safety rests on caller-side DATA stripping, not on `readOnly`
Severity: **High** (invariant the redesign can unknowingly break)

Claim: The only reason a broken header can't leak Share on readOnly surfaces is that both readOnly callers strip `submissionId` to `undefined` before `GradingResults`. The plan treats `readOnly` as the gate and never states this invariant, so a "cleanup" of the redesign could remove the stripping or route around it.

Evidence:
- `shared.$shareToken.tsx:81` — `result={{ ...grading, submissionId: undefined }}` AND `:89` `readOnly`.
- `admin-grading-result-helpers.ts` — `stripRewriteFieldsForAdminView` destructures out `submissionId: _submissionId` (plus rewrite fields); its own comment: "those sections render from cached fields regardless of `readOnly`/`submissionId` … Strip … any leaked `submissionId`."
- `ShareSubmissionDialog` requires `submissionId: string` (`share-submission-dialog.tsx:31`) — with `undefined` it cannot render/act. This DATA-level strip, not `readOnly`, is what actually neutralises Share on both readOnly surfaces.

Exposure scenario: Phase 1 wants band + title in the sticky header. To show the band the header reads `result`. If a dev, seeing admin/shared "missing" a Share button, "fixes" it by surfacing Share when `submissionId` is truthy (believing `readOnly` covers it), admin (which today strips submissionId) would leak an owner-only "Share this user's submission" CTA the moment the strip helper is bypassed or a new caller forgets it. The plan's silence about this load-bearing strip is the risk.

Plan fix: add an explicit invariant note to plan.md Consumer-Surfaces + phase-01: "Admin/shared safety = caller strips `submissionId` (and admin strips rewrite fields); the header must NOT reintroduce Share from `result.submissionId`." Add a phase-05 verification step asserting Share/Export/Revise/New are absent on shared + admin.

## M1 — Rewrite section is the one surface `readOnly` does NOT gate; Phase 4 restyles it and can widen exposure on the PUBLIC shared route
Severity: **Medium** (data exposure)

Claim: `GradingFullEssayRewriteSection` renders cached rewrite output independent of `readOnly`; admin protects only via a fragile denylist strip; the public shared route intentionally shows it but strips nothing. Phase 4 reorders/regroups this section and is the highest-risk zone for a data-exposure regression, yet the plan rates it "presentation only."

Evidence:
- `GradingResults.tsx:135-142` — `GradingFullEssayRewriteSection` receives `submissionId`, `fullEssayRewrite`, `improvedEssayCollocations`, `upgradedBands`, `upgradedOverallBand`, `wordCount` directly from `result`; no `readOnly` gate.
- `admin-grading-result-helpers.ts` comment: rewrite sections "render from cached fields regardless of `readOnly`/`submissionId`" → admin strips fields as a DENYLIST (`fullEssayRewrite`, `improvedEssayCollocations`, `upgradedBands`, `upgradedOverallBand`).
- `shared.$shareToken.tsx:79-90` — passes full `grading` (only `submissionId` nulled); rewrite fields flow to the public page.
- `phase-04-improved-rewrite-section-redesign.md:20-27,47-49` — reorders card to before→after + full essay body + collocations; "keep query/state/guards".

Exposure scenario: (a) If Phase 4's restyle reads a rewrite-adjacent field not in the admin denylist (e.g. surfaces a new sub-field of `result` in the before/after block), admin leaks it — the denylist won't cover it. (b) If Phase 4 alters the null-return / cache-vs-endpoint guard, the public shared route could render rewrite content in states it previously hid. `readOnly` will NOT save either case because it never gated this section.

Plan fix: phase-04 must (1) enumerate exactly which `result` fields the redesigned markup reads and confirm each is either already in the admin strip denylist or non-sensitive; (2) keep the null-return guard byte-for-byte; (3) add a phase-05 check: admin rewrite section renders nothing, shared rewrite renders identical fields to today. Consider converting the admin denylist to an allowlist as a follow-up (out of this plan's scope, but note the fragility).

## M2 — Plan preserves a non-existent "Export PDF actions slot" and routes it through an unguarded render in the readOnly-visible header
Severity: **Medium** (fact error + latent unguarded slot)

Claim: The plan repeatedly cites an "Export PDF integration via `ResultShareTopBar` `actions`" as a live integration to preserve and threads a `shareActions?: ReactNode` prop into the new sticky header — but NO caller currently passes `actions`, and `ResultShareTopBar` renders `{actions}` with no gate. The header renders on readOnly surfaces, so an unguarded `shareActions` slot is a future leak.

Evidence:
- `plan.md:57` — "Export PDF integration via `ResultShareTopBar` `actions`."
- Actual usage: `GradingResults.tsx:99` renders `<ResultShareTopBar submissionId={result.submissionId} />` with NO `actions`. `submission-detail-view.tsx` (whole file) passes no Export/`actions`. Grep for `actions=` / `Export` on the topbar path returns nothing → the `actions` slot is currently dead code.
- `grading-results-feedback-sections.tsx:132-133` — `{actions}` rendered unconditionally, before the Share dialog, with no `readOnly`/gating.
- `phase-01-start.md:35,54,76` — treats the Export-PDF `actions` slot as the "single injection point" to keep intact.

Exposure scenario: Building the sticky header around preserving a non-existent integration risks (a) mis-scoped work, and (b) an unconditional `{shareActions}` render in a header that DOES appear on shared/admin (unlike today's `ResultShareTopBar`, which is fully suppressed on readOnly via `showShareActions`). The day any caller injects an Export/download button, it appears on the public/admin readOnly surface because the slot has no `readOnly` guard.

Plan fix: correct plan.md:57 (the Export/`actions` slot is currently unused). If kept, mandate the sticky header gate the slot behind `!readOnly && showShareActions`, mirroring how `ResultShareTopBar` itself is suppressed today — never render `shareActions` unconditionally.

## L1 — Sticky header now renders a title/action bar on shared + admin where none existed; confirm the action cluster is empty there
Severity: **Low** (behavioral change; not a leak with current data-stripping)

Claim: Today `ResultShareTopBar` (the results-title bar) is fully suppressed on readOnly surfaces because `showShareActions` is false. The v2 sticky header renders in ALL page variants including readOnly (that is its purpose), so shared/admin gain a header bar that must be verified to carry ZERO actions.

Evidence:
- `GradingResults.tsx:91-100` — topbar only renders when `showShareActions && result.submissionId`; both false on readOnly → no bar today.
- `phase-01-start.md:23-24` — header "still available on … shared, admin"; "Actions hidden when `readOnly`."
- `shared.$shareToken.tsx:74-77` — shared page already has its own `<header>`; the new sticky header is additive.

Exposure scenario: Not a data leak (band/title already visible via `OverallBandSection`/`QuestionSummarySection`), but the redesign moves action controls into a component that now renders on public/admin surfaces — raising the cost of any future gating mistake. Verify the action region collapses to nothing on readOnly.

Plan fix: phase-05 add explicit assertion — on shared + admin the sticky header shows band + title ONLY, no Share/Export/Revise/New node in the DOM.

---

## What actually protects the app today (verified — do not regress)
- Share requires a truthy `submissionId`; both readOnly callers null it out (`shared.$shareToken.tsx:81`, `admin-grading-result-helpers.ts`) → Share cannot function on readOnly. This DATA strip is the primary guard, not `readOnly`.
- `ResultActionsSection` hard-returns `null` under `readOnly` (`grading-results-feedback-sections.tsx:157`) — defense-in-depth #2.
- Revise/New render only when `onReviseEssay`/`onNewEssay` are passed; shared + admin pass neither (`shared.$shareToken.tsx:79-90`, `admin-submission-detail-view.tsx:23-34`) — defense-in-depth #3.
- Admin additionally strips cached rewrite fields (`stripRewriteFieldsForAdminView`) because those render regardless of `readOnly`.

The redesign is safe ONLY if all four layers survive. The plan's weakness is that it frames `readOnly` as "the gate" and stays silent on the three data-level layers the sticky header and Phase-4 rewrite restyle must not undercut.

## Unresolved Questions
1. Is the `ResultShareTopBar` `actions`/Export-PDF slot intended to be revived in this plan, or is plan.md:57 stale? If revived, which surfaces inject it, and is it ever a readOnly surface?
2. Should the admin rewrite denylist (`stripRewriteFieldsForAdminView`) be converted to an allowlist before Phase 4 adds/reorders fields, to prevent a future field from leaking on admin?
3. Confirm the public shared route is INTENDED to show full rewrite output (it currently does, unlike admin). If yes, no action; if no, that is a pre-existing exposure the plan should note.

Status: DONE
