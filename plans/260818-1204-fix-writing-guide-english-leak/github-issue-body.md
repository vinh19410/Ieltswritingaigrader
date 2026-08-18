## Branch

`develop`

## Plan

[plans/260818-1204-fix-writing-guide-english-leak/plan.md](plans/260818-1204-fix-writing-guide-english-leak/plan.md)

Brainstorm report: None found

## Summary

Prod writing-guide cho đề Task 1 (pie, Australian New Car Sales, `submit/6a156b2648e1713b2ca370c2`) serve teacher-hint **100% English**. Cùng ngày vài đề Task 1 lân cận là tiếng Việt — leak không systemic.

Root cause (verified):

- Prompt bilingual: 1 dòng OUTPUT LANGUAGE Vietnamese; user line + few-shot + HARD LIMITS English. Model copy English.
- Parser chỉ chặn foreign script (Hebrew/CJK). English Latin pass rồi bake cache `GUIDE_SCHEMA_VERSION=2026-08-16-v1`.
- Không phải “Flash không viết được tiếng Việt” — collocation cùng model, prompt VI-first, ra tiếng Việt.

## Design lock

Lock A (kongming GO, red-team không đảo):

1. Harden prompt (user line + few-shot hint VI; keys / `Body 1` / paraphrasing.chains giữ EN).
2. Language check **chỉ** generate validate + admin PATCH. **Cấm** gắn vào `parseGeneratedWritingGuide` / freshness (tránh 503 loop).
3. Issue `not_vietnamese` + 1 repair. Siết quote-SKIP: field quoted-EN dài = FAIL.
4. Không bump version. Không prewarm fleet.
5. Sau deploy + canary draft: snapshot 1-doc, force đúng 1 id. Fail → abort + restore snapshot. Không public GET recovery.
6. Chrome student hẹp (Giới thiệu / Tổng quan / …) — không blocker API.

## Phases

1. Prompt harden + language check generate-path
2. Localize student writing-guide chrome
3. Canary + snapshot + force-regen 1 id + curl verify (ops, sau deploy)

## Acceptance criteria

- [ ] Fixture English-only → checker fail; mixed VI + quoted EN map → pass; quoted-EN-only dài → fail
- [ ] Cache English + stamp current → `isCachedWritingGuideCurrent === true` (không 503)
- [ ] Generate English (initial+repair) không persist
- [ ] Admin PATCH English → 400 `{ message, issues:['not_vietnamese'] }`; admin GET English cache → 200
- [ ] `GUIDE_SCHEMA_VERSION` vẫn `2026-08-16-v1`
- [ ] Sau deploy + force: curl public GET đề đó — 6 field CHECK tiếng Việt, không stem `Paraphrase the` / `Write a` / `Group the` / `Compare the`
- [ ] Chrome student: Giới thiệu / Tổng quan / Diễn đạt lại / Ý-Giải thích-Ví dụ-Hiệu quả; `Body 1`/`Body 2` giữ EN

## Open questions

- % fleet English ngoài 1 id đã thấy — optional dump dry-run, không block merge
- Repair success rate trên đúng đề pie — đo lúc canary + force
- Chrome phase 2 có thể ship sau API

## Ready to review

Plan đã research (2) + kongming lock + red-team (3 reviewer) + adjudicate. Cook phase 1–2. Phase 3 ops sau SHA live.

`--advice` persist: cook/ship giữ `--advice`.
