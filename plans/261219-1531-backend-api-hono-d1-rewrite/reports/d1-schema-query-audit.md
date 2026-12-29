# Báo cáo Kiểm toán Schema, Index, Aggregation & Lazy Expiry — Chuyển MongoDB → Cloudflare D1 (0 Cron)

> **Phạm vi:** Kiểm toán **chỉ đọc** trên `/data/projects/Ieltswritingaigrader` (không chỉnh sửa bất kỳ file mã nguồn nào), tổng hợp từ báo cáo của `Explore (WriteBuddy)` và đối chiếu trực tiếp phần `throttle.guard.ts`, nhóm CLI/offline và toán tử MongoDB đặc thù.

---

## 1. Bảng 23 Runtime MongoDB Collections, Index, TTL & Rủi ro 2 MB/row của D1

| Collection | Trường cốt lõi (lọc/sort/unique/FK) & Nested lớn | Index (nguồn) & TTL |
|---|---|---|
| `essays` | `userId`, `questionId` (hex str), `task`, `type`, `submittedAt`, `content`, `question`, `wordCount`, `questionSourceHash` | `{userId:1,submittedAt:-1}`, `{userId:1,questionId:1,submittedAt:-1}` sparse, `{questionId:1}` sparse (`ensure-indexes.service.ts:14-28`) |
| `grading_results` | `userId`, `essayId` (FK `ObjectId`, unique), `task`, `overallBand`, `gradedAt`; **Nested lớn**: `taskResponse`, `coherenceCohesion`, `lexicalResource`, `grammaticalRange`, `errors[]`, `paragraphFeedback`, `logicAnalysis`, `sentenceCorrections`, `vocabularyEnhancements`, rewrite cache | `{userId:1,gradedAt:-1}`, `{essayId:1}` unique, `{gradedAt:-1,userId:1}` (`ensure-indexes.service.ts:30-40`) |
| `writing_questions` | `contentHash` (unique), `task`, `status`, `sourceUrl`, `createdAt`, `updatedAt`; **Nested lớn (nguy cơ phình row)**: `rawPayload`, `writingGuide`, `collocationSuggestions`, `sampleEssayFrameworks` (map theo version), `visualInventory` | 5 idx tại `ensure-writing-question-indexes.ts:7-51`: `{contentHash:1}` unique, `{task:1,status:1}`, `{status:1,createdAt:-1}`, `{status:1,task:1,createdAt:-1,_id:-1}`, `{sourceUrl:1}` |
| `user_progress_stats` | `userId` (unique), `overallBand`, `lastUpdatedAt`; **Nested mảng**: `bandHistory` (cắt 100 cuối), `errorBreakdown`, `criterionErrorBreakdown`, `criteriaProgress` (5 cuối) | `{userId:1}` unique (`ensure-indexes.service.ts:54`) |
| `users` | `clerkId`, `tier`, `renewalReminderAt` | Không có index khai báo trong code (bắt buộc `UNIQUE(clerk_id)` trên D1) |
| `subscriptions` | `userId` (unique), `tier`, `period`, `status`, `startDate`, `endDate`, `autoRenew`, `lastReminderSent` | `{userId:1}` unique, `{status:1,endDate:1}` (`ensure-indexes.service.ts:72-78`) |
| `orders` | `orderCode` (unique), `userId`, `tier`, `period`, `amount`, `status`, `expiresAt`, `completedAt` | `{orderCode:1}` unique, `{userId:1,status:1}`, `{status:1,expiresAt:1}` (`ensure-indexes.service.ts:59-69`) |
| `transactions` | `sepayId` (unique), `userId`, `orderId` (FK `ObjectId`), `orderCode`, `amount`, `transactionDate` | `{userId:1,transactionDate:-1}`, `{sepayId:1}` unique, `{orderId:1}` (`ensure-indexes.service.ts:81-91`) |
| `user_daily_quotas` | `userId`, `date` (`YYYY-MM-DD`), `count`, `createdAt` | `{userId:1,date:1}` unique; **TTL** `{createdAt:1}` `expireAfterSeconds: 604800` (`quota.service.ts:22-26`) |
| `throttle_config` | `plan` (`'premium'`), `dailySoftCap`, `enabled`, `updatedAt` | Không có index khai báo (`throttle-config.service.ts:27`) |
| `user_settings` | `userId` (unique), `targetBand`, `emailGradingPdf`, onboarding flags | `{userId:1}` unique (`ensure-indexes.service.ts:50`) |
| `ai_usage_logs` | `userId`, `type`, `referenceId` (`ObjectId`), `model`, `promptTokens`, `completionTokens`, `totalTokens`, `createdAt`, `error` | `{userId:1,createdAt:-1}`, `{createdAt:-1,model:1}` (`ensure-indexes.service.ts:42-48`) |
| `telemetry_wait_events` | `createdAt`, event kind/metadata | `{createdAt:1}` **TTL** `expireAfterSeconds: 2592000` (`ensure-indexes.service.ts:128-131`) |
| `full_test_sessions` | `userId`, `task1SubmissionId`, `task2SubmissionId`, `createdAt` | `{userId:1,createdAt:-1}` (`full-test-session.service.ts:32`) |
| `grading_email_daily_counters` | `userId`, `dateKey`, `count` | `{userId:1,dateKey:1}` unique (`grading-email.service.ts:54`) |
| `grading_email_sends` | `userId`, `submissionId` (thực tế nhận `sendKey`), `status`, `createdAt` | `{userId:1,submissionId:1}` unique (`grading-email.service.ts:59`) |
| `submission_shares` | `shareToken` (unique), `submissionId` (unique), `userId` | `{shareToken:1}` unique, `{submissionId:1}` unique (`ensure-indexes.service.ts:104-110`) |
| `share_comments` | `shareId`, `createdAt`, nội dung comment | `{shareId:1,createdAt:-1}` (`ensure-indexes.service.ts:112`) |
| `feedback` | `userId`, `type`, `status`, `createdAt`, `processedAt`, `context` (JSON) | `{createdAt:-1}` (`ensure-indexes.service.ts:117` & `feedback.service.ts:64`) |
| `vocabulary_cache` | `word`, `direction`, dữ liệu tra từ | `{word:1,direction:1}` unique (`ensure-indexes.service.ts:94`) |
| `email_leads` | `email` (unique), `source`, `sources[]`, `submissionCount`, `createdAt` | `{email:1}` unique (`ensure-indexes.service.ts:99`) |
| `leaderboard_user_identities` | `_id`/`userId`, `displayName`, `avatarUrl` | Không có index khai báo (`leaderboard.service.ts:259`) |
| `crawl_runs` | `status`, `finishedAt`, `orphanCandidates[]`, stats | `{finishedAt:-1}` (`ensure-indexes.service.ts:124`) |

