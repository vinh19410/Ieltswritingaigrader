---
phase: 3
title: "Admin web manual scan button and docs"
status: completed
priority: P1
effort: "0.5d"
dependencies: [2]
---

# Phase 3: Admin web manual scan button and docs

## Overview

Thêm nút **"Quét thủ công"** vào toolbar `/admin/questions`: bấm → gọi `POST /admin/questions/crawl`, disable + spinner khi đang chạy, poll `GET /admin/questions/crawl-status` để hiện banner tóm tắt lastRun (inserted/updated/status/source/thời điểm). Cập nhật docs.

## Requirements

- Functional:
  - Nút "Quét thủ công" đặt cạnh nút tạo câu hỏi trong `AdminQuestionsToolbar`.
  - Bấm → mutation `POST crawl`. 202 → toast "Đã bắt đầu quét…", bật poll. 409 → toast "Đang có một lượt quét chạy", vẫn bật poll.
  - Query `crawl-status` với `refetchInterval`: poll ~3-5s khi `running=true`, dừng (interval=false) khi `running=false`.
  - Nút disable khi `running=true` (dù do manual hay cron).
  - Banner hiện lastRun: `source`, `status` (success/failed), `inserted`/`updated`, `orphanCandidatesCount`, `finishedAt` (format vi-VN). Khi `status='failed'` hiện `error` dạng cảnh báo.
  - Khi một lượt quét kết thúc: invalidate `["admin","questions"]` để list refresh (draft mới hiện ra). **M1 — không chỉ dựa vào edge `running` true→false**: crawl fail nhanh (YouPass 403 / `guardEmptyCrawl`) có thể flip `running` true→false TRƯỚC lần poll đầu (~3-5s) nên edge không bao giờ được quan sát. Invalidate khi `lastRun.finishedAt` đổi so với giá trị trước (bao trùm cả run nhanh lẫn run dài).
- Non-functional:
  - Tái dùng `authFetch` + `ApiHttpError` pattern; TanStack Query như các mutation admin khác.
  - i18n text tiếng Việt đồng bộ giọng hiện có ("publish/ẩn, sửa nội dung, xóa").

## Architecture

**api-client** — `apps/web/src/app/api-client.ts` (thêm cạnh các hàm admin questions ~:738-796):

```ts
export async function triggerAdminCrawl(): Promise<AdminCrawlTriggerResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/crawl`, {
    method: 'POST', headers: await getAuthHeaders(),
  })
  if (res.status === 409) return { started: false, running: true } // đang chạy, không phải lỗi
  if (!res.ok) throw new ApiHttpError(res.status, `Trigger crawl failed: ${res.status}`)
  return res.json()
}
export async function getAdminCrawlStatus(options: FetchOptions = {}): Promise<AdminCrawlStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/crawl-status`, {
    headers: await getAuthHeaders(), signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Crawl status failed: ${res.status}`)
  return res.json()
}
```

**Query options** — thêm `adminCrawlStatusQueryOptions()` vào `server-state-query-options` (queryKey `["admin","crawl-status"]`, `refetchInterval` callback dựa trên `query.state.data?.running`).

**Hook/UI** — mutation trigger + query status. Có thể mở rộng `use-admin-question-mutations.ts` hoặc tạo `use-admin-crawl.ts` (ưu tiên hook riêng `use-admin-crawl.ts` vì concern khác: crawl vs CRUD câu hỏi). Nút + banner render trong `AdminQuestionsToolbar` (hoặc `AdminQuestionsList` truyền xuống). Invalidate list khi `lastRun.finishedAt` đổi (so sánh prev vs current trong `useEffect`), thay vì chỉ bắt edge `running` true→false — đảm bảo run kết thúc nhanh hơn 1 poll vẫn refresh list.

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` (2 hàm `triggerAdminCrawl`, `getAdminCrawlStatus`; import types contracts)
- Modify: `apps/web/src/app/server-state-query-options.ts` (thêm `adminCrawlStatusQueryOptions`) — verify path/tên file thực tế của query-options
- Create: `apps/web/src/app/hooks/use-admin-crawl.ts` (mutation trigger + query status + invalidate list khi xong)
- Modify: `apps/web/src/app/components/admin-questions-toolbar.tsx` (nút "Quét thủ công" + disable state) — verify props hiện có
- Modify: `apps/web/src/app/components/admin-questions-list.tsx` (wire hook + banner lastRun)
- Reference: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (pattern mutation + toast + invalidate)

## Implementation Steps

1. Thêm 2 hàm api-client + import `AdminCrawlTriggerResponse`/`AdminCrawlStatusResponse` từ `@writebuddy/contracts`.
2. Thêm `adminCrawlStatusQueryOptions` với `refetchInterval` phụ thuộc `running`.
3. Tạo `use-admin-crawl.ts`: `useMutation(triggerAdminCrawl)` + `useQuery(status)`; toast 202/409; invalidate `["admin","questions"]` khi `lastRun.finishedAt` đổi.
4. Thêm nút "Quét thủ công" vào toolbar (disable khi running, spinner); render banner lastRun trong list.
5. Chạy web dev, đăng nhập admin, bấm nút → thấy 202 toast + nút disable + poll; sau khi xong banner cập nhật + list refresh; bấm lại lúc đang chạy → 409 toast.
6. Cập nhật docs.

## Documentation Updates

- `README.md` "Current Prototype Limits": mục crawl — bổ sung "admin có thể quét thủ công on-demand từ `/admin/questions`; cron + manual dùng chung service với in-process guard chống chạy đè; vẫn luôn `draft`, không auto-publish".
- `docs/deployment-guide.md`: mục crawl định kỳ — thêm ghi chú manual scan (endpoint admin, fire-and-forget, mutex in-process phụ thuộc single-instance; nếu scale replica phải nâng cấp lock).

## Success Criteria

- [ ] Nút "Quét thủ công" hiện ở toolbar admin; bấm → 202 toast, nút disable + spinner.
- [ ] Poll status ~3-5s khi running; dừng poll khi xong; banner hiện inserted/updated/status/source/thời điểm.
- [ ] Bấm khi đang chạy → 409 toast "đang chạy", không tạo run thứ 2.
- [ ] Sau khi quét xong, list `/admin/questions` tự refresh, draft mới xuất hiện — kể cả khi run kết thúc nhanh hơn 1 chu kỳ poll (invalidate theo `finishedAt`).
- [ ] `status='failed'` → banner cảnh báo kèm error.
- [ ] `pnpm run typecheck` + `pnpm run build` xanh; README + deployment-guide cập nhật.

## Risk Assessment

- **Rủi ro:** poll chạy mãi (interval không dừng) tốn request. **Signal:** network tab poll liên tục cả khi không quét. **Phản ứng:** `refetchInterval` trả `false` khi `running=false`; chỉ poll khi cần.
- **Rủi ro:** list không refresh sau khi quét xong → admin không thấy draft mới. **Signal:** phải F5 mới thấy. **Phản ứng:** so sánh running true→false rồi `invalidateQueries(["admin","questions"])`.
- **Rủi ro:** tên/đường dẫn `server-state-query-options`/props toolbar khác giả định. **Signal:** import/typecheck đỏ. **Phản ứng:** verify file thực tế ở bước 2/4 trước khi sửa (đã note "verify" trong Related Code Files).
