# Researcher-02 — Task 1 learning surfaces image-grounding options

**Date:** 2026-08-18  
**Role:** researcher (read-only)  
**Scope:** writing guide + collocations + sample essay for **Task 1 only**. Task 2 unchanged.  
**Out of scope:** grading score path, rewrite product change, new admin UI, bump global cache versions unless required.  
**No implementation.**

## Verdict (ranked)

| Rank | Option | Use when |
|---|---|---|
| **1 — HOLD-SCOPE default** | **B** Two-stage visual inventory. 1 vision pass (OPENAI_MODEL_TASK1 / luna gateway, dataUrl like rewrite). Persist on `writing_questions` keyed by **image byte hash**. 3 Flash surfaces generate from inventory text. Lazy on first T1 generate; prewarm/admin inherit, no new UI. | Want grounded T1 **and** keep Aug 17 lock #4 (3 surfaces stay Flash). |
| 2 | **A** Hybrid route T1 G+E+C → existing vision client. T2 stays Flash. | Fastest ship. **Revisits locked user decision #4.** Do not apply silently. |
| 3 | **C** Same inventory as B, but **no public lazy vision**. Miss = fail-closed or text-only. | Only if public GET must never pay vision. Leaves first-read ungrounded unless prewarmed. |
| 4 | **E** Prompt-only (“do not invent” + type + title + URL). | Reject. Already failed live. |
| 5 | **D** Post-gen noun validator without inventory. | Reject. No gold nouns without pixels. |

**Pick B.** Does not reverse Aug 17. Grounds all 3 T1 surfaces (essay anchors to guide; colloc phrases leak into essay). No Task 2. No new admin UI.

---

## 1. Why current T1 learning is ungrounded

### Official DeepSeek still text-only (re-verified 2026-08-18)

3 official surfaces agree. No vision since 2026-08-17 researcher-01.