> **Lưu ý D1:** Thay TTL index (`user_daily_quotas` 7d, `telemetry_wait_events` 30d) bằng lọc `createdAt` / `date` hoặc dọn batch sau khi bật lại cron; đánh giá tách bảng cho `writing_questions` (learning content) & `grading_results` (errors/rewrite) để không chạm giới hạn 2 MB/row.

---

## 2. Chi tiết 6 `.aggregate()` Runtime & `tracking-stats.service.ts`

1. **`submissions/submission-query-helpers.ts:41`** (`listSubmissionsForUser`):
   - *Input:* `userId`, `page`, `limit`, `extraMatch`.
   - *Logic:* `$match` `essays` → `$sort {submittedAt:-1}` → `$skip/$limit` → `$lookup` `grading_results` (`_id = essayId`) → `$unwind` (left join) → `$project` (`substr(question,0,100)` + band điểm, mặc định `0`). Song song `countDocuments`.
   - *SQL hướng tới:* `LEFT JOIN grading_results ON grading_results.essay_id = essays.id`, `ORDER BY submitted_at DESC LIMIT ? OFFSET ?` + `SELECT COUNT(*)`.
2. **`admin/admin-users.service.ts:245`** (`listMongoFirst`):
   - *Input:* `page`, `limit`, `sort` (`lastGradedAt` | `overallBand`), `q` (lọc trước `filterIds` từ Clerk).
   - *Logic:* `$match userId IN filterIds` → `$sort {userId:1, gradedAt:-1}` → `$group` theo `userId` lấy `$first` (`overallBand`, `lastGradedAt`) → `$sort` theo `sortField DESC, _id ASC` → `$facet` đếm `total` + phân trang.
   - *SQL hướng tới:* Window `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY graded_at DESC)` lọc `rn = 1`, rồi `ORDER BY` + `LIMIT/OFFSET` + `COUNT(*) OVER()`.
3. **`admin/admin-users.service.ts:394`** (`loadLatestGrades`):
   - *Input:* `userIds[]`.
   - *Logic:* `$match userId IN userIds` → `$sort {userId:1, gradedAt:-1}` → `$group` lấy `$first` (`overallBand`, `lastGradedAt`).
   - *SQL hướng tới:* Tương tự mục 2 với `WHERE user_id IN (...)` và `rn = 1`.
