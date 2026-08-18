# Code Review — #228 Task 1 image-grounded learning content

Date: 2026-08-18
Reviewer: staff-engineer (production-readiness)
Branch: `fix/228-task1-image-grounded`
Base: `develop` (`ecb686beb64fd26d268487eaf76a1f6f23cab79a`)
HEAD ref: **same SHA as develop** — implementation is **uncommitted working tree**
Plan: `plans/260818-1218-task-1-image-grounded-learning-content/`
Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/228

Locks honored (do not reverse): Approach B, no version bump, DeepSeek text-only, fail-closed T1, stamp gate, no public `$unset` G/C/E.

## Code Review Summary

### Scope
- Files (working tree vs plan ownership; `git diff develop --stat` unavailable in this runtime — SHAs equal so all cook is uncommitted):
  - Create: `task1-visual-inventory.ts` + `.test.ts`, `task1-visual-inventory.service.ts` + `.service.test.ts`
  - Wire: `writing-guide.service.ts` + test, `writing-guide-prompt-builder.ts` + test, `writing-guide-task1-system-prompt.ts`, `collocation.service.ts` + test, `sample-essay-framework.service.ts` + test, `sample-essay-prompt-builder.ts` + test, `sample-essay.service.ts` + test, `sample-essay-types.ts`, `sample-source-identity.ts` + test
  - Admin/prewarm: `admin-question-learning-content.service.ts`, `admin-writing-questions.service.ts`, `learning-content-prewarm.service.ts` + test
  - Module/types/docs: `writing-questions.module.ts`, `ai-usage-log.types.ts`, `docs/system-architecture.md:320`
- LOC: ~1.8–2.4k estimated (no `--stat`)
- Focus: AC (a–f), lock 6, #227, T1 colloc no-stale, public contract, T2 blast radius
- Scout findings: stamp-gate negative paths untested; inventory reuse ignores URL; T2 hash test does not pin production digest; admin T1 validity/flags untested

### Overall Assessment
Cook khớp locked design. Không thấy Critical logic break trên happy path. Stamp gate + fail-closed + T1 essay no-fallback + T2 hash omit **có trong code**. Lỗ hổng chính: **test HIT giả stamp** (lock 6 regress không đỏ) + **reuse inventory khi URL đổi / bytes giống** (GET miss vĩnh viễn, Flash mỗi request). Chưa chạy typecheck/test trong session này.

### Spec compliance

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 1 | T1 miss → 1 vision + Flash; hit no fetch | PASS | `isFreshGuide`/`isFreshCollocations` AND stamp (`writing-guide.service.ts:254-263`, `collocation.service.ts:79-85`). Hit returns before `getOrGenerate`. Miss calls inventory then Flash. |
| 2 | GET A không làm B `current` | PASS (code) | Inventory persist `$set visualInventory` only (`task1-visual-inventory.service.ts:197-199`). Sibling freshness needs own `visualContentHash`. **Không có test negative serving.** |
| 3 | T1 invalid image fail-closed; T1 essay no fallback | PASS | Guide throws (`writing-guide.service.test.ts:681-708`). Colloc inventory **trước** `try` (`collocation.service.ts:201-204`). Essay T1 rethrow (`sample-essay.service.ts:41-43`). |
| 4 | T2 hash omit `visualInventoryDigest`; 3 versions unchanged | PASS (code) | `sample-source-identity.ts:43-45`. Versions: `GUIDE_SCHEMA_VERSION=2026-08-16-v1`, `COLLOCATION_PROMPT_VERSION=2026-08-15-v1`, `IELTS_WRITING_FRAMEWORK_VERSION=2026-08-16-v1`. Test T2 **không pin** production digest. |
| 5 | Public DTO no `visualInventory`; admin validity AND stamp | PASS (code) | Projection `writing-questions.service.ts:49-58,76,83-93`. `toResponse` omit. `surfaceValidity` AND stamp (`admin-question-learning-content.service.ts:386-398`). `computeSurfaceFlags` AND (`admin-writing-questions.service.ts:606-617`). Admin tests **chỉ T2**. |
| 6 | Lock 6: no public `$unset` G/C/E; stamp from inventory **return** | PASS | Persist inventory `$set` only (test asserts no `$unset`). Guide/colloc stamp `inventory.imageContentHash` (`writing-guide.service.ts:390`, `collocation.service.ts:218`). |
| 7 | #227 language check still on generate; English-cache tests kept | PASS | `validateGeneratedWritingGuide` → `checkGuideTeacherLanguage` (`writing-guide-model-output.ts:76-85`). English-cache describe kept + stamp để vẫn HIT (`writing-guide.service.test.ts:538-609`). |
| 8 | T1 colloc must not serve-stale warehouse | PASS | `suppressStale` khi `task==='task1'` (`collocation.service.ts:193-195,227-230`). Test T1 throw (`collocation.service.test.ts:177-190`). **Không còn test T2 serve-stale.** |
| 9 | No public contract break | PASS | Contracts không thêm field. Response surface không leak stamp/inventory. Behavior T1 503 (fail-closed / no essay fallback) là AC, không đổi shape. |
| 10 | T2 guide/colloc/essay blast radius | PASS (code) | T2 freshness không stamp. T2 essay fallback giữ (`sample-essay.service.ts:44-55`). T2 C reject vẫn gen essay (`sample-essay-framework.service.test.ts:396-428`). |

