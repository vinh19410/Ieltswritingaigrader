---
phase: 4
title: "Landing Page and Legal"
status: pending
priority: P2
effort: "1.5d"
dependencies: []
---

# Phase 4: Landing Page and Legal

<!-- Updated: Validation Session 1 - Vietnamese only, platform default URL -->
<!-- Updated: Red Team Session 1 - fix route collision with _app/index.tsx, use beforeLoad for auth check -->

## Overview

Create a public-facing landing page (accessible without auth) that explains the product and drives sign-up, plus Terms of Service and Privacy Policy pages. All content in Vietnamese only.

## Requirements

- Functional: landing page at `/` for unauthenticated users, TOS and Privacy pages accessible, sign-up CTA prominent
- Non-functional: landing page loads <2s, mobile responsive, Vietnamese language only, no flash of landing page for authenticated users

## Architecture

```
/ (unauthenticated) → Landing Page → /sign-up (Clerk)
/terms → Terms of Service (static)
/privacy → Privacy Policy (static)

/ (authenticated) → redirect to /questions (via beforeLoad, no flash)
```

- Landing page is a new root-level route (`routes/index.tsx`)
- Uses TanStack Router `beforeLoad` for synchronous auth redirect (no React effect flash)
- `_app/index.tsx` redirect removed — root index.tsx is the sole handler for `/`
- TOS/Privacy are static content pages, no auth required

## Related Code Files

- Create: `apps/web/src/routes/index.tsx` (landing page with `beforeLoad` auth check)
- Create: `apps/web/src/routes/terms.tsx`
- Create: `apps/web/src/routes/privacy.tsx`
- Create: `apps/web/src/app/components/landing-page.tsx`
- Modify: `apps/web/src/routes/__root.tsx` (meta tags via document head)
- Modify: `apps/web/index.html` (OG tags, meta description)
- Delete: `apps/web/src/routes/_app/index.tsx` (redirect moved to root index)

## Implementation Steps

1. **Landing page route (root index.tsx)**
   - Create `routes/index.tsx` with `createFileRoute('/')`
   - Use `beforeLoad` (not a React effect) to check Clerk auth:
     ```typescript
     beforeLoad: ({ context }) => {
       if (context.auth?.isSignedIn) {
         throw redirect({ to: '/questions' })
       }
     }
     ```
   - This is synchronous — no flash of landing page for authenticated users
   - **Remove** `_app/index.tsx` entirely (its redirect is now handled by root index)

2. **Landing page content (Vietnamese)**
   - Hero section:
     - "AI chấm bài IELTS Writing trong 30 giây"
     - "Nhận phản hồi chi tiết theo 4 tiêu chí IELTS chính thức"
   - Feature highlights (3-4 cards):
     - Chấm điểm AI (4 tiêu chí IELTS)
     - Lịch sử bài viết & Theo dõi tiến độ
     - Luyện tập thích ứng
     - Phản hồi tức thì
   - CTA button: "Bắt đầu miễn phí" → /sign-up
   - Footer with links to /terms, /privacy

3. **SEO and OG tags**
   - Update `index.html`:
     - `<title>IELTS Writing AI Grader - Chấm bài IELTS Writing bằng AI</title>`
     - `<meta name="description" content="Chấm bài IELTS Writing bằng AI trong 30 giây. Nhận phản hồi chi tiết theo 4 tiêu chí IELTS.">`
     - OG tags: title, description
     - `<meta name="robots" content="index, follow">`

4. **Terms of Service page (`/terms`)**
   - Static content, Vietnamese
   - Cover: mô tả dịch vụ, trách nhiệm người dùng, quyền sở hữu nội dung, disclaimer AI (không phải giám khảo IELTS chính thức), giới hạn trách nhiệm

5. **Privacy Policy page (`/privacy`)**
   - Static content, Vietnamese
   - Cover: dữ liệu thu thập (email qua Clerk, bài viết, điểm số), mục đích sử dụng (chấm bài AI, không chia sẻ bên thứ ba), thời gian lưu trữ, quyền của người dùng (yêu cầu xóa dữ liệu), cookies (Clerk session)

6. **Navigation updates**
   - Add TOS/Privacy links in footer of landing page
   - Sign-up page references TOS: "Bằng việc đăng ký, bạn đồng ý với Điều khoản dịch vụ"

7. **Route verification**
   - Test: unauthenticated user at `/` → sees landing page
   - Test: authenticated user at `/` → instant redirect to `/questions` (no flash)
   - Test: authenticated user navigating within app → never sees landing page
   - Test: `/terms` and `/privacy` accessible regardless of auth state

## Success Criteria

- [ ] Unauthenticated users see landing page at /
- [ ] Authenticated users redirect to /questions from / (no flash, via beforeLoad)
- [ ] Landing page has clear CTA to sign up
- [ ] /terms and /privacy pages render correctly
- [ ] Mobile responsive on all new pages
- [ ] Sign-up flow references TOS acceptance
- [ ] All content in Vietnamese
- [ ] No route collision between root index and _app layout

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| Legal content accuracy | Disclaimer: not legal advice; cover basics, iterate later |
| Landing page design quality | Use existing shadcn/Tailwind patterns from app; keep simple |
| Route resolution between root index and _app | Delete _app/index.tsx; root index.tsx is sole / handler; use beforeLoad not effect |
| Clerk env missing breaks landing page | Landing page itself doesn't need Clerk; auth check in beforeLoad gracefully handles missing context |
