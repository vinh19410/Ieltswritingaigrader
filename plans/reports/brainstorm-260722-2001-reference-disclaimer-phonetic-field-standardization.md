# Brainstorm: Disclaimer tham khảo và chuẩn hóa trường phonetic

Date: 2026-07-22
Status: **Implemented** — official release candidate pending PR/production maintenance

## Outcome

- Disclaimer kết quả không nhắc đến AI, nói rõ điểm số và phản hồi chỉ để tham khảo.
- Toàn bộ dữ liệu phiên âm dùng tên trường `phonetic`; không dùng `ipa` trong contract, prompt, API response, cache, frontend hoặc test.
- Giá trị `phonetic` hiển thị theo dạng có dấu gạch chéo, ví dụ `/fəˈnet.ɪk/`.

## User-confirmed decisions

1. Disclaimer chính thức:

   > Điểm số và phản hồi chỉ mang tính chất tham khảo. Kết quả IELTS chính thức có thể khác.

2. Dùng `phonetic` trên toàn bộ hệ thống thay cho `ipa`.
3. Phiên âm hiển thị theo định dạng `/.../`.

## Evidence at brainstorm time

- `apps/web/src/i18n/locales/vi/common.json` đang chứa disclaimer cũ có cụm “Feedback do AI tạo”.
- `packages/contracts/src/vocabulary-contracts.ts` đang dùng field `ipa` trong vocabulary result schema.
- `apps/api/src/vocabulary/vocabulary-prompt-builder.ts` đang yêu cầu model trả field `ipa`.
- Grading rewrite/collocation đã dùng field `phonetic` tại `packages/contracts/src/grading-contracts.ts` và các API/UI liên quan.
- Một số fixture hiện dùng `phonetic` không có dấu `/.../`, nên chỉ đổi tên field chưa đủ để đạt chuẩn hiển thị đã chốt.
- `vocabulary_cache` có khả năng chứa document cũ với field `ipa` do seed prompt và schema hiện tại.

## Constraints

- `phonetic` là tên field chuẩn duy nhất ở trạng thái cuối.
- Không duy trì song song `ipa` và `phonetic` trong public contract hoặc dữ liệu mới.
- Migration phải bảo toàn phiên âm đã có; không gọi model tạo lại chỉ để đổi tên field.
- Chuẩn hóa dấu `/` phải idempotent: dữ liệu `/fəˈnet.ɪk/` không được thành `//fəˈnet.ɪk//`.
- Không làm hỏng dữ liệu collocation/rewrite đang dùng `phonetic`.
- Disclaimer mới phải giữ ý nghĩa giới hạn độ chính xác của kết quả IELTS nhưng không nhắc đến nguồn tạo phản hồi.

## Non-goals

- Không thêm audio pronunciation hoặc text-to-speech.
- Không thay đổi nội dung feedback, cách tính band hoặc grading prompt ngoài trường phiên âm.
- Không đổi tên các khái niệm IELTS như Lexical Resource.
- Không viết lại toàn bộ Terms/Privacy; chỉ đồng bộ disclaimer liên quan trực tiếp nếu dùng cùng thông điệp kết quả tham khảo.

## Options considered

### A. Chỉ đổi vocabulary `ipa` thành `phonetic`

Nhỏ nhất, nhưng chưa đảm bảo dữ liệu collocation cũ có định dạng `/.../` và chưa xử lý cache hiện hữu.

### B. Giữ fallback đọc cả `ipa` và `phonetic` lâu dài

Giảm rủi ro rollout, nhưng trái quyết định “toàn bộ dùng phonetic”, tạo hai contract ngầm và kéo dài legacy.

### C. Chuẩn hóa dứt điểm field, format và dữ liệu cũ — chosen

- Đổi vocabulary schema/prompt/types từ `ipa` sang `phonetic`.
- Chuẩn hóa mọi giá trị `phonetic` về `/.../` tại boundary tạo/nhận dữ liệu.
- Migration `vocabulary_cache` từ `ipa` sang `phonetic`, sau đó xóa field legacy.
- Cập nhật fixtures/tests và mọi consumer.
- Không trả `ipa` trong API response sau migration.

