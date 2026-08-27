---
title: "writing-guide-template-echo-guard"
description: "Chặn lỗi model echo template JSON trong writing guide Task 2: tách shared constants, trung hòa ví dụ trong system prompt, thêm template_echo validator vào parse path chia sẻ (tự vô hiệu cache echo khi đọc), và backfill các cache đang hỏng."
status: in-progress
priority: P1
effort: "~10h + backfill chạy nền"
tags: [ai-content-quality, writing-guide, task2]
created: 2026-08-27
---

# writing-guide-template-echo-guard

## Overview

User feedback: guide của câu hỏi `6a16a00148e1713b2ca3780c` (task2, "causes, problems and solutions") tệ hơn đáng kể so với câu hỏi `6a16a00148e1713b2ca37804` (task2, "agree or disagree").

**Kết quả điều tra (đã kiểm chứng trực tiếp code + DB live): HAI BÀI KHÔNG DÙNG KHÁC FRAMEWORK.** Cùng schema version `2026-08-16-v1`, cùng nhánh Task 2 (5 section cố định), cùng model DeepSeek `deepseek-v4-flash`, generated cách nhau 4 phút ngày 2026-08-27.

**Root cause thực sự — template echo:** system prompt Task 2 (`apps/api/src/writing-questions/writing-guide-prompt-builder.ts` → `buildTask2System`) nhúng JSON example với giá trị placeholder đời thường. Guide của bài `...80c` là bản echo gần nguyên văn mẫu đó (placeholder copied character-for-character, kèm chain mẫu `"Noise levels rise sharply..."`). Validator hiện tại chỉ kiểm tra cấu trúc nên echo vẫn pass, được cache và phục vụ người dùng. Model SẼ thường xuyên echo khi đề khó/mở (như two-part causes/problems/solutions).

Chọn phương án (advise-reviewed, go): **A+B kết hợp** — trung hòa ví dụ trong prompt (giảm yếu tố gây echo) + validator `template_echo` đặt trong **shared parse path** (read-time cache gate tự vô hiệu chỉ những cache bị echo, không bump version đại trà), repair instruction cụ thể cho issue code mới.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Output template-echo không bao giờ được validate/persist/cache nữa | P1 |
| 2 | Cache echo hiện hữu tự hồi phục lazy-regen khi đọc, không đốt token regenerate ~700+ câu khỏe mạnh | P1 |
| 3 | Hai câu hỏi trong feedback hiển thị guide topic-specific cụ thể | P1 |
| 4 | Có số liệu prevalence echo thực tế (dry-run) trước mọi quyết định mass-regen/bump version | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Extract shared Task 2 template constants](./phase-01-shared-template-constants.md) | Completed |
| 2 | [Phase 2: Anti-echo prompt + template_echo validator + repair](./phase-02-echo-guard-prompt-and-validator.md) | Completed |
| 3 | [Phase 3: Measure prevalence & backfill](./phase-03-measure-and-backfill.md) | Pending |

## Key Decisions (advise-reviewed)

