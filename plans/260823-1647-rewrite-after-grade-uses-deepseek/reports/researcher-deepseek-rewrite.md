# Researcher: official DeepSeek Flash for rewrite JSON

Status: DONE

Reuse `LEARNING_CONTENT_*`. Không thêm `REWRITE_*`.

Official `deepseek-v4-flash`: `response_format.json_object`, `max_tokens`, `thinking:{type:disabled}`, string content, dedicated key. 12000 ≤ 384K. Empty content = documented JSON bug; initial+1 repair đủ.

`image_url` trên Flash → 400. `deepseek-v4-flash-vision-exp` out of scope.

Docs: https://api-docs.deepseek.com/ · https://api-docs.deepseek.com/guides/json_mode · https://api-docs.deepseek.com/guides/thinking_mode · https://api-docs.deepseek.com/guides/vision
