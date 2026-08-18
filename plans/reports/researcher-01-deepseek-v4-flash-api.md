# Researcher: DeepSeek V4 Flash API vs WriteBuddy learning-content generation

**Date:** 2026-08-17  
**Scope:** official DeepSeek Chat Completions contract vs 3 JSON learning surfaces (writing guide, collocations, sample essay).  
**Out of scope:** grading, rewrite, onboarding. Do not swap global `OPENAI_MODEL` / `OPENAI_BASE_URL`.  
**No implementation.**

## Verdict (ranked)

| Rank | Option | Use when |
|---|---|---|
| **1 — pick this** | Dedicated DeepSeek adapter client. Model `deepseek-v4-flash`. Thinking **off**. `response_format.json_object`. Send `max_tokens` (not `max_completion_tokens`). Flatten user content to **string**. Parse `message.content` only. Separate env (`DEEPSEEK_*`), never the shared OpenAI client. | Want cheaper/faster JSON scaffolds without touching grading. |
| 2 | Keep current OpenAI (`OPENAI_MODEL`, today `gpt-5.6-luna`) for all 3 surfaces | Need Task 1 chart vision with no adapter work. Highest compatibility, highest cost. |
| 3 | Hybrid: Flash for collocations + all Task 2 + Task 1 guide; keep OpenAI vision only for **Task 1 sample essay** | Task 1 essay must read the chart. Flash cannot. |
| 4 | `deepseek-v4-pro` for learning JSON | Reject for this job. ~3× Flash price, agent/coding-oriented. No vision either. |
| 5 | Point `OPENAI_BASE_URL` + `OPENAI_MODEL` at DeepSeek | **Reject.** Same client/model used by grading, rewrite, onboarding, watermark, evals. |

Do **not** invent slugs (`deepseek-v4-flash-0731`, `DeepSeek-V4-Flash`, HF repo ids). Official request `model` is only `deepseek-v4-flash` or `deepseek-v4-pro`.

---

## 1. Official model ids

| Request `model` | Backend alias (docs footnote) | Status |
|---|---|---|
| `deepseek-v4-flash` | DeepSeek-V4-Flash-0731 | Public. Use this. |
| `deepseek-v4-pro` | DeepSeek-V4-Pro-0813 | Public. Not needed here. |

