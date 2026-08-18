---
phase: 2
title: "Localize student writing-guide chrome"
status: pending
priority: P2
effort: "1h"
dependencies: []
---

# Phase 2: Localize student writing-guide chrome

## Overview

Đổi label chrome student trên panel writing-guide sang tiếng Việt. Không i18n framework. Không đổi schema `Body 1`/`Body 2`. Không blocker deploy API (phase 1).

## Context Links

- [plan.md](./plan.md) lock A mục 6
- [researcher-02 §6](../reports/researcher-02-guide-english-fix-options.md)
- AI Task 2: `apps/web/src/app/components/essay-submission/writing-guide-section-views.tsx:65, :99-103, :132, :147`
- AI Task 1: `apps/web/src/app/components/essay-submission/writing-guide-task1-section-views.tsx:20, :34, :53`
- Fallback static: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:142-157, :234-246`
- Shared preview admin: `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:7, :83` — side-effect, không tách
- **Không đụng** editor: `apps/web/src/app/components/admin-writing-guide-editor.tsx:6-11`
- Container-query lock: `apps/web/test/writing-guide-labeled-hint-wrap.test.ts` (không assert chữ Introduction)

## Requirements

Functional:

- Section titles AI: Introduction → Giới thiệu; Overview → Tổng quan; Paraphrasing → Diễn đạt lại; Conclusion → Kết luận.
- Idea chain: Idea → Ý; Explain → Giải thích; Example → Ví dụ; Effect → Hiệu quả.
- `GuideSection title={section.title}` cho `body` / `t1-body` **giữ** `Body 1`/`Body 2` (schema).
- Fallback Task 2 (`writing-guide-panel.tsx:234`) `"1. Introduction"` → `"1. Giới thiệu"`. `"4. Conclusion"` → `"4. Kết luận"`. `"2. Body 1"` / `"3. Body 2"` giữ.
- Fallback Task 1 đã VI-first (`:142-157`). Có thể bỏ ngoặc `(Introduction)`/`(Overview)` cho khớp AI — optional, cùng file.
- `IdeaChain` so sánh `label === "Idea"` (`writing-guide-section-views.tsx:115`) phải theo label mới (`"Ý"`) — quên = mất font-medium.

Non-functional:

- Hardcode string. Không thêm key `submission.json`. Không `i18n`.
- Không đổi contracts / parser / titles persist.
- Không blocker phase 1 merge/deploy.

## Architecture

Chrome = UI label. Nội dung hint đến từ API (phase 1+3). Phase 2 không đọc/ghi cache.

`WritingGuideSectionsView` dùng chung student panel + admin preview. Đổi 1 chỗ = admin preview cũng VI. Chấp nhận (DRY). Editor labels riêng — **không** đổi.

```text
student GET guide
  success → WritingGuideSectionsView (chrome VI, Body 1/2 EN)
  error/503 → Task1Guide / Task2Guide static (chrome VI, Body 1/2 EN)
```

503 sau harden + cache miss vẫn fallback static VI — tốt hơn guide EN.

## Related Code Files

Create: không

Modify:

- `apps/web/src/app/components/essay-submission/writing-guide-section-views.tsx` — titles + IdeaChain labels + `label === "Ý"`
- `apps/web/src/app/components/essay-submission/writing-guide-task1-section-views.tsx` — Introduction/Overview
- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` — Task 2 fallback titles; optional Task 1 bỏ ngoặc EN
- Optional: `apps/web/test/writing-guide-labeled-hint-wrap.test.ts` — thêm source-lock `Giới thiệu` / `Ý` nếu muốn; không bắt buộc

Delete: không

Không đụng:

- `admin-writing-guide-editor.tsx`
- `packages/contracts/**`
- API files (phase 1 ownership)

## Implementation Steps

1. `writing-guide-section-views.tsx`: `title="Giới thiệu"` / `"Kết luận"` / `"Diễn đạt lại"`. `IdeaChain` rows `["Ý", …], ["Giải thích", …], ["Ví dụ", …], ["Hiệu quả", …]`. Đổi `label === "Idea"` → `label === "Ý"`. Nới cột label `w-16` → `w-24` hoặc `w-auto` (uppercase `GIẢI THÍCH` không vừa 4rem).
2. `writing-guide-task1-section-views.tsx`: `title="Giới thiệu"` / `"Tổng quan"`. `title={section.title}` body giữ.
3. `writing-guide-panel.tsx` Task 2 fallback: Introduction/Conclusion VI. Body 1/2 giữ.
4. Optional Task 1 fallback: `"1. Giới thiệu"` / `"2. Tổng quan"` (bỏ English paren).
5. `pnpm --filter @writebuddy/web test -- writing-guide-labeled-hint-wrap` — container-query vẫn xanh.
6. Smoke: submit page + admin guide preview. Không e2e mới.

## Todo

- [x] Task 2 AI chrome: Giới thiệu / Kết luận / Diễn đạt lại
- [x] IdeaChain: Ý / Giải thích / Ví dụ / Hiệu quả + so sánh label `"Ý"`
- [x] Task 1 AI chrome: Giới thiệu / Tổng quan
- [x] Task 2 static fallback titles
- [x] Body 1 / Body 2 không đổi
- [x] Không thêm i18n
- [x] Test labeled-hint-wrap green

## Success Criteria

- [x] Student AI **section titles + IdeaChain labels** không hiện `Introduction` / `Overview` / `Paraphrasing` / `Idea` / `Explain` / `Example` / `Effect` / `Conclusion`. Chấp nhận chrome còn lại: `Câu 1 — Paraphrase đề`, `Thesis`, fallback `thiếu Overview` — không đổi trừ khi cùng file optional.
- [x] `Body 1` / `Body 2` vẫn hiện đúng schema
- [x] Fallback Task 2 `"1. Giới thiệu"`
- [x] Admin editor labels không đổi
- [x] Container-query test xanh

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Quên `label === "Ý"` | Idea row mất `font-medium` | Grep `label ===` trong file; sửa 1 chỗ |
| Source-lock test assert chữ cũ | labeled-hint-wrap fail | File hiện không assert Introduction — chỉ sửa nếu ta thêm lock |
| Scope creep i18n | PR thêm `submission.json` | Revert. Hardcode only |
| Admin preview cũng VI | Owner muốn editor EN | Preview shared = OK. Editor file không đụng |

Không load-bearing cho leak EN (nội dung). Trễ phase 2 không block force c2.

## Security Considerations

Hint = React text node (`LabeledHint` `{text}`). `break-words` chỉ wrap CSS — không phải XSS control. Cấm `dangerouslySetInnerHTML` / markdown không sanitize trong PR chrome.

## Rollback

Revert 3 file web. API/cache không ảnh hưởng.

## Next Steps

Phase 3 không phụ thuộc chrome. Deploy web theo pipeline riêng được.
