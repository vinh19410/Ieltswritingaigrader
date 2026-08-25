# Debug Report — 503 `GET /writing-questions/6a156b2648e1713b2ca370c0/sample-essay`

**Question:** `6a156b2648e1713b2ca370c0` (Task 1 table, Australian Physical Activity Trends 2001-2009)
**Response:** `{"ok":false,"message":"Sample essay generation failed"}` (HTTP 503)
**Date:** 2026-08-22 | **Verdict:** Operational provider quota. Not a sample-essay parser/regression.

## Executive Summary

- **Issue:** Public sample-essay GET 503.
- **Impact:** Cau nay + moi Task 1 chua co `visualInventory` (313/317 published). Guide + collocations cung 503. Task 2 van 200. 4 cau T1 da co inventory van 200.
- **Root cause:** Cache miss framework `2026-08-18-v1` → lazy gen can Task 1 visual inventory (vision `gpt-5.6-luna` qua `llm.wokushop.com`) → 403 pre-deduction: con `$0.009532`, can `$0.010400`. Controller nuot message → 503 generic.
- **Status:** Diagnosed. Khong sua code (fail-closed dung nhu lock image-grounded).
- **Fix:** Nap quota luna/wokushop, roi retry GET (se gen inventory + surfaces).

## Timeline

- 05:10Z — luna inventory success cuoi (`6a156b2648e1713b2ca370d7`)
- 07:42Z–14:27Z — 24 inventory fail hom nay, cung 403 quota
- 14:27:12Z — reproduce sample-essay 503, 4.38s
- 14:27:31Z — writing-guide 503
- 14:27:33Z — collocations 503
- 14:28+ — image public fetch OK; policy host OK via `R2_PUBLIC_URL=cms.writebuddy.io.vn`
- 14:29+ — usage log xac nhan `task1_visual_inventory` 403
- 14:30+ — doi chung: T1 cached 200 (95ms); T2 200 (11s)

## Call stack (traced)

```
GET /writing-questions/:id/sample-essay
  WritingQuestionsController.getSampleEssay
    SampleEssayService.getOrGenerateSampleEssay
      currentEntry miss: khong co sampleEssayFrameworks['2026-08-18-v1']
      SampleEssayFrameworkService.generateOnDemand
        generateEntry
          WritingGuideService.getOrGenerateGuide   // isFreshGuide false: khong visualContentHash
            Task1VisualInventoryService.getOrGenerate
              fetchVisual OK (host allow + PNG 86KB)
              generateFromVisual → openai gpt-5.6-luna
                403 Pre-deduction failed
          throw (T1 khong fallback legacy; sample-essay.service.ts:41-43)
    catch → console.error(that message) → 503 "Sample essay generation failed"
```

Khong phai: host deny, anh chet, question unpublished, parser essay.

## Findings

1. **Framework bump an cache cu.** Live version `2026-08-18-v1`. Doc chi co `2026-07-23-v1` / `2026-08-15-v1` / `2026-08-16-v1`. `visualInventory=null`. Live sourceHash khong khop 3 entry cu.
2. **T1 freshness bat visual stamp.** Guide `2026-08-16-v1` (4 section) + collocations `2026-08-15-v1` (6 group) deu thieu `visualContentHash` → miss → regen → inventory truoc.
3. **Vision dung grading luna, khong DeepSeek.** `task1-visual-inventory.service.ts` + `createGradingOpenAiClient` + `resolveModelForTask('task1')`. Learning surfaces khac dung `deepseek-v4-flash` (T2 200 chung minh DeepSeek song).
4. **Quota dung het.** 15+ log cung mot 403. Remaining $0.009532 < required $0.010400. Pre-deduction fail → khong tru them.
5. **Anh + allowlist OK.** `imageUrl=https://cms.writebuddy.io.vn/writing-questions/9c2913b6-e545-4fbc-ba0c-52a71f679b26.png` HTTPS 200 PNG. Policy ok nho `R2_PUBLIC_URL` hostname. Fetch identity 614ms, hash `fedc3ea0…`.
6. **Blast radius.** published 762; T1 317; T1 khong inventory 313; T1 inventory+essay `2026-08-18-v1` = 4 (`…c1`, `…c6`, `…ca`, `…d7`). Moi GET T1 chua inventory se retry luna.

## Evidence

Reproduce:

```
GET localhost:9001/writing-questions/6a156b2648e1713b2ca370c0/sample-essay → 503 4.38s
GET .../writing-guide → 503
GET .../collocations → 503
GET .../6a156b2648e1713b2ca370d7/sample-essay → 200 95ms (co inventory)
GET .../6a16a00148e1713b2ca37801/sample-essay → 200 11s (Task 2)
```

Usage (`ai_usage_logs`, referenceId=c0):

```
type=task1_visual_inventory success=false model=gpt-5.6-luna
error=403 Pre-deduction failed, user remaining quota: ＄0.009532, required pre-deduction quota: ＄0.010400
```

## Recommendations

### Immediate (P0)

- [ ] Nap quota wokushop/`gpt-5.6-luna` (can > $0.0104/request vision).
- [ ] Retry GET cau `…c0` (va prewarm T1 con lai neu muon tranh lazy 503).

### Short-term (P1)

- [ ] Prewarm inventory T1 313 cau con thieu truoc khi public hit.
- [ ] Khong dao fail-closed / khong serve essay `2026-08-16-v1` khi vision fail — do la lock image-grounded.

### Long-term (P2)

- [ ] Alert khi luna 403 quota lap (24 fail hom nay).
- [ ] Can nhac vision model re hon — **quyet dinh product**, khong tu doi.

## Khong sua code

Fail-closed T1 + generic 503 la hop dong hien tai. Root cause = quota provider. Sua code de serve cache cu se dao quyet dinh user (framework `2026-08-18-v1` + visual stamp).

## Unresolved Questions

1. User nap quota luna hay doi vision model?
2. Local `.env` tro cluster remote (762 published, khong localhost) — dung cluster nao de prewarm?
