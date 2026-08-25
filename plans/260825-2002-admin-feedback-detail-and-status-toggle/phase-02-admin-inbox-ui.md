---
phase: 2
title: "Admin inbox UI"
status: pending
priority: P1
effort: 2.5h
dependencies: [1]
---

# Phase 2: Admin inbox UI

## Overview

`/admin/feedback`: thêm cột Status (badge + Switch toggle hai chiều), filter Select All/Pending/Processed, truncate message 2 dòng, và dialog chi tiết (message đầy đủ + context + toggle). Inbox giữ dưới 200 dòng bằng cách tách dialog + status helper ra file riêng.

## Requirements

- Functional:
  - Cột Status: Badge (`pending` = outline "Chưa xử lý" / `processed` = default "Đã xử lý" — hoặc label tiếng Anh theo label hiện tại của bảng; chọn tiếng Việt cho badge vì user-facing triage, table header giữ tiếng Anh) + Switch toggle.
  - Switch disabled riêng theo row đang mutate (dựa variables.id của mutation, không disable cả cột).
  - Filter Select `All | Pending | Processed` — `All` omit param `status`; đổi filter reset `page` về 1.
  - Dialog "Details": message đầy đủ `whitespace-pre-wrap`, type, allowContact, createdAt, processedAt, userId (mono), context (reuse `FeedbackContextCell`), toggle status trong dialog.
  - List message truncate 2 dòng (`line-clamp-2`) — dialog là nơi đọc đầy đủ.
  - Toast lỗi tiếng Việt khi mutation fail (`toast.error`).
- Non-functional: inbox < 200 dòng (tách file); không `dangerouslySetInnerHTML`; không route mới.

## Architecture

```
admin-feedback-inbox.tsx (≈190 dòng)
  const [statusFilter, setStatusFilter] = useState<'all'|'pending'|'processed'>('all')
  queryKey ["admin","feedback",{page,limit,status: statusFilter==='all'?undefined:statusFilter}]
  ← copy omit pattern admin-questions-list.tsx:42-43
  Filter Select đặt NGOÀI vùng render điều kiện theo data (toolbar riêng trước `{data ? ...}`,
    như admin-questions-list) — KHÔNG đặt trong CardHeader: Card chỉ render khi data truthy,
    đổi filter làm queryKey mới → data undefined → Card+Select unmount giữa tương tác
    (repo không dùng placeholderData/keepPreviousData — không thêm)
  useMutation statusMutation — copy use-admin-question-mutations.ts:97-104:
    mutationFn ({id,status}) => updateAdminFeedbackStatus(id,status)
    onSuccess (data, vars) → setDetail(prev => prev?.id === vars.id ? data : prev)
                            + invalidate ["admin","feedback"]
    onError → toast.error("Cập nhật trạng thái thất bại") + invalidate
  Table 7 cột: + Status (Badge + Switch) ; Message cell + line-clamp-2 ; row action Details
  detail state: AdminFeedbackItem | null → AdminFeedbackDetailDialog
  useEffect clamp: data && page > data.totalPages && data.totalPages > 0 → setPage(data.totalPages)
    (toggle làm row rời filter → tổng số page giảm; không clamp thì empty-state sai)

admin-feedback-detail-dialog.tsx (mới)
  props: item (snapshot), open, onOpenChange, statusMutation
  footer Switch: checked/derive qua normalize(item.status), disabled khi
    statusMutation.isPending && statusMutation.variables?.id === item.id
  DialogContent: header type + badge; body message pre-wrap; dl createdAt/processedAt/
  allowContact/userId mono; FeedbackContextCell; footer Switch + label

feedback-status.ts (mới, pure helper — testable)
  feedbackStatusLabel(status: FeedbackStatus | undefined): 'Chưa xử lý' | 'Đã xử lý'  (undefined → 'Chưa xử lý')
  feedbackStatusBadgeVariant(status: FeedbackStatus | undefined): 'outline' | 'default'  (undefined → 'outline')
  normalizeFeedbackStatus(status: FeedbackStatus | undefined): FeedbackStatus  (undefined → 'pending') — dùng cho
    checked/derive switch, đảm bảo mọi chỗ đọc item.status đều có fallback (deploy-skew)
```

