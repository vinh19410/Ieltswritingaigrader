---
phase: 3
title: "Force-regen c2 and verify"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 3: Force-regen c2 and verify

## Overview

Sau phase 1 **live trên API prod** + **canary draft unpublished persist VI**: snapshot 1-doc c2, force đúng `6a156b2648e1713b2ca370c2`. Verify bằng **curl** public GET c2 (không tab SPA). Neighbor `generatedAt` bằng admin GET / mongo — **cấm** public GET neighbor. Force fail → abort. Không `$unset` tay. Cấm `prewarm-writing-guide --apply` trên prod. Optional dump dry-run 0 AI — không blocker merge.

## Context Links

- [plan.md](./plan.md) lock A mục 5
- Prod page: `https://writebuddy.io.vn/submit/6a156b2648e1713b2ca370c2?revise=false`
- Public GET: `GET /writing-questions/:id/writing-guide` (`writing-questions.controller.ts:54-67`)
- Admin force: `POST /admin/questions/:id/generate-writing-guide?force=true` (`admin-writing-questions.controller.ts:312-326`)
- Force `$unset` trước gen: `writing-guide.service.ts:294-297`
- Freshness (EN vẫn hit): `writing-guide.service.ts:246-251`
- Essay digest: `apps/api/src/ielts-writing-framework/sample-source-identity.ts:39`
- FE stale 30 phút: `apps/web/src/app/server-state-query-options.ts:44`
- Prewarm **không** sửa EN (`isFreshGuide` → `cached`): `writing-guide.service.ts:142`, `learning-content-prewarm.service.ts:161-162`
- IDs (prewarm 2026-08-16): c0 `6a156b2648e1713b2ca370c0`, c1 `…c1`, c2 `…c2`, c3 `…c3`, c6 `…c6`

## Requirements

Functional:

- Force **sau** harden deploy **và** canary: `POST generate-writing-guide?force=true` trên **1 draft unpublished** (không phải c2). Assert 6 field CHECK qua checker + không stem EN. Canary fail → **không** đụng c2.
- Snapshot BSON/`writingGuide` JSON **1 doc c2** local (dev URI / export admin) **trước** force. Không commit dump.
- Đúng 1 id prod: `6a156b2648e1713b2ca370c2`. **Cấm** regenerate-all trên c2.
- Sau force: **curl** public GET c2 (không tab SPA). 6 field CHECK: checker pass + không `Paraphrase the`/`Write a`/`Group the`/`Compare the`. `version` vẫn `2026-08-16-v1`; `generatedAt` mới hơn `2026-08-18T04:46:33.198Z`.
- Neighbor c0/c1/c3/c6: đọc `generatedAt` bằng **admin GET** hoặc mongo — **cấm** public GET (đó là generate-path).
- Không `$unset` tay. Force path đã `$unset` rồi gen.
- Force fail (503): cache có thể trống. **Abort.** Retry **chỉ** khi `writingGuide` absent. **Không** public GET recovery (mỗi GET = 2 AI + 503). Không `$unset` thêm. Không bump. Không fleet prewarm.
- Essay: hash miss **tự** `$unset` `sampleEssayFrameworks[version]` (`sample-essay-framework.service.ts:173-176`) khi submit prefetch. **Không mở submit page** đến khi curl guide VI. Rồi mới hard refresh. Essay lazy sau.
- Optional dump dry-run 0 AI. Không merge-block.
- **Cấm** `prewarm-writing-guide --apply` trên prod — command này **không** refuse `NODE_ENV=production` (`prewarm-writing-guide.command.ts:42-46`). Chỉ `prewarm-learning-content` refuse.

Non-functional:

- Admin auth sẵn có (console generate + force). Không commit token.
- Không paste full hint/essay vào PR/chat.
- Essay c2 `sourceHash` miss sau regen — chấp nhận 1 câu. Không prewarm essay trừ khi verify sample.

## Architecture

```text
deploy API (phase 1) — confirm SHA /version
  → canary force 1 draft unpublished — expect persist VI
  → snapshot writingGuide c2 (local)
  → ghi generatedAt neighbor (admin GET / mongo)
  → POST admin generate-writing-guide?force=true  id=c2
       $unset writingGuide
       generate + wrapper
       persist VI + stamp 2026-08-16-v1
  → curl public GET c2  (6 field CHECK)
  → admin GET neighbor  expect same generatedAt
  → chỉ rồi hard refresh submit (prefetch essay sau guide VI)
```

Prewarm dry-run **không** phát hiện EN (freshness = parse). Đừng dùng prewarm inventory làm tín hiệu EN.

## Related Code Files

Create: không bắt buộc. Optional one-off local script (không commit secret; có thể bỏ).

Modify: không (ops). Không sửa app code trừ hotfix force fail — khi đó quay phase 1.