### Critical Issues
Không có. Không thấy trust-boundary leak, `$unset` siblings trên public persist, T2 hash key mới, hay serve-stale T1 warehouse trong implementation.

### High Priority (Important)

1. **Inventory reuse bỏ qua URL → GET miss loop nếu URL đổi, bytes giống**  
   [`task1-visual-inventory.service.ts:95-102`](apps/api/src/writing-questions/task1-visual-inventory.service.ts)  
   `generateUncached` reuse khi `version + imageContentHash` khớp, **không** persist `imageUrl` mới, **không** gọi `isCurrentTask1VisualInventory`.  
   `isCurrent` so canonical `question.imageUrl` vs `inventory.imageUrl` (`task1-visual-inventory.ts:111-122`). URL mới + hash cũ → freshness luôn false → mỗi public GET fetch bytes + regen Flash + persist surface. Nội dung vẫn grounded, **cost/latency incident**. Trigger: đổi host/path R2, re-upload cùng file.  
   Fix: reuse chỉ khi `isCurrent` **hoặc** persist `$set visualInventory.imageUrl` (canonical) khi hash khớp. Không re-vision.

2. **Lock 6 serving-path không có test âm — HIT tests là phantom stamp**  
   Colloc "serves cache when version matches" (`collocation.service.test.ts:117-131`) dùng `makeDoc` luôn gắn `visualInventory` + `visualContentHash: 'inv-hash'` (`:36-47`). Tên test = version-only; fixture giấu stamp. Xóa `hasMatchingTask1VisualStamp` khỏi `isFreshCollocations` / `isFreshGuide` **vẫn xanh**.  
   Thiếu: T1 version+parse, **không stamp** → miss; stamp lệch → miss; inventory absent → miss (serving, không chỉ prewarm dry-run).  
   Guide English HIT có stamp nhưng không có case stamp-miss.  
   Fix: 3 test âm trên `getOrGenerateGuide` / `getOrGenerateSuggestions`. Bỏ default stamp trong `makeDoc` hoặc override rõ.

3. **T2 hash test không pin digest production**  
   [`sample-source-identity.test.ts:56-65`](apps/api/src/ielts-writing-framework/sample-source-identity.test.ts)  
   So hai hash mới với nhau. Thêm `visualInventoryDigest: 'absent'` cho **mọi** task vẫn PASS, T2 fleet miss. Plan đòi equal hash production hiện tại.  
   Code hiện omit key — T2 payload 6 field cũ. Bug chưa xảy ra; gate yếu.  
   Fix: `assert.equal(createSampleSourceHash(t2Fixture), '<hex cố định>')`.

4. **Admin T1 validity / badge / PATCH stamp không có test**  
   `seedQuestion` default `task: 'task2'` (`admin-question-learning-content.service.test.ts:107`). GET validity tests không đụng T1. `computeSurfaceFlags` không có test. PATCH preserve `visualContentHash` (`:182,236`) không assert.  
   Code AND đúng. Regress badge xanh trên guide độc không bị bắt.  
   Fix: T1 version-current + no inventory → `validity:'stale'`, `hasWritingGuide:false`; PATCH giữ stamp; PATCH không hardcode `'current'` nếu stamp lệch.

5. **T2 colloc serve-stale mất test**  
   `suppressStale` giờ `force || allowUnpublished || task==='task1'`. T2 public vẫn serve-stale (code). Suite không còn case T2 provider-down → 200 stale. Lỡ `suppressStale=true` mọi task → T2 503.  
   Fix: một test `task:'task2'` + stale parseable + AI throw → trả stale.

### Medium Priority

6. **`generateUncached` không re-read DB trước vision** (`task1-visual-inventory.service.ts:90-106`)  
   Snapshot thiếu inventory trong khi replica kia vừa persist → vision thừa, CAS miss, re-read trả cached (không 503). In-flight Map chỉ intra-process. Residual lock process-local. Accept được; re-read trước vision rẻ hơn 1 luna.

7. **Essay T1 không check guide stamp**, chỉ inventory + colloc stamp (`sample-essay-framework.service.ts:225-231`)  
   G `getOrGenerateGuide` phải regen nếu stamp-miss. Phụ thuộc G không no-op. Production OK. Test T1 C-reject đã flip sang throw (`:355-394`) — tốt.

