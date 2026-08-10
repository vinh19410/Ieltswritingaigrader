---
phase: 1
title: "Image pipeline module + R2 key convention"
status: pending
priority: P1
effort: 1.5h
dependencies: []
---

# Phase 1: Image pipeline module + R2 key convention

## Overview
Tách helper thuần (download → xóa watermark → upload R2 / HEAD R2) thành module riêng, dùng chung cho cả crawler service và batch script. Xác lập convention key `writing-questions/{assetId}.png`.

## Requirements
- Functional:
  - `parseYoupassAssetId(url: string): string | null` — parse UUID từ `https://cms.youpass.vn/assets/{id}`.
  - `downloadImage(url: string, retries=1): Promise<Buffer>`.
  - `removeWatermark(buffer: Buffer): Promise<Buffer>` — dùng `execFile('magick', ['-', '-fuzz', '3%', '-fill', '#FFFBFB', '-opaque', '#F5F1F1', '-'])` với stdin/stdout Buffer.
  - `headR2(key: string): Promise<boolean>` — return true nếu object tồn tại.
  - `uploadR2(key: string, buffer: Buffer, contentType='image/png'): Promise<string>` — return public URL.
  - `processYoupassImage(sourceUrl: string): Promise<{r2Url: string; assetId: string} | null>` — orchestrator: parse assetId → HEAD → nếu miss thì download+clean+upload → return R2 URL. Nếu parse fail hoặc process fail → return null (caller quyết định fallback).
- Non-functional:
  - Không dùng `execSync`; toàn bộ async.
  - Timeout hợp lý: download 15s, magick 10s, R2 op 15s.
  - Không throw ra khỏi `processYoupassImage` — trả null + log để caller giữ fallback path.

## Architecture

```
processYoupassImage(sourceUrl)
  ├─ parseYoupassAssetId(sourceUrl) → assetId
  │    (fail → return null)
  ├─ headR2(`writing-questions/${assetId}.png`)
  │    (hit → return {r2Url, assetId} — skip processing)
  ├─ downloadImage(sourceUrl)          [retry 1x]
  ├─ removeWatermark(buffer)           [magick via execFile + stdin/stdout]
  ├─ uploadR2(key, cleanBuffer)
  └─ return {r2Url, assetId}
```

R2 client: khởi tạo 1 lần trong module (singleton) từ env vars, DI-friendly hoặc factory `createR2Client(config)`.

## Related Code Files
- Create:
  - `apps/api/src/writing-question-crawler/parse-youpass-asset-id.ts`
  - `apps/api/src/writing-question-crawler/parse-youpass-asset-id.test.ts`
  - `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts`
  - `apps/api/src/writing-question-crawler/image-watermark-pipeline.test.ts`
- Modify: none in this phase

## Implementation Steps
1. `parse-youpass-asset-id.ts`: regex `^https?://cms\.youpass\.vn/assets/([a-f0-9-]{36})/?$` → return match or null. Test: valid UUID, missing prefix, extra path, invalid chars.
2. `image-watermark-pipeline.ts`:
   - Import `@aws-sdk/client-s3` (đã có trong scripts, cần add vào `apps/api/package.json` deps).
   - Factory `createImagePipeline(config: {r2AccountId, r2AccessKey, r2Secret, r2Bucket, r2PublicUrl})` return object có các method.
   - `downloadImage`: fetch + retry 1x với AbortSignal timeout 15s.
   - `removeWatermark`: `execFile('magick', ['-', ...args, '-'])` với `{input: buffer, timeout: 10_000}`, gom stdout thành Buffer.
   - `headR2` / `uploadR2` dùng `HeadObjectCommand` / `PutObjectCommand`.
   - `processYoupassImage`: try/catch mọi step, log per-step error, return null trên bất kỳ fail nào.
3. Test:
   - `parse-youpass-asset-id.test.ts`: 4-5 case.
   - `image-watermark-pipeline.test.ts`: mock fetch + mock execFile + mock S3 client; test happy path, HEAD hit skip, download fail return null, magick fail return null, upload fail return null.

## Success Criteria
- [ ] `pnpm --filter @writebuddy/api test image-watermark-pipeline` pass.
- [ ] `pnpm --filter @writebuddy/api test parse-youpass-asset-id` pass.
- [ ] Không dùng `execSync` trong module.
- [ ] `processYoupassImage` không throw (verify với test).

## Risk Assessment
- **Risk**: magick chưa cài trong CI test env → test skip magick call bằng mock, không invoke thật.
- **Risk**: stdin/stdout binary qua execFile có buffer limit (~1MB default). → Set `maxBuffer: 10 * 1024 * 1024`.
- **Assumption**: `@aws-sdk/client-s3` chưa là dep của `@writebuddy/api` (chỉ script). Signal: `pnpm --filter @writebuddy/api list @aws-sdk/client-s3`. Response: `pnpm --filter @writebuddy/api add @aws-sdk/client-s3`.
