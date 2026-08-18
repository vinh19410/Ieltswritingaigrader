---
title: Ship 232 Task 2 sentence corrections UI suppression
date: 2026-08-18
summary: "Promote develop -> main v0.0.51 (issue #232): Task 2 result UI an bang sentence corrections (bea4a4d, gate question?.task !== 'task2' fail-open tai GradingResults.tsx - render site duy nhat, 5 surface). Data van generate/persist/feed rewrite - display-only. Guard test source-composition moi (e0e9e93) vi regex guard cu khong bat duoc gate removal. Typecheck clean + 1359/1359 unit (web 202, contracts 120, api 1037), guard focus 5/5. Review 0 critical / 4 informational: admin view (strip rewrite by policy) + shared view (no rewrite cache) -> Task 2 neither table nor rewrite, surface cho owner."
---

# Ship 232 Task 2 sentence corrections UI suppression

# Ship: develop → main — v0.0.51 Task 2 Sentence Corrections UI Suppression

**Date**: 2026-08-18 19:06
**Severity**: Medium
**Component**: release promotion (develop → main), apps/web grading result UI (issue #232)
**Status**: Resolved

---

## What Happened

Ship chính thức develop → main **v0.0.51** (issue #232). Payload nhỏ, một mục đích rõ: **Task 2 result UI ẩn bảng sentence corrections** — display-only suppression.

- **bea4a4d** `feat(web): hide Task 2 sentence corrections section from result UI` — gate `GradingSentenceCorrectionsSection` trong `apps/web/src/app/components/GradingResults.tsx` sau điều kiện `question?.task !== "task2"`. **Fail-open**: question context thiếu/unknown → bảng vẫn hiện.
- Lý do: Task 2 **full-essay rewrite đã hiện thực** các sentence rewrites đó — bảng standalone là noise thừa. Data vẫn generate, persist, và feed vào rewrite. Chỉ đổi display.
- `GradingResults` là **render site duy nhất** — cả 5 surface (live results, submission detail, admin detail, shared view, Full Test panels) đều render qua nó. Một gate che hết.
- **ef619df** — `docs/system-architecture.md` +1 câu.
- **e0e9e93** — guard test source-composition trong `apps/web/test/grading-results-paragraph-feedback.test.tsx`; trim comment gate về đúng case fail-open thật.
- Version root `package.json` **0.0.50 → 0.0.51**.

Gate: typecheck sạch; **1359/1359** unit (web 202, contracts 120, api 1037); guard file focus **5/5**. Review pre-landing: **0 critical / 4 informational**.

## The Brutal Truth

Thay đổi một dòng gate, nhưng cái đắt nhất không phải code — là **nhận ra guard test cũ vô dụng cho gate này**. Generic regex guard không phát hiện được ai xóa điều kiện `question?.task !== "task2"` mà giữ nguyên component. Guard sai đối tượng = false confidence. Phải viết source-composition test mới (e0e9e93) thì gate mới thật sự khóa được.

Informational đáng chú ý nhất là câu hỏi product-intent chưa đóng: **admin view strip fullEssayRewrite theo policy** + **shared view không có rewrite cache** → Task 2 result giờ **không hiện bảng corrections lẫn rewrite**. Đã surface cho owner trong PR, không đổi code. Display-suppress "vì rewrite đã thay thế" chỉ đúng ở nơi rewrite tồn tại — ở nơi rewrite bị strip, suppress biến thành mất thông tin. Đó là decision của owner, không phải của ship này.

## Technical Details

- Gate: `question?.task !== "task2"` quanh `GradingSentenceCorrectionsSection` (`apps/web/src/app/components/GradingResults.tsx`). Unknown/missing `question` → fail-open, bảng vẫn render.
- 5 surface chung 1 render path qua `GradingResults`: live results, submission detail, admin detail, shared view, Full Test panels.
- Guard mới (e0e9e93): source-composition assert trong `apps/web/test/grading-results-paragraph-feedback.test.tsx` — detect đúng việc xóa gate cụ thể này; regex guard cũ không thể.
- Tests: typecheck clean; 1359 unit = web **202** + contracts **120** + api **1037**; focused guard file **5/5**.
- Review pre-landing: 0 critical, 4 informational. Finding mở: admin (strip rewrite by policy) + shared view (no rewrite cache) → Task 2 thấy neither table nor rewrite.
- Version: root `package.json` 0.0.50 → 0.0.51.

## What We Tried

- Display suppression tại **render site duy nhất** thay vì đắp 5 gate riêng cho 5 surface — 1 chỗ, che hết.
- Fail-open thay vì fail-closed: thiếu question context → hiện bảng (giữ hành vi cũ), không trắng trang.
- Không đụng data path: corrections vẫn generate/persist/feed vào rewrite. UI-only scope.
- Guard test source-composition mới thay vì mở rộng regex cũ.
- Product-intent gap → đưa lên PR cho owner quyết, không tự code theo.

## Root Cause Analysis

Bảng corrections Task 2 là redundant **chỉ khi** full-essay rewrite hiện diện. UI cũ render cả hai mọi nơi — đúng cho surface có rewrite, thừa + rối cho Task 2. Root design đúng: suppression đặt tại `GradingResults` (single render site), fail-open cho context thiếu.

Gap còn lại không phải bug code mà là **chồng lấn policy**: admin strip rewrite (policy riêng) + suppress bảng (policy mới) = surface không còn nội dung nào. Không thấy trước vì hai policy sống ở hai layer khác nhau.

## Lessons Learned

- Display suppression nên đặt ở **render site duy nhất**, không phải từng page.
- Guard test phải assert **thành phần nguồn cụ thể** (gate + điều kiện), không phải regex "component tồn tại". Regex guard không bắt được gate removal.
- Fail-open cho gate display khi context không chắc: giữ hành vi cũ an toàn hơn blank.
- Khi suppress "vì X thay thế", kiểm tra **mọi surface có X không** — admin strip X, shared view có thể thiếu X. Không có X = mất thông tin.
- Code change nhỏ vẫn chạy full gate: typecheck + 1359 unit.

## Next Steps

- [x] bea4a4d gate UI + ef619df docs + e0e9e93 guard test.
- [x] Typecheck clean; 1359/1359 unit; guard focus 5/5.
- [x] Review pre-landing 0 critical / 4 informational.
- [x] Version bump 0.0.50 → 0.0.51; journal ship (AgentWiki publish skipped).
- [ ] Owner quyết product-intent: Task 2 trên admin view + shared view (no rewrite cache) có chấp nhận neither-table-nor-rewrite không, hay cần fallback.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
