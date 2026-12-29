# Nghiên cứu Kỹ thuật 2026: Cloudflare D1, Drizzle ORM, Testing & Bulk ETL cho `apps/api` (OD-1: D1 Ngay Từ Đầu)

- **Ngày kiểm chứng tài liệu:** 2026-12-19
- **Phạm vi:** Nghiên cứu chuyên sâu tầng dữ liệu **Cloudflare D1 + Drizzle ORM + `@cloudflare/vitest-plugin` + Time Travel + Bulk ETL MongoDB (`mongo:7`) → D1 + tích hợp Offline CLI/GitHub Actions**, phục vụ quyết định **OD-1 (dùng D1 ngay từ đầu, tạm dừng 4 cron job)** trong kế hoạch rewrite `apps/api` sang Hono v4 trên Cloudflare Workers.
- **Lưu ý phạm vi:** Không lặp lại các nội dung nền tảng Hono v4, Cloudflare Workflows, Queues, R2 và giới hạn Workers isolate 128 MB đã được kiểm chứng trong [hono-workers-platform-research.md](file:///data/projects/Ieltswritingaigrader/plans/261219-0454-backend-api-hono-workers-rewrite/reports/hono-workers-platform-research.md).

---

## Kết luận & Khuyến nghị Chính (Executive Summary)

1. **D1 + Drizzle ORM đáp ứng tốt bài toán WriteBuddy ở quy mô MVP–Growth (2026) nếu tuân thủ 4 ràng buộc cứng:**
   - Bật **Read Replication** kết hợp **Sessions API (`env.DB.withSession(bookmark)`)** và lan truyền bookmark qua header/cookie cho các luồng ghi-rồi-đọc (nộp bài, thanh toán SePay, cập nhật quota, đổi cài đặt).
   - Thiết kế bảng dùng **`STRICT`**, tận dụng **`INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING`** cho atomic quota và daily email counters trong 1 round-trip duy nhất thay vì transaction nhiều bước.
   - Bắt buộc **chunk mọi bulk insert** theo công thức `chunkSize = Math.floor(100 / columnCount)` (giới hạn cứng **100 bound parameters/query**) và gom nhiều câu SQL vào **`db.batch()`** để đảm bảo atomicity và tiết kiệm hạn mức 1,000 queries/invocation.
   - Tách cột hay filter/index ra cột quan hệ chuẩn; chỉ lưu payload lồng sâu (`grading_results`, `writing_questions`) trong cột JSON `TEXT`, kiểm soát kích thước bản ghi **< 2 MB/row** và dùng **Generated Columns (`STORED`/`VIRTUAL`) + Index** khi cần lọc theo thuộc tính trong JSON.
2. **Chiến lược Migration & Testing (2026):**
   - Dùng `drizzle-kit generate` để sinh SQL migration và **`wrangler d1 migrations apply <DB> --remote`** để thực thi (an toàn hơn `drizzle-kit push` trên production).
   - Dùng gói mới **`@cloudflare/vitest-plugin`** (đã chính thức thay thế `@cloudflare/vitest-pool-workers`): nạp file SQL bằng `readD1Migrations` (từ `@cloudflare/vitest-plugin`) trong `vitest.config.ts` và chạy `applyD1Migrations` (từ `cloudflare:test`) trong `beforeAll` / `beforeEach`.
3. **Cutover & ETL MongoDB → D1:**
   - **Khuyến nghị dùng `wrangler d1 execute <DB> --remote --file=<chunk>.sql` (hoặc `/import` API)** thay vì bắn từng query qua D1 REST `/query` API: tránh hoàn toàn trần rate limit toàn cục 1,200 req/5 phút của Cloudflare REST API, nhập vài chục nghìn dòng chỉ mất **vài chục giây đến vài phút**, hỗ trợ file tới **5 GiB** (nhưng phải chia câu SQL **< 100 KB**, loại bỏ hoàn toàn `BEGIN TRANSACTION`/`COMMIT` và đặt `PRAGMA defer_foreign_keys = ON;`).
   - Trước và ngay sau cutover, luôn lấy Time Travel bookmark (`wrangler d1 time-travel info`) và xuất snapshot `.sql` (`wrangler d1 export --remote`) để có đường lùi kép (PITR 30 ngày trên Workers Paid + cold backup).
4. **Offline CLI & GitHub Actions (`crawl-youpass`, `import:writing-questions`, `prewarm:*`, `grading-evals`):**
   - **Khuyến nghị gọi Admin API Worker** (bảo vệ bằng service token/secret + `crypto.subtle.timingSafeEqual` hoặc Cloudflare Access Service Token) cho mọi thao tác nghiệp vụ ghi dữ liệu từ CLI/GitHub Actions — thay vì cấp token D1 HTTP API trực tiếp. Cách này giữ schema coupling bằng 0, tái sử dụng validation Zod v4 + business logic (R2 image upload, idempotency) và thu nhỏ blast radius bảo mật. Chỉ dùng D1 HTTP API / Wrangler cho ops/ETL một lần và migration CI.

---

## 1. Cloudflare D1 2026 Runtime & Read Replication

### 1.1. Read Replication & Sessions API (`env.DB.withSession()`)
- **Cơ chế (Độ tin cậy: Cao — Cloudflare D1 Docs):** Khi bật Read Replication, Cloudflare phân phối các read-only replica gần người dùng cuối trên toàn cầu. Vì đồng bộ từ primary sang replica là **bất đồng bộ (asynchronous)**, truy vấn đọc trực tiếp từ `env.DB` có nguy cơ đọc dữ liệu cũ (stale read) ngay sau một lệnh ghi.
- **Sessions API & Bookmark Propagation:**
  - `env.DB.withSession(constraintOrBookmark)` tạo một phiên có **sequential consistency**: mọi lệnh ghi tự động định tuyến về Primary và cập nhật bookmark nội bộ của session; các lệnh đọc tiếp theo trên replica sẽ chờ replica bắt kịp tối thiểu tới bookmark đó.
  - Tham số khởi tạo hợp lệ:
    - `"first-unconstrained"`: cho phép truy vấn đầu tiên chạy trên replica gần nhất (ưu tiên độ trễ thấp cho endpoint chỉ đọc).
    - `"first-primary"`: ép truy vấn đầu tiên đi thẳng về Primary (dùng cho webhook thanh toán SePay/Clerk hoặc luồng cần dữ liệu tươi tuyệt đối khi client chưa gửi bookmark).
    - `<bookmark-string>`: chuỗi opaque có thể so sánh thứ tự từ điển (lexicographically sortable) từ phiên trước.
  - Sau khi xử lý request, gọi `session.getBookmark()` và trả về cho client qua HTTP header (ví dụ `x-d1-bookmark`) hoặc cookie (`HttpOnly; SameSite=Lax`) để `apps/web` gửi kèm lại trong request kế tiếp → đảm bảo **read-your-own-writes** ngay cả khi request kế tiếp chạm PoP Cloudflare khác.
- **Tương thích với Drizzle ORM:**
  - `drizzle-orm/d1` nhận đối tượng có giao diện `prepare()` và `batch()`, nên về mặt runtime có thể truyền trực tiếp `const db = drizzle(session, { schema })`.
  - **Lưu ý TypeScript:** Tùy phiên bản `drizzle-orm` cụ thể, kiểu `D1DatabaseSession` có thể cần ép kiểu nhẹ (`drizzle(session as unknown as D1Database, { schema })`) nếu type definition chưa cập nhật kịp kiểu session mới của `@cloudflare/workers-types`.

```ts
// Hono middleware mẫu cho D1 Sessions API + Drizzle
app.use('*', async (c, next) => {
  const incomingBookmark = c.req.header('x-d1-bookmark') ?? 'first-unconstrained';
  const session = c.env.DB.withSession(incomingBookmark);
  c.set('d1Session', session);
  c.set('db', drizzle(session as unknown as D1Database, { schema }));
  await next();
  const nextBookmark = session.getBookmark();
  if (nextBookmark) c.header('x-d1-bookmark', nextBookmark);
});
```

### 1.2. Giới hạn Thực tế Cloudflare D1 (Workers Paid — Kiểm chứng 2026-12-19)

| Thông số | Giới hạn Workers Paid | Giới hạn Free | Tác động trực tiếp lên WriteBuddy |
| :--- | :--- | :--- | :--- |
| **Dung lượng tối đa / DB** | **10 GB** | 500 MB | Dư dả cho 23 bảng WriteBuddy (vài chục–vài trăm MB); ảnh/PDF lưu trên R2 |
| **Kích thước 1 row / string / BLOB** | **2,000,000 bytes (2 MB)** | 2 MB | Phải kiểm tra kích thước max của `grading_results` và `writing_questions` (không lưu base64 ảnh trong D1) |
| **Bound parameters / query** | **100** | 100 | **Ràng buộc quan trọng nhất với Drizzle:** bulk insert phải chunk theo `floor(100 / cols)` |
| **Độ dài tối đa 1 câu SQL** | **100,000 bytes (100 KB)** | 100 KB | Không gom quá nhiều dòng inline literal vào 1 câu `INSERT` trong file ETL |
| **Số cột tối đa / bảng & kết quả** | **100 cột** | 100 cột | Các bảng WriteBuddy nên giữ < 30 cột; metadata lồng sâu đưa vào cột JSON |
| **Số dòng tối đa / bảng** | **Không giới hạn** (theo trần 10 GB) | Theo trần 500 MB | Không bị giới hạn row count cứng |
| **Kích thước kết quả / query** | **50 MB** (vượt quá báo lỗi response size) | 50 MB | Luôn phân trang (`LIMIT/OFFSET` hoặc cursor pagination) cho mọi danh sách |
| **Số lượng query / Worker invocation** | **1,000 queries** | 50 queries | **`db.batch([...])` chỉ tính là 1 query** bất kể số statement bên trong |
| **Timeout / query** | **30 giây** | 30 giây | Đảm bảo mọi truy vấn phổ biến có index phù hợp |
| **File import tối đa (`/import` & `--file`)** | **5 GiB** | 5 GiB | Dư sức chứa toàn bộ dump ETL của WriteBuddy |

### 1.3. SQLite Features trên D1: `STRICT`, `RETURNING`, Atomic Upsert, JSON & Generated Columns
- **Phiên bản SQLite:** D1 bám sát các bản SQLite hiện đại (3.46+ tùy `compatibility_date`).
- **Bảng `STRICT`:** Cloudflare khuyến nghị khai báo `STRICT` cho bảng mới để ngăn SQLite ép kiểu ngầm (type affinity) gây lệch dữ liệu giữa JS/TS và DB. Có thể kiểm tra bằng `PRAGMA table_list`. *(Lưu ý: `drizzle-kit` chưa luôn tự sinh hậu tố `STRICT` cho mọi bảng — cần kiểm tra file SQL sinh ra hoặc bổ sung ở migration nếu áp dụng chuẩn `STRICT`.)*
- **`RETURNING` & `INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING`:**
  - D1 hỗ trợ đầy đủ `RETURNING` trên `INSERT`, `UPDATE`, `DELETE` và mệnh đề `ON CONFLICT (...) DO UPDATE SET ... WHERE ... RETURNING ...`.
  - Đây là mẫu chuẩn **Compare-And-Swap nguyên tử trong 1 round-trip** cho 2 điểm nóng tranh chấp của WriteBuddy:
    1. **Trừ/cấp Quota chấm bài (`quotas`):**
       ```sql
       UPDATE user_quotas
       SET remaining_credits = remaining_credits - 1, updated_at = ?1
       WHERE user_id = ?2 AND remaining_credits >= 1
       RETURNING remaining_credits;
       ```
       Nếu kết quả rỗng (`0 rows`) → hết quota, không cần `SELECT` trước rồi `UPDATE` (loại bỏ race condition).
    2. **Bộ đếm giới hạn email theo ngày (`email_daily_counters`):**
       ```sql
       INSERT INTO email_daily_counters (date_key, sent_count, updated_at)
       VALUES (?1, 1, ?2)
       ON CONFLICT (date_key) DO UPDATE
       SET sent_count = email_daily_counters.sent_count + 1, updated_at = excluded.updated_at
       WHERE email_daily_counters.sent_count < ?3
       RETURNING sent_count;
       ```
       Nếu trả về 1 dòng → được phép gửi email; nếu rỗng → đã chạm trần ngày `?3`.
- **`json_extract`, Generated Columns & Index trên JSON:**
  - D1 tích hợp sẵn SQLite JSON extension (`json_extract`, `json_each`, `json_quote`, toán tử `->` / `->>`).
  - Hỗ trợ cả **Generated Columns `VIRTUAL`** (tính khi đọc, không tốn storage) và **`STORED`** (tính khi ghi, đọc nhanh hơn), đồng thời **hỗ trợ tạo `CREATE INDEX` trực tiếp trên generated column**:
    ```sql
    ALTER TABLE grading_results
    ADD COLUMN overall_band REAL GENERATED ALWAYS AS (json_extract(result_json, '$.overallBand')) STORED;
    CREATE INDEX idx_grading_results_overall_band ON grading_results(overall_band);
    ```
  - **Khuyến nghị thiết kế:** Với các cột cốt lõi truy vấn thường xuyên (`user_id`, `task_type`, `band_score`, `status`, `created_at`), vẫn nên lưu thành **cột thường** để tường minh với Drizzle schema; chỉ dùng generated column + index cho các thuộc tính phụ phát sinh sau trong JSON.

### 1.4. `db.batch()` Atomicity
- **Cơ chế:** `env.DB.batch([...])` (và `db.batch([...])` trong Drizzle) gom nhiều câu SQL vào **1 round-trip** và chạy tuần tự trong **1 implicit SQLite transaction**. Nếu bất kỳ câu nào lỗi, **toàn bộ batch bị rollback nguyên tử**.
- **Ràng buộc:** D1 **cấm** các lệnh quản lý transaction tường minh (`BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`). Do đó không dùng `db.transaction(async (tx) => ...)` kiểu interactive nhiều vòng `await` trên D1; mọi ghi liên kết nhiều bảng (ví dụ: ghi `payments` + cộng `user_quotas` + ghi `quota_ledger`) phải gom thành 1 lời gọi `db.batch([...])`.

### 1.5. Bắt lỗi `UNIQUE constraint failed` (`SQLITE_CONSTRAINT_UNIQUE`) Thực tế trên D1 + Drizzle
- **Hành vi thực tế (Độ tin cậy: Cao — Cloudflare D1 Docs & Drizzle ORM issue/docs):**
  - Tại tầng D1 runtime, lỗi vi phạm unique ném `Error` với thông điệp dạng: `D1_ERROR: UNIQUE constraint failed: users.email: SQLITE_CONSTRAINT` (hoặc `SQLITE_CONSTRAINT_UNIQUE` tùy bản SQLite/Miniflare local).
  - **Cạm bẫy quan trọng với Drizzle ORM (`drizzle-orm/d1`):** Drizzle bọc lỗi driver bên trong `DrizzleQueryError`, trong đó `err.message` chỉ chứa `"Failed query: INSERT INTO ...\nparams: ..."` còn thông điệp thật từ D1 nằm trong **`err.cause?.message`** (ở một số ngữ cảnh `db.batch()` hoặc driver cũ có thể nằm trực tiếp ở `err.message`).
- **Helper chuẩn khuyến nghị cho WriteBuddy (bắt cả 2 lớp an toàn):**
  ```ts
  import { DrizzleQueryError } from 'drizzle-orm';

  export function isD1UniqueConstraintError(err: unknown, columnHint?: string): boolean {
    const rawMsg =
      err instanceof DrizzleQueryError && err.cause instanceof Error
        ? `${err.message} ${err.cause.message}`
        : err instanceof Error
          ? `${err.message} ${(err.cause as Error | undefined)?.message ?? ''}`
          : String(err);

    const isUnique =
      rawMsg.includes('UNIQUE constraint failed') ||
      rawMsg.includes('SQLITE_CONSTRAINT_UNIQUE') ||
      rawMsg.includes('SQLITE_CONSTRAINT');

    return isUnique && (!columnHint || rawMsg.includes(columnHint));
  }
  ```
- **Best practice:** Với luồng idempotency (webhook SePay `transaction_id`, Clerk `svix_id`, crawl question `source_url`), ưu tiên dùng `.onConflictDoNothing()` + `.returning()` (nếu trả về 0 dòng = đã xử lý trước đó) thay vì dựa vào `try/catch` ngoại lệ.

---

## 2. Drizzle ORM (`drizzle-orm/d1`) + `drizzle-kit` + `@cloudflare/vitest-plugin` (2026)

### 2.1. Cấu hình `drizzle-kit` & Migration với `wrangler d1 migrations apply --remote`
- **Quy trình khuyến nghị (Production-safe):**
  1. Định nghĩa schema trong `apps/api/src/db/schema/*.ts` bằng `drizzle-orm/sqlite-core`.
  2. Chạy `npx drizzle-kit generate` để sinh file SQL migration vào thư mục `drizzle/` (commit vào Git để review).
  3. Thực thi migration bằng Wrangler CLI thay vì `drizzle-kit push` (vì Wrangler quản lý bảng tracking `d1_migrations`, tự chạy transaction và tích hợp tốt với CI/CD):
     - Local: `npx wrangler d1 migrations apply writebuddy-db --local`
     - Remote (Staging/Prod): `npx wrangler d1 migrations apply writebuddy-db --remote`
- **Lưu ý cấu trúc thư mục migration (`drizzle.config.ts` & `wrangler.jsonc`):**
  - `drizzle-kit` v0.3x xuất file phẳng (`drizzle/0000_init.sql`); các phiên bản mới hơn có thể xuất dạng thư mục lồng (`drizzle/0001_init/migration.sql`).
  - Trong `wrangler.jsonc`, khai báo rõ `migrations_dir` (và thêm `migrations_pattern: "drizzle/*/migration.sql"` nếu dùng layout thư mục lồng):
    ```jsonc
    {
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "writebuddy-db",
          "database_id": "<DATABASE_ID>",
          "migrations_dir": "drizzle"
        }
      ]
    }
    ```
  - Nếu cần dùng `drizzle-kit studio` / `introspect` trỏ tới D1 remote, cấu hình `driver: 'd1-http'` trong `drizzle.config.ts` với `accountId`, `databaseId`, `token` từ biến môi trường (nhưng **không** dùng `drizzle-kit migrate` song song với `wrangler d1 migrations apply` để tránh lệch 2 bảng tracking `__drizzle_migrations` vs `d1_migrations`).
- **Cảnh báo `PRAGMA foreign_keys = OFF` trong file SQL của Drizzle:** Khi alter table phức tạp, `drizzle-kit` thường chèn `PRAGMA foreign_keys = OFF;` — trên D1 nên kiểm tra kỹ hoặc chuyển sang `PRAGMA defer_foreign_keys = ON;` vì D1 tự bọc migration trong implicit transaction.

### 2.2. Chạy Migration trong `@cloudflare/vitest-plugin` (Cập nhật 2026)
- **Tên gói & hàm chính thức 2026 (Độ tin cậy: Cao — Cloudflare Workers Testing Docs):**
  - Gói **`@cloudflare/vitest-plugin`** đã chính thức thay thế `@cloudflare/vitest-pool-workers` (có codemod `npx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`).
  - **`cloudflareTest`** và **`readD1Migrations`** được import **trực tiếp từ root package `@cloudflare/vitest-plugin`** (không còn subpath `/config` như bản cũ).
  - **`applyD1Migrations`** được import từ **`cloudflare:test`**; `env` import từ `cloudflare:test` hoặc `cloudflare:workers`.
- **Cấu hình chuẩn `vitest.config.ts`:**
  ```ts
  import { defineConfig } from 'vitest/config';
  import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
  import path from 'node:path';

  export default defineConfig(async () => {
    const migrationsPath = path.join(__dirname, 'drizzle');
    const migrations = await readD1Migrations(migrationsPath);

    return {
      plugins: [
        cloudflareTest({
          wrangler: { configPath: './wrangler.jsonc' },
          miniflare: {
            bindings: { TEST_MIGRATIONS: migrations },
          },
        }),
      ],
      test: {
        setupFiles: ['./test/apply-migrations.ts'],
      },
    };
  });
  ```
- **File setup `test/apply-migrations.ts`:**
  ```ts
  import { applyD1Migrations, env } from 'cloudflare:test';
  import { beforeAll } from 'vitest';

  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  });
  ```
- Nhờ cơ chế cô lập storage của Miniflare/Vitest, mỗi file test nhận một D1 SQLite in-memory sạch, áp dụng đúng bộ migration thật của Drizzle mà không cần mock tầng SQL.

### 2.3. Chunk Bulk Insert Tuân Thủ Giới Hạn 100 Bound Params
- Mỗi cột trong 1 dòng `INSERT INTO t (c1, c2, ..., cK) VALUES (?, ?, ..., ?)` tiêu thụ `K` bound parameters. Vì D1 giới hạn cứng **100 bound parameters/query**, một bảng có 12 cột chỉ insert tối đa `Math.floor(100 / 12) = 8` dòng trong 1 câu `INSERT`!
- **Chiến lược chuẩn:**
  1. Tính `maxRowsPerStatement = Math.max(1, Math.floor(100 / columnCount))` (khuyến nghị đặt biên an toàn `90` thay vì `100` nếu câu query có thêm tham số trong `WHERE` / `ON CONFLICT`).
  2. Chia mảng records thành các chunk kích thước `maxRowsPerStatement`.
  3. Gom các câu `db.insert(table).values(chunk)` vào **`db.batch(statements)`** (mỗi batch ~20–50 statements, giữ tổng kích thước payload hợp lý) để chỉ tốn 1 round-trip và giữ tính nguyên tử:
     ```ts
     export async function batchInsertD1<T extends Record<string, unknown>>(
       db: DrizzleD1Database,
       table: SQLiteTable,
       rows: T[],
       columnCount: number,
       statementsPerBatch = 50,
     ) {
       if (rows.length === 0) return;
       const rowsPerStmt = Math.max(1, Math.floor(95 / columnCount));
       const stmts = [];
       for (let i = 0; i < rows.length; i += rowsPerStmt) {
         stmts.push(db.insert(table).values(rows.slice(i, i + rowsPerStmt)));
       }
       for (let i = 0; i < stmts.length; i += statementsPerBatch) {
         const slice = stmts.slice(i, i + statementsPerBatch);
         await db.batch(slice as [typeof slice[0], ...typeof slice]);
       }
     }
     ```

---

## 3. D1 Time Travel (PITR) & Backup/Restore

### 3.1. Cơ chế & Giới hạn Retention (Workers Paid 2026)
- **Mặc định bật sẵn:** Time Travel (Point-In-Time Recovery) được bật tự động cho mọi D1 database production, **không tính thêm phí lưu trữ** (Độ tin cậy: Cao — Cloudflare D1 Time Travel Docs).
- **Thời gian lưu lịch sử (Retention):**
  - **Workers Paid:** Tối đa **30 ngày** (độ phân giải tới từng phút / từng transaction bookmark).
  - **Workers Free:** Tối đa **7 ngày**.
- **Thuộc tính quan trọng khi Restore:**
  - `wrangler d1 time-travel restore` là thao tác **in-place** (ghi đè trực tiếp trạng thái DB hiện tại về bookmark/timestamp đích).
  - **Không xóa lịch sử tương lai:** Sau khi restore về quá khứ, các bookmark mới hơn vẫn được giữ nguyên — nếu restore nhầm vẫn có thể roll-forward lại bookmark ngay trước lúc restore.
  - **Lưu ý Read Replication:** Sau khi restore, các read replica sẽ tự đồng bộ lại theo trạng thái mới của primary (có thể có độ trễ ngắn); nên thông báo hoặc bật maintenance window ngắn nếu đang ở bước cutover.

### 3.2. Quy trình Chụp Bookmark & Backup Trước/Sau Big-Bang Cutover
1. **Trước khi chạy ETL / Cutover:**
   ```bash
   # 1. Lấy bookmark hiện tại (hoặc theo timestamp RFC3339 / Unix epoch)
   npx wrangler d1 time-travel info writebuddy-db --timestamp "$(date -u +%Y-%m-%dT%H:%M:%SZ)"

   # 2. Xuất logical backup .sql ra máy / lưu lên R2 backup bucket
   npx wrangler d1 export writebuddy-db --remote --output "./backups/pre-cutover-$(date -u +%Y%m%dT%H%M%SZ).sql"
   ```
   *(Các cờ hữu ích của `wrangler d1 export`: `--remote`, `--table <NAME>`, `--no-schema`, `--no-data`, và `--compatibility sqlite3_cli_only` nếu có bảng ảo FTS5).*
2. **Ngay sau khi ETL & Checksum Verification đạt 100% (trước khi mở traffic):**
   - Chạy lại `wrangler d1 time-travel info writebuddy-db` và lưu `POST_ETL_BOOKMARK` vào nhật ký release.
3. **Khi cần Rollback khẩn cấp:**
   ```bash
   npx wrangler d1 time-travel restore writebuddy-db --bookmark "<PRE_CUTOVER_BOOKMARK>"
   # hoặc theo mốc thời gian:
   npx wrangler d1 time-travel restore writebuddy-db --timestamp "2026-12-20T02:00:00Z"
   ```
- **Khuyến nghị bổ sung:** Vì Time Travel chỉ giữ 30 ngày và restore là in-place (không tách ra DB mới để đọc 1 vài dòng bị xóa nhầm), nên thiết lập cron/GitHub Action hằng tuần chạy `wrangler d1 export --remote` nén `.sql.gz` lưu vào R2 private bucket để làm cold backup dài hạn (> 30 ngày).

---

## 4. Chiến lược Bulk ETL MongoDB (`mongo:7`) → Cloudflare D1

### 4.1. So sánh Thực tế: `wrangler d1 execute --remote --file` (`/import`) vs D1 REST HTTP API (`/query`)

| Tiêu chí | `wrangler d1 execute --remote --file=...` (dùng `/import` API) | D1 REST HTTP API (`/accounts/{id}/d1/database/{db}/query`) |
| :--- | :--- | :--- |
| **Cơ chế hoạt động** | Upload file `.sql` lên R2 tạm (4 bước: init MD5 → PUT R2 → ingest → poll bookmark) rồi D1 nạp trực tiếp phía server | Gửi từng HTTP POST chứa SQL + `params` (JSON) qua Cloudflare API |
| **Giới hạn kích thước / payload** | File tối đa **5 GiB**; mỗi câu SQL bên trong **≤ 100 KB** | Response tối đa **50 MB**; mỗi câu **≤ 100 KB**, **≤ 100 bound params** |
| **Rate Limit** | Không đụng trần `/query` theo từng dòng; chỉ tốn vài API call cho mỗi file chunk | Bị giới hạn bởi **Cloudflare Global API Rate Limit: 1,200 req / 5 phút** (~4 req/giây) → rất dễ dính HTTP 429 |
| **Transaction & Foreign Keys** | **Cấm** `BEGIN TRANSACTION`/`COMMIT` trong file `.sql`. Hỗ trợ `PRAGMA defer_foreign_keys = ON;` ở đầu file | Mỗi request tự chạy implicit transaction; không giữ `PRAGMA` xuyên giữa các HTTP request |
| **Tốc độ ước tính (5k–50k dòng)** | **Rất nhanh:** ~10–30 giây cho 5k–10k dòng; ~1–3 phút cho 50k dòng (phụ thuộc kích thước JSON/row) | **Chậm:** Với bảng 10 cột (tối đa 10 dòng/req) và trần 4 req/s → 50k dòng tốn **~20–30 phút** (5,000 requests, chạm 429 liên tục) |
| **Độ phù hợp cho WriteBuddy ETL** | **KHUYẾN NGHỊ CHÍNH** (chia thành file theo bảng / chunk 5–20 MB) | Chỉ dùng cho script kiểm tra checksum (`SELECT COUNT(*)`) hoặc patch vài chục dòng lẻ |

> **Lưu ý về tốc độ ước tính:** Các mốc thời gian trên là ước tính dựa trên thông số giới hạn chính thức của Cloudflare (Global API rate limit 1,200 req/5 phút, giới hạn 100 params/query và cơ chế server-side ingestion của `/import`), chưa đo benchmark thực tế trên dataset production của WriteBuddy.

### 4.2. Kiến trúc Pipeline ETL Khuyến nghị (Idempotent + Checksum Verification)
1. **Bước 1 — Extract & Transform (Node.js script dùng `mongodb` v7):**
   - Đọc 23 collections từ MongoDB theo cursor ổn định (`sort({ _id: 1 })`), chuẩn hóa `ObjectId` → string 24 hex (hoặc UUID/ULID ánh xạ nhất quán qua bảng map), chuẩn hóa `Date` → ISO-8601 UTC string hoặc Unix ms integer, serialize subdocument sang JSON string.
   - **Pre-flight Gate (Bắt buộc):** Kiểm tra kích thước UTF-8 byte của từng dòng và từng cột JSON; **fail-fast** nếu có bất kỳ bản ghi nào vượt ngưỡng an toàn (ví dụ > 1.8 MB để chừa biên soạn dưới trần 2 MB/row của D1).
2. **Bước 2 — Sinh SQL Idempotent theo thứ tự Topological (Bảng cha trước, bảng con sau):**
   - Đầu mỗi file `.sql` đặt: `PRAGMA defer_foreign_keys = ON;` (và **tuyệt đối không** ghi `BEGIN TRANSACTION;` / `COMMIT;`).
   - Escape string SQLite chuẩn (nhân đôi dấu `'`, xử lý `\0` nếu có; dùng `X'...'` cho binary).
   - Mỗi câu `INSERT` dùng **`INSERT INTO <table> (...) VALUES (...) ON CONFLICT(id) DO UPDATE SET ...;`** (hoặc `INSERT OR REPLACE` nếu không có trigger/cascade xóa nhầm) để đảm bảo **idempotent 100%** — chạy lại file chunk bị lỗi mạng không gây trùng lặp hay hỏng dữ liệu.
   - Giữ mỗi câu `INSERT` đơn **< 80 KB** (an toàn dưới trần 100 KB; với bảng có JSON lớn như `grading_results`, mỗi dòng = 1 câu `INSERT` riêng) và chia mỗi file `.sql` khoảng **5–15 MB** để dễ retry từng phần.
3. **Bước 3 — Load vào D1:**
   - Chạy tuần tự `npx wrangler d1 execute writebuddy-db --remote --file=./etl-out/01_users.sql` (hoặc gọi thẳng 4 bước `/import` REST API có verify `ETag === MD5`).
4. **Bước 4 — Checksum & Reconciliation Verification (Bắt buộc trước khi chuyển traffic):**
   - **Tầng 1 (Row Count):** So sánh `countDocuments()` của từng collection MongoDB với `SELECT COUNT(*) FROM <table>` trên D1 (`--remote`).
   - **Tầng 2 (Aggregate Sanity):** So sánh tổng các cột tài chính/đếm trọng yếu (`SUM(amount_vnd)` bảng `payments`, `SUM(remaining_credits)` bảng `user_quotas`, `COUNT(DISTINCT user_id)`).
   - **Tầng 3 (Canonical Checksum):** Với mỗi bảng, xuất danh sách `(id, key_fields_hash)` đã sort theo `id` từ MongoDB và từ D1 (qua `wrangler d1 export` hoặc query phân trang), tính **SHA-256** toàn bảng hoặc theo bucket 1,000 dòng. Chỉ cho phép cutover khi **0 sai lệch (0 mismatch)** trên tất cả 23 bảng.

---

## 5. Tương tác Offline CLI / GitHub Actions (`crawl-youpass` & `grading-evals`) với D1

### 5.1. Hiện trạng Thực tế trong Repo (Đối chiếu `apps/api/package.json` & `src/`)
- **Lệnh CLI (`apps/api/src/commands/`):** Bao gồm `crawl:youpass-task1`, `crawl:youpass-task2`, `crawl:writing-questions`, `import:writing-questions`, `prewarm:sample-essay-framework`, `prewarm:writing-guide`, `prewarm:learning-content`. Hiện tại `import-writing-questions.command.ts` kết nối trực tiếp `MongoClient` qua `MONGODB_URI`. *(Ghi chú: workflow định kỳ `crawl-youpass.yml` đã từng được gỡ/tắt theo plan `261014-1301-disable-youpass-scheduled-crawl`, hiện `.github/workflows/` chỉ còn `deploy-api.yml` và `vps-maintenance.yml`; tuy nhiên nhóm lệnh CLI crawl/import/prewarm chạy thủ công hoặc qua GitHub Actions `workflow_dispatch` vẫn cần tương tác với D1).*
- **`grading-evals` (`apps/api/src/grading-evals/`):** Chủ yếu đọc fixture local + gọi OpenAI API + ghi báo cáo JSON/CSV local; chỉ có `call-writing-framework-surface.ts` import `ObjectId` từ `mongodb` (chỉ cần thay bằng string ID thuần khi bỏ `mongodb`, hầu như **không cần truy cập trực tiếp D1** trừ khi sau này muốn đẩy lịch sử eval lên DB).

### 5.2. So sánh 2 Kiến trúc Kết nối: D1 HTTP API Trực tiếp vs Admin API Worker

| Tiêu chí | Gọi Cloudflare D1 HTTP API trực tiếp (`/query`) | Gọi Admin API Worker (bảo vệ bằng Service Token / Secret) |
| :--- | :--- | :--- |
| **Bảo mật & Blast Radius** | **Rủi ro cao:** Token có quyền `D1:Edit` đọc/ghi/DROP toàn bộ bảng trong DB. Lộ token trong CI hoặc máy dev = toàn quyền trên dữ liệu user/payment | **An toàn cao:** Secret chỉ mở đúng vài endpoint nội bộ (`/internal/admin/writing-questions/upsert`, `/internal/admin/prewarm`), kiểm tra bằng `crypto.subtle.timingSafeEqual` (hoặc Cloudflare Access Service Token `CF-Access-Client-Id/Secret`) |
| **Coupling Schema** | **Chặt (Tight):** Script CLI/CI phải tự viết SQL hoặc phụ thuộc trực tiếp vào cấu trúc bảng D1; đổi cột ở `apps/api` dễ làm vỡ CLI | **Lỏng (Decoupled):** CLI chỉ gửi payload theo `@writebuddy/contracts` (Zod v4). Worker chịu trách nhiệm validate, map Drizzle schema, xử lý R2 image & idempotency |
| **Tốc độ & Rate Limit** | Dính **Cloudflare Global API rate limit (1,200 req/5 phút)** + 100 bound params/query; không dùng chung được R2 binding nội bộ | **Nhanh hơn:** Gọi trực tiếp Edge Worker, Worker chạy native D1 binding (`db.batch()` không dính Global REST API rate limit) + ghi R2 native |
| **Audit & Observability** | Khó truy vết logic nghiệp vụ, không qua Sentry/structured logging của ứng dụng | Toàn bộ thao tác được log tập trung, đo metric và capture lỗi qua `@sentry/cloudflare` |
| **Trường hợp ngoại lệ nên dùng** | Chỉ phù hợp cho **CI migration (`wrangler d1 migrations apply`)**, **ETL 1 lần (`wrangler d1 execute --file`)**, và **backup (`wrangler d1 export`)** | **KHUYẾN NGHỊ MẶC ĐỊNH** cho mọi CLI nghiệp vụ (`crawl-youpass`, `import:writing-questions`, `prewarm:*`) và GitHub Actions |

### 5.3. Thiết kế Bảo vệ Admin API Worker Khuyến nghị
- Tách prefix rõ ràng `/api/internal/*` (hoặc subdomain nội bộ), **tắt CORS** hoàn toàn cho prefix này.
- Xác thực 2 lớp (khuyến nghị):
  1. `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` (chuỗi ngẫu nhiên >= 32 bytes lưu trên Cloudflare Workers Secrets & GitHub Actions Secrets, so sánh qua SHA-256 + `crypto.subtle.timingSafeEqual`).
  2. (Tùy chọn nâng cao) Bọc thêm **Cloudflare Access Service Token** trên route `/api/internal/*` nếu muốn giới hạn ở tầng WAF/Edge trước khi chạm Worker.
- Thiết kế endpoint nhận mảng batch nhỏ (ví dụ 20–50 câu hỏi/request) và dùng `db.batch()` + `onConflictDoUpdate` bên trong Worker để vừa nhanh vừa idempotent.

---

## 6. Nguồn Tài liệu Chính thức (Kiểm chứng ngày 2026-12-19)

- Cloudflare D1 Limits: `https://developers.cloudflare.com/d1/platform/limits/`
- Cloudflare D1 Read Replication & Sessions API: `https://developers.cloudflare.com/d1/best-practices/read-replication/`
- Cloudflare D1 SQLite Compatibility (`STRICT`, `RETURNING`, `ON CONFLICT`, JSON, `PRAGMA defer_foreign_keys`, transaction restrictions): `https://developers.cloudflare.com/d1/sql-api/` và `https://developers.cloudflare.com/d1/worker-api/d1-database/`
- Cloudflare D1 Time Travel (PITR) & Wrangler Commands (`time-travel info/restore`, `export`, `migrations apply`, `execute --file`): `https://developers.cloudflare.com/d1/reference/time-travel/` và `https://developers.cloudflare.com/workers/wrangler/commands/#d1`
- Cloudflare D1 Import/Export & REST API (`/query`, `/raw`, `/import`, Global API Rate Limit 1,200 req/5 min): `https://developers.cloudflare.com/d1/best-practices/import-export-data/` và `https://developers.cloudflare.com/fundamentals/api/reference/limits/`
- Cloudflare Workers Vitest Integration (`@cloudflare/vitest-plugin`, `cloudflareTest`, `readD1Migrations`, `applyD1Migrations`): `https://developers.cloudflare.com/workers/testing/vitest-integration/`
- Drizzle ORM with Cloudflare D1 & `drizzle-kit` (`d1-http`, `db.batch()`, `DrizzleQueryError`): `https://orm.drizzle.team/docs/connect-cloudflare-d1` và `https://orm.drizzle.team/docs/batch-api`

---

## 7. Câu hỏi Mở cần `Planner (WriteBuddy)` / `WriteBuddy Chief` Chốt Trước Khi Triển Khai

1. **Kích thước bản ghi lớn nhất hiện có trên MongoDB Production:** Cần chạy 1 lệnh aggregation `bsonSize` trên production (đặc biệt `grading_results`, `writing_questions`, `ielts_writing_framework`) để xác nhận 100% document sau khi serialize JSON đều **< 2 MB** (trần cứng của D1). Nếu có document vượt 2 MB, phải tách phần thân lớn sang R2 trước khi ETL.
2. **Chiến lược Bookmark Propagation với `apps/web`:** `apps/web` sẽ đọc/gửi lại `x-d1-bookmark` qua custom header (cần mở `Access-Control-Expose-Headers: x-d1-bookmark` và `Access-Control-Allow-Headers: x-d1-bookmark` trong `hono/cors`) hay qua `HttpOnly` cookie? (Header dễ triển khai cho SPA + TanStack Query, không vướng cross-site cookie khi domain FE/API khác nhau).
3. **Maintenance Window cho Big-Bang Cutover:** Vì chọn OD-1 (D1 ngay từ đầu), không thể chạy Strangler Fig song song 2 DB. Cần chốt khung giờ bảo trì (ví dụ 15–30 phút lúc 02:00–03:00 giờ VN) để đóng băng ghi trên VPS MongoDB, chạy ETL + checksum 0 mismatch, chụp `POST_ETL_BOOKMARK` và chuyển DNS/Route sang Workers.
4. **Cơ chế xác thực cho Offline CLI (`crawl-youpass`, `prewarm:*`):** Dùng `INTERNAL_SERVICE_TOKEN` đơn giản trong Workers Secrets + GitHub Secrets ngay từ đầu, hay kết hợp thêm Cloudflare Access Service Token?
