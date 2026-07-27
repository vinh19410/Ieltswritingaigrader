# Debug: không nhận email sau chấm bài

Date: 2026-07-27  
Skill: ak-debug (Phase 1 — root cause investigation; **chưa fix**)

## Executive summary

**Root cause (prod) verified:** API production đang chạy **v0.0.25** (`commit` `9d66636b`, build 2026-07-22). Feature auto-email sau chấm (`autoSendAfterGrade`) chỉ có từ commit `2e455a31` (ship v0.0.31). Image v0.0.31 đã build+push nhưng **Deploy production bị skipped** vì workflow chỉ deploy khi `workflow_dispatch`.

Sau khi deploy code mới, vẫn cần `WEB_APP_ORIGIN=https://…` + Resend + email Clerk verified — thiếu origin → skip (warn).

## Flow

```
POST /grading | /grading/from-file | /grading/full-test
  → autoSendSingleReport / autoSendFullTestReport
  → void GradingEmailService.autoSendAfterGrade
  → NotificationService.getVerifiedPrimaryEmail + sendGradingReport (Resend)
```

Evidence: `apps/api/src/grading/grading.controller.ts:136,191,291-333`, `grading-email.service.ts:66-119`, `notification.service.ts:101-144`.

## Skip matrix (ranked)

| Rank | Cause | Log? | Where |
|------|--------|------|--------|
| 1 | `WEB_APP_ORIGIN` empty / unset / not `https://` | warn | `grading-email.service.ts:69-71,145-147` |
| 2 | Clerk primary email chưa `verified` | silent (null) | `notification.service.ts:105-106` → `:82-83` |
| 3 | Settings `emailGradingPdf === false` | silent | `:74-75` |
| 4 | Daily cap ≥ 3 (UTC day) | silent | `:80`, `:88-90` |
| 5 | Resend fail | error | `:104-109` |
| 6 | Full Test session persist fail | warn | controller `:283-286` |
| 7 | Idempotent / pending lock | silent | `:77`, `:86` |

Known ship risk: `plans/journals/260727-1200-official-ship-v0031-develop-main.md` — sau PDF removal, thiếu `WEB_APP_ORIGIN` = no PDF UI **và** no email.

## Runtime evidence (verified)

- Prod `/version`: **`version":"0.0.25"`**, `buildAt":"2026-07-22T04:46:57Z"`, `commit":"9d66636b…"`  
  → **không phải** image v0.0.31 vừa publish.
- Prod `/health`: uptime ~5.0 days — khớp container từ deploy ~2026-07-22.
- GitHub Actions `Deploy API` trên push `main`: chỉ `build_and_push`; job **Deploy production** chỉ chạy khi `workflow_dispatch` (`.github/workflows/deploy-api.yml:115-119`).
- Run v0.0.31 (`30238700090`, 2026-07-27): `build_and_push` success, **Deploy production = skipped**.
- Các run push gần đây (v0.0.30, PR merges) cũng **skipped** deploy.
- Manual `workflow_dispatch` gần nhất success: **2026-07-02**; các lần 07-09 / 07-21 bị cancelled.
- Commit prod `9d66636b`: **không có** `autoSendAfterGrade` / `GradingEmailService` (feature thêm sau, ship trong v0.0.31).
- Compose prod: `env_file: .env` — `WEB_APP_ORIGIN` chỉ thành blocker **sau** khi deploy code mới.

## Root cause (prod) — verified

**Production đang chạy API v0.0.25 (2026-07-22). Auto-email sau chấm bài chưa có trên runtime đó.**  
Image v0.0.31 đã push lên Docker Hub nhưng **chưa được workflow_dispatch deploy lên VPS**.

## Hypotheses phụ (sau khi đã deploy code mới)

1. **H1 (ops):** thiếu `WEB_APP_ORIGIN=https://…` → skip.  
2. **H2:** Clerk primary chưa verified.  
3. **H3:** Settings `emailGradingPdf` off.  
4. **H4:** Daily cap ≥ 3 UTC-day.  
5. **H5:** Resend lỗi.

## Recommended fix (ops — chưa chạy trong session này)

1. Confirm `/opt/writebuddy/.env` có `WEB_APP_ORIGIN=https://app.writebuddy.vn` (và `RESEND_*`).
2. `workflow_dispatch` Deploy API với `release_sha` = SHA image v0.0.31 đã publish + `confirm_database`.
3. Verify `/version` hiện đúng commit/version mới; chấm thử; kiểm tra inbox + API log.

## Unresolved

1. Báo cáo từ **prod** hay **local**? (prod RC đã rõ; local cần `.env` + https origin.)
2. Operator đã sẵn sàng dispatch deploy v0.0.31?
3. Sau deploy: `WEB_APP_ORIGIN` trên VPS đã set https chưa?
