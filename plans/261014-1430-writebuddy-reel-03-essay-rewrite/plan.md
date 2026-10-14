---
status: completed
blockedBy: none
---

# WriteBuddy Reel #3: Full-Essay Rewrite & 10 Collocations (16:9 Master + 9:16 Vertical Reel Edition)

Project: `assets/videos/2026-10-14-writebuddy-reel-03-essay-rewrite/`
Vertical Reel Edition: `assets/videos/2026-10-14-writebuddy-reel-03-essay-rewrite-9x16/` (rendered into `assets/videos/2026-10-14-writebuddy-reel-03-essay-rewrite/renders/`)
Campaign source: `plans/261014-1300-facebook-weekly-challenge-marketing-plan/phase-02-reels-production-and-publishing.md` (Reel #3)
Facts source: `plans/reports/facts-261010-1925-writebuddy-intro-video.md` (F1, F3, F4, F7, F8, F10, F11, F12, F13, F14)

## Outcome

- **Master (`16x9`):** 1920×1080, 30 fps, ~27–28 s motion-graphic video in `glass-keynote` style (124 BPM, energy 3).
- **Vertical Reel (`9x16`):** 1080×1920, 30 fps edition via `html[data-ratio="9x16"]` re-layout (`scripts/reframe.py --ratio 9x16`), with Top Hook Banner and safe-zone layout (y=220..1460, captions at `--cap-bottom: 440px`) ready to publish as Facebook Reel #3 (3/3).
- **Arc / Hook / Ending:** `pas` · `pain_point` · `signature_outro`.
- **Beat Map (5 scenes):**
  1. `s01-hook` (`hook`, `WIDE` · `push_in`): Bài của bạn vs. Bài mẫu chung chung với cầu nối đứt quãng — *"Đọc bao nhiêu bài mẫu IELTS vẫn bí từ lúc tự viết? Vì bài mẫu thì chung chung, chẳng dựa trên bài của bạn."*
  2. `s02-rewrite` (`comparison`, `MEDIUM` · `parallax`, cut-in `CLOSE` on `"nâng"`, DROP 1): Zoom-through vào WriteBuddy "So sánh & Cải thiện" — lật từ Bài gốc (6.0) sang Bản viết lại ("TỪ BÀI CỦA BẠN", giữ ý tưởng gốc, cụm nâng cấp gạch chân xanh, Overall 6.0 → 7.0 + 4 thanh tiêu chí TR/CC/LR/GRA).
  3. `s03-collocations` (`ui-demo`, `MEDIUM` · `pan`): "Bài viết hoàn thiện" + "Từ vựng & Cụm từ nổi bật" — 10 Collocations học thuật tô sáng ngay trong bài viết lại kèm phiên âm IPA và nghĩa tiếng Việt.
  4. `s04-practice` (`feature`, `WIDE` · `pull_out`): Gõ bài hoặc tải Ảnh, PDF, Word + Full Test 60 phút (Task 1 + Task 2, Task 2 · hệ số 2).
  5. `s05-outro` (`outro`, `MEDIUM` · `static`): Wordmark WriteBuddy + dải 4 tiêu chí + chip "Miễn phí · không giới hạn lượt chấm" + CTA "Follow kênh & bình luận BAND7" + `writebuddy.io.vn` + chữ ký "WriteBuddy".

## Constraints & Non-Goals

- Every on-screen label traces to `plans/reports/facts-261010-1925-writebuddy-intro-video.md`.
- No unverified numbers (no "100 bài mẫu", no latency seconds, no prices, no "no sign-up").
- Adjacent scenes never share a camera move (`push_in` → `parallax` → `pan` → `pull_out` → `static`) or transition (`zoom` → `up` → `iris` → `fade`).
- Both 16:9 master and 9:16 vertical edition must pass `hyperframes lint`, `hyperframes check`, `verify-arrangement.py` (±2 ms), `measure-mix-balance.py` (4–6 dB under speech), `ffprobe`, `ebur128` (≈ −14 LUFS, peak ≤ −1 dBFS), and `blackdetect` (no black segments outside fades).

## Phases

| # | Phase | Owner | Status |
|---|---|---|---|
| 1 | Facts report update, script (`data/script.json`), scaffold & plan | controller | done |
| 2 | Creative direction brief (`data/direction.md`) | controller (single-session degrade) | done |
| 3 | Audio pipeline: VO (`multix`), alignment, music arrangement, timeline & mix | controller (single-session degrade) | done |
| 4 | Composition `index.html` (16:9 + 9:16 CSS re-layout), lint/check, draft render & contact sheets | controller (single-session degrade) | done |
| 5 | Taste review on contact sheets & snapshots (2 rounds: revise, ship) | controller (single-session degrade) | done |
| 6 | Final renders (16:9 master + 9:16 Reel edition), remux, social encode, Done-when verification | controller | done |

## Result (verified 2026-10-14)

- **Master 16:9 (`renders/writebuddy-reel-03-essay-rewrite.mp4`):** H.264 1920×1080, 30 fps, AAC 48 kHz stereo, `31.90 s` (957 frames), 23 MB; integrated loudness `-14.0 LUFS`, true peak `-1.4 dBFS`, LRA `1.9 LU`; `blackdetect` 0 segments outside initial 0.13 s fade-in.
- **Master 16:9 Social (`renders/writebuddy-reel-03-essay-rewrite-social.mp4`):** 9.9 MB, SSIM `0.9963` vs master.
- **Vertical Reel 9:16 (`renders/writebuddy-reel-03-essay-rewrite-9x16.mp4`):** H.264 1080×1920, 30 fps, AAC 48 kHz stereo, `31.90 s` (957 frames), 19 MB; integrated loudness `-14.0 LUFS`, true peak `-1.4 dBFS`, LRA `1.9 LU`; `blackdetect` 0 black segments.
- **Vertical Reel 9:16 Social (`renders/writebuddy-reel-03-essay-rewrite-9x16-social.mp4`):** 8.3 MB, SSIM `0.9967` vs 9:16 master.
- **Audio & Timing Checks:** `verify-arrangement.py` 7/7 segments within `±0.5 ms` (`+0.0` to `+0.5 ms`); `measure-mix-balance.py` music sits `4.9 dB` under speech (`-23.3 dB` under speech vs `-18.4 dB` voice); `build-timeline.mjs` 0 warnings.
- **Layout & Contrast Checks:** `hyperframes lint` 0 errors, `hyperframes check` passed on both `16x9` (`201/201` WCAG AA, 0 layout errors/warnings) and `9x16` (`227/227` WCAG AA, 0 layout errors/warnings); `reframe.py --ratio 9x16` 0 warnings.

## Unresolved questions

1. **Thời lượng (`31.90 s` so với mốc gợi ý `20–28 s` trong Phase 02):** Đã rút gọn câu đầu của `s05-outro` thành hiển thị hình ảnh và tăng `TEMPO = 1.12` để kéo thời lượng từ `38.90 s` về `31.90 s` mà vẫn giữ đủ 5 phân cảnh (Hook, Rewrite, 10 Collocations, Full Test 60 phút, CTA). Bạn muốn giữ bản `31.90 s` đầy đủ này hay lược bỏ bớt cảnh `s04-practice` để xuống dưới `26 s`?
2. **Giới hạn quota Gemini TTS free-tier (10 requests/ngày):** 3 phân cảnh mới (`s01-hook`, `s03-collocations`, `s04-practice`) đã sinh giọng `Puck` mới qua `gemini-3.1-flash-tts-preview`; 2 phân cảnh (`s02-rewrite`, `s05-outro`) tái sử dụng file giọng `Puck` từ `v3` do chạm trần quota ngày (~17h nữa reset). Khi quota reset, bạn có muốn thu lại câu VO riêng cho `s05-outro` đọc trực tiếp từ khóa `"Follow kênh và bình luận BAND7"` không?
3. **Chế độ đánh giá (Single-session degrade):** Subagent runtime báo `Error: No model selected`, nên bước Direction và Taste Review được thực hiện tuần tự trong phiên chính theo quy tắc degrade của `references/orchestration.md`.
