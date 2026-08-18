## Plan: Admin linked 3-tab regenerate learning content

**Branch:** `develop`

**Plan:** [plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/plan.md](../blob/develop/plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/plan.md)

**Brainstorm report:** None found

**Research:** [scout](../blob/develop/plans/reports/scout-linked-3tab-regenerate.md) · [orchestration](../blob/develop/plans/reports/researcher-01-linked-regenerate-orchestration.md) · [UI/tests](../blob/develop/plans/reports/researcher-02-current-regenerate-ui-tests.md) · [kongming](../blob/develop/plans/reports/kongming-260817-linked-3tab-regenerate.md)

**Open questions:** None

## Summary

Phần **Nội dung học (cache)** trên `/admin/questions/$questionId`: khi chọn **Tạo lại theo framework hiện tại** thì regenerate **cả 3 tab** (hướng dẫn viết → collocations → bài mẫu) để data liên kết và đồng bộ (invariant #200: essay `sourceHash` neo digest(guide)+digest(collocations); Task 1 collocations đọc `visualType` từ guide).

Hôm nay 3 nút in-tab gọi 3 POST độc lập, không `force`. Regen 1 tab để sibling lệch.

Thiết kế đã khóa (kongming GO):

- 1 nút section cạnh heading. Bỏ 3 nút in-tab.
- Client tuần tự 3 POST sẵn có + `?force=true`. Không mega-endpoint. Không chỉ gọi essay.
- Stop khi fail; resume từ bước fail (không force lại bước đã 200).
- Nút hiện cả khi 3 tab `current` (trừ archived).
- GET/PATCH vẫn 0 AI.

Follow-up của #196 / #218 (per-tab generate UI superseded). Không đảo 1-surface/HTTP hay 409 essay lẻ.

## Acceptance criteria

- [ ] 1 confirm → 3 POST `?force=true` đúng thứ tự G→C→E; 3×200 → cả 3 `validity: current` và essay `sourceHash` khớp digest G+C mới
- [ ] G hoặc C fail → E không gọi; retry không POST lại bước đã 200
- [ ] 3×`current` vẫn thấy nút; archived disabled; 1 chain không 429
- [ ] GET/PATCH vẫn 0 AI; không endpoint mới
- [ ] Web typecheck + tests liên quan xanh

## Phases

1. Client `force` + mutation G→C→E
2. UI nút section + copy
3. Tests + amend plan 260815 + docs architecture
