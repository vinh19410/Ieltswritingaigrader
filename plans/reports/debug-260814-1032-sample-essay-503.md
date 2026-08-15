# Debug Report — 503 `GET /writing-questions/:id/sample-essay`

**Question:** `6a16a00148e1713b2ca37806` | **Response:** `{"ok":false,"message":"Sample essay generation failed"}` (HTTP 503)
**Date:** 2026-08-14 | **Verdict:** Data/operational gap, NOT a code regression.

## Executive Summary

Endpoint chỉ **đọc cache** sample essay, không hề generate on-demand (tên `getOrGenerateSampleEssay` gây hiểu nhầm). Question `37806` không có bất kỳ nguồn cache nào → service ném Error → controller map thành 503. Vấn đề mang tính **hệ thống**: framework chưa được activate trên cả 2 cluster.

## Root Cause (traced)

`sample-essay.service.ts` → `getOrGenerateSampleEssay`:
1. `config = sample_essay_framework_config.findOne({_id:'active'})` = **null** trên cả 2 cluster.
2. `config?.activeVersion` falsy → vào nhánh legacy (dòng 29-32).
3. `question.sampleEssay` = **false** → `throw new Error('Sample essay is not available')`.
4. `writing-questions.controller.ts:98` catch mọi Error không phải HttpException → `HttpException('Sample essay generation failed', SERVICE_UNAVAILABLE)` → **503**.

Endpoint chưa từng có generate on-demand (git: `2fb14524`, `3d43fa40`). Generation chỉ nằm ở command `prewarm-sample-essay-framework` + `SampleEssayFrameworkService`.

## Scope (read-only DB inspect)

| Cluster | active config | published | có `sampleEssayFrameworks` | có legacy `sampleEssay` | q37806 |
|---|---|---|---|---|---|
| krt7zvl (root `.env`) | `null` | 766 | 0 | 0 | không có sample essay |
| dgl4ceu (`apps/api/.env`) | `null` | 762 | 322 | 8 | không có sample essay |

- dgl4ceu: 322 câu ĐÃ prewarm nhưng **không dùng được** vì active config null → chỉ 8/762 câu trả được, 754 câu sẽ 503.
- krt7zvl: 0 sample essay ở mọi dạng → **mọi** request sample-essay đều 503.
- q37806: không legacy, không framework entry → hỏng ở **mọi** trạng thái config.

## Recommended Fix (operational)

Chạy command (tốn AI cost + ghi DB, cho toàn bộ published questions):

```bash
# dry-run trước để xem số câu cần generate
prewarm-sample-essay-framework
# generate + persist + activate (chỉ activate nếu failed==0 && wouldGenerate==0)
prewarm-sample-essay-framework --apply --activate
```

`activateFramework` chặn nếu còn câu chưa prewarm hoặc có câu fail.

## Optional code hardening (khác scope fix vận hành)

- 503 che mất message thật (chỉ log ra console). Cân nhắc: câu hỏi tồn tại nhưng chưa có sample essay nên trả 404/422 thay vì 503, để phân biệt "chưa có nội dung" với "service down".
- Cân nhắc thực sự generate on-demand (đúng như tên hàm) khi cache miss, hoặc đổi tên hàm cho đúng hợp đồng.

## Production cluster (user-confirmed)

Prod = **dgl4ceu** (`apps/api/.env`): active config `null` + 322/762 đã prewarm nhưng chưa activate → 754 câu 503. **q37806 KHÔNG nằm trong 322 câu prewarm** → kể cả sau khi activate framework, câu này vẫn 503, phải prewarm riêng cho nó.

**Quyết định:** chỉ chốt chẩn đoán, chưa thực hiện thay đổi.

## Unresolved Questions

1. Vì sao active config = null trên prod (dgl4ceu) — chưa từng activate, hay bị rollback/xoá? (Đang khoá 322 câu đã prewarm.)
2. Vì sao ~440 câu published trên prod (762 − 322) chưa được prewarm? Import/publish không kèm bước generate?
