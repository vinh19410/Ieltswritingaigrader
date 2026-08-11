# Journal: Plan admin remove watermark via GPT Image 2

Date: 2026-08-11  
Branch: `develop`  
Plan: `plans/260811-1211-admin-remove-watermark-via-gpt-image-2/`  
Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/163

## What

Planned swap of admin dewatermark engine from ImageMagick to OpenAI `gpt-image-2` (Images Edit). Same Nest route and FE button; crawler stays magick.

## Why

Magick residual watermarks still appear on some Task 1 charts. User chose GPT Image 2 for higher-quality manual cleanup before R2 reupload.

## Key decisions

- Nest path unchanged (`POST .../remove-watermark`); “API mới” = OpenAI Images Edit.
- No magick auto-fallback; no crawler GPT.
- quality=medium, size=auto, timeout 180s, maxRetries=0.
- GO_CONDITIONAL: org verify + fidelity spike before cook.

## Next

Spike residual samples → cook plan if pass.

## Unresolved

Proxy read-timeout on deploy path (≥180–240s).