- **Không bump `GUIDE_SCHEMA_VERSION` lần này**: bump ép regenerate tất cả (~700+ câu) vì lý do "consistency", không phải correctness. Read-gate echo-check chọn lọc chỉ regen cache hỏng. Quyết định bump giữ lại cho user sau khi nhìn thấy con số prevalence từ dry-run (chi phí token = business decision).
- Echo detection = **exact-match đã chuẩn hóa** (trim/collapse whitespace/lowercase/bỏ dấu câu cuối), KHÔNG fuzzy similarity — tránh false positive trên câu instructional tiếng Việt ngắn và tránh phụ thuộc dependency/tuning.
- **Hai anchor set rời nhau (red-team):** module constants export `TASK2_TEMPLATE_EXAMPLE_VALUES` (giá trị trung tính, dùng để render prompt) VÀ `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (placeholder + chain CŨ, giữ vĩnh viễn chỉ để detect cache echo hiện hữu). Nếu dùng neutral render values làm anchor thì cache echo cũ không bao giờ bị nhận diện nữa. Bổ sung (code-review): detector cũng soi chính neutral render values (derive tự constants) với luật any-single-match — bracketed meta-descriptor không thể nằm trong guide hợp lệ.
- Ngưỡng (red-team + advisory sửa để chống FP): **đủ cả 3 anchor chain** (toàn bộ chuỗi chain mẫu) HOẶC **≥ 2 field hint phân biệt** HOẶC **(≥1 chain anchor + ≥1 hint)** = echo. Không dùng "1 hay 2 chain match = echo" — chain noise là chuỗi tự nhiên của đề noise: fixture hợp lệ `writing-guide-language-check.test.ts:124` chứa 2 anchor trong chain 2 phần tử; regen mãi vẫn ra chuỗi tương tự nên FP = vòng 503 + token burn vô hạn. Guide echo thật copy full 3-bước chain + hàng chục hint nên hint-rule ≥2 vẫn bắt đủ. Match đơn lẻ hoặc chain 2-anchor phải PASS (test bắt buộc).
- Detector **chỉ chạy cho task2**, đặt SAU zod validation (chỉ thấy string đã validate), hàm thuần không bao giờ throw trên dữ liệu dị hình.
- Issue code `template_echo` là shared constant export từ module Phase 1, dùng chung bởi detector và `GUIDE_REPAIR_CODES` — không cho phép string trần lệch nhau giữa hai file.
- Phải deploy prompt-fix và validator **cùng lúc**: repair attempt render lại CÙNG system prompt chứa ví dụ — chỉ fix validator thì repair sẽ echo lại và throw.

## Success Criteria

- [ ] Verbatim echo bị phát hiện ở parse layer (test chứng minh) và không bao giờ được persist.
- [ ] Cache đang echo tự đánh dấu stale qua `isCachedWritingGuideCurrent` và lazy-regen ở lần đọc kế, không cần bump version.
- [ ] Hai câu hỏi trong feedback hiển thị guide topic-specific sau regen.
- [ ] Suite test writing-question + `pnpm run typecheck` green.
- [ ] Report prevalence (số cache echo thực tế) lưu `plans/reports/`; chưa có bump version tự động.

## Unresolved Questions

- Token budget cho việc bump version + mass regen sau này (chỉ cân nhắc nếu prevalence thấp nhưng user muốn toàn bộ guide làm lại theo prompt mới): chờ con số từ Phase 3.

## Red Team Review

### Session — 2026-08-27
**Findings:** 24 raw → 14 sau dedupe (11 accepted, 3 rejected)
**Severity breakdown (sau dedupe):** 3 Critical, 6 High, 5 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Phase 2 thay neutral values làm anchor set → cache echo cũ không bao giờ bị detect | Critical | Accept | Phase 2 (legacy anchor set tách render) |
| 2 | Ngưỡng "1 chain match = echo" gây FP → đề noise hợp lệ bị hard-down vĩnh viễn (throw + never-cache-failure, không backoff) | Critical | Accept | plan.md Key Decisions + Phase 2 thuật toán (3-anchor/≥2/kết hợp; advisory tinh chỉnh từ ≥2 lên đủ 3 vì fixture hợp lệ chứa 2 anchor) |
| 3 | Guard NODE_ENV=production không tồn tại trên `prewarm:writing-guide` — Phase 3 dựa vào guard tưởng tượng | Critical | Accept | Phase 3 (port guard vào command + test) |
| 4 | `wouldGenerate` ≠ prevalence echo (đếm mọi cause stale) | High | Accept | Phase 3 (baseline trước deploy, prevalence = delta) |
| 5 | Report auto-save `plans/reports/` sai — command chỉ console.log | High | Accept | Phase 3 (tee stdout thủ công) |
| 6 | Match semantics không xác định (equality vs containment; anchor "Đổi đề bằng 1 câu" chỉ là prefix của value thật) | High | Accept | Phase 2 (chain = equality per element; hint = containment; anchor full-value) |
| 7 | Detector không task-gated — anchor chain tiếng Anh trùng văn phong hợp lệ Task 1 | High | Accept | Phase 2 (task2-only + test task1 pass) |
| 8 | Detector throw trên dữ liệu adversarial — generate path không bọc try/catch → 503; read path nuốt thành cache miss im lặng | High | Accept | Phase 2 (post-zod, never-throw + test) |
| 9 | Issue code `template_echo` string trần hai nơi không shared constant → repair degradation im lặng khi lệch | Medium | Accept | Phase 2 (shared constant từ module Phase 1) |
| 10 | Admin blast radius không được nêu: admin GET echo cache → 404, PATCH gate qua detector, `hasWritingGuide` flip | Medium | Accept (document) | Phase 2 (mục Admin blast radius + test scope) |
| 11 | Cascade chi phí: guide regen → sampleSourceHash đổi → essay cache stale âm thầm | High | Accept (document) | Phase 3 (cost model ≈2×) |
| 12 | Public endpoint không auth + read-gate → token amplification không có breaker | Medium | Accept (document) | Phase 3 (risk + monitor threshold, breaker out-of-scope) |
| 13 | Backfill vs live traffic double-spend (in-flight dedupe per-process) | Medium | Accept (document) | Phase 3 (off-peak + bounded note) |
| 14 | plan.md trích sai path builder (thiếu `writing-questions/`); phase-01 range 82–96 → 82–101 | Medium | Accept | plan.md + Phase 1 |

**Rejected (không có codebase evidence hoặc đã được xử lý bởi finding khác):** 0 — tất cả findings đều có evidence; 3 mục trùng lặp đã gộp vào #6/#7/#8.

**Đã verify giữ nguyên (không đảo chiều):** không bump `GUIDE_SCHEMA_VERSION`; exact-match không fuzzy; prompt-fix + validator cùng PR; detector đặt trong shared parse path (được cả 3 reviewer xác nhận là kiến trúc ĐÚNG — `writing-guide-model-output.ts:97-104` → `writing-guide.service.ts:254-263`).

**Advisory supervision sau gates (2026-08-27):** GO với 1 sửa đổi bắt buộc đã áp — ngưỡng chain-only nâng từ ≥2 lên đủ 3 anchor (fixture hợp lệ `writing-guide-language-check.test.ts:124` chứa 2 anchor trong chain 2 phần tử; ngưỡng ≥2 sẽ flag sai chính nó). Kèm: detector đặt module riêng `writing-guide-echo-detector.ts` (ngưỡng 200 dòng), DB wiring phải khớp app deployed khi đo delta, dry-run ngay sau deploy, verify 2 câu hỏi bằng cách gọi endpoint trực tiếp.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-shared-template-constants.md, phase-02-echo-guard-prompt-and-validator.md, phase-03-measure-and-backfill.md
- Decision deltas checked: 7 (anchor set tách đôi; ngưỡng ≥2/≥2/kết hợp thay 1-chain; task2-gating; post-zod never-throw; shared issue code; NODE_ENV guard mới; prevalence = delta baseline)
- Reconciled stale references: Key Decisions ngưỡng cũ "1 chain match = echo" đã thay toàn bộ; "không code mới" ở Phase 3 đã bỏ (thay bằng guard command); "wouldGenerate = prevalence" đã thay bằng delta
- Unresolved contradictions: 0

<!-- slug: writing-guide-template-echo-guard -->
