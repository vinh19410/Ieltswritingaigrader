# Research: Task 1 Academic overview — official vs teaching (no figures)

**Date:** 2026-08-16  
**Role:** Technical Analyst / researcher  
**Scope:** inform product fix — generated overviews leak specific figures (`around 54%`, `just over 20%`)  
**Method:** repo scout + official IELTS.org May 2023 PDF + official sample examiner comments + IDP partner articles + Simon / Liz / Jacky  
**Not covered:** live examiner interviews; full Cambridge book script corpus; GT Task 1

Owner product rules (requested scope, not optional):
- Overview: **do NOT** mention specific figures/data
- Change **or** no-change: only selected max, min, trend, similarities, differences (pick by question)
- Must satisfy prompt language “main features / important features”
- Length: **2–3 sentences**

---

## Summary

- Official TA **never forbids numbers in the overview paragraph**. Band 7 wants a **clear overview** + categorised data + main trends/differences. Band 6 wants overview *attempted* and information “supported using figures/data” — that phrase is about the **whole response**, not the overview sentence. Band 5 punishes **no data anywhere** + detail without bigger picture. Source: IELTS.org Writing Band Descriptors, May 2023 (`ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf`); quoted in repo at `apps/api/src/grading/grading-prompt-builder.ts:19-25`.
- Official examiner **model** of a good overview has **zero numbers**: “audiences for radio peak in the morning, and for TV, in the evening”. Missing that overview caps content. Missing figures in the **body** is a separate TA hit (“include some reference to the figures given on the graph”). Source: IELTS Academic Writing Sample Tasks 2023, examiner comments Task 1B Script A (Band 6) + Task 1A Script A (Band 5).
- **IDP official teaching (partner, not the public descriptor) is explicit DON’T:** “do not need to present data (E.g., numbers, statistics)”; “These overviews do NOT include data or figures”; table DON’T = “Include data or figures in your overview” / “Highlight key features with data (figures)”. Data belongs in **key-features / body**. Sources: [IDP overview article](https://ielts.idp.com/prepare/article-overview-task-1-ielts-academic-writing) (2021-04-16); [IDP Band 7 TA article](https://ielts.idp.com/prepare/article-ielts-academic-writing-task-1-band-7-task-achievement) (2020-05-08).
- Teacher consensus matches IDP, not “numbers OK in overview”:
  - **Simon** (ex-examiner): separate overview, **2 sentences**, no numerals. Model: “the proportion … increased in each country… a much larger percentage of Canadians and Americans… Canada experienced the fastest growth.” Figures only in body (`about 20%`, `around 70%`). “Include some numbers if you want to score well” = **body**. [Simon 2018 overview](https://web.archive.org/web/20250911190702/https://www.ielts-simon.com/ielts-help-and-english-pr/2018/05/ielts-writing-task-1-the-overview-is-key.html); [Simon 2010 full essay](https://web.archive.org/web/20250803182845/https://www.ielts-simon.com/ielts-help-and-english-pr/2010/08/ielts-writing-task-1-full-essay.html).
  - **Liz**: overview = collect key features in **one** paragraph; body “support your sentences with data” or TA drops. Comment 2025-10-03: “no rules for number of sentences”; “overview is **usually two sentences** because usually two, three or four key features”. [ieltsliz.com/writing-task-1-paragraphs/](https://ieltsliz.com/writing-task-1-paragraphs/).
  - **Jacky**: overview = general trends only, “detail comes later”; form **two or three sentences ~40 words**; numbers go body. [ieltsjacky.com/ielts-academic-writing.html](https://www.ieltsjacky.com/ielts-academic-writing.html).
- Prompt rubric language is official and stable: “Summarise the information by selecting and reporting the **main features**, and make comparisons where relevant.” IELTS.org sample tasks 1A/1B, 2023. Overview = the *selection/summary* of those features; body = *report + comparisons + data*.
- Repo today **locks Overall = exactly 2 sentences** (generation + validator + repair + sample hard limit) and **does not ban figures**. Grading sweep (a) “overview present **and supported by data**” will fight a figure-ban unless rewritten. Verified: `ielts-writing-framework.ts:20-21,88`; `ielts-writing-structure-validator.ts:107-108`; `sample-essay-prompt-builder.ts:27`; `grading-prompt-builder.ts:174,181`.
- **Ranked product choice:** Ban specific numerals in **generated** overview (sample/guide/rewrite). Keep figures in body. Do **not** deduct official TA solely because a student put a number in overview. Keep generation lock at **exactly 2 sentences**; teach students **2, max 3**. Do not silently widen validator to 2–3 (owner 2–3 = teaching flexibility; 3-sentence overviews are the leak path).

---

## Official vs teaching convention

| Dimension | Official scoring (Cambridge / IDP / BC descriptors) | Partner teaching (IDP articles) | Reputable teachers (Simon / Liz / Jacky) | WriteBuddy today |
|---|---|---|---|---|
| Must have overview? | Yes. No overview → TA ≤5. Weak/attempted → ≤6. Clear → 7+ | Yes, second sentence or end; “lose marks if omit / unclear” | Yes; Liz: biggest TA lever; Simon: “overview is key” | Yes. Cap table `grading-prompt-builder.ts:72-74` |
| Figures in overview? | **Not banned.** Examiner still models overview *without* numbers. Figures required **somewhere** or Band 5 “no data to support” | **Don’t.** “do not need / do NOT include data or figures” | **Don’t.** Overview = trends/max-min/stages. Numerals = body | **Not banned.** Models leak `54%` / `20%` |
| “Supported by data” | Whole-task Band 6 wording. Body is the intended home | Body/key features “must present key features and use data” | Liz/Jacky/Simon: data in details paragraphs | Sweep (a) ties **overview + data** in one check `:181` — **conflict** |
| What to select | “main features”; Band 7 “main trends or differences”; Band 8 “skilfully selected” | Trends, changes, developments, stages, noticeable features; highs/lows; map change; process start→end | 2–4 key features only; skip the rest (Simon: “must select and skip”) | Guide matrix 4 types `:38-43`; grading “FOREGROUND 2-3 salient features” `:174` |
| Sentence count | **No rule.** Official IDP examples often **1** sentence after intro | 1 overview sentence typical in their tables | Simon: **2**. Liz: **usually 2**, no official rule. Jacky: **2–3** (~40 words) | **Exactly 2** hard lock (plan `260723` decision 3 + 4 layers) |
| Paragraph place | Any; “many ways to achieve a band” (sample PDF p.8) | Prefer after intro so it isn’t dropped if time runs out | After intro (Liz/Simon/Jacky). End also OK (Liz 2025-03-19) | Fixed role `overview` as P2 |
| Map / process | Same TA: overview of stages / spatial change. “Data” = named features, not % | Map: village farming→tourist. Process: N stages, start→end | Same split: overview = stages/changes; body = sequence/areas | Guide: map changes; process stages+linear/cyclical `:41-42` |

**Credibility rank:** IELTS.org May 2023 PDF + official sample examiner comments > IDP partner articles > Simon (ex-examiner models) > Liz / Jacky (high-adoption teachers). Tutorials that say “Band 9 technique: never numbers” overclaim — official scoring is softer.

---

## Trade-off matrix (what to ship)

| Option | Fit to official TA | Fit to owner rule | Leak-figure risk | Grading fairness | Complexity | Maintenance |
|---|---|---|---|---|---|---|
| **A. Ban numerals in generated overview; data only in body; do not TA-punish student numerals in overview** | High — matches examiner model + Band 6 “figures” on the *response* | High | Low | High if sweep (a) rewritten | Low — prompt + 1 grading line | Low |
| **B. Allow approx. figures in overview** (`just over 20%`) | Also legal officially | **Violates owner scope** | High (status-quo bug) | Neutral | None | None |
| **C. Ban figures *and* deduct TA if student uses them** | **Over-strict vs official** (plan `260723` decision 7: framework ≠ band) | Matches teaching, breaks scoring split | Low | **High adoption risk** — student Band 7 official script marked 6 | Medium | High (false positives) |
| **D. Widen overview to 2–3 sentences in validator** | Irrelevant to official | Matches owner “2–3” literally | **Higher** — 3rd sentence usually a number | Neutral | Medium (4-layer lock + tests) | Medium |

**Ranked choice: A.**  
B rejected (owner + IDP + teachers + current bug).  
C rejected (official scoring would not deduct; repo already forbids auto-deduct for layout — `ielts-writing-framework.ts:53-54`, plan `260723` #7).  
D not needed for the figure bug; 3rd sentence is how models smuggle `54%`. Keep lock = 2.

---

## Adoption risk

| Surface | Maturity | Break risk | Abandon / drift risk |
|---|---|---|---|
| Official descriptors (May 2023) | Stable public scale; last published review 2023-05-03 | Low. Wording already copied verbatim in `TASK_ACHIEVEMENT_DESCRIPTORS` | Low. Do not paraphrase (comment `:5-10`) |
| IDP “no numbers in overview” | Teaching page, not the examiner key-criteria PDF | Medium if someone treats it as a scoring law | Low — still live 2026 |
| Simon 2-sentence no-figure model | 2010–2018 posts, still canonical in VN market | Low for generation style | Site 404 without www; use archive |
| Liz | Live 2026 comments confirm “usually 2”, data in body | JS-protected pages; quote from comments + paragraphs page | Low |
| Repo 2-sentence lock | Validated 2026-07-23; reconfirmed 2026-08-16 (overview stays 2 when intro became 1) | **High if D applied** — 4 layers + tests | Lock is the anti-drift mechanism |

---

## Architectural fit

Existing stack already has the right *shape*: 4 paragraphs, overview as own role, 4 visual types, “framework = coaching not band”.

| Layer | Current | Change for A |
|---|---|---|
| Rubric `TASK_1_GENERATION_RULES` `:17-24` | 4 paras; overview **exactly 2** sentences; no figure rule | Add: “Overview names 2–3 main features only. No specific figures, percentages, or raw quantities. Superlatives/trend words only. Put all numbers in body1/body2.” Keep 2-sentence lock. |
| Sample hard limit `sample-essay-prompt-builder.ts:27-28` | 2 sentences; “Never invent … absent from visual” (does **not** stop copying real 54%) | Same ban: “Overview: no numerals / % / ‘around N’. Invent **or copy** of specific quantities in overview is a hard fail.” |
| Guide `writing-guide-task1-system-prompt.ts:38-43` | Per-type *what* to teach; no “no numbers” | Add one line on overviewHint: “name features, never quote figures.” Word cap 30 already helps. |
| Validator `ielts-writing-structure-validator.ts:107-108` | Sentence count == 2 only | **Do not** add regex-ban on digits (false + on years in intro, “two stages”, “six steps”). Keep count=2. Optional later: overview digit lint as **repair hint**, not band. |
| Grading `grading-prompt-builder.ts:174,181` | “FOREGROUND 2-3 salient features” (good) + “(a) overview present **and supported by data**” (**bad coupling**) | Split (a): overview present + names main features **without requiring numerals**. Move “supported by figures/data” to body check (already (c)). |
| Plan `260723` decision 3 | “Overall đúng 2 câu” | Keep. Owner “2–3” = teaching hint, not validator reopen. Surface if owner wants D. |

---

## How each visual type picks features

Pick **2, rarely 3**. Never list every category. Source mix: IDP question list + repo guide matrix `writing-guide-task1-system-prompt.ts:38-43` + Jacky “couple of main features” + grading `:174`.

| `visualType` | What “main features” means | Sentence 1 (typical) | Sentence 2 (typical) | Never in overview |
|---|---|---|---|---|
| **no-change** (single time point) | Biggest / smallest / most notable contrast. **No trend verbs.** Repo `:39`; grading `:171` | Highest vs lowest category (or largest share) | Second contrast: cluster of similar categories, or male/female gap | `54%`, `just over 20%`; “rose/fell” |
| **changes-over-time** | Overall direction + standout exception / fastest change. Repo `:40`; IDP “increase, decrease, fluctuation, high/low, future” | All / most series went up/down/mixed | Who led + who was the counter-trend | Year-by-year path; every series; exact peaks |
| **map** | Appeared / disappeared / converted; unchanged if striking. Repo `:41`; IDP “farming village → tourist destination” | Dominant transformation | One secondary spatial contrast (north vs south, old vs new) | Invented metres; every building name |
| **process** | How many stages, start→end, linear vs cyclical. Repo `:42`; IDP “six steps … raw materials … final product” | N stages + start and end states | Linear or cycle / extra loop | Quantities not on diagram; every minor arrow |

**Selection rule (all types):** if the question highlights a comparison (men/women, 1970 vs 1990, two maps), that comparison **is** a main feature. If the visual is static pie/bar, max+min **is** the feature. Do not force “trend” onto no-change (already a repo hard rule `:36`).

---

## Sentence count: 2 vs 2–3

| Source | Count |
|---|---|
| Official descriptors / sample PDF | No count. IDP worked examples = **1** sentence overview |
| Simon | **2** sentences, own paragraph — “this is why I recommend…” |
| Liz 2025-10-03 | No official rule. **Usually 2** (2–4 features) |
| Jacky | **2 or 3** sentences, ~40 words |
| Owner this task | **2–3** |
| Repo lock (validated `260723` #3; reconfirmed `260815` “overview giữ 2 câu”) | **Exactly 2**. Repair: `describeWritingStructureRepairs` `overall_sentence_count` `:88`. Validator `:107-108`. Sample `:27` |

**Recommendation:**  
- **Generated sample/rewrite:** keep **exactly 2** (KISS, already locked, matches Simon + Liz “usually”, blocks the 3rd-sentence number dump).  
- **Guide `overviewHint` + student-facing VI:** “2 câu; 3 chỉ khi có đúng 3 feature và **vẫn không có số**.”  
- **Grading:** do **not** cap TA for 1 or 3 sentences (already the coaching/scoring split).  
- If owner insists generated text may be 3 sentences: that is a **new decision** — reopen the 4-layer lock; do not treat this research as that reopen.

---

## Recommended product wording

### English prompt snippet (generation / sample / rewrite)

```text
OVERVIEW (paragraph 2, exactly 2 sentences):
Summarise only the main features the task asks for (highest/lowest, overall trend,
key similarity/difference, map change, or process start→end).
Do NOT include specific figures, percentages, raw quantities, or hedges that still
name a number ("around 54%", "just over 20%", "approximately 3 million").
Use qualitative comparison only (the largest share, a marked rise, far higher than).
All numbers belong in body1/body2, where every figure must be taken from the visual.
```

### Vietnamese teaching hint (`overviewHint` / UI)

```text
Overview = 2 câu tóm tắt đặc điểm chính (cao nhất/thấp nhất, xu hướng, giống/khác,
thay đổi bản đồ, hoặc số bước quy trình). Không viết số liệu. Số để Body.
```

Optional 3rd-sentence coach (hint only, not validator):  
`Được 3 câu nếu có đúng 3 feature; câu 3 vẫn cấm số.`

---

## Risk: BAN figures in overview vs grading “supported by data”

Current coupling (`grading-prompt-builder.ts:181`):

> (a) Is an overview present and **supported by data**?

Plus Band 6 quote `:23` and cap `:76` “no data to support the description → TA ≤5”.

If generation bans figures but grading still reads (a) as “overview must contain numbers”:

| Failure | Likelihood | Impact |
|---|---|---|
| Sample/rewrite: model puts numbers back to satisfy (a) / Band 6 quote | High | Bug returns |
| Grader flags a correct no-number overview as weak TA / MISSING data | High | False TA errors; student confusion |
| Grader applies Band 5 cap `:76` because overview has no digits even when body is fully sourced | Medium | Band too low vs official |
| Student who *does* put `around 54%` in overview gets punished after we taught “don’t” — wait, that’s fine for **coaching**; **not** fine if it lowers official band | Medium if C slips in | Violates decision 7 |

**Mitigation (must ship with the ban, same PR):**

Rewrite sweep (a)+(c):

```text
(a) Is a clear overview present that states the main features
    (trends / differences / stages) without requiring numerals in that paragraph?
(c) Are key features in the body supported by figures/data from the visual?
    Missing data in the BODY (not the overview) may match Band 5
    "no data to support the description".
```

Also tighten `:174`: “salient features” = named categories/trends, **not** quoted values.

Keep official Band 6 sentence in `TASK_ACHIEVEMENT_DESCRIPTORS` (must stay verbatim — `:5-10`) but add a one-line coach: *“figures/data” = body support, not a requirement to put numbers in the overview.*

---

## Ranked recommendation

1. **Ship A on generation + grading split** (this is the product fix).  
2. Keep **exactly 2** sentences on sample/rewrite. Teach 2–3.  
3. Do **not** TA-deduct students for numbers in overview; coach them off.  
4. Reject B (status quo) and C (over-strict scoring).  
5. Park D until owner explicitly reopens the `260723` 2-sentence lock.

---

## Limitations

- Liz model-answer HTML is JS-protected; Liz quotes are from the paragraphs page + 2025 comments, not a full model scrape.
- British Council Take IELTS PDF (`academic_writing_task_1_writing_the_overview_0.pdf`) fetch failed; IDP (same partnership) used instead.
- Did not re-score a Cambridge Official Guide script that *does* put an approximate figure in sentence 2 — those exist and still get high TA. That is why C is rejected.
- No empirical count of WriteBuddy cached samples that currently leak figures (scout was prompt-level, not Mongo).

---

## Unresolved questions

1. Owner “2–3 sentences” vs validated lock “exactly 2”: keep lock (recommended) or reopen 4 layers?
2. Ban “specific figures” — are **count words** allowed (`six stages`, `two maps`)? Recommend **allow** (IDP process example uses “six steps”). Ban digits/`%`/`million`/`°C`.
3. Years in overview (`from 1999 to 2009`)? Recommend **allow in intro only**; overview uses “over the period” unless the year *is* the feature (a single peak year as a trend word, still no value).
4. Should overview digit-lint be a **structural repair** (burns the 1 repair budget) or only a prompt rule? Recommend prompt-only first (YAGNI).

---

Status: DONE  
Summary: Official TA does not ban overview numbers, but IDP + Simon + Liz + Jacky + official examiner model all put figures in the body. Ship a generation ban + split grading check (a)/(c); keep the 2-sentence lock.  
Concerns/Blockers: Owner 2–3 vs repo exactly-2 is a product decision, not a research gap — do not widen the validator unless owner reopens `260723` #3.
