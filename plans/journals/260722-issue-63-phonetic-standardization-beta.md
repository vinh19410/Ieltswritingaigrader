---
date: "2026-07-22"
issue: 63
status: "beta-ready"
target: "develop"
docs_impact: "major"
---

# Issue 63 — Chuẩn hóa phonetic, beta ready

## Context

Issue #63 thống nhất trường phát âm public/runtime thành `phonetic`, chuẩn hóa đúng một cặp `/.../`, và thay disclaimer điểm số. Đây là bản ghi lịch sử ship beta; source of truth là docs và code hiện hành.

## What happened

- Thêm shared phonetic contract cho vocabulary và collocation rewrite; raw/wrapped/double-wrapped đều về dạng canonical, giá trị rỗng fail closed.
- Vocabulary prompt, seed, cache lookup và replay rewrite dùng `phonetic`; cache malformed bị từ chối thay vì leak shape lưu trữ.
- Thêm migration cache một lần: dry-run mặc định, `--apply --confirm-db`, CAS từng document, full post-check, backup/restore Compose documented. Không gọi model.
- Đồng bộ disclaimer advisory trên score UI, locale PDF, PDF fallback và Terms; bỏ wording nguồn AI.
- Docs architecture/runbook/codebase summary cập nhật theo contract và rollout mới.

## Decisions

- Chỉ giữ một field runtime/public là `phonetic`; không giữ fallback `ipa` lâu dài. Adapter migration là ngoại lệ maintenance cô lập.
- Canonical output luôn có đúng một slash pair; internal notation không bị sửa.
- Migration dùng preflight + CAS per-document và rerun được sau conflict/interruption, thay vì phụ thuộc một transaction deployment chưa được xác minh.
- Beta target là `develop`. Production migration và production deploy không nằm trong ship này.

## Verification

- Reviewer fixes đã được đưa vào: raw cache vẫn giữ original values để self-repair persist đúng; migration post-check re-scan toàn collection; malformed cache fail closed; backup command chạy đúng trong Compose MongoDB.
- `pnpm run test:ci`: pass — contracts 31, API 166, web 109.
- Build/typecheck Turbo: 8/8 pass.
- Compiled migration help command pass.

## Reflection

Đổi tên field nhỏ nhưng có nhiều boundary: prompt, persisted cache, replay, public API và operator workflow. Shared transform chỉ an toàn khi không làm mất raw input trước bước quyết định persistence; migration cũng chỉ an toàn khi completion được kiểm tra lại trên trạng thái DB sau apply.

## Next

- Mở beta PR vào `develop` theo flow hiện hành.
- Trước strict production API deploy: dừng writers, backup `vocabulary_cache`, dry-run, apply với DB confirmation, post-check, smoke lookup/rewrite, rồi mở traffic.
- Không chạy production migration trong beta ship này.

## Unresolved Questions

None.
