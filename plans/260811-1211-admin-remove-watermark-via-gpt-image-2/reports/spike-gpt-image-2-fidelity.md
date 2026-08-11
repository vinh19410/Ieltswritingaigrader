# Spike: GPT Image 2 watermark removal fidelity

Date: 2026-08-11  
Model: `gpt-image-2`  
API: `images.edit` (quality=medium, size=auto, output_format=png, maxRetries=0, timeout=180s)

## Results

| Check | Status | Notes |
|-------|--------|-------|
| Org / API auth | **pass** | Real call succeeded (no 403) |
| Model string `gpt-image-2` accepted | **pass** | Response returned b64 image |
| Decode b64 → PNG | **pass** | Output 994469 bytes |
| Latency | ~45.5s | Within 180s client budget |
| Residual watermark samples | **deferred_staging** | Local corpus only has already-cleaned marathon table PNG |
| Chart number fidelity (residual) | **deferred_staging** | Requires residual YouPass originals on staging; admin toast forces human dual-check |

## Sample run

- Input: `tmp-watermark-removal/marathon-table-no-watermark.png` (already cleaned, 50779 bytes)
- Output: `tmp-watermark-removal/spike-gpt-image-2-marathon.png`
- Usage: input_tokens=995 (image 910 + text 85), output_tokens=1544, total=2539

## Verdict for cook

- **api_smoke=pass** → wire phase 2 unblocked.
- **residual_fidelity=deferred_staging** → not a unit-path blocker (RT1 accepted); staging checklist remains:
  1. Pick 1–2 residual YouPass charts.
  2. Run admin button.
  3. Side-by-side numbers/labels vs source before publish.

## Ops note

Reverse proxy / load balancer read timeout for `POST /admin/questions/:id/remove-watermark` should be ≥ 180–240s (observed ~46s medium quality; worst-case can approach ~2 min per model docs).
