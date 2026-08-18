# Kongming checkpoint — linked 3-tab regenerate

Date: 2026-08-17  
Mode: `--advice` after research + scout.

## Verdict

GO **A + P2 + 1 nút section (bỏ in-tab) + hiện khi cả 3 current + stop/resume từ bước fail**.

- CẤM B (mega POST). CẤM C (essay-only auto-deps).
- CẤM P3 never-force. P1 không chọn (cùng spend, thêm race).
- CẤM hybrid / giữ 3 in-tab cùng pipeline.
- Formal red-team 3 reviewer: NO-GO trừ khi plan nở API/job/SSE.

## Override 260815

User override **chỉ** action linked: UI được gửi `force=true` trên 3 POST của pipeline này. Không mở force cho caller khác. Giữ 1 surface / HTTP.

## Next risk

Published + pipeline đứt sau G: public `generateOnDemand` không force C → có thể persist essay neo G mới + C cũ. Confirm/toast là mitigation v1.

Reports: `researcher-01-linked-regenerate-orchestration.md`, `researcher-02-current-regenerate-ui-tests.md`, `scout-linked-3tab-regenerate.md`.
