# Red-Team Review: Teacher framing / rewrite / phonetic / PDF email

**Date:** 2026-07-25
**Plan:** `plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email/`
**Reviewer posture:** hostile, evidence-first. Every finding below cites live code, not plan prose.
**Verdict:** **NEEDS_PLAN_EDITS**

---

## 1. Findings

| # | Finding | Sev | Evidence | Suggested fix |
|---|---------|-----|----------|---------------|
| F1 | **Phase 3 refine breaks live vocabulary lookups → hard 500.** Adding a respelling refine to `phoneticSchema` propagates to `tryNormalizePhonetic` → the "loose" cache schema → `vocabulary.service.ts`, which is **fail-closed**, not normalize-on-read. Every already-cached dictionary entry with respelling starts throwing `500` for end users. Phase 3 risk note asserts the opposite ("serve via normalize-on-read path"). | **Critical** | `packages/contracts/src/phonetic-contracts.ts:12-15` (`tryNormalizePhonetic` calls `phoneticSchema.safeParse`); `packages/contracts/src/grading-contracts.ts:144` (cache schema delegates to `tryNormalizePhonetic`); `apps/api/src/vocabulary/vocabulary.service.ts:24-26` `throw new InternalServerErrorException('Cached vocabulary entry is invalid')`; existing test `vocabulary.service.test.ts:57` locks this throw | Do **not** touch `phoneticSchema`. Add a separate `strictPhoneticSchema` (normalize + respelling refine) used **only** by generation-side schemas (`improvedEssayCollocationSchema`, `vocabularyResultSchema` on the generation path). Cache/read paths keep the loose schema. Add a repair-on-read or backfill step before any read-path tightening. |
| F2 | **PDF is emailed to a possibly non-primary, unverified address.** Plan and research both claim `getUserEmail()` returns the "Clerk **primary** email". It returns `emailAddresses[0]` with no primary check and no verification check. The payload is the student's full essay + bands (PII). | **Critical** | `apps/api/src/notification/notification.service.ts:28-36`; false claim in `plans/reports/researcher-2026-07-25-pdf-email-and-deai-branding.md:73`; repeated in `plan.md:82` and `phase-04:20` | Resolve via `user.primaryEmailAddressId` and require `verification.status === 'verified'`; fail closed with a typed error (not silent `return`). Fix the claim in the plan so cook does not copy the research assertion. |
| F3 | **Body-size gap: the endpoint cannot receive a PDF at all.** `main.ts` never configures a body parser, so Express default JSON limit (100 kb) applies. The existing 10 MB guard is Multer-only (file grading), not JSON. Every `email-pdf` POST 413s on day one. Raising the global JSON limit to ~20 MB then exposes *every* endpoint to memory amplification under the 60 req/min global throttle. | **High** | `apps/api/src/main.ts` (full file, no `bodyParser`/`rawBody` config); `apps/api/src/grading/grading.controller.ts:43-51` (10 MB is `FILE_UPLOAD_LIMITS` for Multer); `app.module.ts:41-46` global throttle 60/60s | Use route-scoped `multipart/form-data` + `FileInterceptor` with an 8–10 MB `fileSize` limit, mirroring `grading/from-file`. Drop base64-in-JSON (it also inflates payload ~33%). If JSON is kept, scope the limit per-route, never globally. |
| F4 | **"Rate limit via Redis" is not implementable as written; no shared Redis exists.** Redis clients are private providers inside `LeaderboardModule` and `PaymentModule` — neither is exported, so `GradingModule` cannot inject one. `ThrottlerModule` runs on **default in-memory storage**, so any throttler-backed daily counter resets on every deploy/restart and is per-process (multi-replica = N×limit). A 3/day spend cap on a paid email provider must be durable. | **High** | `apps/api/src/leaderboard/leaderboard.module.ts:26-33` (`LEADERBOARD_REDIS` provided, not exported); `apps/api/src/payment/payment-event.service.ts:6` (`PAYMENT_REDIS`, module-local); `app.module.ts:41-46` (no `storage:` option); `shared-comment-throttle.guard.ts:36-43` uses that in-memory storage | Pick one and write it into the plan: (a) new shared `RedisModule` exporting a client (new scope, ~2h), or (b) Mongo-backed daily counter with unique index on `{userId, dateKey}` (durable, zero new infra, matches existing quota patterns). Also define the HTTP status contract for the limit (429 + `Retry-After`). |
| F5 | **`sendGradingReport` spec contradicts itself: mirror a helper that swallows errors, then surface failures.** `sendPaymentReceipt` ends in `.catch(err => logger.error(...))` and `if (!email) return;` — both resolve successfully. If cook mirrors it, the client always sees a success toast even when Resend hard-fails or the user has no email. | **High** | `apps/api/src/notification/notification.service.ts:42-53`; `phase-04:55` "mirroring `sendPaymentReceipt`" vs `phase-04:77` "toast must not claim success on API error" and `plan.md:101` | State explicitly: `sendGradingReport` awaits and rethrows; no `.catch` swallow; missing email → `422`; Resend failure → `502`. Add a unit test asserting a rejected Resend promise propagates. |
| F6 | **No AI disclosure survives the de-AI sweep, while the UI affirmatively claims a teacher.** The results disclaimer never mentions AI. Phase 1 additionally lists `terms.tsx` for "AI phrasing" edits — that line is the product's only in-app AI disclosure. Combined with "Bài viết đang được gửi đến giáo viên", this moves from omission to affirmative misrepresentation. | **High** | `apps/web/src/routes/terms.tsx:22` "WriteBuddy là công cụ sử dụng trí tuệ nhân tạo để chấm"; `apps/web/src/routes/privacy.tsx:30,64-65` (OpenAI processing disclosure); `apps/web/src/i18n/locales/vi/common.json:189,252` disclaimer with no AI mention; `phase-01:35` marks `terms.tsx` as modifiable | Mark `terms.tsx` and `privacy.tsx` **DO-NOT-TOUCH** in Phase 1. Add one AI-disclosure sentence to the results disclaimer (e.g. "…được chấm tự động bằng công nghệ AI…") so the teacher voice is framing, not a factual claim. This is a decision the user must confirm, not a cook-time judgment call. |
| F7 | **Phase 2 and Phase 3 are declared parallel but fight each other.** Phase 3 tightens `phoneticSchema`, which is reached by `generatedGradingRewriteResponseSchema → improvedEssayCollocationSchema.phonetic` — the exact parse Phase 2 is trying to make succeed more often. Phase 3 will regress Phase 2's headline metric, and both phases edit the *same two files*. | **High** | `packages/contracts/src/grading-contracts.ts:130`; `grading-generated-rewrite-response.ts:44-51`; both `phase-02:38,41` and `phase-03:34,36` list `grading-rewrite-prompt-builder.ts` and `grading-generated-rewrite-response.ts`; `plan.md:72` "Phases 1–4 otherwise parallelizable" | Serialize 2 → 3. Ship Phase 3's refine in **log-only mode first** (count would-be rejects in `ai_usage_log`), enable rejection only after the rate is measured. Research raised exactly this (OQ3) and the plan answered "reject" with no data. |
| F8 | **Token bump increases the untreated timeout risk.** 2 sequential model calls × 60 s client timeout, `maxRetries: 0`, no server-side total budget; a timeout still consumes quota because `providerStarted === true`. Raising 3000→4000 raises completion latency. Phase 2's mitigation is the words "monitor timeouts (F3)" — no mechanism, no baseline. | **High** | `grading-openai-runtime.ts:3-5`; `validated-writing-generation.ts:36-70` (initial + repair); `grading.controller.ts:240,259-264` (`providerWorkStarted` blocks quota release); research R4 recommends a 90 s budget and the plan dropped it | Either adopt research R4 (90 s total budget in `GradingRewriteService`, typed timeout error) or record an explicit measured decision to accept. Do not ship a latency increase with a prose-only mitigation. |
| F9 | **Existing repair prompt gives actively wrong guidance, not merely absent guidance.** For *any* repair issue — including collocation and phonetic — the builder unconditionally emits "failed structure checks … Expand to at least 260 words". Expanding the essay makes verbatim collocation matching harder and pushes toward the token ceiling. Phase 2 only proposes *adding* a block, leaving the harmful text in place. | **Medium** | `apps/api/src/grading/grading-rewrite-prompt-builder.ts:91-92` (unconditional `CRITICAL REPAIR … Expand to at least …`); `:52-54` (structure-only repair descriptors) | Gate lines 91-92 on framework issue codes; route collocation/phonetic issues to their own repair blocks. Add a test asserting the "expand" text is **absent** for a collocation-only repair. |
| F10 | **Endpoint accepts arbitrary bytes with no ownership binding and no PDF validation.** `plan.md` shows `submissionId?` (optional); `phase-04` DTO drops it entirely. "Owner-only" is then enforced solely by hiding a button client-side. Any signed-in user can push arbitrary ≤15 MB binary through `noreply@writebuddy.vn`. Recipient is self, so this is abuse/reputation risk rather than third-party exfiltration — but it is still an unauthenticated-content mail relay. | **Medium** | `plan.md:80` `{ pdfBase64, filename, submissionId? }` vs `phase-04:54` `{ pdfBase64: string, filename: string }`; `apps/web/src/app/components/grading-result-pdf-export-visibility.ts:7` (client-side gate only); `plan.md:101` claims "guest/shared cannot" | Make `submissionId` **required**, verify server-side that the submission belongs to `userId`, validate the `%PDF-` magic header, and derive the filename server-side (ignore client input — removes the injection class entirely rather than sanitizing it). |
| F11 | **15 MB cap will produce silent bounces.** Report pages are full-page JPEGs at `scale: 2`, so long reports get big fast. MIME base64 inflates ~1.37×, so a 15 MB PDF lands ≈20.5 MB at the recipient — over Gmail's 25 MB ceiling once headers/body are added, and near it for most consumer providers. With F5's swallow, bounces are invisible. | **Medium** | `grading-result-pdf-export.ts:118-166` (per-page `toDataURL("image/jpeg", 0.92)`, `scale: 2` at `:246`); research estimates 2–5 MB typical (`researcher-…-pdf-email…:77`) | Cap at 8 MB decoded, and use a lower capture scale for the email variant. Track Resend message id in logs so bounces are diagnosable without the stretch webhook. |
| F12 | **Three phases write `packages/contracts` under a `--parallel` cook that claims disjoint ownership.** Phase 3 edits `phonetic-contracts.ts`, Phase 4 creates `emailGradingPdfRequestSchema`, Phase 5 edits `user-settings-contracts.ts` — all funnel through `src/index.ts` and one test suite. | **Medium** | `plan.md:135` ownership map; `phase-03:32`, `phase-04:43`, `phase-05:38` | Assign `packages/contracts` to a single owner phase, or serialize contract edits ahead of the parallel fan-out. |
| F13 | **Auto-email double-send guard is not durable.** "guard with `submissionId` ref set" — a React ref dies on remount, reload, or StrictMode double-invoke. Each duplicate burns the 3/day cap, after which auto-email silently fails. | **Medium** | `phase-05:72`; combined with F4's non-durable counter | Server-side idempotency: reject a second send for the same `{userId, submissionId, day}`. Name the exact grading-success handler file in the phase; "grading success handlers / results routes" (`phase-05:41`) is not a file list. |
| F14 | **Phase 5 settings contract shape is unresolved.** Requirements name `emailGradingPdf: boolean`, then in the same breath offer "`emailGradingPdfPromptSeen` **or** null triad" — two mutually exclusive designs. Also `updateUserSettingsRequestSchema` currently omits `onboardingCompleted`, so the write path needs an explicit extension, not an assumption. | **Medium** | `phase-05:18-20`; `packages/contracts/src/user-settings-contracts.ts` (update schema covers only `targetBand`/`currentBand`); `apps/api/src/user-settings/user-settings.service.ts:13-29` | Lock one shape before cook. Read-path default is safe via the existing `?? false` pattern; the update schema and `$set` branch both need the new key. |
| F15 | **"Structured `failureCode`" is under-specified and partly already present.** `AiUsageLogEntry` already carries `error`, `attemptKind`, `validationOutcome`. The plan does not say where the code is derived (regex over prose reason strings is the implied default) nor that the log types must be extended. Research OQ4 (index for aggregation) is unanswered. | **Medium** | `apps/api/src/ai-usage-log/ai-usage-log.types.ts` (both interfaces); `grading-rewrite-generation.ts:63-83` (already logs issues); `phase-02:20` | Emit the code at the single `validate()` site as a discriminated result (`{ ok: false, code, reason }`) instead of regexing prose downstream. Add the field to `AiUsageLogEntry` + `LogAiUsageParams`, and state the index. |
| F16 | Naming drift: `renderGradingPdfBytes` (plan architecture) vs `renderGradingPdfToUint8Array` (phase 4 step 1). | Low | `plan.md:79`, `phase-04:53` | Pick one. |
| F17 | Copy contradiction shipped in the same phase: `index.html` promises "trong 30 giây" while the new loading copy keeps "1–2 phút". | Low | `apps/web/index.html:8-9,12-13`; `apps/web/src/i18n/locales/vi/submission.json:30` | Align the meta claim while Phase 1 is already editing that file. |
| F18 | Deliverable paths unnamed for the Phase 3 "operator query" and Phase 5 "spike memo", so success criteria are unverifiable. | Low | `phase-03:23`, `phase-05:52` | Name exact output files under `plans/reports/`. |

