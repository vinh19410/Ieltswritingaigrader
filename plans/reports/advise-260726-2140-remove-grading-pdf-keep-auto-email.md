# Advise: Remove grading PDF, keep auto-email → result deep-link

Date: 2026-07-26  
Repo: vinh19410/Ieltswritingaigrader  
Flags: `--github`

## Reframing (confirmed)

**Problem:** Grading PDF pipeline (client export, server `@react-pdf`, R2 `grading-pdfs/`, PDF email CTA/attachment) is surplus cost vs value. Keep report email: preference-gated auto-send, CTA into durable in-app result, cut ops, pull learners back.

**Requirements:**
1. Remove Export PDF + Email PDF student UI (result + Full Test).
2. Remove one-time auto-email prompt.
3. Keep Settings toggle `emailGradingPdf`; default `true` for new / missing field; preserve existing `false`.
4. When enabled + grade complete → auto email (idempotent); no manual send on result.
5. Keep email template structure; CTA → “Xem kết quả” → `{app}/submissions/{submissionId}` (Full Test: durable submission/session id).
6. Email has no PDF (no attach, no R2 `pdfUrl`).
7. Delete grading-PDF code/deps/env/docs; delete R2 `grading-pdfs/**` + PDF Mongo artifacts/jobs; do not touch sample-essay R2 or essay-upload PDF extraction.

**Goals:** Lower ops/complexity; keep notify + deep-link; respect prior opt-outs.

**Non-goals:** Offline substitute; Resend redesign; essay upload PDF; mass-flip `false` → `true`.

**Constraints:** Auth/ownership on `/submissions/$id`; soft-fail missing verified email; keep daily cap/idempotency unless changed later.

---

## 1. Verdict

Đúng hướng. Dual PDF path (client html2canvas+jspdf + server react-pdf+R2+jobs) là bề mặt lớn nhất so với usage; email đã là kênh notify thật. Cắt PDF + CTA vào `/submissions/$id` giảm ops rõ và khớp goal engagement. Rủi ro chính không phải “mất PDF” (đã chấp nhận) mà là **default-on + bỏ prompt** làm silent mail — chấp nhận được nếu Settings tắt rõ và soft-fail sạch.

## 2. What you should do

1. **Đổi contract email trước khi đập PDF:** `sendGradingReport` nhận `resultUrl` (https app), không còn `pdfUrl`/attachment bắt buộc. Template: đổi CTA copy + `href`; bỏ nhánh “PDF đính kèm”.
2. **Deep-link:** build `{WEB_APP_ORIGIN}/submissions/{submissionId}`. Single: submission vừa grade. Full Test: chọn submissionId bền đã dùng cho idempotency/email scope (scout: `resolveFullTestSubmissionId` / session) — không dùng `/results` ephemeral.
3. **Trigger gửi:** ưu tiên **server-side sau grade** khi settings bật (đọc `emailGradingPdf`, Clerk verified email, idempotent send). Bỏ client hook render PDF + `POST email-pdf` / `email-report` phụ thuộc PDF. Client chỉ còn toast soft-fail nếu API báo lỗi (tuỳ UX).
4. **Settings:** default create/read `emailGradingPdf: true` khi missing; **không** migration flip `false`. Xóa `emailGradingPdfPromptSeen` + prompt UI + i18n.
5. **UI:** gỡ Export PDF, Email PDF buttons, print-report stack, auto-email prompt; giữ toggle Settings (label đổi khỏi “PDF” → “Email kết quả chấm” hoặc tương đương).
6. **Delete PDF surface:** `apps/api/src/grading/pdf/**`, enqueue sau grade, `GRADING_PDF_*` env, contracts `grading-pdf-*`, web `grading-result-pdf-*` / `grading-server-pdf-client` / export button, deps `@react-pdf/renderer`, `html2canvas-pro`, `jspdf` (nếu chỉ phục vụ grading PDF), nest TTF asset.
7. **Data/ops:** list+delete R2 prefix `grading-pdfs/`; drop/stop using `grading_pdf_artifacts`, `grading_pdf_jobs` (và cleanup cron). Giữ `grading_email_*` nếu vẫn dùng cho idempotency/cap. Không đụng bucket objects ngoài prefix đó.
8. **Docs:** cập nhật `system-architecture` / `codebase-summary` / changelog — bỏ claim PDF export/server PDF; mô tả auto-email + result link.

## 3. What you shouldn't do

- Giữ “half PDF” (chỉ bỏ nút, còn R2/job) “cho an toàn” — trái confirmed clear-cut.
- Link email tới `/results` hoặc `/full-test/results` (Zustand/ephemeral).
- Mass-update user `emailGradingPdf: false` → `true`.
- Xóa nhầm essay file-extraction PDF hoặc sample-essay R2 (`R2_PUBLIC_URL` khác `GRADING_PDF_PUBLIC_URL`).
- Redesign template lớn / đổi provider trong cùng PR.
- Thêm offline substitute “cho đủ”.

