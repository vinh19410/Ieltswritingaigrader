# Research: Production PDF Pipeline Design

**Date:** 2026-07-25  
**Scope:** NestJS server PDF + download + Resend attachment + bounce/delivery tracking — expansion to cache/object storage, signed download, idempotency, retry/TTL, webhook verification  
**Repo context:** Single-VPS NestJS API, MongoDB, Redis/ioredis, @aws-sdk/client-s3, EventEmitter, @nestjs/schedule; BullMQ permanently removed (`plans/260628-1353-remove-bullmq-redis`)

---

## 1. Current State (verified in codebase)

| Layer | File | Status |
|-------|------|--------|
| Multipart endpoint | `grading.controller.ts:196` (`POST /grading/email-pdf`) | **Shipped** |
| Idempotency lock | `grading-email.service.ts:143` (Mongo unique `{userId, submissionId}`) | **Shipped** |
| Daily cap (3/day) | `grading-email.service.ts:222` (`grading_email_daily_counters`) | **Shipped** |
| Magic byte check | `grading-email.service.ts:191` (`%PDF-`) | **Shipped** |
| Ownership check | `grading-email.service.ts:201` (`essays` collection lookup) | **Shipped** |
| Resend send | `notification.service.ts:119` (`sendGradingReport` awaits+rethrows) | **Shipped** |
| Auto-email opt-in | `user-settings-contracts.ts` + results route | **Shipped** (Phase 5) |
| S3 PDF persistence | — | **Missing** |
| Resend webhook handler | — | **Missing** |
| Signed download URL | — | **Missing** |
| TTL / retention | — | **Missing** |
| Delivery status tracking | `status` field only has `'pending'`\|`'sent'` | **Partial** |

**BullMQ decision anchor:** Removed June 2026 because (a) scheduler replaced by `@nestjs/schedule`, (b) grading queue simplified to sync-only. This decision must not be reversed. Redis/ioredis remains for leaderboard cache and payment event pub/sub — that's the legitimate Redis boundary.

---

## 2. Minimum Production-Safe Architecture

### 2.1 Architecture Diagram

```
POST /grading/email-pdf (existing)
  ↓ Auth + ownership + magic + size checks (existing)
  ↓ Idempotency short-circuit (existing — returns early if already sent)
  ↓ Daily cap pre-check (existing)
  ↓ S3.putObject(buffer)  ← NEW: persist PDF, get s3Key
  ↓ Reserve send slot (Mongo insertOne — existing)
  ↓ Reserve daily slot (Mongo findOneAndUpdate — existing)
  ↓ Resend.send(buffer already in memory — no S3 read needed)
  ↓ Mark sent + store s3Key + messageId in send log
  ↓ HTTP 200 { ok: true, messageId }

GET /grading/pdf/:submissionId/signed-url  ← NEW
  ↓ AuthGuard + ownership check
  ↓ Lookup grading_email_sends {userId, submissionId}
  ↓ If s3Key → getSignedUrl(GetObjectCommand, expiresIn: 900)
  ↓ HTTP 200 { url, expiresAt } | 404 | 410 Gone (S3 expired)

POST /webhooks/resend  ← NEW
  ↓ rawBody svix signature verification (reject → HTTP 400)
  ↓ Lookup grading_email_sends by messageId
  ↓ Forward-only state transition
  ↓ HTTP 200 always (prevent Resend retry storms)
```

### 2.2 Design Principles Applied