Phương án C phù hợp quyết định người dùng và tạo một contract duy nhất, dễ duy trì.

## Canonical contract

Ví dụ vocabulary/collocation item:

```json
{
  "word": "phonetic",
  "phonetic": "/fəˈnet.ɪk/"
}
```

Quy tắc:

- Key luôn là `phonetic`.
- Value là chuỗi phiên âm có đúng một cặp `/` bao quanh.
- Trim khoảng trắng trước khi kiểm tra/thêm dấu `/`.
- Không chấp nhận value rỗng hoặc chỉ có `//`.
- Prompt gọi khái niệm này là “phonetic pronunciation”; không yêu cầu key `ipa`.

## Migration direction

1. Xác định document `vocabulary_cache` có `ipa`.
2. Chuyển giá trị sang `phonetic` khi `phonetic` chưa tồn tại.
3. Chuẩn hóa giá trị sang `/.../`.
4. Xóa field `ipa` khỏi document đã chuyển.
5. Cập nhật schema, prompt, seed path, API và tests dùng `phonetic`.
6. Kiểm tra không còn `ipa` trong active source; plan/report lịch sử không cần sửa.

Nếu document đồng thời có cả hai field, ưu tiên `phonetic` hiện hữu sau khi validate; `ipa` chỉ là nguồn fallback migration rồi bị xóa.

## Likely touch points

- `apps/web/src/i18n/locales/vi/common.json`
- `packages/contracts/src/vocabulary-contracts.ts`
- `apps/api/src/vocabulary/vocabulary-prompt-builder.ts`
- `apps/api/src/vocabulary/vocabulary.service.ts`
- `apps/api/src/scripts/seed-vocabulary-cache.ts`
- Vocabulary API/service tests và frontend consumers nếu có
- Grading rewrite prompt/normalization/tests để bảo đảm `phonetic` luôn có `/.../`
- Migration hoặc maintenance script cho collection `vocabulary_cache`

## Acceptance criteria

1. Disclaimer hiển thị đúng: “Điểm số và phản hồi chỉ mang tính chất tham khảo. Kết quả IELTS chính thức có thể khác.”
2. Không còn disclaimer cũ “Feedback do AI tạo chỉ dùng để học. Điểm IELTS chính thức có thể khác.” trong active UI.
3. Không còn field `ipa` trong active contracts, prompt JSON, API response, frontend access hoặc test fixtures.
4. Vocabulary lookup và grading collocations đều dùng `phonetic`.
5. Phiên âm hiển thị dạng `/fəˈnet.ɪk/`; không thiếu slash và không có double slash.
6. Cache cũ được chuyển sang `phonetic` mà không làm mất giá trị phiên âm.
7. Contract tests, API tests, web tests, typecheck và build liên quan đều pass.
8. Search toàn repo chỉ có thể còn từ `ipa` trong plans/reports lịch sử hoặc nội dung tham chiếu không chạy; active source phải sạch.

## Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Deploy code trước migration làm cache cũ thiếu `phonetic` | Plan quy định thứ tự rollout/migration và smoke test lookup cache |
| Dữ liệu cũ đã có slash, normalization thêm slash lần nữa | Dùng helper idempotent, test cả raw và slash-wrapped input |
| Dữ liệu có cả `ipa` và `phonetic` khác nhau | Ưu tiên `phonetic` hợp lệ, log/count conflict trước khi xóa legacy |
| Prompt sinh chuỗi không đúng format | Normalize và validate ở service boundary, không tin output trực tiếp |

## Next workflow

Implementation and beta merge are complete under `plans/260722-2015-issue-63-phonetic-field-standardization-and-advisory-disclaimer/`. Official ship publishes the image without auto-deploy; production migration and manual rollout follow the runbook.

## Unresolved questions

None.