## 4. What could be better / more efficient

1. **Server-only auto-email** (recommended) — một nơi, không client PDF race; effort vừa, impact cao.
2. Rename field `emailGradingPdf` → `emailGradingReport` trong cùng change (hoặc alias) — tránh nợ tên “Pdf”; effort nhỏ–vừa.
3. One-shot ops script `delete-prefix grading-pdfs/` + drop collections — tách PR ops nếu sợ blast radius; vẫn trong cùng ship window.
4. (Later) Unsubscribe link trong email footer → Settings — không block MVP cut.

## 5. My take and how to get there

**Recommended path:** one focused delivery (plan → cook), ordered:

1. Contract + template: `resultUrl` CTA “Xem kết quả”.
2. API: after successful grade, if settings enabled → send email (no PDF ensure).
3. Settings default `true` + remove prompt field/UI; rename toggle copy.
4. Web: delete PDF/export/email-button/auto-email-client-PDF paths; rely on server send (optional toast from grade response flag).
5. Remove API PDF module + env + contracts + deps.
6. Ops: purge R2 `grading-pdfs/**` + Mongo PDF collections.
7. Tests + docs; ship.

Giữ daily cap 3 + idempotent `{userId, submissionId|scopeId}` — tránh spam khi remount/retry.

## 6. Benefits

- Bỏ dual PDF pipeline + R2 grading storage/jobs.
- Email vẫn notify; CTA kéo user vào history result.
- Preference Settings rõ; tôn trọng opt-out cũ.
- Ít surface lỗi (html2canvas/font/R2/ensure wait).

## 7. Trade-offs

- Mất offline PDF (đã chấp nhận A).
- Default-on + no prompt → một số user nhận mail bất ngờ (cũ `false` vẫn an toàn; mới sẽ nhận).
- `/submissions/$id` cần login — guest/email mismatch không mở được (đúng ownership model hiện tại).
- Full Test deep-link phải map đúng submission/session — cần test kỹ hơn single.
- Tên field `emailGradingPdf` lệch nghĩa nếu chưa rename.

## 8. Work checklist & success metrics

### Work checklist

- [ ] Đổi email contract/template: `resultUrl`, CTA “Xem kết quả”, bỏ `pdfUrl`/attachment path
- [ ] Config `WEB_APP_ORIGIN` (hoặc tương đương) để build absolute submission URL
- [ ] Server auto-send sau grade khi `emailGradingPdf` effective true; giữ idempotency + daily cap + soft-fail
- [ ] Settings: default true khi missing; preserve stored false; remove promptSeen + prompt UI
- [ ] Gỡ student Export PDF + Email PDF buttons + client PDF/auto-email-PDF stack
- [ ] Xóa `apps/api/src/grading/pdf/**`, endpoints ensure/email-pdf/email-report PDF, enqueue hooks, `GRADING_PDF_*`
- [ ] Xóa contracts/deps/i18n/tests PDF grading; cập nhật docs evergreen
- [ ] Purge R2 `grading-pdfs/**` + Mongo PDF artifacts/jobs (không đụng object khác)
- [ ] E2E/manual: grade → mail → click → `/submissions/$id` (single + Full Test); Settings tắt → không gửi; user false cũ không bị flip

### Success metrics

- [ ] `rg` / typecheck: không còn grading PDF export path live (`grading-pdf`, `email-pdf`, `GRADING_PDF_`, export PDF CTA) trừ essay-upload extraction
- [ ] R2: 0 objects under `grading-pdfs/` sau purge
- [ ] Grade với settings on + verified email → đúng 1 email; CTA HTTPS tới `/submissions/{id}`; mở được result khi login owner
- [ ] Settings off → 0 email cho submission đó
- [ ] User doc `emailGradingPdf: false` pre-ship vẫn false sau deploy
- [ ] New user / missing field behaves as enabled (default true)
- [ ] `pnpm` focused tests for notification template + grading email + user-settings green; no regress essay PDF upload

## Interview decisions (sticky)

| Topic | Decision |
|-------|----------|
| Why | Ops simplicity + re-engagement (both) |
| Offline | Accept total loss; no substitute |
| Preference | Keep Settings; drop one-time prompt |
| Default | ON for new/missing; keep existing false |
| R2 | Delete `grading-pdfs/**` + Mongo PDF meta now |
| CTA URL | `/submissions/$submissionId` |

## Unresolved questions

None material — Full Test exact submissionId mapping verify in implement (use existing email/idempotency scope helpers).
