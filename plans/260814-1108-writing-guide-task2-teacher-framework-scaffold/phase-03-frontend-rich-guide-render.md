---
phase: 3
title: "Frontend Rich Guide Render"
status: completed
priority: P1
effort: "0.5-1d"
dependencies: [1]
---

# Phase 3: Frontend Rich Guide Render

## Overview

Render section đa hình trong panel "Hướng dẫn viết bài": intro/body/conclusion/paraphrasing/generic. Collocation nhúng hiển thị dạng chip (copy-to-clipboard như collocation panel). Giữ nguyên fallback tĩnh Task2Guide/Task1Guide và panel collocation riêng.

## Requirements

- Functional: `AIGuide` phân nhánh theo `section.kind`, render đúng từng loại.
- Functional: intro (2 gợi ý), body (topic sentence + ideas idea/explain/example/effect + connector Or/And + collocation chips), conclusion (summary+restate), paraphrasing (chuỗi có mũi tên →), generic (shape cũ).
- Non-functional: Task 1 (generic) render như cũ; fallback tĩnh khi lỗi/loading không đổi; UI hợp guideline (`docs/design-guidelines.md`).

## Architecture

File: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`. Hàm `AIGuide` (dòng 132-157 hiện chỉ render `{title, content, items}` phẳng) → thay bằng switch theo `kind`. Component con mỗi kind, dùng lại `GuideSection` (title + left-rule) cho khung.

- `intro`: 2 dòng nhãn "Câu 1 — Paraphrase đề" / "Câu 2 — Thesis".
- `body`: topic sentence in đậm nhẹ; list ideas, mỗi idea 4 dòng nhãn Idea/Explain/Example/Effect; connector Or/And giữa 2 idea; collocation chips cuối đoạn (tái dùng style Badge của `collocation-suggestions-panel.tsx`, copy on click + toast).
- `conclusion`: 2 dòng summary/restate.
- `paraphrasing`: mỗi chain render `a → b → c` (mũi tên), wrap được.
- `generic`: giữ y hệt render cũ (title/content/items) — Task 1 + fallback shape.

Type: import `GuideSection` (union) từ `@writebuddy/contracts`; switch theo `kind`. **⚠️ KHÔNG dùng `default: never`.** FE fetch là `res.json()` thô, KHÔNG zod-parse (api-client.ts:81-87) → lúc rollout FE mới có thể nhận section **thiếu `kind`** (cache cũ/API cũ trong skew window). Switch phải có nhánh mặc định render **generic** cho `kind` lạ HOẶC thiếu (đọc title/content/items optional-safe) — không crash. Đây là quyết định thay cho mâu thuẫn "exhaustive vs fallback" ở bản nháp trước.

Không đổi: `writingGuideQueryOptions`, `fetchWritingGuide`, static Task1Guide/Task2Guide, collocation panel.

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` (chỉ hàm `AIGuide` + thêm sub-components; giữ phần còn lại)
- Reference (không sửa): `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx` (style chip/copy để tái dùng)
- Verify: `apps/web/src/app/api-client.ts:81`, `server-state-query-options.ts:33` — type trả về đổi sang union, đảm bảo không cần đổi logic fetch.

## Implementation Steps

1. Cập nhật import type; đổi `AIGuide` sang switch theo `kind` với sub-components.
2. Viết sub-components intro/body/conclusion/paraphrasing; giữ generic = render cũ.
3. Collocation chip: rút helper copy+toast (hoặc import lại) tránh trùng lặp lớn.
4. Kiểm mắt: chọn 1 đề Task 2 (dev) xem đủ khối; 1 đề Task 1 xem generic; ngắt mạng xem fallback tĩnh.
5. `pnpm --filter @writebuddy/web typecheck` + `pnpm build`.

## Success Criteria

- [ ] Task 2: panel hiện intro/body×2 (idea chains + collocation chips)/conclusion/paraphrasing.
- [ ] Task 1: render generic như cũ, không vỡ.
- [ ] Fallback tĩnh + panel collocation riêng không đổi.
- [ ] Copy collocation chip hoạt động (toast "Đã copy!").
- [ ] web typecheck + build xanh.

## Risk Assessment

- **Rủi ro:** rollout skew window — FE mới nhận section thiếu `kind` (cache cũ/API cũ). **Tín hiệu:** section trống/undefined kind. **Phản ứng:** nhánh mặc định render generic (optional-safe title/content/items), không crash. Verified AIGuide cũ (dòng 137-152) vốn optional-safe nên hướng ngược lại (FE cũ nhận kind mới) cũng không crash.
- **Rủi ro:** trùng lặp style chip với collocation panel. **Mitigation:** rút helper dùng chung (DRY), không copy-paste khối lớn.