Sources: [Your First API Call](https://api-docs.deepseek.com/), [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/), [List Models example](https://api-docs.deepseek.com/api/list-models) (`data[].id` = those two strings), [changelog 2026-07-31 / 2026-08-13](https://api-docs.deepseek.com/updates).

Legacy `deepseek-chat` / `deepseek-reasoner` retired after 2026-07-24 15:59 UTC ([V4 preview](https://api-docs.deepseek.com/news/news260424)). Do not use.

Base URL (OpenAI format): `https://api.deepseek.com`  
OpenAI SDK supported. Node example uses `new OpenAI({ baseURL, apiKey })` then `chat.completions.create`.

---

## 2. JSON mode — support + pitfalls

Official Chat Completions + JSON guide:

1. `response_format: { type: "json_object" }` — **supported** on Flash and Pro ([pricing feature table](https://api-docs.deepseek.com/quick_start/pricing/), [JSON Output](https://api-docs.deepseek.com/guides/json_mode)).
2. Prompt **must contain the word `json`** in system or user message, plus an example shape. Without it, model may emit whitespace until the token cap — request looks stuck.
3. Cap with **`max_tokens`**. Docs never mention `max_completion_tokens`. Truncated JSON → `finish_reason=length`.
4. **Empty `content` is a documented JSON-mode bug.** Official: “When using the JSON Output feature, the API may occasionally return empty content.” Mitigate by changing the prompt + retry. Same warning in [zh-CN JSON guide](https://api-docs.deepseek.com/zh-cn/guides/json_mode).
5. Chat Completions JSON is **`json_object` only**. No `json_schema` on this endpoint. `json_schema` exists only on [Responses API](https://api-docs.deepseek.com/api/create-response). Stay on Chat Completions to match current call shape.

Current prompts already say “JSON” / “json” (guide system + user, collocation `Trả về JSON`, essay `Return JSON only`). Keep that word.

Current parsers read `choices[0].message.content` then `JSON.parse`. Empty string → guide/essay `invalid_json` + one repair; collocations throw `Empty response from OpenAI` with **no repair loop**. Collocations is the weakest empty-content path.

---

## 3. Thinking mode — default, disable, JSON impact

| Fact | Official contract |
|---|---|
| Default | **Thinking ON**, effort **`high`** ([Thinking Mode](https://api-docs.deepseek.com/guides/thinking_mode), Chat Completions `thinking.type` default `enabled`) |
| Disable (OpenAI Chat Completions) | `thinking: { type: "disabled" }`. Python SDK: **`extra_body`**. Official Node sample puts `thinking` at top-level. OpenAI SDK `^5.8.0` types will not know this field — adapter should send via `extra_body` (or equivalent) so it is not stripped. |
| Effort | `reasoning_effort`: `low` / `high` / `max`. `medium` and `xhigh` map to `high`. Irrelevant if thinking is off. |
| Output split | CoT → `message.reasoning_content`. Final answer → `message.content`. JSON parsers must **not** parse `reasoning_content`. |
| Token budget | Responses API states `max_output_tokens` includes **visible + reasoning** tokens. Chat Completions `usage.completion_tokens_details.reasoning_tokens` exists. Treat `max_tokens` as a **shared** budget. Thinking-on + JSON + small cap → empty `content` or cut JSON. |
| Sampling | `temperature` / `top_p` ignored in thinking mode (no error). |

HF encoding ([V4-Flash encoding README](https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash/raw/main/encoding/README.md)): non-think closes `<think>` immediately so the model writes `content` only. API equivalent = `thinking.disabled`.

**Learning JSON: disable thinking.** Reasons: (1) default high-effort CoT billed as output; (2) empty-`content` risk on `json_object`; (3) current code never reads `reasoning_content`; (4) scaffolds are schema-bound, not agentic.

If a later quality spike needs thinking: `enabled` + `reasoning_effort: "low"` + **raise** `max_tokens` + still parse only `content` + treat empty `content` as retryable.

---

## 4. Vision / `image_url` — will not work

Official Chat Completions user message: **`content` is a string**. Schema has no content-part array, no `image_url`. Page HTML contains **zero** `image_url` ([create-chat-completion](https://api-docs.deepseek.com/api/create-chat-completion)).

Cross-check (independent official surfaces):

| Surface | Image contract |
|---|---|
| Chat Completions | User `content`: string only |
| Anthropic compat | `array, type="image"` = **Not Supported** ([Anthropic API](https://api-docs.deepseek.com/guides/anthropic_api)) |
| Responses API | “Image and file inputs are not supported (`input_image` parts do **not** error; replaced with placeholder text)” ([create-response](https://api-docs.deepseek.com/api/create-response), [Responses guide](https://api-docs.deepseek.com/guides/responses_api)) |
| Pricing features | Json / tools / Responses / Anthropic / prefix / FIM. **No vision** |
| HF V4-Flash card | `pipeline_tag: text-generation`. No vision/multimodal. Encoding treats user content as string |

**Chat Completions `image_url` parts:** official schema does not accept them. Expect **422 Invalid Parameters** (error-codes: 422 = bad params). Do **not** assume Responses-style silent placeholder — that wording is Responses-only. Do **not** assume the image is seen.

Current code that **must not** be sent as-is:

- Guide: optional `{type:'image_url', image_url:{url}}` (`writing-guide-prompt-builder.ts:44-48`). Tests assert this.
- Sample essay: always array parts; Task 1 **throws** if image missing (`sample-essay-framework.service.ts:211-212`). Test asserts `/image_url/`.
- Collocations: string user content already. Safe.

Adapter: flatten to one string (`text` parts joined). Never send `image_url`. Task 1 essay then has **no chart pixels** — only prompt text. That violates the current Task 1 visual invariant unless the surface stays on a vision model (rank 3).

---

## 5. Pricing (official, effective 16:00 UTC 2026-08-16)

USD / 1M tokens. Source: [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/) + [V4-Pro GA](https://api-docs.deepseek.com/news/news260813). CNY table on [zh-CN pricing](https://api-docs.deepseek.com/zh-cn/quick_start/pricing).

| | Flash off-peak | Flash peak | Pro off-peak | Pro peak |
|---|---:|---:|---:|---:|
| Input cache hit | $0.007 | $0.014 | $0.022 | $0.044 |
| Input cache miss | $0.22 | $0.44 | $0.66 | $1.32 |
| Output (incl. reasoning if thinking on) | $0.66 | $1.32 | $1.98 | $3.96 |

Peak hours: **01:00–04:00 and 06:00–10:00 UTC** (VN 08:00–11:00 and 13:00–17:00). Other hours off-peak (½ peak).

Context 1M. Max output **384K**. Concurrency: Flash **2500** / account ([rate limit](https://api-docs.deepseek.com/quick_start/rate_limit)). Prewarm-friendly.

Vs current learning model `gpt-5.6-luna` (`model-pricing.ts`: $0.20 in / $1.20 out):

- Flash **peak miss** input **$0.44 > luna $0.20**. Peak output **$1.32 ≈ luna $1.20**.
- Flash wins on **off-peak output**, **cache hits**, and **no thinking tokens**.
- Flash **loses** if thinking stays default-on (high-effort CoT billed as output) or if most tokens are uncached peak input.

Cache is automatic prefix-on-disk ([KV cache](https://api-docs.deepseek.com/guides/kv_cache)). Keep system prompt **byte-stable** across the 3 surfaces so prewarm/batch hits. Usage fields: `prompt_cache_hit_tokens` / `prompt_cache_miss_tokens`.

---

## 6. Compatibility with current call shape

Current 3 surfaces (all OpenAI SDK `chat.completions.create`):

| Field today | Guide | Collocations | Sample essay | DeepSeek Chat Completions |
|---|---|---|---|---|
| Client | `new OpenAI({apiKey, baseURL})` from `OPENAI_*` | same | `createGradingOpenAiClient` + `OPENAI_*` | Compatible **only** with a **separate** client |
| `model` | `OPENAI_MODEL` (`gpt-5.6-luna`) | same | same | Must be `deepseek-v4-flash` |
| `response_format` | `json_object` | `json_object` | `json_object` | OK |
| Token cap | `max_completion_tokens: 12000` | `6000` | `8000` | **Wrong field.** Official = `max_tokens`. `max_completion_tokens` is **undocumented**. Nearby ignored params (`frequency_penalty`, `presence_penalty`) are accepted-and-ignored. Risk: cap silently dropped → default/384K spend or empty JSON under thinking. Adapter **must** send `max_tokens`. |
| User content | string **or** `[text, image_url]` | string | always `[text]` or `[text, image_url]` | **string only** |
| Thinking | unset (OpenAI reasoning model) | unset | unset | DeepSeek default **on**. Must set `disabled` |
| Parse | `message.content` | `message.content`; throw if empty | `message.content` | Same field. Ignore `reasoning_content` |
| Repair | 1 repair via `runValidatedWritingGeneration` | **none** | 1 repair | Empty JSON content needs retry, especially collocations |

OpenAI SDK `^5.8.0` is the right transport. Compatibility is **not** drop-in: field names + thinking default + vision will break if only `baseURL`/`model` change.

---

## 7. Recommended adapter settings (3 surfaces)

Shared adapter (all 3):

```text
client: new OpenAI({
  apiKey: DEEPSEEK_API_KEY,          // not OPENAI_API_KEY
  baseURL: "https://api.deepseek.com"
})
model: "deepseek-v4-flash"
response_format: { type: "json_object" }
max_tokens: <per surface>
extra_body: { thinking: { type: "disabled" } }
messages[].content: string only
read: choices[0].message.content
if content empty or finish_reason==="length": retry / repair (do not parse reasoning_content)
```

Do not set `temperature` unless thinking stays off (then optional 0–1). Do not send `image_url`. Do not use Responses API / `json_schema` for v1 (bigger rewrite, no vision gain).

| Surface | `max_tokens` | Thinking | Image | Notes |
|---|---|---|---|---|
| **Collocations** | **2048** (payload is 5–6 groups × 4–6 short items; 6000 is luna-reasoning headroom) | disabled | none today | Add empty-content retry (1×). Prompt already has `json`. Cheapest, safest Flash target. |
| **Writing guide** | **8000** (Task 2 5-section VN scaffold; today 12000 for luna reasoning). Repair path already handles `truncated`. | disabled | Flatten. Guide already text-only if image invalid (`writing-guide.service.ts:307-311`). Task 1 `visualType` then classifies from **text only** — acceptable, already the fallback. | Keep “json” + example shape. |
| **Sample essay** | **8000** (Band-7 essay JSON; keep today’s 8000 now that thinking is off) | disabled | **Do not send `image_url`.** Task 2: OK (text). Task 1: Flash **cannot see the chart**. Rank-1 adapter may generate Task 1 from prompt text only (existing “never invent figures” rule) **or** keep Task 1 essay on OpenAI vision (rank 3). Hard-require-image + flatten = worse than text-only: request may 422. | Parser already rejects bad JSON; add empty-content as `invalid_json` so repair runs. |

Prewarm: run **off-peak** (avoid 01–04 and 06–10 UTC). Flash concurrency 2500 ≫ current batch=1. Still pace for cost, not 429. Stable system-prompt prefix → cache hits.

**Do not** change grading / rewrite / onboarding clients or `OPENAI_MODEL`.

---

## 8. Trade-off matrix

| Dimension | 1 Flash adapter | 2 Stay on luna | 3 Hybrid (Flash + luna T1 essay) | 4 Flash Pro | 5 Swap global OpenAI env |
|---|---|---|---|---|---|
| Performance (JSON latency) | Best if thinking off | Luna reasoning can be slow | Same as 1 except T1 essay | Slower / heavier | Breaks grading SLOs |
| Task 1 visual fidelity | **Fail** unless T1 essay stays on vision | Pass | Pass | Fail | Fail + grading break |
| Complexity | New client + flatten + `max_tokens` + thinking off | Zero | Extra model branch on Task 1 essay | Same as 1, more $ | Looks simple, actually high-risk |
| Maintenance | DeepSeek param drift (`thinking`, peak pricing) | Known | Two providers | Same + $ | Hidden coupling |
| Cost | Best **if** thinking off + off-peak/cache. Peak miss input **worse** than luna | Known $0.20/$1.20 | Most of 1 + few luna T1 essays | ~3× Flash | Accidental grading $ + quality shift |
| Fit | High if isolated env | Perfect | Highest if T1 charts matter | Poor | **Forbidden by scope** |

---

## 9. Adoption risk

| Risk | Level | Why |
|---|---|---|
| Maturity | Medium | Flash API public-beta 2026-07-31; Pro GA 2026-08-13; pricing changed 2026-08-16. Young vs luna. |
| Community / lock-in | Medium | Official OpenAI-compat is real. Alias `deepseek-v4-flash` tracks 0731 silently — output can shift without a slug change. |
| Breaking history | Medium-high | 2026-04-24: `deepseek-chat`/`reasoner` retired in 3 months. Thinking default-on is a footgun for existing OpenAI clients. |
| Abandonment | Low | First-party API + HF weights + 1M-context product line. |
| Empty JSON | Known official bug | Must retry. Collocations has no repair loop today. |
| Vision | Hard miss | Not a maybe. Three official APIs + HF card agree: text-only. |
| `max_completion_tokens` | High if unadapted | Undocumented on DeepSeek. Do not rely on aliasing. |

---

## 10. Architectural fit (this repo)

- 3 learning services already take `OPENAI_API_KEY` + optional `OPENAI_BASE_URL` + `OPENAI_MODEL` (`writing-guide.service.ts:78-84`, `collocation.service.ts:57-63`, `sample-essay-framework.service.ts:53-59`). Sample essay even uses `createGradingOpenAiClient` — **same factory as grading**.
- `.env.example` documents `OPENAI_MODEL=gpt-5.6-luna` as the **shared grading** model. A global swap is a product regression, not a config tweak.
- Isolation: new `DEEPSEEK_API_KEY` (+ optional `DEEPSEEK_BASE_URL`, `LEARNING_MODEL=deepseek-v4-flash`) and a small adapter that maps `{response_format, max_tokens, extra_body.thinking, string content}`.
- Team skill: already on OpenAI SDK. Adapter is param mapping, not a new stack.
- Tests that `assert.match(..., /image_url/)` become adapter tests: “Flash path never emits `image_url`”; vision path (if hybrid) still does.

---

## 11. Limitations (not covered)

- No live `chat.completions` call (no DeepSeek key in this research). `image_url` → 422 vs other 4xx is inferred from schema + 422 docs, not captured as a response body.
- No measured empty-`content` rate on V4-Flash + `json_object` + thinking off.
- No quality bake-off (VN guide / collocation / Band-7 essay) vs `gpt-5.6-luna`.
- Default `max_tokens` when omitted is **not restated** on the V4 pricing table (only max 384K). Older news (2024-07-25) said default 4096. Adapter must set `max_tokens` explicitly.
- Responses API `json_schema` not evaluated for these 3 schemas.
- Peak/off-peak bill not modeled against real prewarm token counts.

---

## Official URLs

- https://api-docs.deepseek.com/
- https://api-docs.deepseek.com/quick_start/pricing/  (trailing slash; `/quick_start/pricing` without slash currently serves the wrong static shell)
- https://api-docs.deepseek.com/zh-cn/quick_start/pricing
- https://api-docs.deepseek.com/guides/json_mode
- https://api-docs.deepseek.com/zh-cn/guides/json_mode
- https://api-docs.deepseek.com/guides/thinking_mode
- https://api-docs.deepseek.com/api/create-chat-completion
- https://api-docs.deepseek.com/api/list-models
- https://api-docs.deepseek.com/api/create-response
- https://api-docs.deepseek.com/guides/anthropic_api
- https://api-docs.deepseek.com/guides/responses_api
- https://api-docs.deepseek.com/guides/kv_cache
- https://api-docs.deepseek.com/quick_start/rate_limit
- https://api-docs.deepseek.com/quick_start/error_codes
- https://api-docs.deepseek.com/updates
- https://api-docs.deepseek.com/news/news260813
- https://api-docs.deepseek.com/news/news260424
- https://api-docs.deepseek.com/news/news0725
- https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash
- https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash/raw/main/encoding/README.md

Repo call sites (read-only):  
`apps/api/src/writing-questions/writing-guide.service.ts`  
`apps/api/src/writing-questions/collocation.service.ts`  
`apps/api/src/writing-questions/sample-essay-framework.service.ts`  
`apps/api/src/writing-questions/writing-guide-prompt-builder.ts`  
`apps/api/src/writing-questions/sample-essay-prompt-builder.ts`

---

## Unresolved questions

1. Confirm with one live Flash request: Chat Completions `image_url` array → exact status/body (422 vs other).
2. Confirm `max_completion_tokens` is ignored vs 422 on current Flash gateway.
3. Empty-`content` rate: `json_object` + thinking **disabled** vs default thinking **on**.
4. Product call: Task 1 sample essay stays on OpenAI vision (rank 3) or accepts text-only Flash (rank 1)?
5. Off-peak prewarm window vs admin “generate now” (peak hours in VN afternoon).
