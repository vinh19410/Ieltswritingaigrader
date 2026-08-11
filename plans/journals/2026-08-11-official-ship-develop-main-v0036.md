---
title: "Official Ship: develop → main (v0.0.36)"
date: 2026-08-11
summary: "Ship v0.0.36 — 4 features (logic redesign, GPT Image 2 watermark, admin image upload, dev→prod migration) + Task 2 rewrite reliability. 869/869 tests, 0 critical."
---

# Official Ship: develop → main (v0.0.36)

**Date**: 2026-08-11 20:35
**Severity**: Medium
**Component**: Grading (logic analysis, Task 2 rewrite), Admin (watermark, image upload), Migration script
**Status**: Resolved

---

## What Happened

Official ship WriteBuddy **v0.0.36** develop → main qua PR [#175](https://github.com/vinh19410/Ieltswritingaigrader/pull/175). 16 commits, 110 files (+6434/-13431 — phần lớn deletion là dọn vendored agentkit adapters + `.claude/rules` tracked files).

Product landed:

1. **Logic Analysis Redesign** (#170/#174) — UI 3-cột ngang (Current Logic | Problem | Recommended Logic), numbered badge, arrow connectors; thêm optional `flawType` enum (8-label taxonomy, `z.preprocess` coerce hallucinated labels → canonical).
2. **Admin Watermark Removal via GPT Image 2** (#163/#164) — swap ImageMagick → OpenAI `gpt-image-2` `images.edit`. Crawler/batch magick giữ nguyên.
3. **Admin Question Image Upload** (#161/#165) — port từ main PR #162 sang develop: bỏ Image URL text field, thêm Copy + direct R2 upload. Clear `sourceImageUrl` sau manual upload (revert hazard fix).
4. **Dev→Prod Writing Questions Migration** (#167/#168) — one-shot `migrate-writing-questions-dev-to-prod.ts`, contentHash upsert, dual-URI, dry-run default, nhiều data-safety layer.
5. **Task 2 Rewrite Reliability** (#169/#172/#173) — repair mapper recenter structure-issue codes; target 260-290 words / 5-6 body sentences; remove `paragraphFeedback` Task 2 (defense-in-depth: prompt + API strip + UI gate).

**Tests**: 869/869 pass (api 655, web 128, contracts 86). 1 skipped (mongo integration — by design).
**Review**: 0 critical. 2 informational (env-direct read lazy-init, `paragraphFeedback` drop Task 2 — safe).

---

## The Brutal Truth

Patch bump 0.0.35 → 0.0.36 cho 4 feature lớn nhìn sai semantic versioning, nhưng đây là solo project pre-1.0 → patch vs minor vô nghĩa mặt vận hành. Real risk: mỗi feature đều chạm grading/admin surface user-facing, mà gộp chung 1 release khiến rollback granular không khả thi. Nếu logic redesign hay Task 2 rewrite gây regression grading quality prod, phải revert cả 4 feature cùng migration script.

Migration script là phần đáng sợ nhất. Script-touch-prod-DB với destructive potential (BSON null wipe, status overwrite). Đã mitigate bằng dry-run default + `--apply` require `CONFIRM_PROD_SYNC=YES` + exact host + backup dir. Nhưng mitigation chỉ good nếu operator đọc. Solo dev fatigue → next lần chạy `--apply` skip đọc warn = data loss.

Merge conflict resolve: plan 260810-2012 (image upload greenfield) bị superseded bởi port plan 260811-1340 sau khi phát hiện develop lag main. Cancellation sạch, nhưng lost effort: đã plan 2 lần cho cùng feature. Frustrating vì đáng ra check develop-vs-main divergence trước khi plan greenfield.

---

## Technical Details

- **Version**: `0.0.35` → `0.0.36` (root + api + web package.json). Patch bump.
- **flawType**: `LOGIC_FLAW_TYPES` const + `z.preprocess` floormap trong `packages/contracts/src/grading-contracts.ts`. 8 canonical labels. Off-taxonomy → drop. Backward-compat: optional field.
- **GPT Image 2**: model verify qua spike trước cook (`remove-watermark-via-gpt-image-2.ts`). quality=medium, size=auto, timeout 180s, maxRetries=0. Reads `OPENAI_API_KEY` direct (not ConfigService) — lazy-init, app boot OK nhưng endpoint 500 nếu key missing.
- **Image upload revert hazard**: `sourceImageUrl` clear-only null sau manual upload (`$unset` + contract reject). Test cover both. Service lấy full main → mất GPT risk → resolve hand-merge keep GPT.
- **Migration script data-safety layers** (`migrate-writing-questions-dev-to-prod.ts`):
  - Dual URI (DEV + PROD), no `MONGODB_URI` fallback
  - dev/prod host-must-differ; `--confirm-prod-host` exact hostname (block weak tokens, not suffix-of-dev)
  - Dry-run default; `--apply` require `CONFIRM_PROD_SYNC=YES` + exact host + `--backup-dir` non-empty `writing_questions.bson`
  - Omit undefined AND null cho mỗi optional `$set` key (BSON null wipe guard)
  - Denylist never `$set`: status/_id/createdAt/sampleEssay*/writingGuide
  - Snapshot drift gate `--plan-snapshot`; `bulkWrite ordered:false` batch 500; unique contentHash index ensured on apply
  - 30 unit tests (pure helpers, no live DB)
- **Task 2 rewrite**: `extractStructureIssueCodes` parse reason-string + bare-code → dedup bare codes trước `describeWritingStructureRepairs`. Recenter 260-290 words (tránh 250/300 edge), 5-6 body sentences (dưới 4-7 hard bound).
- **paragraphFeedback Task 2 remove**: prompt ban + `parseValidatedGradingResponse` delete khi task !== task1 + UI gate `question?.task === 'task2'`. Schema field stay optional → no Mongo migration.

---

## What We Tried

1. **GPT Image 2 spike-first** (GO_CONDITIONAL org verify + fidelity spike trước cook) — tránh cook blind với model chưa verify API surface. Pass → cook.
2. **Port thay greenfield cho image upload** — phát hiện develop lag main qua scount. Cancel plan 260810-2012, port plan 260811-1340 cherry-pick a5d0cc14 + 832ffa9a, hand-merge service keep GPT.
3. **Migration script red-team C1-C4** trước issue ready — patch 4 concern trong plan, không ship script chưa review.
4. **Logic redesign backward-compat** — `flawType` optional + preprocess coerce, không Mongo migration, không break existing stored results.
5. **Defense-in-depth Task 2 paragraphFeedback** — 3 layer (prompt + API + UI) thay vì 1, vì model chatty có thể burn token vào persisted field.

Không gì fail gate sau review.

---

## Root Cause Analysis

**Patch bump 4 feature**: solo project pre-1.0, không có user external phụ semantic version. Version chỉ internal tracking. Trade-off: OK cho运维, mờ semantic intent. Không bug, chỉ convention lax.

**Lost effort image upload plan ×2**: scount develop-vs-main divergence không phải step default trong `/ak:plan`. Plan greenfield khi feature đã exist trên main = duplicate work. Root cause = plan flow thiếu "check sibling branch đã có work chưa" gate.

**Migration script complexity**: data-safety layer chồng layer vì MongoDB upsert destructive potential cao + solo dev không có reviewer thứ 2. Đây là over-engineering có lý do — mỗi layer chống 1 failure mode operator-specific. Nhưng complexity này chính là tech debt: script khó maintain, khó test live.

---

## Lessons Learned

- Trước khi `/ak:plan` greenfield feature, scount main + develop xem đã có PR/plan chưa. 5 phút scount tiết kiệm 1 plan cycle bị cancel.
- Gộp nhiều feature lớn vào 1 release = mất rollback granularity. Solo project chấp nhận, nhưng team project phải tách PR per feature cho revert độc lập.
- Migration script touch prod DB: dry-run default + multi-confirm không optional — là baseline. Operator fatigue là real threat; mỗi gate khác nature (host exact, env var, backup file exist) để 1 skip không skip hết.
- `z.preprocess` để coerce hallucinated LLM label → canonical enum là pattern tốt cho LLM-output schema. Backward-compat + robust.
- Defense-in-depth (prompt + API + UI) cho field removal worth cost khi model có thể chatty và field persisted.

---

## Next Steps

- [x] PR #175 merged: develop → main, v0.0.36 live.
- [x] Issues #170, #167 closed (plans shipped).
- [ ] Monitor prod grading quality sau logic redesign + Task 2 rewrite — watch LLM `flawType` compliance và rewrite success rate.
- [ ] Migration script chưa run prod lần nào — schedule dry-run prod + backup trước `--apply` đầu tiên. Operator: chính ta, đọc warn đầy đủ.
- [ ] Optional: refactor GPT Image 2 env read sang ConfigService (informational, không khẩn).
- [ ] Plan flow: thêm "scout sibling branch" checklist step cho `/ak:plan` để tránh duplicate work.

---

*Authority: chronological work record only — not product/ADR authority.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