4. **`leaderboard/leaderboard.service.ts:77`** + **`leaderboard-aggregation-builder.ts:17-112`** (`runAggregation`):
   - *Input:* `tab` (`highest_band` | `most_improved` | `most_active`), `period` (`weekly` 7d / `monthly` 30d / `all_time`), `task`, `skip`, `limit`.
   - *Logic:*
     - `highest_band`: `GROUP BY userId` (`MAX(overallBand)`, `COUNT(*) >= 3`), sort `maxBand DESC, totalSubmissions DESC`.
     - `most_improved`: sort `gradedAt ASC`, `GROUP BY userId` (`firstBand`, `lastBand`, `COUNT(*) >= 2`), `improvement = lastBand - firstBand >= 0`, sort `improvement DESC, totalSubmissions DESC`.
     - `most_active`: `overallBand >= 4.0`, `GROUP BY userId` (`COUNT(*) >= 3`), sort `totalSubmissions DESC`.
     - Cả 3 dùng `$facet` trả `data` (paged) + `total`.
   - *SQL hướng tới:* CTE `GROUP BY user_id HAVING ...` (với `most_improved` dùng `FIRST_VALUE`/`LAST_VALUE` window theo `graded_at ASC` kèm frame đầy đủ), phân trang + `COUNT(*)`.
5. **`leaderboard/leaderboard.service.ts:117`** (`getCurrentUserPosition` → `buildUserRankPipeline` L145-218):
   - *Input:* `userId`, `tab`, `period`, `task`.
   - *Logic:* Tính lại bảng xếp hạng user đủ điều kiện và tách `userData` của `userId` vs `higherCount`.
   - *SQL hướng tới:* `RANK()` / `ROW_NUMBER()` hoặc đếm trực tiếp số user vượt điểm/tie-break trên cùng CTE mục 4.
6. **`ai-usage-log/ai-usage-stats.service.ts:42`** (`getStats`):
   - *Input:* `from?`, `to?`, `model?`.
   - *Logic:* `$match` `createdAt` range + `model` → `$group` theo `{date: YYYY-MM-DD(createdAt), model}` tính `COUNT(*)`, `SUM(promptTokens)`, `SUM(completionTokens)`, `SUM(totalTokens)` → `$sort date DESC`, app map `computeCost` và cộng tổng.
   - *SQL hướng tới:* `SELECT strftime('%Y-%m-%d', created_at) AS date, model, COUNT(*), SUM(...) FROM ai_usage_logs WHERE ... GROUP BY date, model ORDER BY date DESC`.
7. **`tracking/tracking-stats.service.ts:51-189`** (`recompute`, `getProgress`):
   - *Input:* `userId` (trigger qua event `grading.completed` hoặc lazy khi `getProgress` chưa có doc).
   - *Logic:* Đọc toàn bộ `grading_results` của `userId` sort `gradedAt ASC`; tính `firstBand`, `overallBand`, `bandImprovement`, `bandHistory` (100 bài cuối), `errorBreakdown` (gộp `errors[].category` + trend), `criterionErrorBreakdown` (duyệt `errors[].examples[].criterion`), `errorReduction` (nửa đầu vs nửa sau), `criteriaProgress` (5 bài cuối), rồi upsert vào `user_progress_stats`.

---

## 3. Đọc/Ghi `users.tier`, `subscriptions`, `orders.expiresAt` & Thiết kế Lazy Expiry (0 Cron)

**4 cron job tạm dừng theo yêu cầu người dùng:**
- `expireOrders` (`scheduler/expire-orders.scheduler.ts:12-26`): đổi `orders` từ `pending` → `expired` khi `expiresAt <= now`.
- `handleExpiry` (`scheduler/subscription-lifecycle.scheduler.ts:18-27` → `subscription.service.ts:89-117`): tìm `subscriptions` `status IN ('active','cancelled')` & `endDate <= now` → set `status='expired'` và `users.tier='free'`.
- `handleReconcile` (`scheduler/subscription-lifecycle.scheduler.ts:62-70` → `subscription.service.ts:119-135`): đồng bộ `users.tier` theo `subscriptions` `active` còn hạn.
- `handleReminders` (`scheduler/subscription-lifecycle.scheduler.ts:30-60`): gửi mail nhắc gia hạn trước 3 ngày (tạm dừng gửi mail tự động).

