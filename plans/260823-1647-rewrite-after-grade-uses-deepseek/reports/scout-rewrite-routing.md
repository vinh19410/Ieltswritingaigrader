# Scout: rewrite vs grading model routing

Status: DONE_WITH_CONCERNS

HEAD develop: grading T1/T2 + mọi nhánh rewrite + extract + onboarding = `OPENAI_MODEL` (T1 grading có `OPENAI_MODEL_TASK1`). Learning surfaces đã DeepSeek.

WIP over-scope: `grading.service.ts` + `onboarding.service.ts` → `LEARNING_CONTENT_*`. Extract/inventory chỉ pin `resolveVisionRuntime` (official OpenAI) — không phải DeepSeek.

Cache rewrite không đọc `rewriteFrameworkVersion` / model. Luna HIT sống.

T1 `verified_visual` phải giữ official OpenAI. Dispatch theo `imageUrl`, không theo `task===task1`.

Trigger không đổi: grade xong → UI `shouldFetchRewrite` → `POST /grading/:id/rewrite`.