- **YAGNI on async queue**: Keep HTTP 200 sync path. 202+polling was removed with BullMQ. Client retry is sufficient at this scale; a Mongo-backed queue (no Redis, no BullMQ) is the correct future path if batch sends are ever needed — not now.
- **S3 upload before Resend call**: If Resend fails, S3 object is already stored. Retry resends the buffer from memory (it's still in scope). No re-upload needed from client on retry within same request. On a fresh retry request from the client, S3 key is already stored in the pending/failed log — future "re-send without re-upload" is possible without contract change.
- **No double bandwidth**: Download endpoint returns a presigned S3 URL, not the bytes through the API. Saves VPS egress.
- **rawBody flag**: Required for Svix webhook verification. NestJS `rawBody: true` is additive — does not break existing JSON or multipart parsing.

---

## 3. Schema & State Machine

### 3.1 grading_email_sends (extend existing collection)

```typescript
{
  _id: ObjectId,
  userId: string,
  submissionId: string,   // unique index with userId (existing)
  status: 'pending' | 'sent' | 'delivered' | 'bounced' | 'delayed' | 'failed',
  messageId: string | null,
  s3Key: string | null,       // NEW — e.g. "grading-pdfs/{userId}/{submissionId}/{ulid}.pdf"
  s3Bucket: string | null,    // NEW — from env; stored for cross-region safety
  mode: 'single' | 'full-test',
  createdAt: Date,
  completedAt: Date | null,
  expiresAt: Date,            // NEW — createdAt + 90 days; TTL index
  bounceType: 'Permanent' | 'Temporary' | null,  // NEW — from Resend webhook
  bounceSubType: string | null,  // NEW — e.g. "Suppressed"
}
```

**New indexes:**
```typescript
// TTL auto-cleanup
{ expiresAt: 1 } with expireAfterSeconds: 0

// Webhook lookup by Resend message ID
{ messageId: 1 } sparse (messageId is null until sent)
```

### 3.2 State Machine

```
                  [POST /grading/email-pdf called]
                            ↓
                        pending  ←── concurrent duplicate → return existing
                            ↓ (Resend succeeds)
                          sent
                         / | \
         email.delivered   |   email.bounced (Permanent)
               ↓           |         ↓
           delivered    email.delivery_delayed   bounced
                            ↓
                          delayed  → (Resend retries automatically)
                            ↓ (eventually)
                       delivered | bounced

          pending → failed  (Resend API throws → releaseSendSlot → status deleted)
```

**State transition rule (webhook handler):** Only apply forward transitions. Enum ordering: `pending < sent < delayed < delivered`; `bounced` is terminal. Never regress `delivered` → `delayed`.

---

## 4. API Semantics

| Endpoint | Method | Auth | Response |
|----------|--------|------|----------|
| `/grading/email-pdf` | POST | AuthGuard | **200** (sync, idempotent). Keep 200. 202 requires polling that was removed with BullMQ. |
| `/grading/pdf/:submissionId/signed-url` | GET | AuthGuard | **200** `{ url: string, expiresAt: string }` \| **404** (no send record) \| **410** (S3 object expired) |
| `/webhooks/resend` | POST | None (Svix sig) | **200** always (prevent Resend retry storm on 4xx/5xx) |

**Why 200 not 202 for email-pdf:**
- Sync path already works; client gets immediate error feedback
- 202 requires a polling endpoint — removed with BullMQ queue
- The S3 upload + Resend call in sequence is typically <2s; well within HTTP timeout
- If Resend SLA degrades, add timeout + async fallback then, not now

---

## 5. Failure Modes & Mitigations

| Failure | HTTP Code | State After | Mitigation |
|---------|-----------|-------------|------------|
| S3 upload fails | 502 | Nothing written | No send slot reserved; client can retry; safe |
| Resend API fails | 502 | `releaseSendSlot` deletes pending row | Client retries; S3 key re-used if row existed |
| Resend rate limit (own) | 502 (map to) | send slot released | daily cap still enforces 3/day |
| Daily cap exhausted (own) | 429 + Retry-After | daily counter untouched | Already implemented |
| Webhook arrives for unknown messageId | 200 (no-op) | — | Log + return 200; don't fail Resend delivery |
| Webhook out-of-order | 200 | Forward-only transition | `delivered` after `delayed` is correct; no regression |
| Hard bounce (email.bounced Permanent) | — | status=bounced | Log; future sends to same email blocked until user updates in Clerk |
| S3 object deleted/expired before download | 410 Gone | send log intact | Webhook already confirmed delivery; 410 is correct |
| PDF size >8MB (already guarded) | 413 | — | Existing check; no S3 write attempted |
| Svix signature invalid | 400 | — | No DB writes; log attempt |
| Concurrent duplicate request | 200 (idempotent) | pending (first wins) | Existing Mongo unique index races handled |
| Resend webhook replay | 200 (idempotent) | No change if already delivered | Use `svix-id` as idempotency key on webhook handler |

---

## 6. Implementation Details

### 6.1 S3 Integration (additive to existing service)

`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (add presigner dep):

```typescript
// grading-email.service.ts additions
private async uploadPdfToS3(userId: string, submissionId: string, buffer: Buffer): Promise<string> {
  const key = `grading-pdfs/${userId}/${submissionId}/${ulid()}.pdf`;
  await this.s3.send(new PutObjectCommand({
    Bucket: this.bucket,
    Key: key,
    Body: buffer,
    ContentType: 'application/pdf',
    ServerSideEncryption: 'AES256',
  }));
  return key;
}

async getSignedDownloadUrl(userId: string, submissionId: string): Promise<{ url: string; expiresAt: string }> {
  // ownership check first (reuse assertOwnership)
  const record = await this.sentLog.findOne({ userId, submissionId, s3Key: { $ne: null } });
  if (!record) throw new NotFoundException(...);
  
  const url = await getSignedUrl(
    this.s3,
    new GetObjectCommand({
      Bucket: record.s3Bucket,
      Key: record.s3Key,
      ResponseContentDisposition: `attachment; filename="${this.buildFilename(record.mode, record.createdAt.toISOString())}"`,
    }),
    { expiresIn: 900 } // 15 min
  );
  const expiresAt = new Date(Date.now() + 900_000).toISOString();
  return { url, expiresAt };
}
```

**S3 bucket policy (infrastructure):**
- `Block all public access: true`
- IAM: API instance role has `s3:PutObject`, `s3:GetObject` on `grading-pdfs/*`
- S3 lifecycle: `grading-pdfs/*` → `Expiration: 90 days`
- SSE-S3 (AES-256) is default and free; no KMS needed at this scale

**Object key pattern:** `grading-pdfs/{userId}/{submissionId}/{ulid}.pdf`
- `userId` prefix enables cost attribution per user
- `submissionId` enables lookup without scanning
- `ulid` prevents key collision on re-uploads (rare but safe)

### 6.2 Resend Webhook Verification

```typescript
// main.ts — one-line change
const app = await NestFactory.create(AppModule, { rawBody: true });
```

```typescript
// resend-webhook.controller.ts (new)
@Controller('webhooks')
export class ResendWebhookController {
  @Post('resend')
  @HttpCode(HttpStatus.OK)
  async handleResendWebhook(@Req() req: RawBodyRequest<Request>): Promise<void> {
    const wh = new Webhook(this.configService.get('RESEND_WEBHOOK_SECRET'));
    let event: ResendWebhookEvent;
    try {
      event = wh.verify(req.rawBody.toString('utf8'), req.headers as Record<string, string>);
    } catch {
      throw new BadRequestException('Invalid webhook signature');
    }
    // Use svix-id for idempotency
    await this.webhookService.handleEvent(req.headers['svix-id'] as string, event);
  }
}
```

**Events to handle:**

| Event | Action |
|-------|--------|
| `email.delivered` | `status = 'delivered'`; log |
| `email.bounced` (Permanent) | `status = 'bounced'`; store `bounceType`, `bounceSubType`; log warn |
| `email.bounced` (Temporary) | `status = 'delayed'`; log; Resend retries automatically |
| `email.delivery_delayed` | `status = 'delayed'`; log |
| `email.failed` | `status = 'failed'`; log error |
| `email.sent` | no-op (Resend confirms send; we already track via `messageId`) |
| others | no-op; 200 |

**Lookup:** `grading_email_sends` by `messageId` index (sparse). Event payload has `data.email_id` (Resend's internal ID = our `messageId`).

**Svix idempotency:** Store `svixId` on webhook row; skip if already processed (`{ svixId: 1 }` sparse index).

### 6.3 Async Queue (when needed — not now)

Pattern using existing primitives (no BullMQ, no new Redis):

```typescript
// MongoDB-backed job queue: findOneAndUpdate atomic claim
@Interval(10_000) // @nestjs/schedule already loaded
async processPendingPdfJobs(): Promise<void> {
  const job = await this.jobsCollection.findOneAndUpdate(
    { 
      type: 'grading-pdf-email',
      status: 'queued', 
      attempts: { $lt: 3 },
      processAt: { $lte: new Date() }
    },
    { $set: { status: 'processing', startedAt: new Date() }, $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, returnDocument: 'after' }
  );
  if (!job) return;
  // process; update status on completion/failure
}
```

**When to activate:** Only when (a) batch/scheduled sends with no client tab open are required, OR (b) Resend latency consistently causes HTTP timeouts. Current scale: neither applies.

---

## 7. Retention & Security

### Retention
| Store | TTL | Mechanism |
|-------|-----|-----------|
| S3 PDFs | 90 days | S3 lifecycle rule on `grading-pdfs/*` prefix |
| `grading_email_sends` | 90 days | MongoDB TTL index on `expiresAt` field |
| `grading_email_daily_counters` | 2 days | Can add TTL index on `dateKey` (low priority) |

### Security checklist
- [ ] S3 bucket: block all public access
- [ ] Object keys not guessable (include userId + submissionId prefix)
- [ ] Presigned URLs: 15-minute TTL; `ResponseContentDisposition: attachment`
- [ ] Webhook endpoint: Svix signature verification before any DB write
- [ ] `rawBody: true` test: confirm existing JSON + multipart endpoints unaffected
- [ ] Webhook secret stored in env var (`RESEND_WEBHOOK_SECRET`); never logged
- [ ] No logging of raw webhook payload body (contains email addresses)
- [ ] S3 keys not exposed in API error messages

---

## 8. Tests

### Unit (per service method)

```
GradingEmailService
  ✓ uploadPdfToS3: S3 PutObject called with correct key and ContentType
  ✓ sendGradingPdfEmail: S3 uploaded before Resend called
  ✓ sendGradingPdfEmail: if S3 fails → 502, no send slot reserved
  ✓ sendGradingPdfEmail: if Resend fails → slot released, S3 key stored in send log
  ✓ getSignedDownloadUrl: returns presigned URL for known s3Key
  ✓ getSignedDownloadUrl: 404 if no send record
  ✓ getSignedDownloadUrl: 404 if s3Key is null (sent before S3 added)

ResendWebhookService
  ✓ handleEvent: invalid svix sig → throws (controller maps to 400)
  ✓ handleEvent: email.delivered → status updated to 'delivered'
  ✓ handleEvent: email.bounced Permanent → status updated to 'bounced', bounceType stored
  ✓ handleEvent: duplicate svixId → no-op (idempotent)
  ✓ handleEvent: unknown messageId → no-op, no error thrown
  ✓ handleEvent: backward state transition rejected (delivered → delayed = no-op)
```

### Integration (existing test patterns)
```
POST /grading/email-pdf → 200 (mock S3 + Resend, verify s3Key in send log)
POST /grading/email-pdf × 4 same day → 429 with Retry-After header
GET /grading/pdf/:submissionId/signed-url → 200 with url + expiresAt
GET /grading/pdf/:submissionId/signed-url for other user → 404
POST /webhooks/resend with bad sig → 400
POST /webhooks/resend email.delivered → send log status=delivered
```

---

## 9. Rollout / Backward Compatibility

**Phase A — S3 persistence (no API contract change)**
- `s3Key`, `s3Bucket`, `expiresAt` nullable; old docs without them still work
- Download endpoint returns 404 for old send records (s3Key is null) — acceptable
- No client change needed

**Phase B — Webhook handler (additive endpoint)**
- Add `rawBody: true` to `main.ts` — test existing multipart + JSON routes first
- New `POST /webhooks/resend` endpoint
- Register webhook in Resend dashboard pointing to `https://api.writebuddy.vn/webhooks/resend`
- Add `RESEND_WEBHOOK_SECRET` to env

**Phase C — TTL indexes (non-breaking)**
- Sparse index; existing docs without `expiresAt` are excluded from TTL scan
- Backfill `expiresAt = createdAt + 90 days` on existing records (one-off script)

**Breaking risk: none.** All changes are additive. Existing `/grading/email-pdf` contract and response shape unchanged.

---

## 10. Trade-off Matrix

| Option | Infrastructure | Durability | Complexity | Fit |
|--------|---------------|------------|------------|-----|
| Current sync + S3 + webhook | S3 bucket only (cheap) | High (S3 + Mongo) | Low | ✅ Recommended |
| Async queue (Mongo-backed, no BullMQ) | None new | High | Medium | Only if batch sends needed |
| Async queue (BullMQ re-added) | Redis already present | High | Medium | ❌ Explicitly rejected |
| Headless Chromium server render | +~300MB Docker image | High | High | ❌ Spike rejected, use client render |
| Cloudflare R2 instead of S3 | R2 bucket | High | Same as S3 | Alternative if S3 egress cost matters |

---

## Unresolved Questions

1. **AWS credentials**: Does the VPS deployment have an IAM role or access key configured? `@aws-sdk/client-s3` is installed but not live-connected in the API. Confirm before implementing S3 path.
2. **`rawBody: true` regression**: Enabling rawBody in NestJS bootstrap must be tested against existing multipart endpoints (`POST /grading/from-file`, `POST /grading/email-pdf`) to confirm no side effects.
3. **Svix idempotency key storage**: Whether to add a `svix_webhook_events` collection (dedupe store) or inline `svixId` on the send log. The inline approach is simpler but couples the two; separate collection is cleaner at the cost of a second write.
4. **S3 region**: VPS is likely in a region close to Vietnam (Singapore `ap-southeast-1`). S3 bucket should match for latency. Confirm or use Cloudflare R2 as zero-egress alternative.
5. **Bounce suppression UX**: When `email.bounced (Permanent)`, should the UI notify the user that their email is invalid? Currently no mechanism exists. Requires a `GET /user/email-status` endpoint or a push notification path.
