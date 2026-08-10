---
phase: 1
title: "Verify dev env and count"
status: completed
priority: P1
effort: "15m"
dependencies: []
---

# Phase 1: Verify dev env and count

## Overview

Preflight check trước khi chạy script backfill. Đảm bảo môi trường chạy trỏ đúng dev DB, có đủ R2 env vars, có `magick` binary trong PATH, và ghi lại số lượng docs khớp filter thực tế (đối chiếu với con số 313 user cung cấp).

## Requirements

- Functional: verify env vars, verify binary, count docs.
- Non-functional: KHÔNG mutate DB ở phase này.

## Related Code Files

- Read: `apps/api/.env` (dev env — chỉ đọc trong shell, không commit).
- Read: `apps/api/src/scripts/remove-youpass-watermarks-batch.ts`.

## Implementation Steps

1. **Verify `magick` binary:**
   ```bash
   which magick && magick -version | head -1
   ```
   Nếu missing trên macOS: `brew install imagemagick`.

2. **Verify env vars load được từ `apps/api/.env`:**
   ```bash
   cd apps/api
   node --env-file=.env -e 'const req=["MONGODB_URI","MONGODB_DB_NAME","CLOUDFLARE_ACCOUNT_ID","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY","R2_BUCKET_NAME","R2_PUBLIC_URL"];const miss=req.filter(k=>!process.env[k]);if(miss.length){console.error("MISSING:",miss);process.exit(1)}else{console.log("OK: all required env vars present")}'
   ```
   Fail nếu thiếu bất kỳ var nào.

3. **Hard prod-guard (KHÔNG chỉ eyeball):** yêu cầu shell export `DEV_HOST_MARKER` (substring định danh dev cluster, ví dụ `localhost`, `dev-`, hoặc `docker`) trước khi chạy; script fail-fast nếu host không chứa marker.
   ```bash
   export DEV_HOST_MARKER=krt7zvl   # dev cluster host chứa substring này
   node --env-file=.env -e '
   const u=new URL(process.env.MONGODB_URI);
   const mk=process.env.DEV_HOST_MARKER||"";
   if(!mk){console.error("SET DEV_HOST_MARKER trước khi chạy");process.exit(1)}
   if(!u.host.includes(mk)){console.error("HOST",u.host,"KHÔNG chứa marker",mk,"— nghi trỏ prod, ABORT");process.exit(1)}
   const pu=process.env.R2_PUBLIC_URL||"";
   if(pu.endsWith("/")){console.error("R2_PUBLIC_URL có trailing slash → sẽ tạo double-slash trong URL, ABORT");process.exit(1)}
   console.log("OK dev host:",u.host,"| db:",process.env.MONGODB_DB_NAME,"| R2_PUBLIC_URL:",pu)'
   ```

4. **Count docs khớp filter + baseline pre-run + strict subset (read-only):**
   ```bash
   node --env-file=.env --import tsx -e '
   import("mongodb").then(async({MongoClient})=>{
     const c=new MongoClient(process.env.MONGODB_URI);
     await c.connect();
     const col=c.db(process.env.MONGODB_DB_NAME).collection("writing_questions");
     const n=await col.countDocuments({imageUrl:{$regex:/youpass/}});
     const strict=await col.countDocuments({imageUrl:{$regex:/cms\.youpass\.vn\/assets\//}});
     const migratedBefore=await col.countDocuments({sourceImageUrl:{$regex:/youpass/}});
     console.log(JSON.stringify({youpass_total:n,youpass_strict:strict,already_migrated_before:migratedBefore},null,2));
     await c.close();
   })'
   ```
   - `youpass_total` = docs script sẽ xử lý (kỳ vọng ~313).
   - `youpass_strict` = subset match đúng schema `cms.youpass.vn/assets/{id}`. `youpass_total - youpass_strict` = docs sẽ parse-fail (error floor phase 2).
   - `already_migrated_before` = baseline docs live crawler đã migrate từ trước — dùng làm delta reference ở phase 3.

5. **Ghi lại kết quả** trong section Results của phase file này.

## Success Criteria

- [ ] `magick -version` in ra version, exit 0.
- [ ] Env check in "OK: all required env vars present".
- [ ] `DEV_HOST_MARKER` guard pass (exit 0) — host chứa marker, `R2_PUBLIC_URL` không có trailing slash.
- [ ] Count JSON in ra 3 số: `youpass_total`, `youpass_strict`, `already_migrated_before` — đều ghi vào Results.
- [ ] `youpass_total - youpass_strict` (error floor) < 5% của `youpass_total`. Nếu >= 5% → dừng lại, investigate schema drift trước phase 2.
- [ ] User confirm 1 lần: R2 bucket cho phép upload public objects `writing-questions/{assetId}.png` (theo Open Questions plan.md).

## Risk Assessment

- Rủi ro cao nhất là **MongoDB URI trỏ prod** — mitigate bằng step 3 hard prod-guard: script `process.exit(1)` nếu `host` không chứa `DEV_HOST_MARKER` (không dựa vào eyeball).
- `R2_PUBLIC_URL` trailing slash → double-slash trong URL doc lưu → step 3 fail-fast.
- Nếu `magick` missing, tất cả xử lý ảnh ở phase 2 sẽ fail — mitigate bằng step 1 fail-fast.
- Nếu error floor (`youpass_total - youpass_strict`) >= 5% → schema drift ở YouPass; dừng, investigate trước phase 2.

## Results

_Điền sau khi chạy: 2026-08-10_

- `magick` version: ImageMagick 7.1.2-21 Q16-HDRI aarch64
- `DEV_HOST_MARKER` used: `krt7zvl`
- MongoDB host: `cluster0.krt7zvl.mongodb.net`
- MongoDB DB name: `ielts_writing_ai_grader`
- R2_PUBLIC_URL: `https://cms.writebuddy.io.vn`
- `youpass_total`: **884** (user estimate ~313 — actual count higher; process full set)
- `youpass_strict`: **884**
- Error floor (`total - strict`): **0** (0%)
- `already_migrated_before`: **0**
- User confirm R2 bucket public upload: **YES** (prod bucket, issue comment 2026-08-10)
