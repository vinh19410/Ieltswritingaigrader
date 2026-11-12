---
status: completed
blockedBy: none
---

# WriteBuddy intro video v2: problem scene from real-user feedback

Project: `assets/videos/2026-10-14-writebuddy-intro-glass-keynote-v2/` (copy of v1; v1 in `2026-10-10-writebuddy-intro-glass-keynote/` stays untouched).
Parent plan: `plans/261010-1925-writebuddy-intro-video/plan.md` (outcome, locks and Done-when unchanged).

## Change

User feedback (2026-10-14): learners' pains are (1) teachers grade a whole stack at once, so feedback is slow; (2) returned essays carry corrections without explanations; (3) sample essays are generic, not based on the learner's own essay. Fact F12 in `plans/reports/facts-261010-1925-writebuddy-intro-video.md`.

- s02 rewritten as three pain lines; s06 line 0 → "Không chỉ sửa: …"; s07 line 0 → "… bài viết lại từ chính bài của bạn,".
- Direction for s02 (and s06/s07 focal beats) rewritten by the director; see "v2 changes" in `data/direction.md`.
- Music stays the synth fallback; signature stays "WriteBuddy".

## Phases

| # | Phase | Owner | Status |
|---|---|---|---|
| 1 | Script edits, F12, v2 copy | controller | done |
| 2 | s02 direction | director | done |
| 3 | VO s02/s06/s07 + new SFX, align, beat grid/arrangement, timeline + mix | executor | done |
| 4 | Rebuild s02, tweak s06/s07, lint/check, draft, sheets | executor | done |
| 5 | Taste review (2 rounds: revise, ship) | director | done |
| 6 | Final render, remux, social encode, Done-when checks | executor + controller | done |

## Unresolved questions

- None.

## Result (verified by controller, 2026-10-14)

- Master `renders/writebuddy-intro-v2.mp4`: H.264 1920×1080 30 fps, AAC 48 kHz stereo, 62.3 s, 46.6 MB; −14.0 LUFS, true peak −1.3 dBFS; blackdetect 0 segments.
- Social `renders/writebuddy-intro-v2-social.mp4`: 19.5 MB, SSIM 0.9965 vs master.
- verify-arrangement: 8/8 segments within ±0.5 ms. Mix balance: music 5.6 dB under speech.
- hyperframes lint 0 errors (1 file-size warning), check passed; build-timeline 0 warnings.
- Drops: beat 35 at 16.94 s ("writebuddy"), beat 61 at 29.52 s ("band").

## Superseded by v3 (2026-10-14)

v2 still says "Miễn phí 3 lượt mỗi ngày", which is no longer true. Do not publish v2.
v3 in `assets/videos/2026-10-14-writebuddy-intro-glass-keynote-v3/` changes only the s09 claim to "Hiện đang miễn phí, không giới hạn lượt chấm" (F10 updated, user decision).
Verified: `renders/writebuddy-intro-v3.mp4` 1920×1080 30 fps, AAC 48 kHz stereo, 62.6 s; −14.0 LUFS, peak −1.3 dBFS; 0 black segments; arrangement ±0.5 ms; music 4.8 dB under speech; check passed.
Social: `renders/writebuddy-intro-v3-social.mp4` 18.7 MB, SSIM 0.9965. Facebook caption: `renders/facebook-caption.txt`.
