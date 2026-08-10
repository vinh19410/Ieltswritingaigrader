---
phase: 3
title: "Post-verify and report"
status: completed
priority: P1
effort: "15m"
dependencies: [2]
---

# Phase 3: Post-verify and report

## Overview

Sau khi script chạy xong, verify state MongoDB đúng như kỳ vọng: count youpass docs = 0 (hoặc = số errors), 3-5 docs random có `imageUrl` R2 + `sourceImageUrl` YouPass. Nếu có errors — investigate, quyết định re-run hay handoff cho crawler tự-heal ở lần crawl tiếp theo.

## Requirements

- Read-only verification qua MongoDB shell hoặc script Node.
- Ghi report ngắn vào `plans/.../reports/backfill-report-{ts}.md`.

## Implementation Steps

1. **Count sau run (dùng baseline từ phase 1 để tính delta chính xác):**
   ```bash
   cd apps/api
   node --env-file=.env --import tsx -e '
   import("mongodb").then(async({MongoClient})=>{
     const c=new MongoClient(process.env.MONGODB_URI);
     await c.connect();
     const col=c.db(process.env.MONGODB_DB_NAME).collection("writing_questions");
     const remaining=await col.countDocuments({imageUrl:{$regex:/youpass/}});
     const migratedAfter=await col.countDocuments({sourceImageUrl:{$regex:/youpass/}});
     console.log(JSON.stringify({remaining_youpass:remaining,migrated_after:migratedAfter},null,2));
     await c.close();
   })'
   ```
   Kỳ vọng (tính bằng `youpass_total`, `already_migrated_before` từ phase 1 Results và `N ok`/`M errors` từ phase 2 Results):
   - `remaining_youpass` == `M` (errors).
   - `migrated_after - already_migrated_before` == `N - M` (OK count).
   - `remaining_youpass + (migrated_after - already_migrated_before)` == `youpass_total`.

2. **Spot-check 3 docs random:**
   ```bash
   node --env-file=.env --import tsx -e '
   import("mongodb").then(async({MongoClient})=>{
     const c=new MongoClient(process.env.MONGODB_URI);
     await c.connect();
     const docs=await c.db(process.env.MONGODB_DB_NAME).collection("writing_questions")
       .aggregate([{$match:{sourceImageUrl:{$regex:/youpass/}}},{$sample:{size:3}},{$project:{_id:1,imageUrl:1,sourceImageUrl:1,updatedAt:1}}]).toArray();
     console.log(JSON.stringify(docs,null,2));
     await c.close();
   })'
   ```
   Verify: mỗi doc có `imageUrl` bắt đầu bằng `R2_PUBLIC_URL` prefix; `sourceImageUrl` là URL YouPass hợp lệ.

3. **HEAD check 1 R2 URL + eyeball 3 URL trong browser:**
   ```bash
   curl -sI "$(<imageUrl from step 2>)" | head -1
   ```
   Kỳ vọng `HTTP/2 200`. **Ngoài ra, mở 3 URL R2 spot-check trong browser** để confirm watermark đã sạch bằng mắt — magick có thể "thành công" nhưng vẫn còn watermark do color drift (image-watermark-pipeline không detect được).

4. **Nếu có errors > 0:**
   - Kiểm tra log phase 2 tìm pattern (network, magick, R2, parse).
   - Quyết định: (a) chạy lại script (idempotent, HEAD-hit skip → chỉ retry fail); (b) handoff cho crawler tự-heal ở run kế; (c) nếu systemic bug → open issue GitHub riêng.

5. **Viết report `reports/backfill-report-{ts}.md`** gồm:
   - Số liệu trước/sau (bao gồm baseline `already_migrated_before` và delta).
   - Log excerpt (line đầu + line cuối `Done: ...`).
   - Spot-check result (URL string + browser eyeball watermark clean).
   - Errors summary (nếu có).
   - **Note:** `updatedAt` của ~N docs bị bulk-overwrite cùng timestamp — admin UI sort theo `updatedAt` sẽ thấy nhóm drafts "vừa sửa"; benign.
   - Recommendation (re-run / handoff crawler / open issue).

## Success Criteria

- [ ] `remaining_youpass + (migrated_after - already_migrated_before) == youpass_total` (invariant delta chính xác, không bị lệch bởi baseline từ live crawler).
- [ ] `remaining_youpass == M` (errors từ phase 2).
- [ ] 3 spot-check docs đều có `imageUrl` R2 hợp lệ và `sourceImageUrl` YouPass.
- [ ] HEAD một R2 URL trả về 200.
- [ ] Browser eyeball 3 R2 URL: watermark sạch mắt thường.
- [ ] Report file được viết và link được add vào section Results plan.md.
- [ ] Nếu errors > 0: có decision rõ ràng (re-run, handoff crawler, hoặc open issue).

## Risk Assessment

- Nếu invariant `remaining_youpass + (migrated_after - already_migrated_before) != youpass_total` → có docs bị mất data hoặc bị doc khác ghi đè bất thường (rất unlikely, script chỉ `$set` không `$unset`). Investigate qua log; nếu confirm data loss → **KHÔNG có backup** (theo quyết định user), phải re-crawl để lấy lại.
- Spot-check 3 docs không phải statistical guarantee — nếu paranoid có thể tăng sample size lên 10.
- Browser eyeball watermark là subjective — nếu 1/3 URL vẫn còn watermark mờ, ghi vào report nhưng không block plan (admin review là failsafe cuối).

## Results

_Điền sau khi chạy: 2026-08-10_

- `remaining_youpass`: **25**
- `migrated_after`: **859**
- Delta migrated (`migrated_after - already_migrated_before`): **859** (baseline was 0)
- Invariant hold (`remaining + delta == youpass_total`): **yes** (25 + 859 = 884)
- Spot-check URL pass: **3 / 3**
- Browser eyeball watermark clean: **2 / 3** (1 pie-chart still has faint YouPass on white bg — color drift; non-blocking per plan)
- R2 HEAD 200: **yes**
- Report file: `reports/backfill-report-20260810-1400.md`
- Decision: **ops done**; open follow-up issue to raise download/magick timeouts + re-run residual 25