Delete: không

## Implementation Steps

1. Confirm API prod SHA chứa wrapper + prompt harden (`GET /version`). **Không** force c2 trước.
2. Canary: force 1 **draft unpublished**. 6 field CHECK qua checker + không stem EN. Fail → dừng.
3. Optional dump (không block): local mongorestore / JSON. Checker 0 AI. Không `--apply`. **Cấm** `prewarm-writing-guide --apply` trên VPS.
4. Snapshot `writingGuide` c2. Admin GET / mongo ghi `generatedAt` c0/c1/c3/c6.
5. Admin force **chỉ** `6a156b2648e1713b2ca370c2`. Không regenerate-all. Throttle admin 2/60s — 1 force + 1 retry max.
6. **curl** public GET c2. 6 field CHECK: checker + không `Paraphrase the`/`Write a`/`Group the`/`Compare the`. Title `Body 1`/`Body 2`. `visualType` EN. `version === '2026-08-16-v1'`. EN persist + `generatedAt` mới ≠ "wrapper không live" — có thể quote-SKIP; đối chiếu checker.
7. Neighbor: **admin GET** so `generatedAt`. Không public GET.
8. Chỉ khi curl c2 VI: hard refresh submit. SPA `staleTime` 30m + `refetchOnWindowFocus: false` — tab cũ giữ EN; đo bằng curl.
9. Force 503: abort. Retry chỉ nếu cache absent. Không public GET recovery. Không `$unset` tay. Không prewarm fleet.
10. Essay hash miss tự `$unset` khi prefetch. Không mở submit trước bước 8. Essay lazy sau.

## Todo

- [ ] Phase 1 live (SHA) + canary draft VI
- [ ] Snapshot c2; ghi `generatedAt` neighbor (admin/mongo)
- [ ] Force `6a156b2648e1713b2ca370c2` (không regenerate-all)
- [ ] curl GET c2 = 6 field CHECK VI + stamp `2026-08-16-v1` + `generatedAt` mới
- [ ] Neighbor cache-hit (admin GET)
- [ ] Submit chỉ sau curl VI
- [ ] Không `$unset` tay; không bump; không `prewarm-writing-guide --apply` prod
- [ ] Optional dump dry-run 0 AI (không block)

## Success Criteria

- [ ] curl c2: 6 field CHECK qua checker; không stem `Paraphrase the`/`Write a`/`Group the`/`Compare the`
- [ ] c2 `version` vẫn `2026-08-16-v1`
- [ ] Neighbor `generatedAt` không đổi (admin GET)
- [ ] Submit page sau curl (không đo bằng tab cũ)
- [ ] Không fleet regen; không stamp mới

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Force trước harden / canary fail | GET c2 vẫn EN hoặc 503 + cache trống | Không đụng c2 đến khi SHA + canary VI |
| Force `$unset` + gen fail | curl c2 503; admin GET 404 | Abort. Retry chỉ cache absent. Không public GET. Restore từ snapshot nếu cần PATCH |
| Retry xóa bản VI vừa ghi | Force #2 `$unset` sau #1 persist | Retry chỉ khi absent. UI 1 request |
| Persist EN + generatedAt mới | Quote-SKIP / few-shot | Checker 6 field + stem list. Không kết luận "wrapper không live" |
| Essay auto-unset | Prefetch submit | Không mở submit đến curl guide VI |
| Client stale 30m + no refetchOnFocus | Tab cũ EN | Đo curl. Hard refresh sau |
| `prewarm-writing-guide --apply` prod | Fleet gen | Cấm. Refuse chỉ ở `prewarm-learning-content` |
| Force nhầm id / regenerate-all | Neighbor `generatedAt` đổi | Chỉ POST `…c2` |

Load-bearing: harden live **trước** force. Gãy → `$unset` + model cũ bake EN hoặc 503.

## Security Considerations

- Force = admin-only (`AdminWritingQuestionsController`). Không public force.
- Không commit `.env` / session cookie / prod URI.
- Không paste full teacher-hint prod vào PR (có thể chứa paraphrase đề).
- Dump local: URI dev, không prod.

## Rollback

- Force thành công, muốn EN cũ: không có (cache cũ đã `$unset`). Chỉ force lại / PATCH VI tay.
- Force fail, cache trống: abort. Retry force **chỉ** khi cache absent. **Không** public GET recovery. Restore `writingGuide` từ snapshot local (mongo). PATCH không seed khi `writingGuide` absent (`admin-question-learning-content.service.ts:141`). Fallback static VI nếu student vẫn GET 503 (`writing-guide-panel.tsx:107-110`).
- Không `$unset` thêm. Không revert stamp.

## Next Steps

Xong plan. Docs impact none. Journal không bắt buộc (bugfix ops).
