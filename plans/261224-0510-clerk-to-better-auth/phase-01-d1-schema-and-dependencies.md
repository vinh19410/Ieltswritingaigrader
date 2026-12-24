---
phase: 1
title: "Schema D1 và gói phụ thuộc"
status: done
depends_on: []
---

# Pha 1 — Schema D1 và gói phụ thuộc

## Mục tiêu

D1 có năm bảng `auth_*`, `clerk_id` thành `auth_user_id`, bảng xếp hạng đọc danh tính từ `auth_users`, webhook Clerk biến mất. Kết thúc pha, typecheck và test vẫn xanh; xác thực token vẫn là Clerk cho tới pha 2.

## Chuẩn bị

`node_modules` **chưa được cài** trong worktree này. Chạy trước và ghi lại kết quả nền:

```bash
cd /data/projects/wt-better-auth && pnpm install --frozen-lockfile
pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/domain build && pnpm --filter @writebuddy/db-d1 build
pnpm --filter @writebuddy/api-worker test      # ghi số test PASS/FAIL trước khi sửa
```

Tôi chưa chạy được bộ test nền này. Nếu có test đỏ sẵn, báo Chief trước khi sửa.

## File Ownership

**Tạo**
- `packages/db-d1/src/schema/auth.ts`
- `packages/db-d1/drizzle/0001_better_auth.sql`, `packages/db-d1/drizzle/meta/0001_snapshot.json`
- `apps/api-worker/test/auth-migration.test.ts`

**Sửa**
- `packages/db-d1/src/schema/core.ts` (dòng 20: đổi cột; dòng 80–90: xoá `leaderboardUserIdentities`)
- `packages/db-d1/src/schema/index.ts` (thêm `export * from './auth.js'`)
- `packages/db-d1/drizzle/meta/_journal.json`
- `packages/db-d1/test/utc-timestamp.test.ts` (41, 44)
- `packages/contracts/src/admin-users-contracts.ts` (42), `packages/contracts/test/admin-users-contracts.test.ts` (56)
- `apps/api-worker/src/services/admin-users-plans-sql.ts` (14, 38, 40, 46)
- `apps/api-worker/src/services/lazy-subscription.ts` (68)
- `apps/api-worker/src/services/subscription-service.ts` (118)
- `apps/api-worker/src/services/payment-activation.ts` (47, 51)
- `apps/api-worker/src/services/leaderboard-sql.ts` (156, 183)
- `apps/api-worker/src/index.ts` (32, 67), `src/env.ts` (24), `src/types.ts` (`ClerkWebhookVerifier`, `verifyClerkWebhook`)
- `apps/api-worker/test/`: `d1-poc.test.ts`, `lazy-expiry.test.ts`, `leaderboard-sql.test.ts`, `payment-concurrency.test.ts`, `payment-state-machine.test.ts`, `payment-test-helpers.ts`, `subscription-routes.test.ts`, `test-helpers.ts`
- `apps/api-worker/package.json`, `apps/web/package.json`, `pnpm-lock.yaml`

**Xoá**
- `apps/api-worker/src/routes/webhooks/clerk-webhook.ts`, `apps/api-worker/test/clerk-webhook.test.ts`

**Không đụng:** `packages/domain/src/shared/clerk-user-created.schema.ts` và `apps/api/**` (API VPS còn dùng).

## Các bước

1. Thêm `"better-auth": "1.7.31"` (không có dấu `^`) vào `apps/api-worker` và `apps/web`; `pnpm install`. Không cần `@better-auth/drizzle-adapter`: `better-auth/adapters/drizzle` có sẵn.
2. Tạo `packages/db-d1/src/schema/auth.ts`:

```ts
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);

export const authUsers = sqliteTable('auth_users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  index('idx_auth_users_created_at').on(t.createdAt),
  check('chk_auth_users_created_at_utc24', utc24('created_at')),
  check('chk_auth_users_updated_at_utc24', utc24('updated_at')),
]);

export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  index('idx_auth_sessions_user_id').on(t.userId),
  check('chk_auth_sessions_expires_at_utc24', utc24('expires_at')),
]);

export const authAccounts = sqliteTable('auth_accounts', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: text('access_token_expires_at'),
  refreshTokenExpiresAt: text('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  index('idx_auth_accounts_user_id').on(t.userId),
  uniqueIndex('uq_auth_accounts_provider_account').on(t.providerId, t.accountId),
]);

export const authVerifications = sqliteTable('auth_verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  index('idx_auth_verifications_identifier').on(t.identifier),
  index('idx_auth_verifications_expires_at').on(t.expiresAt),
  check('chk_auth_verifications_expires_at_utc24', utc24('expires_at')),
]);

export const authRateLimits = sqliteTable('auth_rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: integer('reset_at').notNull(),   // cuối cửa sổ, epoch mili giây
}, (t) => [index('idx_auth_rate_limits_reset_at').on(t.resetAt)]);
```

   `0001` đã được sửa tại chỗ sau review (hai index, bảng rate limit) vì chưa chạy trên D1 remote nào. D1 local đã áp bản cũ thì chạy SQL ở mục Rollback rồi áp lại.