---

## 2. ACCEPT vs REJECT

### ACCEPT into the plan (blocking edits before cook)

| # | Why |
|---|-----|
| F1 | Live-code contradiction with the phase's own risk note; ships a user-facing 500. Non-negotiable. |
| F2 | PII to an unverified address; both plan and research state a fact the code does not implement. |
| F3 | Phase 4 cannot work at all as written. Pure feasibility gap. |
| F4 | The named mechanism does not exist in an injectable form; the fallback silently degrades a spend cap. |
| F5 | Two lines of the same phase file contradict each other; cook will pick the wrong one. |
| F7 | Phase ordering claim is factually wrong and the two phases collide on the same files. |
| F9 | Cheap fix, and without it Phase 2's new repair block competes with a harmful instruction. |
| F10 | Ownership check + server-derived filename; small edit, removes a whole abuse class. |
| F12 | Directly violates the plan's own parallel-ownership rule. |
| F13 | Duplicate paid emails + cap exhaustion; guard must move server-side. |
| F14 | Ambiguous contract will be resolved arbitrarily at cook time. |
| F15 | Determines whether the monitoring goal is actually met or just re-labels existing fields. |
| F16, F17, F18 | Trivial edits, accept while the files are open. |

### ACCEPT but escalate to the user (do not let cook decide)

