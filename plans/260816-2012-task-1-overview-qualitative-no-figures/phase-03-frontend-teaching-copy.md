---
phase: 3
title: "Frontend teaching copy"
status: pending
priority: P2
effort: 1h
dependencies: [1, 2]
---

# Phase 3: Frontend teaching copy

## Overview

Sua copy day hoc vien: Overview 2-3 **cau**, khong so lieu; 2-3 **dac diem** khong bat viet dung 3 cau. Khong doi layout/schema.

## Context links

- Static fallback: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:343-347`
- i18n: `apps/web/src/i18n/locales/vi/submission.json:54-56`
- i18n: `apps/web/src/i18n/locales/en/submission.json:54-56`
- Guide render: `apps/web/src/app/components/essay-submission/writing-guide-task1-section-views.tsx:34-40` (badge + overviewHint — khong can schema moi)

## Requirements

- Functional: Placeholder + fallback noi ro: chon 2-3 dac diem; viet 2-3 cau; **khong neu so lieu**; so de Body.
- Non-functional: Khong doi component API, routing, hay guide `kind`. Mobile/desktop cung mot copy.
- `overviewHint` API chi an toan sau GUIDE bump (phase 2). Phase 3 **khong** ship truoc phase 2.

## Architecture

Chi copy. `Task1OverviewSectionView` van render `overviewHint` tu API (phase 2 regen). Fallback `Task1Guide` dung khi guide chua load.

VI goi y:

```text
Overview = 2–3 câu tóm tắt đặc điểm chính (cao nhất/thấp nhất, xu hướng, giống/khác).
Không viết số liệu. Số để phần Body.
```

EN:

```text
Overview = 2–3 sentences on main features (highest/lowest, trend, similarity/difference).
No figures. Put numbers in the body.
```

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Modify: `apps/web/src/i18n/locales/vi/submission.json`
- Modify: `apps/web/src/i18n/locales/en/submission.json`

Khong sua: API, contracts, validator.

## Implementation Steps

1. Fallback Overview: them “khong so lieu”; giu “2-3 xu huong/dac diem”; 1 cau ngan so de Body.
2. i18n vi/en `structured.task1.overview.placeholder` only (khong co key `hint`).
3. Grep `2-3 key trends` / `2-3 xu hướng` — cap nhat moi placeholder overview, khong dam body.
4. Neu co test snapshot copy: update. Neu khong, manual read 2 file locale.
5. Verify tren `/submit/$questionId` (khong phai `/submit`) — placeholder Overview + fallback guide. Desktop + mobile viewport. Khong doi body placeholder (i18n body hien khong yeu cau so — khong tao checkbox gia).

## Success Criteria

- [x] VI + EN placeholder Overview: 2-3 cau, cam so
- [x] Fallback guide dong bo
- [x] Khong doi UI structure / body placeholder

## Risk Assessment

- Copy “2-3 cau” vs “2-3 dac diem” gay hieu nham phai viet 3 cau. Signal: user feedback. Response: “2 câu, thêm câu 3 chỉ khi còn 1 đặc điểm”.
- i18n key le. Signal: fallback English hien. Response: grep ca 2 locale.
- Phase 3 ship truoc GUIDE bump: placeholder moi + hint API cu van co so. Signal: user lam theo hint. Response: dependency phase 2; khong “no security”.

## Security Considerations

i18n tinh XSS-safe. `overviewHint` la LLM output tu image — integrity, khong XSS. Chi an toan sau phase 2 GUIDE bump.
