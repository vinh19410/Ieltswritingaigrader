# Kongming advisory — Admin remove watermark via GPT Image 2

Date: 2026-08-11  
Verdict: **GO_CONDITIONAL**

## Locked decisions

1. Keep Nest route `POST /admin/questions/:id/remove-watermark` (no second route).
2. "API mới" = OpenAI Images Edit (`gpt-image-2`), not a new Nest path.
3. Crawler/batch stay on ImageMagick.
4. No auto magick fallback.
5. Defaults: quality=medium, size=auto, output png, timeout 180s, maxRetries 0.
6. Blocking: org verification + fidelity spike 3–5 residual samples.

## Conditions

- C1 org verify GPT Image
- C2 spike numbers not invented
- C3 crawler untouched
- C4 R2 reuse + atomic preserved
- C5 proxy timeout ≥ ~3–4 min
- C6 no auto fallback
- C7 dedicated OpenAI image client

Full counsel retained in session agent transcript (kongming).
