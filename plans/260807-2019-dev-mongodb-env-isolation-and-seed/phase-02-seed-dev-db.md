---
phase: 2
title: "Seed dev DB từ dump prod"
status: pending
priority: P1
effort: "30m"
dependencies: [1]
---

# Phase 2: Seed dev DB từ dump prod

## Overview
Restore full dump prod hiện có (`dump/ielts_writing_ai_grader`, đã sẵn trong repo)
vào cụm dev bằng `mongorestore`, nguyên trạng (không ẩn danh).

## Requirements
- Functional: Cụm dev chứa đủ tất cả collection + document từ dump prod.
- Non-functional: Idempotent-safe; backup cụm dev trước nếu đã có data.

## Architecture
Nguồn: `dump/ielts_writing_ai_grader/*.bson` (mongodump prod, ToolVersion 100.16.1,
ServerVersion 8.0.24 theo `dump/prelude.json`). Đích: cụm dev `krt7zvl`, DB
`ielts_writing_ai_grader`. Tool `mongorestore`/`mongosh` đã có ở `/opt/homebrew/bin`.

## Related Code Files
- Read-only nguồn: `dump/ielts_writing_ai_grader/` (20+ collection gồm users, essays,
  orders, transactions, subscriptions, writing_questions, drill_*, vocabulary_cache...).
- Không tạo file code mới; chỉ chạy lệnh CLI. (Không đưa URI vào lịch sử shell dạng
  plaintext nếu tránh được — dùng biến shell tạm.)

## Implementation Steps
1. Lấy URI dev vào biến shell tạm (không hardcode vào lệnh lưu history):
   `read -rs DEV_URI` rồi dán URI cụm dev.
2. **Backup dev trước** (nếu cụm dev đã có data cũ):
   `mongodump --uri "$DEV_URI" --db ielts_writing_ai_grader --out "dump/dev-backup-$(date +%Y%m%d-%H%M%S)"`
3. Restore full dump prod vào dev:
   `mongorestore --uri "$DEV_URI" --nsInclude "ielts_writing_ai_grader.*" --drop dump/`
   - `--drop`: xóa collection đích trước khi nạp để khớp đúng dump (tránh trộn data cũ).
   - Nếu tên DB đích khác nguồn: thêm `--nsFrom "ielts_writing_ai_grader.*" --nsTo "<dbdev>.*"`.
4. Verify số lượng: so `mongosh "$DEV_URI"` → `db.getCollectionNames()` +
   `db.<coll>.countDocuments()` với số record trong dump (dùng vài collection chính:
   users, essays, writing_questions, orders).
5. `unset DEV_URI`.

## Success Criteria
- [ ] `mongorestore` kết thúc không lỗi, log báo đủ collection.
- [ ] `db.getCollectionNames()` trên cụm dev khớp danh sách trong `dump/ielts_writing_ai_grader/`.
- [ ] Count vài collection chính khớp dump.
- [ ] Backup dev (nếu có data cũ) đã tạo trước khi `--drop`.

## Risk Assessment
- **Rủi ro cao — trỏ nhầm URI prod khi restore `--drop`:** sẽ xóa/đè prod.
  *Signal:* `$DEV_URI` chứa `dgl4ceu`. *Response:* echo host của `$DEV_URI` (không lộ
  pass) xác nhận là `krt7zvl` NGAY trước khi chạy `--drop`.
- **Rủi ro:** version mismatch dump 8.0.24 vs Atlas dev. *Mitigation:* mongorestore
  tương thích ngược; nếu lỗi index → dùng `--noIndexRestore` rồi rebuild.
- **Giả định:** dump trong repo là bản prod đầy đủ & mới đủ dùng. Nếu stale → dump
  lại từ prod trước (ngoài scope, hỏi user).
