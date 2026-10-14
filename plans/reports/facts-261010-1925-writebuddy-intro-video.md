# Facts: WriteBuddy intro video (glass keynote, VO tiếng Việt, ~60s)

Every on-screen label in `assets/videos/2026-10-10-writebuddy-intro-glass-keynote/` (v1–v3) and `assets/videos/2026-10-14-writebuddy-reel-03-essay-rewrite/` must trace to a row here.

| # | Fact used on screen | Source |
|---|---|---|
| F1 | Name "WriteBuddy", tagline "Expert IELTS Writing feedback, instantly" | `README.md`, `docs/project-overview-pdr.md` (Brand) |
| F2 | Task 1 + Task 2 question list to pick from | PDR FR2, FR9; `apps/web/src/routes/_app/questions.tsx` |
| F3 | Custom essay: type it or upload one image/PDF/DOCX file | PDR "In Scope", FR11; `grading.controller.ts` `POST grading/from-file` |
| F4 | Band score for 4 criteria: Task Response/Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy | PDR FR4; `grading-prompt-builder.ts:218` (TR/CC/LR/GRA codes) |
| F5 | Errors highlighted in the essay, colour-coded per criterion, each with a correction | `docs/design-guidelines.md:60-61`; `grading-prompt-builder.ts:295` |
| F6 | Explanations written in Vietnamese | `grading-prompt-builder.ts:205-218, 295, 388, 445` |
| F7 | Full-essay rewrite with upgraded band scores | `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` (`upgradedBands`, `upgradedOverallBand`) |
| F8 | Full Test: 60-minute Task 1 + Task 2 mock, Task 2 double-weighted Overall | PDR "In Scope" |
| F9 | Progress dashboard from persisted grading data | PDR "In Scope"; `routes/_app/tracking.tsx` |
| F10 | Currently free for every signed-in user, no limit on gradings (v3+). Superseded claim: "3 gradings per day" (v1, v2) | User-confirmed in chat 2026-10-14; code agrees: `QuotaGuard` (`apps/api/src/quota/quota.guard.ts`) is not applied to any grading route, so `FREE_DAILY_GRADING_LIMIT` is never enforced |
| F11 | Website: writebuddy.io.vn (https://writebuddy.io.vn) | User-confirmed in chat, 2026-10-12 |
| F12 | Learner pain points used in s02 (v2): teachers grade a whole stack at once so feedback is slow; returned essays carry corrections without explanations; sample essays are generic, not based on the learner's own essay. Shown as experience, no numbers | User feedback relayed by the product owner in chat, 2026-10-14 |
| F13 | Full-essay rewrite ("So sánh & Cải thiện" / "Bài viết hoàn thiện") highlights 10 topic collocations in the rewritten essay and lists them under "Từ vựng & Cụm từ nổi bật" with phrase, IPA phonetic transcription, and Vietnamese meaning | `packages/contracts/src/grading-contracts.ts:268-290`; `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx:112,165-181`; `apps/web/src/app/components/grading-highlighted-rewrite.tsx:21-44`; `grading-upgraded-score-summary.tsx:58,67` |
| F14 | Reel #3 campaign hook & CTA: generic sample essays vs. rewrite from the learner's own essay; CTA "Follow kênh & bình luận BAND7" + `writebuddy.io.vn` | `plans/261014-1300-facebook-weekly-challenge-marketing-plan/phase-02-reels-production-and-publishing.md:53-75` |

## Claims deliberately NOT used

- "No sign-up needed" (used in the 2026-06-16 TikTok script): false, `POST /grading` sits behind `AuthGuard`.
- "Results in a few seconds": grading latency not measured; use brand word "ngay lập tức" (tagline) only.
- Paid tier prices (59k/119k VND): marketing doc lists them as planned; not confirmed live, so the video omits prices.
- "Like a real examiner": not provable; omitted.

## Unresolved questions

- None.