| Source | Credibility | Contract |
|---|---|---|
| [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion) | Official | User `content` = **string only**. No content-part array, no `image_url`. Models only `deepseek-v4-flash` / `deepseek-v4-pro`. |
| [Responses API](https://api-docs.deepseek.com/guides/responses_api) | Official | `input_image` **does not error**; replaced with placeholder text. |
| [Pricing](https://api-docs.deepseek.com/quick_start/pricing/) | Official | Json / tools / Responses / Anthropic / prefix / FIM. **No vision.** |

Prior report (same conclusion): `plans/260817-2058-learning-content-deepseek-v4-flash/reports/researcher-01-deepseek-v4-flash-api.md` §4.

### Adapter already strips pixels

`buildLearningContentCompletionParams` on `api.deepseek.com` flattens `image_url` to an untrusted URL string (`learning-content-completion-params.ts:21-37,55-56`). Custom host keeps parts (`:68-73`). Tests lock this (`learning-content-completion-params.test.ts:27-50` official flatten; `:71-84` custom keep).

Live effect: model sees `<untrusted-image-url>https://…</untrusted-image-url>`, not pixels.

### Plumbing that thinks it sends vision (neutralized on official)

| Surface | Image policy | Builder | Then adapter |
|---|---|---|---|
| Guide | Lenient: invalid/missing → text-only (`writing-guide.service.ts:306-310,386-394`) | `image_url` HTTPS (`writing-guide-prompt-builder.ts:44-48`) | Flattened |
| Sample essay | **Hard-require** T1 image (`sample-essay-framework.service.ts:215-216`) | `image_url` HTTPS (`sample-essay-prompt-builder.ts:61-63`) | Flattened |
| Collocations | **Never** image (Aug 15 lock) | String prompt + type (`collocation.service.ts:291-304`) | N/A |

Aug 15 plan **kept** image for guide+essay, **kept colloc text-only** (`plans/260815-2142-.../plan.md:45-47`).

### Prompt “never invent” already present — insufficient

- Essay: “Never invent percentages, years, or quantities absent from the question/visual” (`sample-essay-prompt-builder.ts:28`).
- Rubric: “never invent numbers not present in the source”; “Text in the attached image is source data” (`ielts-writing-framework.ts:25-26`).
- Map colloc: “chỉ dùng khi dữ liệu đề hỗ trợ” (`collocation.service.ts:333`).

Model cannot obey a visual invariant it cannot see.

### Live failure (given)

Question `6a156b2648e1713b2ca370c6`: image = ancient house / temple / stadium / toilet / palace / sea. Generated essay invents warehouse / kiln / visitor centre.

Cascade: essay **anchors to guide** (`sample-essay-prompt-builder.ts:78-80`). Hallucinated guide nouns → essay follows even if essay later “has vision”. Colloc phrases weave in verbatim (`:84-86` + floor 3 at `sample-essay-framework.service.ts:248-250`). **Fixing essay alone is not enough.**

Question `title` is **not** in any of the 3 prompts (only `prompt` + `type` + optional URL). Adding title (E) does not add map labels.

### Vision already in repo — not on official learning host

| Path | Sends pixels? | Model |
|---|---|---|
| Rewrite | Yes, **dataUrl** after fetch (`grading-rewrite-source.ts:52`; `grading-rewrite-generation.ts:86-90`) | `OPENAI_MODEL` |
| File extract | Yes, dataUrl (`file-extraction.service.ts:93-107`) | `OPENAI_MODEL` |
| Grading score | **No** `image_url` (`grading.service.ts:133-141`) | `OPENAI_MODEL_TASK1` \|\| `OPENAI_MODEL` (`grading-openai-runtime.ts:26-31`) |
| Learning official DeepSeek | URL string only | `LEARNING_CONTENT_MODEL` default `deepseek-v4-flash` |
| Learning custom gateway | HTTPS `image_url` kept | same Flash id — only works if **that host** is a vision model |

`OPENAI_MODEL_TASK1` is a **name override on the grading client**, not a separate provider (`docs/system-architecture.md:321`). Prod VPS sets it to `gpt-5.6-luna`. SpaceXAI string: **not in repo**. Custom = `OPENAI_BASE_URL` / `LEARNING_CONTENT_BASE_URL`.

Env rollback `LEARNING_CONTENT_MODEL=gpt-5.6-luna` + vision gateway = **all 3 surfaces including T2** leave Flash. Reverses lock #1 + #4. Not a T1-only fix.

---

## 2. Locked Aug 17 decisions (do not silent-reverse)

From `plans/260817-2058-learning-content-deepseek-v4-flash/plan.md:38-49,106-107`:

| # | Lock | Relevance |
|---|---|---|
| 4 | Cả 3 surface Flash, kể cả T1 essay. Official = text-only chart. **Cắt T1 về luna = scope cut.** | A revisits this. B/C hold it. |
| 3 | Official: flatten string, `max_tokens`, thinking off. Custom: keep `image_url`. | B keeps. A bypasses flatten for T1 only. |
| 5 | Không bump `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION`. | HOLD-SCOPE: T1 freshness via inventory hash, **not** global bump (bump T2). |
| 7 | Không sửa public/admin/prewarm call graph. | B hooks inside existing `getOrGenerate*`. No new endpoint/UI. |

Red-team #16 same plan: hybrid T1 essay ở lại vision **rejected as scope cut**.

**New evidence since lock:** live map hallucination. Product now asks grounding. That is a **new requirement**, not a silent undo. A still needs explicit user reopen of lock #4.

---

## 3. Options

### A. Hybrid: T1 learning → vision model; T2 stays Flash

**Label: REVISITS lock #4.** Aug 17: “Cắt Task 1 về luna = scope cut”. A is that cut, now as a grounding fix.

**Mechanism:** `task==='task1'` uses grading client (`createGradingOpenAiClient` + `OPENAI_API_KEY` + `OPENAI_BASE_URL` + `resolveModelForTask('task1')`). Send `image_url` (prefer **dataUrl** like rewrite — HTTPS URL may be unfetchable from gateway). Skip official flatten. `task==='task2'` stays `resolveLearningContentRuntime` / Flash.

Must include **guide + colloc + essay**. Essay-only (researcher-01 rank 3) fails: essay follows guide (`sample-essay-prompt-builder.ts:78-80`) + colloc list.

**Files**

- `learning-content-openai-runtime.ts` — task-aware runtime or 2nd client factory
- `writing-guide.service.ts`, `collocation.service.ts`, `sample-essay-framework.service.ts` — branch client/params by task
- `learning-content-completion-params.ts` — T1 vision path must **not** flatten
- tests for those + maybe `writing-guide-prompt-builder` / colloc (colloc first time gets image parts)
- `.env.example` / deploy note: T1 learning uses `OPENAI_*` not DeepSeek

**Cache:** no global version bump. Poisoned Flash T1 caches stay `current` (`GUIDE_SCHEMA_VERSION` `2026-08-16-v1`, colloc `2026-08-15-v1`, essay hash ignores model — `sample-source-identity.ts:32-42`). Need **T1-only** force/prewarm `--task task1` or a T1 freshness flag. Do not bump guide version (invalidates T2).

**Cost / latency:** 3× luna vision per T1 miss (guide 12k, colloc 6k, essay 8k budgets). Luna = reasoning, slow. Public GET already lazy-pays (`writing-guide.service.ts:118`). Higher $ than B.

**Failure modes:** T1 shares grading key/host — DeepSeek isolation leak if someone points `OPENAI_BASE_URL` at DeepSeek. Dual contract (`max_completion_tokens` vs `max_tokens`). Image fetch fail → essay still throws (`:216`); guide degrades text-only (same hallucination). Custom Flash-without-vision host: `image_url` 4xx.

**KISS:** 4/5. Least new schema. Dual runtime.

**Reverses Aug 17?** **Yes, lock #4.** Ask user before plan.

---

### B. Two-stage visual inventory (default)

**Mechanism:** one vision JSON inventory → persist on question → 3 Flash surfaces consume **text**. Official DeepSeek stays string-only (lock #3/#4).

Suggested persist (not public API):

```text
visualInventory: {
  imageContentHash: string,   // sha256 bytes from resolveQuestionVisualContentIdentity
  imageUrl: string,           // canonical URL used
  visualType: 'no-change'|'changes-over-time'|'map'|'process',
  features: [{
    label: string,            // "temple", "palace" — nouns from image
    position?: string,        // "north", "beside the sea"
    timePoint?: string,       // "1990" | "now" | "stage 2"
    change?: 'appear'|'disappear'|'convert'|'unchanged',
    from?: string, to?: string
  }],
  notes?: string,             // qualitative only; no invented figures
  generatedAt: Date,
  version: string             // inventory schema, not GUIDE_SCHEMA_VERSION
}
```

Reuse:

- Fetch + hash: `question-visual-content-identity.ts:22-76` (5MB, HTTPS, allowlist, 5s)
- Pixels to model: rewrite dataUrl (`grading-rewrite-source.ts:52`)
- Vision model: `resolveModelForTask('task1')` + `OPENAI_*` — **not** Flash
- Inject via `serializeUntrustedWritingData('visual-inventory', …)` like other untrusted blobs (`ielts-writing-framework.ts:63-67`)

**Serving (HOLD-SCOPE, no new UI):**

1. T1 `getOrGenerateGuide` / colloc / essay: if inventory missing or `imageContentHash` ≠ live bytes → generate inventory, then surface.
2. Public lazy already exists. Inventory is a dep, like guide-before-essay.
3. Admin `POST generate-*` and `prewarm:learning-content --task task1` inherit (lock #7).
4. T2: never call inventory.

**Freshness without global bump (lock #5):**

- T1 guide/colloc: serve cache only if inventory hash matches **and** existing version/parse gates.
- Essay: add inventory digest to `createSampleSourceHash` (`sample-source-identity.ts:34-41`). Image URL already hashed; **bytes** hash is the missing piece (URL rewrite / watermark replace).
- T2 caches untouched.

**Files**

- **New:** `task1-visual-inventory.ts` (schema/parse) + `task1-visual-inventory.service.ts` (vision + persist + in-flight dedupe) + tests
- **Mod:** 3 learning services + 2 prompt builders + `collocation.service.ts` `buildPrompt` + `sample-source-identity.ts` + `sample-essay-types.ts` + `learning-content-prewarm.service.ts` (inventory before G)
- **Reuse, no change:** `multimodal-source-policy.ts`, `grading-openai-runtime.ts`, `question-visual-content-identity.ts`
- **Do not:** new admin route, public DTO, Task 2 prompts, bump 3 version constants

**Cost / latency:** 1 luna vision (short JSON) + 3 Flash text. Amortized across G/C/E and later regen. First public T1 miss: image fetch ≤5s + luna + Flash G/C then E. After cache: same as today.

**Failure modes:** inventory itself hallucinates → all 3 inherit (mitigate: closed vocab of labels, map change enum, no figures, 1 repair). Image fetch fail → T1 generate must **fail**, not text-only (guide’s current lenient path is the bug). Luna reasoning slow for a caption. Persist race: CAS like essay (`sample-essay-framework.service.ts:283-308`). Inventory version drift: bump **only** inventory `version`, not guide schema.

**KISS:** 3/5. New field + 1 service. Holds product locks. One vision contract vs 3.

**Reverses Aug 17?** **No.** Surfaces stay Flash. Official stays text. Extra vision call is grading-stack, same as rewrite.

---

### C. Admin/prewarm-only inventory

Same schema as B. Public GET **never** calls vision.

On miss: (c1) serve old ungrounded cache / generate text-only, or (c2) 503 until prewarm.

**Files:** B + a flag/gate in 3 services. Prewarm already `--task task1` (`learning-content-prewarm.service.ts:70`). Admin generate already exists (`admin-writing-questions.controller.ts:312-384`). No new UI if operator runs CLI.

**Cost:** 0 vision on public. Predictable batch $.

**Failure:** published T1 without prewarm = **same live bug** (c1) or broken public GET (c2). Prod prewarm is local-only today (`assertLocalOnlyRun`, `:53-58`). C implies either lift that for T1 inventory or accept operator-only. Against “deliver grounded”.

**KISS:** 2.5/5. Same code as B + policy hole.

**Reverses Aug 17?** No. Weaker product.

---

### D. Post-generation feature validator, no inventory

Reject output if it contains “invented” nouns.

**Why weak:**

1. Gold noun list **is** the inventory. Without pixels, validator cannot know warehouse≠house.
2. Prompt already forbids invent (`sample-essay-prompt-builder.ts:28`). Live map still invented.
3. Paraphrase FP: palace vs royal building vs temple vs shrine.
4. Would need a vision model to validate → B with extra reject loop, 2× vision $.
5. Colloc/guide Vietnamese hints need a different noun extractor.

**Files:** validators in `sample-essay-model-output.ts` / guide parse. No persist.

**KISS:** 3/5 code, 1/5 works.

**Reverses Aug 17?** No. Does not ground.

---

### E. Prompt-only hardening

Add type + title + “do not invent labels not in the image”.

**Why insufficient:**

1. Official flatten = URL string (`learning-content-completion-params.ts:33-35`). No pixels.
2. `title` not in prompts today; map titles rarely list every building.
3. “Never invent” already in 3 places (essay `:28`, rubric `:25`, colloc `:333`).
4. Live counterexample given.

**Files:** prompt strings only. **KISS:** 5/5. **Works:** 0/5.

---

### Extra from code (not better than B)

| | Why not default |
|---|---|
| Env rollback all-luna | T2 also leaves Flash. Lock #1/#4. |
| Custom gateway + Flash id | Adapter keeps `image_url` (`learning-content-completion-params.ts:71-84`) but Flash has no vision on official; custom must be a **different vision model**. Hidden coupling. |
| Send dataUrl to DeepSeek | Flatten → huge base64 **text**. Worse tokens. Still not vision. |
| Unstructured caption | Weaker B. Harder to validate map appear/disappear/convert. |

---

## 4. Trade-off matrix

| Dim | A Hybrid T1 vision | **B Inventory + Flash** | C Prewarm-only inventory | D Validator | E Prompt |
|---|---|---|---|---|---|
| T1 visual fidelity | High if all 3 routed | High if inventory good | High only if prewarmed | Low | None (live fail) |
| Holds lock #4 (3× Flash) | **No** | **Yes** | Yes | Yes | Yes |
| Task 2 unchanged | Yes | Yes | Yes | Yes | Yes |
| New admin UI | No | No | No (CLI discipline) | No | No |
| Complexity | Dual client | New field + 1 service | B + serving hole | Fake gold list | 1 prompt edit |
| Cost / T1 miss | 3× luna vision | 1× luna + 3× Flash | 0 public; batch luna | 0 or 2× if vision-check | 0 |
| Public latency miss | 3× reasoning | 1× reasoning + Flash | Flash or 503 | +reject loop | same |
| Maintenance | 2 contracts | Inventory schema | B + ops runbook | Brittle noun lists | Drift |
| Fit | Fast; political cost | Best lock+ground | Ops-fragile | Does not solve | Does not solve |

---

## 5. Adoption risk

| Risk | Level | Note |
|---|---|---|
| DeepSeek vision later | Low soon | 2026-08-18 official still text-only. Re-check before implementing A “because Flash got vision”. |
| Luna as inventory model | Med | Reasoning model; slow/$$ for a caption. HOLD-SCOPE reuse `OPENAI_MODEL_TASK1`. Faster mini-vision = later env, not this plan. |
| Inventory hallucination | Med | Single point of failure. Closed schema + repair. Spot-check map `6a156b2648e1713b2ca370c6`. |
| Poisoned Flash T1 cache | High if ignored | Lock #5: no global bump. B’s hash gate is the invalidate. A needs explicit `--task task1` force. |
| Image fetch / allowlist | Med | Same policy as rewrite (`SAMPLE_ESSAY_IMAGE_HOSTS`, `cms.youpass.vn`, R2). Fail closed on T1. |
| A without user reopen | **Political** | Lock #4 + red-team #16. |

---

## 6. Architectural fit

- 3 surfaces already isolated from grading (`learning-content-openai-runtime.ts:29-33`). B keeps that. A punches a T1 hole back to `OPENAI_*`.
- Image identity already exists for grading/rewrite, unused by learning. B is the missing consumer.
- Essay already depends on G+C (`sample-essay-framework.service.ts:184-199`). Inventory is one more T1 dep. Parallel G+C stays; inventory **before** both.
- Colloc was intentionally text-only (Aug 15). B is the KISS way to ground colloc **without** giving colloc its own vision call.
- Prewarm already task-filterable. Hook inventory first; no new CLI.
- Cache stamps have no model field (researcher-02 routing 2026-08-17). Do not put model into version strings.

---

## 7. HOLD-SCOPE plan shape (if B accepted)

1. Inventory service + persist + hash gate. T1 generate fails if image invalid (close guide lenient hole for T1).
2. Inject inventory text into T1 guide / colloc / essay prompts. Task 2 builders untouched.
3. Essay `sourceHash` includes inventory digest. No bump of `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION`.
4. Prewarm T1: inventory then existing G→C→E. Admin generate inherits.
5. Force-regen poisoned map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process smoke.
6. Docs: one paragraph in `docs/system-architecture.md` learning-content note — inventory is T1-only, not a public field.

Non-goals: Task 2, admin inventory editor, public inventory GET, DeepSeek vision, changing grading to send `image_url`.

---

## 8. Sources

| # | Source | Weight |
|---|---|---|
| 1 | Official DeepSeek Chat Completions / Responses / Pricing (fetched 2026-08-18) | Highest |
| 2 | `plans/260817-2058-.../plan.md` locks + `reports/researcher-01-deepseek-v4-flash-api.md` | Highest (product lock) |
| 3 | Live code: adapter, 3 services, rewrite dataUrl, visual hash | Highest |
| 4 | `plans/260815-2142-.../plan.md` multimodal + colloc text-only | High |
| 5 | Live map `6a156b2648e1713b2ca370c6` (given) | High (product fail) |
| 6 | `docs/system-architecture.md:320-321`, `docs/deployment-guide.md:147-168` | High (ops) |

No single-source claim. Vision-absent = 3 official pages + HF-era researcher-01 + live flatten tests.

---

## 9. Limitations (not covered)

- No live Flash `image_url` 422 body this session (schema still string-only; same as 08-17).
- No bake-off inventory-from-luna vs T1-hybrid-luna on the map question.
- Did not measure luna caption latency vs Flash essay.
- Did not inspect Mongo bytes of `6a156b2648e1713b2ca370c6`.
- Grading score path also text-only (`grading.service.ts:133-141`) — out of scope; rewrite is the proven vision pattern.
- SpaceXAI: not in repo; treat as `OPENAI_BASE_URL` if that is the VPS gateway.

---

## Unresolved questions

1. User reopen lock #4? If yes, A is smaller PR. Default this report = **no**, pick B.
2. Inventory miss on public GET: lazy vision (B) or 503 (C)? Default B.
3. Inventory model = `OPENAI_MODEL_TASK1` (luna, slow) or later cheaper vision? HOLD-SCOPE = TASK1.
4. Close guide lenient-image for T1 (fail if no visual) — recommended; confirm (changes Aug 15 “lenient guide”).
5. Persist inventory on unpublished drafts during admin generate? Yes if generate T1 before publish.

---

Status: DONE  
Summary: Official DeepSeek still text-only; flatten + “do not invent” caused live map hallucination. HOLD-SCOPE default = B (one vision inventory, 3 Flash surfaces). A revisits lock #4. D/E do not work.  
Concerns/Blockers: none for research; implementer must not apply A without user reopen of lock #4.
