# Reviewer: Task 2 sample templates + cohesion

Date: 2026-08-18
Worktree: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-226-task2-sample-templates-cohesion`
Branch: `feat/226-task2-sample-templates-cohesion`
Mode: pending (uncommitted) + plan AC
Score: **8/10**

## Code Review Summary

### Scope
- Files (prod+test): `task2-sample-template-selector.ts` (+test), `task2-sample-prompt-blocks.ts`, `sample-essay-prompt-builder.ts` (+2 tests), `ielts-writing-framework.ts` (+test), `docs/project-changelog.md`
- LOC: selector 152, blocks 58, builder 111; framework +1 line version; tests ~300
- Focus: pending worktree vs plan `260818-1230`
- Scout findings: version key blast T1+T2; T1 503 no-inventory; T2 legacy 200 trap; rewrite/evals stamp only; guide/rules/validator untouched

### Overall Assessment
Spec-compliant sample-only change. Selector deterministic, keyword gated by family, prompt T2 closed-enum + CC functions + forbid + don'ts. Tests lock real branches, not phantoms. Independent verify: API **1066/1066**, typecheck **pass**. Không có logic bug phá AC. Blocker duy nhất = **side effect lock 6** (cache miss fleet) — HARD-GATE, không revert code.

### Spec compliance

| # | AC | Status | Evidence |
|---|----|--------|----------|
| 1 | 10 `TASK2_ESSAY_TYPES` → 1 template; keyword gated family; Give reasons ≠ CAUSE | PASS | `task2-sample-template-selector.ts:123-151` + test `:24-44`, `:97-108` |
| 2 | Prompt T2: enum đóng + ≥3 cohesion + forbid stems + don'ts | PASS | `task2-sample-prompt-blocks.ts:17-35`; test discussion/one-sided |
| 3 | Guide 2 cụm = claims; mismatch fallback; no invent | PASS | blocks `:24-29` + ANCHORING builder `:94-96` |
| 4 | Version ≠ `2026-08-16-v1`; `GUIDE_SCHEMA_VERSION` unchanged | PASS | framework `:3` = `2026-08-18-v1`; contracts `:62` still `2026-08-16-v1`; pin test |
| 5 | 0 guide-prompt; 0 CC lint; 0 prewarm; 0 T1 hard-limit | PASS | git name-only; T1 limits hunk empty; `TASK_2_GENERATION_RULES` byte-same |

### Critical Issues

Không có defect code Critical.

**HARD-GATE-NO-SIDE-EFFECTS** (deploy, không revert lock 6):

1. **`IELTS_WRITING_FRAMEWORK_VERSION` `2026-08-16-v1` → `2026-08-18-v1`** (`ielts-writing-framework.ts:3`)
   - `GET /writing-questions/:id/sample-essay` public, unauth (`writing-questions.controller.ts:86-99`)
   - Cache key = version string (`sample-essay.service.ts:33-39`). Key cũ bị bỏ. Mọi T1+T2 published miss.
   - **T1** miss + `!isCurrentTask1VisualInventory` → throw → **503**. Không legacy fallback (`sample-essay-framework.service.ts:225-228`, `sample-essay.service.ts:41-43`). 1218 chỉ force 3 câu T1 — phần lớn fleet T1 sau bump = 503 nếu chưa inventory.
   - **T2** miss → trả tiền lazy gen. Fail → legacy `sampleEssay` nếu 4-part (`:44-54`). Smoke **không** pass vì 200+4 id.
   - Admin current surface đọc cùng key → empty/stale tới khi gen.
   - `rewriteFrameworkVersion` / evals `frameworkVersion` chỉ stamp metadata; rewrite prompt **không** đổi (verified: `TASK_2_GENERATION_RULES` untouched; rewrite không gọi selector).
   - Prewarm default version đổi — **cấm** `--apply` fleet (lock 6).

   Gate: canary 1 T2 + 1 T1 **có** inventory; inventory-preflight published T1 trước ship; so `generatedAt` + mongo `sampleEssayFrameworks['2026-08-18-v1']`; không regen-all.

### High Priority

Không. Selector/prompt khớp lock 1–10. BOTH không đè AD/report (test `:63-84`). EXTENT chỉ leftover opinion. One-sided replace rubric + repair local, không đụng `describeWritingStructureRepairs`.

### Medium Priority

1. **`adaptTask2SampleGenerationRules` string-replace** (`task2-sample-prompt-blocks.ts:38-43`)
   - 2 `.replace` non-global; phụ thuộc wording `TASK_2_GENERATION_RULES`. Test one-sided lock. Đổi rubric sau này = silent no-op.
   - Fix nếu sửa rules: assert replace hit hoặc helper chia sẻ token.

2. **Selector dead clause** (`task2-sample-template-selector.ts:134`)
   - `AD.has(typeN) \|\| (flags.outweigh && AD.has(typeN))` — vế 2 chết. Không sai hành vi.

3. **`docs/system-architecture.md`** vẫn ghi version `2026-08-16-v1`. Phase 3 optional. Changelog đã đúng.

### Low Priority

- ACADEMIC / BOTH-on-PS-CPS-TWO / opinion+`advantages outweigh disadvantages` chưa lock test (logic có).
- `doesNotMatch(/I agree/)` trên report yếu — không bắt stem `I completely agree` (FORBIDDEN vẫn có stem đủ).
- Pin version chỉ `!== '2026-08-16-v1'` (đúng phase 2), không pin `=== '2026-08-18-v1'`.

### Edge Cases Found by Scout

| Edge | Kết quả |
|------|---------|
| `Give reasons for your answer` trên opinion | one-sided; strip trước CAUSE. Verified test |
| `What problems does X cause?` two-part | strip `problems…cause` → problem-solution. Verified test |
| `Unemployment causes many problems` + solutions + TWO | `cause` trước `problem` không strip → cause-solution. Chấp nhận (regex plan) |
| AD + discuss both + outweigh | AD heavier, không discuss-both. Verified |
| Report + both sides | report-generic. Verified |
| T1 `image_url` / hard limits | không đụng. Test còn xanh |
| Guide-only colloc T2 | ANCHORING vẫn nói teacher guide (pre-existing) |
| Concurrent GET miss | `inFlight` dedupe pre-existing |
| Evals `call-writing-framework-surface.ts:128` | nhận SYSTEM mới — plan chấp nhận |

Verified không regress:
- `writing-guide-prompt-builder.ts` 0 diff
- `describeWritingStructureRepairs` / `TASK_2_GENERATION_RULES` 0 diff
- T1 hard-limit strings 0 diff
- `GUIDE_SCHEMA_VERSION` 0 diff
- 0 file CC lint / prewarm / validator

### Positive Observations

- Closed enum SYSTEM — keyword không echo raw (red-team F1).
- Repair one-sided fork trong sample builder, rewrite giữ "two body ideas".
- Table-driven 10 type + mistag cases thật.

### Recommended Actions

1. **HARD-GATE:** lead xác nhận side effect version bump (T1 503 / paid T1+T2 regen). Không ship nếu T1 published chưa inventory.
2. Deploy: canary T1 (inventory hiện) + T2; cấm prewarm fleet / admin regen-all.
3. Optional: xóa dead AD clause; lock ACADEMIC token; pin `=== '2026-08-18-v1'`.
4. Plan files vẫn `status: pending` — lead tick phase 1–3 code; giữ smoke ops mở.

### Metrics
- Type Coverage: typecheck pass (không đo %)
- Test Coverage: focused writing-questions + framework trong full API **1066/1066** (re-run reviewer); tester cùng số
- Linting Issues: 0 (typecheck exit 0; không chạy eslint riêng)

### Checklist (pre-landing)

Pre-Landing Review: 1 blocking side-effect, 2 informational

**CRITICAL** (gate, not code revert):
- [ielts-writing-framework.ts:3] Bump cache key T1+T2; T1 no-inventory → 503
  Fix: ops preflight + canary; giữ lock 6

**Issues**:
- [task2-sample-prompt-blocks.ts:38] replace phụ thuộc literal rubric
- [task2-sample-template-selector.ts:134] dead clause

### Plan follow-up

- Phase 1 selector: code xong
- Phase 2 wire + bump: code xong
- Phase 3 tests + changelog: code xong
- Phase 3 smoke 6 họ: **chưa** (sau deploy)
- Docs impact: minor changelog — done

### Unresolved Questions

- Bao nhiêu published T1 đã có `visualInventory` trên prod? Quyết định 503 blast. Reviewer không query prod DB.

---

Status: DONE_WITH_CONCERNS
Summary: AC sample-only đạt; test/typecheck xanh. Concern = version bump side effect T1+T2 (T1 503 nếu thiếu inventory) — HARD-GATE, không phải bug selector/prompt.
Concerns/Blockers: HARD-GATE-NO-SIDE-EFFECTS trên `IELTS_WRITING_FRAMEWORK_VERSION`.