8. **Prewarm colloc dry-run T1 không parse groups** (`learning-content-prewarm.service.ts:65-69`)  
   P2 `isFreshCollocations` parse; dry-run T1 stamp-match + groups rỗng = `cached`. Apply `prewarmQuestion` vẫn gen. Drift helper. Test stamp-thiếu + inventory current (P3 req) không thấy — chỉ "T1 không inventory".

9. **Persist stamp không được assert** trên guide/colloc `$set`  
   Red-team #20 (stamp từ snapshot `undefined`) chỉ được chứng bằng đọc code, không bằng test `visualContentHash === inventory.imageContentHash`.

### Low Priority (Nit)

10. Docs nhét đoạn inventory vào bullet learning-content dài (`docs/system-architecture.md:320`) — đúng chỗ, khó đọc.
11. Thiếu generate-path test "quoted `ancient temple`/`stadium` → language check pass" (P2). Unit `checkGuideTeacherLanguage` + generate vẫn gọi `validateGeneratedWritingGuide` — #227 không bị nới.
12. `isCurrentTask1VisualInventory` tests mỏng (không URL-mismatch / empty features trên read path).
13. `AiUsageType` thêm `task1_visual_inventory` — dashboard `$group` ngoài scope (red-team reject). Confirm type không làm crash log write.

### Edge Cases Found by Scout
- Parallel G+C (`Promise.allSettled`): in-flight inventory coalesces 1 vision. OK.
- Sequential GET guide rồi colloc: colloc `findOne` thấy inventory; `getOrGenerate` vẫn fetch bytes (generate path, lock 10). OK.
- Same-URL new-bytes: hash khác → re-vision. Tested. OK.
- Same-bytes new-URL: **stuck miss** (Important #1).
- Force G→C→E: hash+version reuse, không re-vision 3 lần. Đúng lock. Redo vision = `$unset visualInventory`.
- T1 essay hash thêm `visualInventoryDigest` kể cả `'absent'` → mọi essay T1 cũ miss lần đầu sau deploy. Intended. Cost spike lazy, không fleet `$unset`.
- T2 essay fallback + T2 C-fail-still-generate giữ. OK.
- Public projection / admin `toResponse` không leak inventory. OK.
- `OPENAI_API_KEY` required ở constructor inventory — GradingModule đã require. Không thêm boot constraint.

### Positive Observations
- Stamp lấy từ **return** `getOrGenerate`, không `question.visualInventory` snapshot.
- Inventory persist không `$unset` siblings; test cấm `$unset`.
- #227 English current-stamp vẫn HIT; English generate 2 lần 0 persist.
- Official DeepSeek: T1 messages không `image_url`, có `<untrusted-visual-inventory>`. Không gửi pixels lên `api.deepseek.com`.
- T1 colloc inventory **trước** try + `suppressStale` — không serve warehouse khi Flash/inventory fail.

### Recommended Actions
1. Fix inventory reuse: update canonical `imageUrl` hoặc require `isCurrent` trước return cached.
2. Thêm test âm lock 6 trên serving path (guide + colloc).
3. Pin T2 `createSampleSourceHash` hex; thêm T2 serve-stale; thêm admin T1 validity/flags/PATCH stamp.
4. Assert persist `visualContentHash` = inventory return hash.
5. Commit working tree trước ship — hiện SHA = develop.
6. Chạy `pnpm --filter @writebuddy/api` typecheck + writing-questions / inventory / sample-source-identity tests (chưa chạy session này).
7. Live smoke 3 ids **sau deploy** (map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process). Không block merge code nếu 1–4 xong; block "done" product nếu warehouse vẫn ra.

### Plan follow-up
- Phase 1–3 files: `completed`.
- `plan.md` success checkboxes: vẫn `[ ]`. Đừng tick cho đến khi test âm lock 6 + T2 hash pin + typecheck/tests xanh.
- Live map nouns: chưa verify (operator smoke). Không claim AC live-map.

### Metrics
- Type Coverage: không đo
- Test Coverage: không đo; lỗ hổng âm lock 6 / admin T1 / T2 stale / T2 hash pin
- Linting Issues: không chạy
- Verification this session: read-only; **0 test commands**

### Unresolved Questions
- Runtime này không có shell: `git diff develop --stat` và test suite chưa execute. SHA branch/develop đọc từ git refs.
- Chart/process smoke IDs: operator chọn lúc deploy (plan open).
- Same-URL new-bytes (watermark) vẫn residual lock 10 — không reopen.

---

Status: DONE_WITH_CONCERNS
Summary: Implementation khớp Approach B / lock 6–8 / fail-closed / #227 / no version bump. Không Critical. Important: reuse URL-mismatch miss-loop, lock-6 tests phantom, T2 hash không pin, admin T1 + T2 stale untested. Working tree chưa commit.
Concerns/Blockers: Không block merge nếu fix #1 + thêm test âm lock 6 + pin T2 hash. Block product-complete tới khi tests chạy xanh và smoke 3 câu. Không reverse Approach B / version bump / DeepSeek text-only.