3. Trong `core.ts`: `authUserId: text('auth_user_id').notNull().unique()`; xoá `leaderboardUserIdentities`.
4. Sinh migration: `pnpm --filter @writebuddy/db-d1 exec drizzle-kit generate --name better_auth`. Lệnh **hỏi tương tác**:
   - 5 lần "Is auth_… table created or renamed": chọn **create** (Enter).
   - 1 lần "Is auth_user_id column in users table created or renamed": chọn **rename** từ `clerk_id` (mũi tên xuống, Enter).
5. Thêm ` STRICT` vào cuối cả năm `CREATE TABLE` (drizzle-kit không sinh, lint bắt buộc). Kiểm tra câu đầu là `ALTER TABLE users RENAME COLUMN`, **không** phải tạo bảng `users` mới.
6. Đổi `clerkId`/`clerk_id` → `authUserId`/`auth_user_id` ở các file trên. `ON CONFLICT(auth_user_id)` trong `payment-activation.ts`.
7. Hai câu SQL ở `leaderboard-sql.ts`: `LEFT JOIN auth_users i ON i.id = r.user_id`, chọn `i.name AS display_name, i.image AS avatar_url`. Giữ `LEFT JOIN` để hàng không có tài khoản vẫn hiện như cũ.
8. `universe: z.enum(['clerk', 'graded', 'registered'])`. **Giữ `'clerk'`** vì `apps/api` còn trả giá trị này.
9. Xoá route webhook và mọi tham chiếu. Test dùng bảng danh tính cũ chuyển sang chèn `auth_users`; helper dọn dữ liệu xoá `auth_users`.

## Tiêu chí nghiệm thu

- [ ] `auth-migration.test.ts`: chạy SQL ở mục Rollback, chèn một hàng `users` với `clerk_id`, gọi lại `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)`, đọc đúng ID và tier qua `auth_user_id`. Một test kiểm tra cả rollback lẫn migration; tôi đã chạy đúng kịch bản này ngoài repo và nó PASS.
- [ ] `git grep -n "clerk_id\|clerkId\|leaderboard_user_identities\|leaderboardUserIdentities" -- apps/api-worker packages/db-d1/src packages/db-d1/test` không còn kết quả.
- [ ] Bảng xếp hạng trả tên/ảnh từ `auth_users`; đổi `auth_users.name` thì kết quả SQL đổi theo.
- [ ] Số test PASS ≥ số nền trừ các test trong `clerk-webhook.test.ts`; không test nào đỏ thêm.

## Lệnh kiểm tra

```bash
node packages/db-d1/scripts/lint-d1-migrations.mjs
pnpm --filter @writebuddy/db-d1 test && pnpm --filter @writebuddy/contracts test
pnpm --filter @writebuddy/api-worker typecheck && pnpm --filter @writebuddy/api-worker test
pnpm --filter @writebuddy/api typecheck      # API VPS không được hỏng
```

## Failure modes

| Tình huống | Dấu hiệu | Xử lý |
| --- | --- | --- |
| Chọn nhầm "create" cho cột → mất dữ liệu `clerk_id` | SQL có `ADD COLUMN` hoặc dựng lại bảng `users` | Xoá ba file vừa sinh, sinh lại; test chèn dữ liệu trước `0001` sẽ bắt được |
| Quên STRICT | Lint đỏ | Thêm tay |
| Sót `ON CONFLICT(clerk_id)` trong SQL thô, TypeScript không bắt được | Kích hoạt thanh toán lỗi lúc chạy | `payment-state-machine.test.ts` và `payment-concurrency.test.ts` phải chạy thật nhánh upsert |
| Sửa contract làm hỏng `apps/api` | Typecheck `apps/api` đỏ | Chỉ **thêm** giá trị enum |

## Rollback

Trước khi áp lên Staging: `git revert`. Sau khi áp, chạy SQL ngược rồi deploy lại Worker cũ (đã chạy thử toàn bộ trên D1 cục bộ, kể cả áp lại `0001` sau đó). **Xoá mọi tài khoản Better Auth**, nên sao lưu trước:

```sql
DROP TABLE auth_sessions;
DROP TABLE auth_accounts;
DROP TABLE auth_verifications;
DROP TABLE auth_rate_limits;
DROP TABLE auth_users;
DROP INDEX idx_share_comments_commenter_user_id;
DROP INDEX users_auth_user_id_unique;
ALTER TABLE users RENAME COLUMN auth_user_id TO clerk_id;
CREATE UNIQUE INDEX users_clerk_id_unique ON users (clerk_id);
CREATE TABLE leaderboard_user_identities (
  user_id text PRIMARY KEY NOT NULL, display_name text, avatar_url text, updated_at text NOT NULL,
  CONSTRAINT chk_leaderboard_identities_updated_at_utc24 CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
) STRICT;
DELETE FROM d1_migrations WHERE name = '0001_better_auth.sql';
```

D1 local từng áp bản `0001` cũ, chưa có index `idx_share_comments_commenter_user_id`, thì bỏ qua dòng `DROP INDEX` của index đó.

Dữ liệu cũ của `leaderboard_user_identities` mất khi áp migration; pha 6 xuất bản sao lưu trước.