**Điểm chạm thực tế đã đối chiếu trong code:**
- **`orders.expiresAt`:**
  - Ghi: `payment/payment.service.ts:45-55` (tạo order `now + 15m`).
  - Đọc/cập nhật: `payment.service.ts:72-94` (`getOrder`, `getOrderStatus` đọc raw `status`, chưa check `expiresAt`); `payment.service.ts:128-132` (`handleWebhook` chỉ lọc `status: 'pending'`, **chưa** kiểm tra `expiresAt > now`).
- **`subscriptions` & `users.tier`:**
  - Ghi: `subscription.service.ts:25-60` (`activate` upsert `subscriptions` `active` + `users.tier = tier`), `subscription.service.ts:75-87` (`toggleAutoRenew`, `cancel`), `subscription.service.ts:18-23` (`onModuleInit` gọi `reconcileTierMismatch`).
  - Đọc: `subscription.service.ts:62-73` (`getSubscription` trả thẳng `sub`, không check `endDate <= now`), `quota/quota.controller.ts:20-23` (đọc `users.tier` để chọn `dailySoftCap` hay `FREE_DAILY_GRADING_LIMIT`), `admin/admin-users.service.ts:364-386` (đọc `subscriptions` để hiển thị `plan`).
- **`apps/api/src/throttle/throttle.guard.ts:17-95` (đối chiếu trực tiếp):** hiện **không** đọc `users.tier`; đọc `throttle_config` (`dailySoftCap`, `enabled`) và trừ quota nguyên tử trong `user_daily_quotas` (`findOneAndUpdate` + `count <= maxExistingCount` + `$inc`). `grading.controller.ts` cũng chưa chặn theo `users.tier`.

---

## 4. Điểm chạm MongoDB của CLI/Offline & Toán tử MongoDB Đặc thù

### 4.1. Điểm chạm MongoDB nhóm CLI / Offline (đối chiếu trực tiếp bằng `rg`)

| Nhóm | `file:line` | Collection & Thao tác |
|---|---|---|
| `writing-question-importer/` | `create-mongodb-client.ts:13-25`, `run-writing-question-import.ts:4` | Khởi tạo & kết nối `MongoClient` |
| `writing-question-importer/` | `writing-question-repository.ts:1,26` | `writing_questions` — `bulkWrite` upsert theo `contentHash` |
| `writing-question-importer/` | `ensure-writing-question-indexes.ts:1` | Tạo 5 indexes trên `writing_questions` |
| `writing-question-crawler/` | `crawl-writing-questions.service.ts:9,85,242` | `crawl_runs` — `insertOne(summary)` |
| `writing-question-crawler/` | `find-orphan-candidates.ts:6,19,32` | `writing_questions` — đọc theo `sourceUrl` phát hiện drift |
| `commands/` | `import-writing-questions.command.ts:3,24` | Inject `MONGO_CLIENT` chạy lệnh import CLI |
| `grading-evals/` | `call-writing-framework-surface.ts:2` | Chỉ import `ObjectId` từ `mongodb` (**không** kết nối DB) |

### 4.2. Toán tử MongoDB đặc thù cần dịch sang SQLite/D1 (đối chiếu trực tiếp, ngoài `scripts/` & tests)
- **`$text`**: `0` vị trí.
- **`$elemMatch`**: `0` vị trí.
- **`$push`**: `0` vị trí.
- **`$regex`**: **`1` vị trí** — `admin/admin-writing-questions.service.ts:176` (`title` case-insensitive → dùng `LIKE ? COLLATE NOCASE` hoặc `LOWER(title) LIKE LOWER(?)`).
- **`$addToSet`**: **`1` vị trí** — `email-leads/email-leads.service.ts:16` (`sources` → tách bảng `email_lead_sources` hoặc JSON array dedupe khi upsert).
- **`$inc`**: **`4` vị trí atomic counter** — `quota/quota.service.ts:45`, `throttle/throttle.guard.ts:62`, `grading/grading-email.service.ts:210,228`, `email-leads/email-leads.service.ts:17` (chuyển sang `INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING`).
- **`$unset`**:
  - `writing_questions`: `collocationSuggestions` (`collocation.service.ts:198`), `writingGuide` (`writing-guide.service.ts:307`), `sampleEssayFrameworks.<version>` (`sample-essay-framework.service.ts:182,187`), và optional fields trong `admin-writing-questions.service.ts:267,298`.
  - `users`: `renewalReminderAt` (`notification/notification.service.ts:97`).
- **`$setOnInsert`**: `quota.service.ts:46`, `throttle.guard.ts:62`, `grading-email.service.ts:210`, `email-leads.service.ts:15`, `subscription.service.ts:48`, `writing-question-repository.ts:84`.