Dialog nhận **snapshot item** (từ list data HOẶC mutation response qua `setDetail` trong `onSuccess`), không re-fetch — row biến mất khỏi filtered list sau toggle không làm dialog crash; dialog hiển thị snapshot MỚI NHẤT (status đã toggle nếu toggle từ trong dialog — cơ chế: `onSuccess` thay `detail` bằng response cùng id).

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/components/admin-feedback-inbox.tsx`
- Create: `apps/web/src/app/components/admin-feedback-detail-dialog.tsx`
- Create: `apps/web/src/app/components/feedback-status.ts`
- Create: `apps/web/test/feedback-status.test.ts`
- Modify: `docs/system-architecture.md` (2 câu — xem plan.md Docs impact)
- Delete: none

## Implementation Steps

1. `api-client.ts`:
   - `fetchAdminFeedback` thêm `status?: 'pending' | 'processed'` vào params — omit khỏi querystring khi undefined (copy cách build query hiện tại).
   - Thêm `updateAdminFeedbackStatus(id: string, status: FeedbackStatus): Promise<AdminFeedbackItem>` — `authFetch(PATCH ${API_BASE_URL}/admin/feedback/${encodeURIComponent(id)}/status, {headers: getAuthHeaders + Content-Type json, body: JSON.stringify({status})})`; parse `res.json()`; throw Error kèm message khi !ok (copy `updateAdminQuestion` / `setAdminQuestionStatus` shape trong cùng file).
2. `feedback-status.ts` helper (label + badge variant) + `apps/web/test/feedback-status.test.ts` (node:test thuần, copy style `feedback-context.test.ts`).
3. `admin-feedback-detail-dialog.tsx`: component mới theo sketch trên; import `Dialog/DialogContent/DialogHeader/DialogTitle` từ `./ui/dialog`, `Badge`, `Switch`, `Label`; dùng helper + `FeedbackContextCell`.
4. `admin-feedback-inbox.tsx`:
   - Thêm state `statusFilter`; Select 3 option đặt trong toolbar NGOÀI Card (trước `{data ? ...}` gate, cùng cấp heading — theo convention admin-questions-list; không đặt trong CardHeader vì Card unmount khi đổi filter); `onValueChange` → `setStatusFilter` + `setPage(1)`.
   - Query key + `fetchAdminFeedback` truyền status (omit khi all).
   - Thêm cột `Status` (TableHead + TableCell: Badge + Switch `checked={normalizeFeedbackStatus(item.status) === 'processed'}` `disabled={statusMutation.isPending && statusMutation.variables?.id === item.id}` `onCheckedChange={() => statusMutation.mutate({id: item.id, status: normalizeFeedbackStatus(item.status) === 'processed' ? 'pending' : 'processed'})}`) — mọi chỗ đọc `item.status` đều qua `normalizeFeedbackStatus`/helper (fallback deploy-skew), không đọc raw.
   - Message cell thêm `line-clamp-2` (giữ `whitespace-pre-wrap break-words`); thêm nút "Details" (variant ghost size sm) mở dialog với snapshot item.
   - Mutation per sketch: `onSuccess` cập nhật `detail` khi trùng id (response là `AdminFeedbackItem` đã map status) rồi invalidate `["admin","feedback"]` prefix; `onError` toast tiếng Việt + invalidate.
   - Empty state: khi có filter → "No feedback matches this filter." ; không filter → giữ "No feedback yet."
   - Clamp effect: `useEffect(() => { if (data && data.totalPages > 0 && page > data.totalPages) setPage(data.totalPages) }, [data, page])` — tránh kẹt page rỗng sau khi row rời filter.
   - Nếu file vượt 200 dòng: extract thêm row/render helper — không nhét dialog vào file này.
5. Docs: 2 câu ở `docs/system-architecture.md:212` (PATCH endpoint + status query) và `:56` (status/processedAt trên doc, legacy đọc thành pending).
6. Verify:
   - `pnpm --filter @writebuddy/web test` (chạy helper test mới).
   - `pnpm run typecheck`.
   - Smoke thủ công: `pnpm run dev` → mở `/admin/feedback` (cần admin account + API dev DB): toggle 1 row → badge đổi + reload giữ nguyên; filter Pending không hiện row vừa processed; Details mở/đóng; đổi filter giữ page 1; bad-id path không test UI (service test đã cover).

- [x] Toggle hai chiều cập nhật badge/switch sau invalidate; lỗi network → toast tiếng Việt, UI không crash; dialog toggle cập nhật snapshot trong dialog (switch không nhảy ngược), switch dialog disable khi đang bay.
- [x] Filter hoạt động: Pending gồm legacy; Processed chỉ processed; All không gửi param; đổi filter về page 1; filter Select luôn hiển thị (ngoài vùng data-gated).
- [x] Dialog: message đầy đủ (list truncate), đủ trường, toggle trong dialog; row rời list do filter không crash dialog.
- [x] Page vượt totalPages sau toggle-under-filter tự clamp; empty-state đúng theo filter.
- [x] Mọi chỗ đọc `item.status` qua helper normalize (fallback `undefined` → pending).
- [x] Inbox < 200 dòng; dialog + helper ở file riêng; helper test xanh; typecheck xanh.
- [x] Không route mới, không `dangerouslySetInnerHTML`, label toast tiếng Việt.

## Risk Assessment

- **Contract lệch khi web chạy với API cũ** — `item.status` undefined → Switch luôn unchecked. Mitigate: helper + render dùng `item.status ?? 'pending'`; deploy API trước.
- **Toggle từ dialog khi filter active** — invalidate làm row biến mất nhưng dialog giữ snapshot (không refetch) → hiển thị status đã toggle, đóng dialog bình thường. Nếu đóng mở lại từ list thì item mới.
- **2 mutation sources (row switch + dialog switch)** — dùng chung một `statusMutation` instance trong inbox, truyền xuống dialog qua props; tránh 2 invalidation song song.
