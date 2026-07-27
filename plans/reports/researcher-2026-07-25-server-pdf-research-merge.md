# Research merge: server PDF pipeline

Date: 2026-07-25  
Agents: [So sánh renderer PDF server](34927b59-daff-4e93-8e49-ae4e7b198e7a), [Nghiên cứu queue cache email](0e778b83-ed3e-4cf3-babb-be13eb830980), [advice: chốt scope expansion](a4de476b-0170-4f0a-b15e-e06643caa0a6)

## Agreement (safe to lock)

| Topic | Agreement |
|-------|-----------|
| User intent | Server owns PDF bytes; UI must stop uploading PDF |
| Email semantics | Keep ownership, verified primary, daily cap, send-log idempotency; only change byte source |
| Storage | Private object store (R2/S3), TTL ~30–90d, no public ACL |
| Webhooks | `POST /webhooks/resend` + Svix verify + raw body; delivered/bounced/failed |
| Full Test | Need durable pair/session before combined server PDF |
| Alpine API image | Do **not** put Chromium inside current slim API image |

## Conflicts (must user-resolve)

### Fork A — Renderer

| Option | Source | Pros | Cons |
|--------|--------|------|------|
| **A1 `@react-pdf` in API** | Researcher renderer + draft plan | Keep Alpine; low RAM; no second container | New template → visual drift; Nest ESM friction |
| **A2 Chromium worker riêng + SSR `GradingResultPrintReport`** | Kongming GO-conditional | Same React print component; vector PDF; crash isolated | New compose service; mem_limit; font/IPA ops; reverses “no Chromium” spike unless isolated |

Kongming: **NO-GO** nếu Chromium nhét chung process/container API.

### Fork B — Queue

| Option | Source | Notes |
|--------|--------|-------|
| **B1 Mongo job + schedule/p-limit** | Production researcher + draft plan | Respects BullMQ removal (`260628-1353`); enough for 1 replica |
| **B2 BullMQ trên Redis** | Renderer researcher + Kongming default | Redis already back for leaderboard/payment; richer retry — **explicit reverse** of prior removal |

### Rejected relative to user ask

Production researcher diagram still centered on **client multipart upload + S3 persist**. That contradicts explicit user goal (“PDF generate server-side; email lấy file từ server”). Reuse its webhook/S3/signed-url pieces only; **do not** keep upload-as-source.

## Provisional plan stance (until user picks)

Current plan dir `plans/260725-1354-server-side-grading-pdf-pipeline` drafted as **A1 + B1**.  
If user picks **A2**, rewrite phases 3/6: renderer service container, SSR print CSS, compose mem limits; queue can stay B1 unless user wants B2.

## Open questions for user

1. Renderer: A1 react-pdf vs A2 Chromium worker?
2. Queue: B1 Mongo vs B2 BullMQ?
3. Fidelity: accept redesigned PDF (A1) vs require same print component (A2)?
