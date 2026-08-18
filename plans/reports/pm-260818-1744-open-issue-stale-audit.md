# PM: Open GitHub issue stale audit

Date: 2026-08-18 17:44
Repo: `vinh19410/Ieltswritingaigrader`
Branch checked: local workspace (`develop` tracking)
Open issues: **10**
Docs impact: none

## Verdict

| # | Title | Verdict | Evidence |
|---|-------|---------|----------|
| 197 | Chấm gắt hơn TR/TA | **STALE OPEN** — product đã ship prod | PR #198 + #199 merged 2026-08-16; v0.0.42; plan `status: completed`; comment 03:51Z “v0.0.42 đã release production”. Label vẫn `ready to ship stable`. |
| 225 | Writing-guide English leak | **KEEP OPEN** — code ship, ops Phase 3 chưa | PR #227 → develop, PR #231 → main v0.0.50. Comment 06:06Z: “Không đóng #225” đến khi curl c2 VI. `updatedAt` vẫn 06:06Z, không có force-regen evidence. |
| 167 | Migrate writing_questions DEV→PROD | **KEEP OPEN** — script ship, apply chưa | PR #168 merged. Phase 3+4 `status: pending`. Comment: “ops execution pending”. |
| 194 | Engnovate Task 1 crawler | **KEEP OPEN** — chưa implement | Plan `status: pending`. `crawl-engnovate.ts` / `crawlEngnovate` **0 match** trong `*.ts`. Không PR. |
| 121 | Contracts Full Test session schema | **KEEP OPEN** — chưa implement | `fullTestSessionDetailSchema` / `fullTestSessionListItemSchema` **0 match**. |
| 122 | GET /full-test-sessions/:id | **KEEP OPEN** — chưa implement | `findOwned()` có (`full-test-session.service.ts:53`) nhưng **không** có HTTP GET. |
| 123 | Web results `?sessionId=` | **KEEP OPEN** — chưa implement | `full-test.results.tsx` chỉ đọc Zustand; không `sessionId` search. Đóng tab → redirect `/questions`. |
| 124 | Email CTA → session page | **KEEP OPEN** — chưa implement | `autoSendFullTestReport` vẫn `deepLinkSubmissionId` (`grading.controller.ts:316`). Email URL = `/submissions/${id}` (`grading-email.service.ts:95`). |
| 125 | GET /full-test-sessions list | **KEEP OPEN** — chưa implement | Không route list. |
| 126 | History cặp + nhãn Full Test | **KEEP OPEN** — chưa implement | `submissions.index.tsx` list lẻ; 0 match `Full Test` trong submissions routes. |

## Phantom / stale

**1 issue: #197**

- Code + tests + official ship xong 2026-08-16.
- Taxonomy T1 +6 codes + T2 TR 8 codes (`OTHER_TR`) nằm trên tree hiện tại.
- Residual trong comment: monitor 24h `ai_usage_log` + operator A/B + re-stamp baseline. Cửa sổ 24h đã qua (ship 16 → audit 18). Không có report A/B trong `plans/260815-2012-.../reports/`.
- Phase files vẫn `status: pending` dù `plan.md` = `completed` — plan drift, không phải GitHub work còn lại.
- **Recommend:** close `#197` `--reason completed`, cite PR #198/#199. Nếu vẫn muốn A/B: issue follow-up riêng, đừng giữ issue feature đã ship.

Closed 2026-08-18T10:57:14Z — `gh issue close 197 --reason completed`. Live: `state=CLOSED`, `stateReason=COMPLETED`. URL: https://github.com/vinh19410/Ieltswritingaigrader/issues/197

## Real remaining work (9)

### A. Ops leftover (2)

1. **#225 Phase 3** — force `6a156b2648e1713b2ca370c2` sau SHA prod chứa `ff12c14` / v0.0.50. Prod cache EN stamp current vẫn đúng Lock A đến khi force.
2. **#167 Phase 3–4** — mongodump + dry-run + human GO + `--apply`. Script + tests đã merge.

### B. Unbuilt feature (7)

- **#194** Engnovate crawler (plan sẵn, 2 phase, chưa cook).
- **#121–126** Full Test durable history (advise `plans/reports/advise-260803-1944-full-test-durable-history.md`). Persist session đã có; thiếu read/surface.

## Label hygiene

| Issue | Label now | Note |
|-------|-----------|------|
| 197 | `ready to ship stable` | Đã ship 2 ngày — stale |
| 167 | `ready to ship stable` | Script đã merge; label không mô tả ops còn lại |
| 225 | `ready to ship beta` + `ready to review` | Đã promote main v0.0.50; Phase 3 ops |
| 194 | `ready to review` | Plan review, chưa code — OK |
| 121–126 | `enhancement` | OK |

## Next

1. User confirm → close #197.
2. Chạy #225 Phase 3 trên prod (SHA live).
3. Quyết #167: apply catalog hay đóng “not planned” nếu không còn cần sync.
4. Cook #121–126 nếu vẫn là milestone core (advise 2026-08-03).
5. Cook #194 nếu vẫn muốn nguồn đề Task 1 thứ 3.

## Unresolved

- Close #197 ngay?
- Phase 3 #225 chạy trong session này?
- #167 vẫn cần apply prod, hay catalog đã sync bằng đường khác?