| # | Why |
|---|-----|
| F6 | Legal/compliance and brand posture. Removing the AI disclosure while asserting "sent to your teacher" is a business decision with regulatory exposure (VN consumer-protection deceptive-information rules; EU AI Act Art. 50 transparency if EU users are in scope). The user locked "no AI in user-facing copy" — I am **not** reversing that; I am flagging that `terms.tsx`/`privacy.tsx` and the results disclaimer were never part of that decision and should be carved out explicitly. |
| F8 | Trade-off between reliability and latency/quota burn. Options: adopt research R4 (90 s budget), or accept with a measured baseline. Needs a call, not a default. |
| F11 | Lowering the cap to 8 MB changes an explicitly stated 15 MB threshold. Presenting the bounce math rather than silently editing the number. |

### REJECT / do not add

| Candidate | Reason |
|-----------|--------|
| Server-side PDF (Chromium / `@react-pdf/renderer`) into the main cook | Plan already gates it as stretch behind explicit approval (`plan.md:60`, `phase-05:22`). Correctly scoped; adding it now is scope creep. |
| Soft-normalizing collocation hyphen/space variants | Plan already defers it pending measured false-positive risk (`phase-02:22`). Deferral is the right call — accepting near-matches would silently corrupt the collocation contract that the cache depends on. |
| Full IPA Unicode allowlist | Plan explicitly prefers respelling heuristics (`phase-03:64`). Verified as the lower-risk choice; an allowlist would reject rare-but-valid symbols. Keep as-is (subject to F1's scoping fix). |
| Quota refund on failed rewrite | Out of scope by explicit decision (`phase-02:21`, research F6). Billing change requires product sign-off; not a review call. |
| Resend delivery webhooks | Correctly stretch-only. Log the message id instead (see F11). |

---

## 3. Whole-plan consistency issues

1. **Optional vs absent `submissionId`.** `plan.md:80` shows `submissionId?`; `phase-04:54` omits it. That single token is the difference between an ownership-checked endpoint and an open self-mailer. (F10)
2. **"Clerk primary email" is a stale research claim propagated into two plan files.** Code takes `emailAddresses[0]`. (F2)
3. **Research says return success on Resend failure; plan says never claim success.** `researcher-…-pdf-email…:75` vs `phase-04:77`. The plan is right; the research file is stale and cook may read it. Annotate the report or restate the rule in the phase. (F5)
4. **"Phases 1–4 parallelizable" is false twice over** — Phase 2/3 share two API files, and Phases 3/4/5 all write `packages/contracts`. (F7, F12)
5. **Phase 3's risk note ("serve via normalize-on-read path") contradicts `vocabulary.service.ts`,** which is fail-closed. The note reads as verified but is not. (F1)
6. **Research OQ2 (which production model) was never answered,** yet Phase 2's chosen lever is a token bump. If the model is `gpt-4o-mini`, model choice likely dominates token budget as a failure driver — the plan optimizes the smaller variable without checking the larger one.
7. **Research OQ3 (reject vs warn for IPA) was silently answered "reject"** with no supporting data, which is what makes F1/F7 dangerous.
8. **Rate limit success criterion is untestable as written.** "4th send same day returns rate-limit error" (`phase-04:71`) has no status code, no storage, and no reset semantics. (F4)
9. **Phase 2 claims a monitoring gap that is ~60% already closed.** `error`, `attemptKind`, `validationOutcome` already persist. The genuine gap is a stable enum plus an index. (F15)
10. Minor: effort `5d` in front matter vs ~4.25d summed across phases; `phase-05` priority P2 vs `plan.md` goal 6 marked P1.

---

## 4. Final verdict

**NEEDS_PLAN_EDITS**

Nothing here is unresolvable, so this is not BLOCKED — but three items make the plan unsafe to hand to cook as written:

- **F1** ships a user-visible 500 on the dictionary feature.
- **F3 + F4** mean Phase 4's endpoint cannot receive a payload and its stated rate-limit mechanism is not injectable.
- **F6** needs a user decision before any copy lands, because it is the difference between framing and a false claim.

Required before cook: apply the ACCEPT list, get user rulings on F6/F8/F11, and re-sequence Phases 2 → 3 with a single owner for `packages/contracts`.

---

## 5. Unresolved questions

1. **F6 carve-out** — confirm `terms.tsx` + `privacy.tsx` stay untouched and that an AI-disclosure line is added to the results disclaimer. Is the EU in scope for AI Act Art. 50?
2. **F4 storage choice** — shared `RedisModule` (new scope) or Mongo-backed counter (no new infra)?
3. **F8** — adopt the 90 s server budget now, or accept the latency increase against a measured baseline?
4. **F11** — is lowering 15 MB → 8 MB acceptable, given it reverses a stated threshold?
5. **Research OQ2** — what is the production `OPENAI_MODEL` for rewrite? Determines whether the token bump is the right lever at all.
6. **F1 migration** — how many cached vocabulary/collocation entries currently hold respelling? Needs a read-only count before any strictness ships.

---

Status: DONE_WITH_CONCERNS
