---
phase: 2
title: "API Update + DB Migration"
status: pending
priority: P1
effort: "45min"
dependencies: [1]
---

# Phase 2: API Update + DB Migration

## Overview

Update all API-side references from `'student'` to `'premium'`, update email templates, and create a one-time DB migration script. **Run migration BEFORE deploying code** to avoid downtime for paying users.

## Related Code Files

- Modify: `apps/api/src/subscription/subscription.service.ts`
- Modify: `apps/api/src/payment/` (order creation, webhook handler)
- Modify: `apps/api/src/throttle/tier-aware-quota.guard.ts` — line 32: `tier === 'student'`
- Modify: `apps/api/src/throttle-config/throttle-config.service.ts` — `plan: 'student'` (3 occurrences)
- Modify: `apps/api/src/notification/email-templates.ts` — 4 "Student" occurrences in HTML
- Modify: `apps/api/src/notification/notification.service.ts` — line 69: email subject line
- Create: `apps/api/src/scripts/migrate-student-to-premium.ts`

## Implementation Steps

### Step A: Run migration FIRST (before code changes deploy)

1. Create and run migration script `apps/api/src/scripts/migrate-student-to-premium.ts`:
   ```typescript
   import { MongoClient } from 'mongodb';

   async function migrate() {
     const client = new MongoClient(process.env.MONGODB_URI!);
     await client.connect();
     const db = client.db();

     // Verify transactions collection schema first
     const sampleTx = await db.collection('transactions').findOne({});
     if (sampleTx && 'tier' in sampleTx) {
       const txResult = await db.collection('transactions').updateMany(
         { tier: 'student' },
         { $set: { tier: 'premium' } }
       );
       console.log(`transactions: updated ${txResult.modifiedCount} documents`);
     } else {
       console.log('transactions: no tier field found, skipping');
     }

     // Tier field in main collections
     const tierCollections = ['users', 'subscriptions', 'orders'];
     for (const col of tierCollections) {
       const result = await db.collection(col).updateMany(
         { tier: 'student' },
         { $set: { tier: 'premium' } }
       );
       console.log(`${col}: updated ${result.modifiedCount} documents`);
     }

     // Throttle config uses 'plan' field — check for duplicate before updating
     const existingPremium = await db.collection('throttle_config').findOne({ plan: 'premium' });
     if (!existingPremium) {
       const throttleResult = await db.collection('throttle_config').updateMany(
         { plan: 'student' },
         { $set: { plan: 'premium' } }
       );
       console.log(`throttle_config: updated ${throttleResult.modifiedCount} documents`);
     } else {
       console.log('throttle_config: premium doc already exists, skipping rename');
     }

     await client.close();
     console.log('Migration complete');
   }

   migrate().catch((err) => { console.error(err); process.exit(1); });
   ```

2. Run migration against production DB:
   ```bash
   MONGODB_URI="<prod-uri>" npx ts-node apps/api/src/scripts/migrate-student-to-premium.ts
   ```
   Verify each collection shows expected `modifiedCount`.

### Step B: Update API code

3. Grep all `'student'` references in `apps/api/src/`:
   ```bash
   grep -rn "'student'" apps/api/src/
   grep -rn '"student"' apps/api/src/
   grep -rn "Student" apps/api/src/
   ```

4. Update `subscription.service.ts`:
   - Replace all `'student'` tier references with `'premium'`
   - Check `activate()`, `downgradeExpired()`, `reconcileTierMismatch()`

5. Update payment service/controller:
   - Order creation tier validation: `'student'` → `'premium'`
   - Webhook handler: update if tier string used in confirmation logic

6. Update `apps/api/src/throttle/tier-aware-quota.guard.ts`:
   - Line 32: `tier === 'student'` → `tier === 'premium'`

7. Update `apps/api/src/throttle-config/throttle-config.service.ts`:
   - `DEFAULT_CONFIG.plan`: `'student'` → `'premium'`
   - `getConfig()` query: `{ plan: 'student' }` → `{ plan: 'premium' }`
   - `ensureDefaults()` query: `{ plan: 'student' }` → `{ plan: 'premium' }`

8. Update `apps/api/src/notification/email-templates.ts` — replace all 4 occurrences:
   - Line 18: `gói <strong>Student</strong>` → `gói <strong>Premium</strong>`
   - Line 21: `Student (${periodLabel})` → `Premium (${periodLabel})`
   - Line 42: `Gói Student sắp hết hạn` → `Gói Premium sắp hết hạn`
   - Line 43: `Gói Student của bạn` → `Gói Premium của bạn`

9. Update `apps/api/src/notification/notification.service.ts`:
   - Line 69: `subject: 'WriteBuddy — Gói Student sắp hết hạn'` → `'WriteBuddy — Gói Premium sắp hết hạn'`

10. Build API: `pnpm --filter=api exec tsc --noEmit`

## Risk Assessment

- **Deploy order (CRITICAL):** Run migration BEFORE deploying new code. Old code queries `tier: 'student'` in subscription logic but doesn't use tier string for quota checks directly — migration is safe to run against live DB with old code.
- If migration runs but deploy fails: DB has `'premium'` records, old code checks fail on subscription queries → treat as incident, roll back migration (reverse script: `'premium'` → `'student'`).
- `throttle_config` duplicate guard prevents duplicate-key errors if `ensureDefaults()` already fired.

## Success Criteria

- [ ] Migration script run successfully on production before code deploy
- [ ] Zero `'student'` string literals in `apps/api/src/` (except migration script source-value references)
- [ ] Email templates show "Premium" in payment receipt and renewal emails
- [ ] API builds without errors
- [ ] `throttle_config`, `users`, `subscriptions`, `orders` collections updated (verify with `findOne({ tier: 'student' })` returns null)
