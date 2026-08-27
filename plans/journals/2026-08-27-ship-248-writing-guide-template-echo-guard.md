---
title: Ship 248 writing guide template echo guard
date: 2026-08-27
summary: "Issue #248: chan Task 2 writing guide template echo (db4da57, 14 files +702/-11, plan 260827-2035-writing-guide-template-echo-guard). Root cause: buildTask2System nhung JSON example voi prose placeholder doi thuong; model echo nguyen van tren de kho (two-part causes/problems/solutions); validator chi check cau truc nen echo pass vao versioned cache (2026-08-16-v1) phuc vu user. Fix: trung hoa example thanh bracketed position descriptors + exact-match detectTask2TemplateEcho dat trong SHARED parse path (parseGeneratedWritingGuide, task2-only, sau zod) -> read-time cache gate tu vo hieu hoa CHI cache echo, khong bump GUIDE_SCHEMA_VERSION (762 questions, chi 18 cached khang dinh; baseline dry-run total=762 cached=18 wouldGenerate=744 tai plans/reports/prevalence-echo-baseline-20260827-220126.json). Red-team cuu ship 4 lan: anchor-lifecycle trap (legacy anchors giu lam export rieng vinh vien), 1-chain-match threshold se hard-down guide noise-topic hop le (kongming tighten >=2 chain -> full-3), NODE_ENV=production guard plan khoa khong ton tai tren prewarm:writing-guide (port + 46-line test), wouldGenerate KHONG phai prevalence echo (delta methodology). Code-review Important: detector cung anchor tren neutral render values (any-single-match) vi echo example MOI se vo hinh voi metric. Repo KHONG co CI tren PR - workflow duy nhat chay tren push main (deploy production); local suite 1121 green + typecheck + pnpm run test:ci mirror la gate that truoc promote develop->main. Phase 3 (do delta, backfill, verify 2 cau feedback 6a16a00148e1713b2ca3780c/...804) chu y de mo - post-deploy ops; plan status in-progress."
---

# Ship 248 writing guide template echo guard

# Ship: fix/writing-guide-template-echo — Issue #248 Task 2 Template Echo Guard

