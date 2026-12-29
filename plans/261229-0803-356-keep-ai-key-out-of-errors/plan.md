---
title: "Không in khóa AI ra log của Worker"
description: "Tạo mọi client OpenAI của Worker ở một nơi và lọc khóa khỏi phản hồi lỗi ngay trong fetch."
status: completed
priority: P1
effort: "2h"
tags: [api-worker, security, bugfix]
created: 2026-12-29
issue: 356
---

# Không in khóa AI ra log của Worker

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/356 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test)

Có nhà cung cấp nhắc lại khóa trong câu lỗi 401. SDK `openai` tạo đối tượng lỗi từ phản hồi đó, nên khóa nằm ở cả `message`, `stack` và `error.error`. `completeLearningChat` (`apps/api-worker/src/services/learning-content-ai.ts:129`) không che; `logSurfaceFailure` (`apps/api-worker/src/routes/public/writing-questions.ts:19`) in `message`, `stack` và chuỗi `cause`.

`apps/api-worker/test/learning-content-key-redaction.test.ts` gọi ba route với nhà cung cấp giả: collocation in khóa ở `message` và `stack`; hướng dẫn và bài mẫu in khóa ở `cause`, vì `runValidatedWritingGeneration` bọc lỗi gốc.

Nơi thứ hai ghi log: khi tạo bài mẫu mà bước collocation lỗi, `ensureSampleEssayDependencies` (`apps/api-worker/src/services/sample-essay-anchors.ts:143`) đưa nguyên đối tượng lỗi vào `console.warn`, gồm cả `error` và `headers`.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Một hàm `createWorkerOpenAi` trong `apps/api-worker/src/utils/openai-client.ts`, bốn nơi tạo client đều dùng | Đúng gợi ý của issue; lệnh gọi AI thêm sau này không cần tự nhớ che |
| Lọc trong `fetch`, trước khi SDK đọc phản hồi | `stack` được chụp lúc tạo lỗi; che sau đó thì đã muộn |
| Lọc từng chuỗi sau khi parse JSON, rồi lọc lại cả văn bản | JSON có thể viết `/` thành `\/`: thay chuỗi trên văn bản thô sẽ bỏ sót, SDK parse xong khóa hiện lại (đã thử) |
| Lọc cả header của phản hồi lỗi | SDK gắn `headers` vào đối tượng lỗi |
| Chỉ đọc phản hồi lỗi (`!response.ok`) | Đọc phản hồi thành công trong `fetch` làm timeout của SDK tính cả thời gian model viết bài, vì có nhà cung cấp gửi header trước |
| Giữ timeout và số lần thử lại của từng nơi | Không đổi hành vi gọi AI. Khác biệt duy nhất: thời gian đọc phản hồi lỗi nay tính vào timeout (xem Risk) |
| Khóa rỗng thì `createWorkerOpenAi` báo lỗi ngay | `replaceAll('', …)` chèn `[redacted]` vào giữa mọi ký tự |
| Test `scripts/test/worker-openai-client.test.mjs` chặn `new OpenAI(` ở nơi khác | Repo không có lint; client tạo riêng sẽ không được lọc mà vẫn biên dịch được |
| Bỏ `redactApiKey` và năm chỗ gọi | Một cơ chế thay cho hai; test của #339 và #344 vẫn canh các đường cũ |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Một nơi tạo client, lọc khóa trong fetch](./phase-01-central-openai-client.md) | Completed |

## Success Criteria

- [x] Nhà cung cấp trả 401 có khóa: log của ba route học liệu chứa `[redacted]`, không chứa khóa, ở cả `message`, `stack`, `cause`.
- [x] Collocation lỗi khi tạo bài mẫu: đối tượng lỗi trong `console.warn` không chứa khóa.
- [x] Toàn bộ đối tượng lỗi (`message`, `stack`, `error`, `headers`, `cause`) không chứa khóa, kể cả khi JSON viết `/` thành `\/`.
- [x] Câu lỗi còn lại, mã HTTP, header thử lại và số lần thử lại giữ nguyên; phản hồi thành công không bị đọc trước.
- [x] Trong `apps/api-worker/src` chỉ còn một chỗ `new OpenAI(`.
- [x] Test của #339 và #344 vẫn đạt mà không sửa.
- [ ] `Deploy staging` xanh sau khi merge. Bước này chỉ chứng minh đường gọi AI bình thường không hỏng, không chứng minh việc lọc khóa.

## Non-goals

- Log cho route quản trị (#338); phiên này chỉ làm cho lỗi an toàn để ghi.
- `remove-watermark-core.ts`: gọi HTTP trực tiếp, chỉ ghi mã HTTP và mã lỗi đã lọc.
- `apps/api` (API cũ trên VPS).
- Bỏ `LEARNING_CONTENT_*`: một phiên khác đang làm, sẽ dùng lại `createWorkerOpenAi`.
- Log cũ: người vận hành tự kiểm tra dòng 401 của ba route trong Workers Logs. Nếu thấy khóa thì đổi khóa.

## Red Team Review

### Session — 2026-12-29
**Findings:** 3 (3 accepted, 0 rejected) · 0 Critical, 0 High, 3 Medium. Một người phản biện, hai góc nhìn (bảo mật, giả định).

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Phản hồi lỗi bị treo giữa chừng làm chậm lần thử lại | Medium | Accept: ghi vào Risk | plan, Phase 1 |
| 2 | Bỏ sót `console.warn` ở `sample-essay-anchors.ts:143` | Medium | Accept: thêm test | plan, Phase 1 |
| 3 | Plan ghi sai: hướng dẫn in khóa ở `cause`, không phải `message` | Medium | Accept: đã sửa | plan |

## Validation Log

### Session 1 — 2026-12-29
- Kiểm chứng (Light, Fact Checker): bốn nơi tạo client, năm chỗ gọi `redactApiKey`, timeout, số lần thử lại và danh sách tệp đều đúng. Hai claim sai đã sửa (dòng 1 và 3 ở trên).
- Cố vấn `kongming`: CONDITIONAL với ba điều kiện, đã đưa cả ba vào Phase 1: chặn khóa rỗng; không đường nào trả phản hồi lỗi gốc; test quét toàn bộ đối tượng lỗi. Nhận thêm test chặn `new OpenAI(` và test cho phản hồi 200 không phải JSON.
- Trước khi ship, chấm rủi ro và cố vấn cùng nêu: phản hồi lỗi bị treo chỉ dừng nếu runtime hủy được việc đọc. Đã sửa: hàm tự dừng theo tín hiệu hủy của SDK, có test.
- Câu hỏi cho người dùng: không có. Issue đã nêu cách sửa.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-central-openai-client.md`
- Decision deltas checked: 6 · Unresolved contradictions: 0
