# Mascot Guide — Mèo Cam

Last updated: 2026-12-30

Mèo Cam is the official WriteBuddy mascot for TikTok, Facebook Reels and other social content. It replaces the earlier pencil "Buddy" draft and the template parrot used in the 2026-10-14 TikTok.

## Character

| Item | Value |
| --- | --- |
| Name | Mèo Cam (in examiner skits: "Sếp Mèo") |
| Concept | A chubby orange-tabby examiner cat with indigo glasses, an indigo collar with a yellow W tag, and a red marking pen |
| Personality | "Giám khảo khó tính nhưng tốt bụng": strict with mistakes, never with the learner; cheers loudly when the band goes up |
| Voice | Refers to itself as "Mèo" and to the viewer as "bạn"; explains in Vietnamese |
| Catchphrases | "Để Mèo xem nào…" · "Lỗi này Mèo gạch nhé!" · "Lên band rồi, meo!" |
| Brand anchors | Indigo glasses and the indigo collar with the W tag (`#6366F1`, the favicon color) must appear in every pose |

Rejected during concept selection: an owl (too close to Duolingo in language learning) and a blue cat (reads as Doraemon). The three concepts compared are in `plans/261015-0918-mascot-concepts/compare.html`.

## Palette

| Role | Hex |
| --- | --- |
| Fur | `#fdba74` |
| Tabby stripes | `#f97316` |
| Belly, socks, paws | `#fff7ed` |
| Outline (navy marker) | `#1d3557` |
| Glasses, collar (brand) | `#6366f1` |
| W tag | `#ffd93d` |
| Red pen | `#ef4444` |
| Ears, nose, toe beans | `#f9a8d4` |

## Poses

All poses share one 300x380 viewBox with the feet at y≈350, so a scene can swap poses in place without re-positioning.

| Pose key | Label | Use in video |
| --- | --- | --- |
| `wave` | Chào | Opening, greeting the viewer |
| `talk` | Dẫn chuyện | Explaining, voice-over lines |
| `point` | Chỉ bút | Pointing at a caption, a highlighted error, the CTA |
| `cheer` | Lên band! | Good result, celebration |
| `shock` | Sốc | Spotting a mistake, a low band |
| `think` | Suy nghĩ | Asking a question, showing a prompt, quizzes |
| `strict` | Giám khảo | Examiner POV skits, scrutinising an essay |
| `proud` | Tự hào | Sharing a good tip, wrapping up a lesson |
| `sad` | Buồn | Common mistakes, a bad result |
| `love` | Thích | Thanks, follow CTA, a great sentence |

Lip-sync mouths (`mouth` option, best with `talk` in the bust crop): `rest` (silence), `a` (a ă â), `e` (e ê i y), `o` (o ô ơ u ư), `m` (m b p).

## 3D version (web app)

The web app shows Mèo Cam as a 3D character. The model is built by code in `scripts/mascot/` and rendered ahead of time to animated WebP with a transparent background, so learners download no 3D library.

| Pose | Motion | Where |
| --- | --- | --- |
| `neutral` | Breathes, blinks, wags the tail | Default |
| `cheer` | Hops with both paws up, stars twinkle | Results, end of onboarding, payment received |
| `point` | Waves the red pen while talking | Landing page, empty screens |
| `strict` | Frowns and taps the pen | Full Test rules |
| `sleep` | Nods, Zs float up | Weekly streak card while this week has no essay |
| `fire` | Stands in flames, one paw raised | Weekly streak card once this week is kept, and the full-screen celebration |
| `flame` | The flames without the cat, still picture only | Streak badge in the sidebar and above a result |

- The component is `apps/web/src/app/components/meo-cam.tsx`. From 96px it shows the whole body, below that only the head and shoulders.
- In the app each loop plays twice (four seconds) and then rests; only `fire` keeps burning. With reduced motion a still picture is shown instead.
- Rebuild the app pictures after changing the model: `scripts/mascot/build-mascot-pictures.sh`.

## Files (flat version, for videos)

Source and exports live in `assets/brand/mascot/meo-cam/`. Note that `assets/` is gitignored, so these files exist only on the local machine.

| File | Purpose |
| --- | --- |
| `meo-cam-mascot.js` | `meoCamSVG(pose, opts)`: returns an SVG string; load `meo-cam-parts.js` first in the browser |
| `meo-cam-parts.js` | Palette, face features, visemes, limbs, props, effects |
| `export-meo-cam-assets.js` | Writes `svg/` and transparent 1080px `png/` for every pose (full and bust) and viseme |
| `build-meo-cam-model-sheet.js` | Builds `model-sheet.html` / `model-sheet.png`, the one-page character guide |

Regenerate after editing the drawing:

```bash
node assets/brand/mascot/meo-cam/export-meo-cam-assets.js
node assets/brand/mascot/meo-cam/build-meo-cam-model-sheet.js
```

Both use headless Google Chrome for PNGs (`CHROME_BIN` overrides the macOS default path); `--svg-only` skips PNG rendering in the export script.

## Using it in videos

- **CapCut / editors:** use `png/meo-cam-<pose>.png` (full body, 1080x1368) or `png/meo-cam-<pose>-bust.png` (1080x1179). Swap `png/meo-cam-viseme-*.png` on the voice-over syllables for simple lip-sync.
- **HyperFrames / HTML + GSAP:** copy `meo-cam-parts.js` and `meo-cam-mascot.js` into the video `source/`, load both with `<script>`, then insert `meoCamSVG("wave")` like the earlier `buddySVG(pose)` pattern.
- **Options:** `blink` 0–1, `mouth` (any viseme or mouth key), `look` `[dx, dy]` for pupils, `crop` `"full"` or `"bust"`, `shadow` (default `true`), `width`, `height`.
- **Rig:** groups use classes (not ids) so one page can hold many cats. Rotate them with GSAP `svgOrigin` at these viewBox pivots:

| Class | Pivot | Typical motion |
| --- | --- | --- |
| `.mc-root` | — | Whole-cat hop, squash, entrance |
| `.mc-head` | `150 250` | Head bob / tilt ±6° |
| `.mc-ear-l` / `.mc-ear-r` | `104 128` / `196 128` | Ear twitch |
| `.mc-tail` | `204 318` | Tail wag −7°…+9° |
| `.mc-arm-l` / `.mc-arm-r` | `92 266` / `208 266` | Wave, gesture |
| `.mc-eyes`, `.mc-mouth` | — | Blink (`scaleY`) or re-render with `blink` / `mouth` |
| `.mc-fx` | — | Stars, hearts, sweat, question mark |

`model-sheet.html` includes a live CSS idle loop (tail wag, ear twitch, blink, head bob) as a reference.

## Do

- Keep the indigo glasses, the collar with the W tag and the navy outline in every pose.
- Use the bust crop for avatars, comment stickers and the corner of screen recordings.
- Match the pose to the line: `shock` on a mistake, `cheer` on a band jump, `point` toward the CTA.
- Scale uniformly; the mascot reads on light, dark and brand-indigo backgrounds.

## Don't

- Do not recolor the fur, and never make the cat blue.
- Do not drop the glasses or redraw the cat in another style than the flat drawing and the 3D model above (anime, AI renders) without agreeing on it first.
- Do not stretch the proportions or rotate the whole character more than ±15°.
- Do not have Mèo Cam mock learners or teachers; it is strict with errors, not with people.
- Do not invent product claims in the mascot's lines; use only verified claims from the content fact sheets.