**Date**: 2026-08-27 22:11
**Severity**: High
**Component**: apps/api writing-questions — writing-guide prompt builder + shared parse path + versioned cache (issue #248)
**Status**: Ongoing (Phase 1–2 hoàn thành; Phase 3 post-deploy còn mở)

---

## What Happened

User feedback: guide của `6a16a00148e1713b2ca3780c` (task2, causes/problems/solutions) tệ rõ rệt so với `6a16a00148e1713b2ca37804`. Điều tra chứng minh **hai bài cùng framework, cùng schema `2026-08-16-v1`, cùng model DeepSeek** — cái khác là bài `...80c` là **bản echo gần nguyên văn JSON example trong system prompt** (placeholder copy character-for-character, kèm chain mẫu "Noise levels rise sharply..."). Model echo trên đề khó/mở; validator chỉ check cấu trúc nên echo **được cache versioned và phục vụ user**.

Fix **db4da57** (`fix(api): block Task 2 writing-guide template echo in shared parse path`, 14 files, +702/−11) theo plan `plans/260827-2035-writing-guide-template-echo-guard`:

- `writing-guide-task2-template-example.ts` — tách shared constants: `TASK2_TEMPLATE_EXAMPLE_VALUES` (giá trị trung hoá thành bracketed position descriptors, dùng render prompt) + `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (placeholder + chain CŨ, giữ **vĩnh viễn** chỉ để detect).
- `writing-guide-echo-detector.ts` — `detectTask2TemplateEcho`, exact-match đã chuẩn hoá (không fuzzy), pure function, chạy **task2-only, sau zod validation**.
- Cắm vào **shared parse path** `parseGeneratedWritingGuide` (`writing-guide-model-output.ts:80`) — chỗ cả generation lẫn read-time cache freshness gate đều đi qua → cache echo tự đánh dấu stale và lazy-regen **chỉ** với cache hỏng. **Không bump `GUIDE_SCHEMA_VERSION`**: ~762 questions, chỉ 18 cached là echo-candidate-worthy healthy traffic; bump = đốt token regenerate ~744 câu khỏe vì "consistency", không phải correctness. Baseline dry-run lưu `plans/reports/prevalence-echo-baseline-20260827-220126.json`: `total=762 cached=18 wouldGenerate=744`.
- Repair loop giải thích `template_echo` (shared issue-code constant) với full topic-specific rewrite instruction.

## The Brutal Truth

Cái đáng xấu hổ nhất: **chúng ta đã cache lỗi AI vào một versioned cache và phục vụ user suốt mấy tuần** mà không hề hay biết — structural validators kiểm tra hình dạng JSON, không kiểm tra nội dung có phải đồ bỏ đi từ prompt hay không. 18/762 cached nghĩa là prevalence thấp nhưng *mỗi* cache echo là nội dung rác **lặp lại vô hạn** cho tới khi có người bấm regenerate tay — cache biến một lỗi nhất thời thành lỗi vĩnh viễn.

Ba phát hiện trong red-team là ba lần plan của chính mình nói dối: (1) plan tính dùng neutral render values làm anchor — nếu làm vậy, cache echo cũ **không bao giờ** bị nhận diện nữa sau khi prompt đổi, lỗi biến mất khỏi metric thay vì biến mất khỏi đời; (2) plan tuyên bố prewarm có guard NODE_ENV=production — **guard không tồn tại**, chỉ có ở `learning-content-prewarm.service.ts:72-74`; chạy dry-run "an toàn" theo plan là có nguy cơ chạy prewarm thẳng vào production; (3) baseline `wouldGenerate=744/762` nhìn phát muốn bump version ngay — nhầm: nó đếm *mọi* cache fail `isFreshGuide`, không phải prevalence echo. Đọc số sai một bước là ra quyết định mass-regen đốt token cho ~740 câu khỏe mạnh.

Và lesson vận hành đắt nhất: **repo này KHÔNG có CI trên PR**. Workflow duy nhất trigger trên push main — mà push main là deploy production. "Watch CI" trong ak:vibe --ship beta ở repo này = chờ thứ không tồn tại; local suite 1121 green + typecheck + `pnpm run test:ci` mirror mới là gate thật trước promote develop→main.

## Technical Details

- Threshold echo (red-team + advisory kongming): **full 3-anchor chain** HOẶC **≥2 distinct hint fields** HOẶC **(≥1 chain + ≥1 hint)**. Không dùng "1–2 chain match = echo": chain noise là chuỗi **tự nhiên canonical** của đề noise-topic, và fixture hợp lệ `writing-guide-language-check.test.ts:124` chứa 2 anchor trong chain 2 phần tử — FP = regen mãi ra chuỗi tương tự = vòng 503 + token burn vô hạn. Kongming tighten từ "≥2 chain" lên **full-3** chính vì fixture 2-anchor đó.
- Code-review Important đã fix: echo của example **mới** (neutral) sẽ undetected và vô hình với metric `template_echo` → detector cũng anchor trên chính neutral render values (derive tự constants), **any single bracketed-descriptor match = echo**; FP-safe vì guide hợp lệ không bao giờ chứa meta-descriptor dạng đó.
- `prewarm-writing-guide.command.ts` — ported `NODE_ENV=production` guard + 46-line test (`prewarm-writing-guide.command.test.ts`).
- Ràng buộc deploy: prompt-fix và validator **phải cùng lúc** — repair render lại cùng system prompt chứa ví dụ; chỉ fix validator thì repair echo lại và throw.
- Gate local: suite 1121 green (gồm 228-line detector tests + model-output + service + prewarm tests), typecheck green. Contracts +5 dòng.

## What We Tried

- **A+B kết hợp** (advise-reviewed): trung hoá example trong prompt (giảm yếu tố gây echo) + validator exact-match ở shared parse path — thay vì fuzzy similarity (phụ thuộc tuning, FP trên câu instructional ngắn) hay bump version (mass regen).
- Read-time lazy invalidation qua cache gate thay vì migration/backfill chủ động — cache hỏng tự hồi phục ở lần đọc kế.
- Delta methodology cho prevalence: post-deploy dry-run − baseline 744, cùng cluster (`MONGODB_URI` phải trỏ đúng nơi app deployed đọc), chạy ngay sau deploy để thu hẹp cửa sổ lazy-regen.
- Hai anchor set rời nhau như export riêng biệt — và sau code-review, mở rộng detector soi cả neutral values với luật khác (any-single-match).

## Root Cause Analysis

Gốc kỹ thuật: **prompt engineering và validation đánh nhau ở hai tầng khác nhau** — example trong prompt viết cho "model hiểu format", giá trị placeholder đời thường; validator viết cho "output đủ field". Không ai sở hữu việc "output không được giống ví dụ". Khi đề khó (two-part), model quay về ví dụ như điểm tựa — hành vi dự đoán được của LLM, không phải anomaly.

Gốc quy trình: validators chỉ assert cấu trúc nên mọi nội dung rác well-formed đều được tín nhiệm + cache hoá. Và plan viết một cách an toàn "guard đã có" mà không verify — red-team bắt được, nhưng đó là may mắn có red-team, không phải quy trình đúng.

## Lessons Learned

- Validator nội dung cần ít nhất một phép kiểm tra "output không trùng example trong prompt" — structural-only validation + versioned cache = rác được đông lạnh vĩnh viễn.
- **Anchor phải neo vào mọi phiên bản example đã từng tồn tại trong prompt**: đổi example mà thay anchor cũ = xoá sạch khả năng phát hiện lỗi cũ, metric đẹp giả. Giữ legacy anchors làm export permanent, tách khỏi render values.
- Threshold detection phải test ngược với fixture **hợp lệ** chứa anchor — canonical phrase của topic là chuỗi tự nhiên, không phải dấu hiệu echo. "1 match = echo" là tự sát.
- Không tin claim trong plan về infrastructure hiện có — grep trước (`learning-content-prewarm.service.ts:72-74` có guard, `prewarm-writing-guide.command.ts` thì không).
- Hiểu metric trước khi hành động: `wouldGenerate` = mọi cache stale cause, không phải prevalence của một cause cụ thể. Delta với baseline mới là số thật.
- Repo này: local suite + typecheck + `pnpm run test:ci` mirror = gate duy nhất trước push main (push main = deploy). Đổi cách đọc "watch CI" cho mọi ak:vibe --ship beta tương lai.
- Guide regen đổi `sampleSourceHash` → essay cache cùng question stale âm thầm → token backfill thực tế ≈ 2× số guide.

## Next Steps

- [x] db4da57: prompt neutralize + detector ở shared parse path + prewarm guard + tests (Phase 1–2 completed, fb91da5).
- [x] Baseline prevalence dry-run trước deploy → `plans/reports/prevalence-echo-baseline-20260827-220126.json`.
- [ ] Promote develop→main: chạy `pnpm run test:ci` mirror + full suite trước (không có CI trên PR); prompt-fix + validator trong cùng deploy.
- [ ] Phase 3 (in-progress, post-deploy): dry-run sau deploy → prevalence echo = delta vs 744; verify `MONGODB_URI` trùng cluster app đọc.
- [ ] Backfill `--apply` off-peak nếu prevalence nhỏ (batch-size 1 mặc định, một sweep/lúc); theo dõi essay wouldGenerate sau backfill (cascade ~2×).
- [ ] Verify 2 câu feedback `6a16a00148e1713b2ca3780c` + `...804` hồi phục topic-specific — gọi endpoint trực tiếp, đừng đợi traffic.
- [ ] Theo dõi 24–48h tỷ lệ `template_echo` trong `ai_usage_logs`; model vẫn echo dù prompt đã sửa → quay lại tuning prompt (hỏi user, scope mới).
- [ ] Quyết `GUIDE_SCHEMA_VERSION` bump CHỈ khi user muốn refresh toàn bộ (~700+ câu, business decision) — default NO.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
