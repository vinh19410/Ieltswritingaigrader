# SEO Re-Audit — blog.writebuddy.io.vn (Post-Implementation)
**Date:** 2026-06-09 | **Baseline:** `seo-audit-260609-1144-blog-writebuddy-report.md`  
**Score trước:** 54/100 → **Score sau: 79/100** (+25)

---

## Tóm tắt thực hiện

| Priority | Tổng | Đã fix | Còn lại |
|----------|------|--------|---------|
| P0 Critical | 4 | **4/4** ✅ | 0 |
| P1 High | 7 | **6/7** | 1 |
| P2 Medium | 8 | **5/8** | 3 |
| P3 Low | 5 | **1/5** | 4 |

---

## P0 — Critical: TẤT CẢ ĐÃ FIX ✅

| ID | Vấn đề | Trạng thái | Ghi chú |
|----|--------|-----------|---------|
| C1 | Publisher logo trong Article JSON-LD | ✅ Fixed | `blog-post-layout.astro:47-53` — ImageObject đúng spec |
| C2 | Article `image` phải là ImageObject | ✅ Fixed | `blog-post-layout.astro:31-35` — width:1200, height:630 |
| C3 | Thiếu `<link rel="icon">` | ✅ Fixed | `base-layout.astro:21-23` — cả .ico, .svg, apple-touch |
| C4 | Twitter Card không đầy đủ | ✅ Fixed | `base-layout.astro:39-41` — title, description, image đủ |

---

## P1 — High: 6/7 ĐÃ FIX

| ID | Vấn đề | Trạng thái | Ghi chú |
|----|--------|-----------|---------|
| H1 | Dùng `BlogPosting` thay `Article` | ✅ Fixed | `blog-post-layout.astro:24` |
| H2 | JSON-LD thiếu `url`, `inLanguage`, `keywords` | ✅ Fixed | `blog-post-layout.astro:27-29` |
| H3 | WebSite JSON-LD trên homepage | ✅ Fixed | `index.astro:13-25` — đúng spec |
| H4 | BreadcrumbList schema trên post | ✅ Fixed | `blog-post-layout.astro:56-63` |
| H5 | Không có tag archive pages | ✅ Fixed | `src/pages/tag/[tag].astro` tồn tại và hoạt động |
| H6 | Không có internal linking giữa posts | ❌ Chưa fix | Không có "Bài viết liên quan" ở cuối post. `[slug].astro` chỉ link tag, chưa suggest related posts |
| H7 | Thiếu `og:site_name` | ✅ Fixed | `base-layout.astro:37` |

---

## P2 — Medium: 5/8 ĐÃ FIX

| ID | Vấn đề | Trạng thái | Ghi chú |
|----|--------|-----------|---------|
| M1 | Sitemap thiếu lastmod/changefreq/priority | ✅ Fixed | `astro.config.mjs:10` — changefreq weekly, priority 0.7 |
| M2 | Không có `updatedAt` trong post frontmatter | ❌ Chưa fix | Cả 2 posts không set `updatedAt` trong frontmatter |
| M3 | RSS feed thiếu image, copyright, ttl | ✅ Fixed | `rss.xml.ts:20-29` — customData đầy đủ |
| M4 | Không có FAQ schema | ❌ Chưa fix | Chưa implement FAQPage JSON-LD |
| M5 | Description post 2 quá dài (~179 chars) | ✅ Fixed | Trimmed xuống ~129 chars — đúng |
| M6 | Thiếu `<meta name="author">` | ✅ Fixed | `base-layout.astro:25` |
| M7 | Thiếu `<meta name="theme-color">` | ✅ Fixed | `base-layout.astro:26-27` — cả light/dark |
| M8 | Không có Table of Contents | ❌ Chưa fix | Chưa implement ToC trong `blog-post-layout.astro` |

---

## P3 — Low: 1/5 ĐÃ FIX

| ID | Vấn đề | Trạng thái | Ghi chú |
|----|--------|-----------|---------|
| L1 | Không có `<meta name="robots">` explicit | ❌ Chưa fix | Low priority, không blocking |
| L2 | hreflang same URL cho vi/x-default | ✅ Đúng | Không cần thay đổi (confirmed) |
| L3 | Title homepage "Blog" lặp 2 lần | ❌ Chưa fix | Vẫn render "Blog IELTS Writing \| WriteBuddy Blog" |
| L4 | Không có `preconnect` hints | N/A | Chưa có external resources |
| L5 | Không có per-post OG images | ❌ Chưa fix | Cả 2 posts dùng `og-default.png` |

---

## Lỗi mới phát hiện

### N1: Description post 1 quá dài
**File:** `4-tieu-chi-cham-diem-ielts-writing.mdx:3`  
Description hiện tại ~175 chars, vượt limit ~155.

**Hiện tại:** "Giải thích chi tiết 4 tiêu chí chấm điểm IELTS Writing: Task Achievement, Coherence & Cohesion, Lexical Resource, và Grammatical Range & Accuracy. Kèm ví dụ cụ thể cho từng tiêu chí."  
**Gợi ý:** "4 tiêu chí chấm điểm IELTS Writing: Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy — kèm ví dụ cụ thể."

### N2: Tag page thiếu schema
**File:** `src/pages/tag/[tag].astro`  
Không có `CollectionPage` hoặc `WebPage` JSON-LD. Các page tag mới được tạo nhưng chưa có structured data.

**Fix:**
```astro
<script type="application/ld+json" set:html={JSON.stringify({
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "name": `${tag} — Blog IELTS Writing`,
  "url": `https://blog.writebuddy.io.vn/tag/${tag}`,
  "inLanguage": "vi"
})} />
```

---

## Việc cần làm theo priority

### Làm ngay (blockers cho traffic)
1. **H6** — Thêm related posts section vào `[slug].astro` (pull 2-3 posts cùng tag, trừ bài hiện tại)
2. **N1** — Trim description post 1 xuống ≤155 chars
3. **N2** — Thêm `CollectionPage` JSON-LD vào `tag/[tag].astro`

### Làm trong tuần
4. **M2** — Thêm `updatedAt` vào frontmatter khi revise bài
5. **L3** — Đổi homepage title thành `Blog IELTS Writing — Tips Cho Người Việt | WriteBuddy`

### Backlog
6. **M4** — FAQ schema (optional, cần thêm `faq` field vào content schema)
7. **M8** — Table of Contents (cần `rehype-autolink-headings` + custom component)
8. **L5** — Per-post OG images (Satori hoặc manual)

---

## Unresolved Questions (kế thừa từ audit cũ)

1. **OG image dimensions** — `og-default.png` actual dimensions chưa verify; schema hardcode 1200×630.
2. **Favicon SVG làm publisher logo** — Google Rich Results Test chưa chạy để confirm SVG được chấp nhận.
3. **GSC property** — Chưa confirm blog property đã được verify trong Google Search Console.
4. **Cross-domain strategy** — `blog.writebuddy.io.vn` vs `writebuddy.io.vn/blog` chưa quyết định.
