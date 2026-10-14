# Plan: WriteBuddy Reel #2 — "Tại sao bài IELTS Writing của bạn chỉ có gạch đỏ mà không biết sửa sao?"

## Status
- **Status:** Completed
- **Date:** 2026-10-14
- **Project directory:** `assets/videos/2026-10-14-writebuddy-reel2-red-ink-feedback/`
- **Vertical 9:16 edition:** `assets/videos/2026-10-14-writebuddy-reel2-red-ink-feedback-9x16/`
- **Source spec:** [phase-02-reels-production-and-publishing.md](../261014-1300-facebook-weekly-challenge-marketing-plan/phase-02-reels-production-and-publishing.md)
- **Verified facts:** [facts-261010-1925-writebuddy-intro-video.md](../reports/facts-261010-1925-writebuddy-intro-video.md)

## Outcome & Scope
- **Topic:** Giải quyết nỗi đau bài IELTS Writing trả về chỉ có gạch đỏ không lời giải thích bằng WriteBuddy (chấm 4 tiêu chí + Overall, tô màu lỗi trực tiếp, gợi ý câu sửa và giải thích chi tiết bằng tiếng Việt).
- **Style:** `glass-keynote` (BPM 124, energy 3, indigo space, frosted glass cards, 4-criterion color motif).
- **Arc / Hook / Ending:** `pas` (Problem → Solve → Proof → CTA) · `pain_point` · `signature_outro`.
- **Measured Duration:** `22.10s` (663 frames @ 30 fps, nằm chuẩn trong khung 18–25s của kịch bản Reel #2).
- **Editions:**
  - Master 16:9 (`1920×1080`, 30 fps): `renders/writebuddy-reel2-red-ink-feedback.mp4` + `renders/writebuddy-reel2-red-ink-feedback-social.mp4`
  - Vertical 9:16 Reel (`1080×1920`, 30 fps, kèm Top Hook Banner & bố cục dọc chuyên biệt): `renders/writebuddy-reel2-red-ink-feedback-9x16.mp4` + `renders/writebuddy-reel2-red-ink-feedback-9x16-social.mp4`

## Beat Map & Scene Plan

| Scene ID | Type | Time Window | VO (Vietnamese) | Shot & Camera Move | Visual Choreography |
|---|---|---|---|---|---|
| `s01-hook` | `hook` | `0.00s – 3.39s` (b0 → b7) | *"Bài trả về chỉ có chỗ sửa, không có lời giải thích."* | `MEDIUM` · `push_in` | Card "Bài đã trả" nằm giữa khung; trên `W("sửa")` 3 vết gạch đỏ nhạt (`thinks`→`think`, `a lot of benefit`→`many benefits`, `Besides,`→`Moreover,`) vẽ ra; trên `W("giải")` 3 ô `Giải thích: — (Trống)` bật lên cùng dây nối đứt đoạn. Zoom-through vào nút "Nộp bài" cuối cảnh. |
| `s02-scores` | `stats` | `3.39s – 8.23s` (b7 → b17, **Drop 1 @ b11 = 5.33s**) | *"Bấm nộp, và bạn có band điểm cho đủ 4 tiêu chí, cùng band Overall."* | `WIDE` · `static` | Nút "Nộp bài" được nhấn trên `W("nộp")`, mở ra **Drop 1** trên `W("band")`: tile Overall `6.0` slam soft ở tâm, rồi trượt sang trái (hoặc lên trên ở 9:16) trên `W("bốn")` khi 4 thẻ `TR 6.0`, `CC 6.5`, `LR 5.5`, `GRA 6.0` cuộn odometer. Light sweep trên `W("overall")`. |
| `s03-feedback` | `ui-demo` | `8.23s – 14.52s` (b17 → b30) | *"Không chỉ sửa: từng lỗi được tô màu ngay trong bài viết, kèm câu sửa và lời giải thích bằng tiếng Việt."* | `WIDE` · `parallax` → cut-in `CLOSE` trên `W("sửa", 2)` | 4 thẻ điểm thu thành 4 tab tiêu chí trên panel bài viết. Trên `W("tô")`, 4 lỗi sáng màu tiêu chí (`GRA`, `TR`, `LR`, `CC`). Con trỏ click `"thinks"`, chip xanh `"✓ think"` bật lên trên `W("kèm")`, camera cut-in cận cảnh (`CLOSE`) khi Popover tiếng Việt bật ra trên `W("sửa", 2)` và nhấn kinetic `"Giải thích Tiếng Việt"` trên `W("việt")`. |
| `s04-outro` | `outro` | `14.52s – 22.07s` (b30 → end) | *"Hiện đang miễn phí, không giới hạn lượt chấm. Thử WriteBuddy ngay hôm nay."* | `MEDIUM` · `pull_out` | 4 màu tiêu chí gom về dải sáng dưới wordmark `WriteBuddy`. Chip `"Miễn phí · không giới hạn lượt chấm"` bật trên `W("miễn")`; khối CTA `"Follow kênh & thử chấm bài ngay hôm nay"` + URL `"writebuddy.io.vn"` hiện rõ trên `W("thử")`. |

## Acceptance Criteria ("Done when")
- [x] `hyperframes lint` và `check` pass cho cả bản 16:9 (`97/97` WCAG AA) và bản 9:16 (`96/96` WCAG AA, 0 lỗi, 0 warning layout/runtime/motion).
- [x] Mọi phân cảnh đạt Director's Pass (`references/motion-craft.md`), không có 2 cảnh liền kề trùng camera move (`push_in` → `static` → `parallax` + cut-in `CLOSE` → `pull_out`), không có cảnh nào giữ nguyên khung quá 8s.
- [x] `verify-arrangement.py` báo sai số từng đoạn nhạc `+0.0 ms`, `+0.1 ms`, `+0.3 ms`, `+0.1 ms` (ngưỡng ±2 ms).
- [x] `measure-mix-balance.py` báo nhạc nền nằm dưới giọng đọc `4.1 dB` (`music under speech -22.0 dB | music in gaps -16.6 dB | voice -17.9 dB; gaps are 23% of the body`, ngưỡng 4–6 dB).
- [x] `build-timeline.mjs` không có cảnh báo clip/overlap/missing-word (`captions 10, sfx 23, env frames 663`).
- [x] `ffprobe` (`1920×1080` & `1080×1920`, `30/1 fps`, `22.10s`, `aac 48000 Hz stereo`), `ebur128` (`I: -14.0 LUFS`, `Peak: -1.4 dBFS`), và `blackdetect` (0 đoạn đen ngoài fade) pass trên cả bản 16:9 và bản 9:16.
