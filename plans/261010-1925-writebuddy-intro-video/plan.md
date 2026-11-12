---
status: completed
blockedBy: none
---

# WriteBuddy intro video: glass keynote, 16:9, ~60s

Project: `assets/videos/2026-10-10-writebuddy-intro-glass-keynote/` (new; the 2026-10-10 9:16 TikTok intro stays untouched).
Skill: `ak-motion-video`, default mode (director Opus + executor Sonnet).

## Outcome

- 1920×1080, 30 fps, ~60 s product intro for IELTS learners in Vietnam.
- Base style `glass-keynote` (single style, no layers, no `data/style.json`), BPM band 118–128.
- Vietnamese VO (Gemini TTS, voice Puck) + Vietnamese karaoke captions.
- 9 scenes: hook → problem → reveal → input → scores → feedback → rewrite → practice → outro.
- Ending: WriteBuddy name + tagline + "Miễn phí 3 lượt mỗi ngày" + on-screen URL writebuddy.io.vn.

## Constraints / non-goals

- Every on-screen fact traces to `plans/reports/facts-261010-1925-writebuddy-intro-video.md`.
- No prices, no "no sign-up", no latency numbers.
- Fonts must render Vietnamese diacritics (Be Vietnam Pro bundled; verify any other family).
- No 1:1 / 9:16 editions unless requested later.

## Phases

| # | Phase | Owner | Status |
|---|---|---|---|
| 1 | Facts report, script, scaffold | controller | done |
| 2 | Direction brief → `data/direction.md` | director | done |
| 3 | Audio: VO, SFX, music (multix) | executor | done (music = local synth fallback) |
| 4 | Align, beat grid, arrangement, timeline + mix | executor | done |
| 5 | Composition `index.html`, lint/check, contact sheets | executor | done (draft 58.2 s) |
| 6 | Taste review (≤2 rounds) | director | done (round 2: ship) |
| 7 | Final render, remux, social encode, Done-when checks | executor + controller | done |

## Decisions (user, 2026-10-12)

- Signature: replace the skill default "Zuey" with "WriteBuddy" (same position and handwritten reveal).
- Music: keep the local numpy synth fallback (ElevenLabs Music needs a paid plan; HTTP 402).

## Acceptance criteria

Skill "Done when" list: lint/check pass; every scene passes director's pass; arrangement ±2 ms;
music 4–6 dB under speech; ffprobe 1920×1080 30 fps AAC 48 kHz stereo; ≈ −14 LUFS, peak ≤ −1 dBFS;
no blackdetect hits outside fades; no build-timeline warnings; facts trace to the report.

## Unresolved questions

- None.

## Result (verified by controller, 2026-10-12)

- Master `renders/writebuddy-intro.mp4`: H.264 1920×1080 30 fps, AAC 48 kHz stereo, 56.9 s, 42.6 MB; −14.0 LUFS, true peak −1.1 dBFS; blackdetect 0 segments.
- Social `renders/writebuddy-intro-social.mp4`: 17.7 MB, SSIM 0.9965 vs master.
- verify-arrangement: all segments within ±0.5 ms. Mix balance: music 5.6 dB under speech.
- hyperframes lint 0 errors (1 file-size warning), check passed; build-timeline no warnings.
