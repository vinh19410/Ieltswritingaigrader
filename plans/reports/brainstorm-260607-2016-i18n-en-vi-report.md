# Brainstorm Report: i18n Implementation (EN/VI)

## Problem Statement

Triển khai i18n cho WriteBuddy web app hỗ trợ English và Vietnamese.
Target thị trường Vietnam → default locale là `vi`.

## Requirements

- **Output**: i18n infrastructure + translated UI strings (EN + VI) across 112 TSX files
- **Scope**: UI strings only — IELTS question content và AI grading output luôn tiếng Anh
- **Language storage**: localStorage key `'locale'`
- **Default**: `vi`
- **Constraints**: React 18 + Vite + TanStack Router, không thay đổi URL structure

## Evaluated Approaches

| | react-i18next | @lingui/react | Custom Context |
|---|---|---|---|
| Setup complexity | Low | High (Vite plugin + macro) | Medium |
| Type safety | Plugin optional | Native compile-time | Manual |
| Bundle size | +15KB | Smaller | 0 |
| Scalability | High | High | Low |
| **Verdict** | **Chosen** | Overkill/2 langs | Not scalable |

## Final Solution: react-i18next + Namespace per Feature

### File Structure

```
apps/web/src/
  i18n/
    index.ts
    locales/
      en/ { common, nav, onboarding, tracking, submission, auth }.json
      vi/ { common, nav, onboarding, tracking, submission, auth }.json
```

### Init

```ts
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    defaultNS: 'common',
    fallbackLng: 'en',
    lng: localStorage.getItem('locale') ?? 'vi',
  })
```

### Language Switcher

Đặt trong `AccountMenu` (sidebar footer). Toggle EN↔VI, persist to localStorage.

## Implementation Phases

| Phase | Scope | Effort |
|---|---|---|
| 1 — Infrastructure | deps, init, language switcher | 1 ngày |
| 2 — Core UI | sidebar, nav, onboarding, landing | 2 ngày |
| 3 — Feature Pages | tracking, submission, history, grading | 3 ngày |
| 4 — Edge cases | toasts, error boundaries, validation | 1 ngày |

**Total estimate**: ~7 ngày

## Risks

- String extraction từ 112 files là effort lớn nhất — dùng `i18next-scanner` để giảm
- Hardcoded strings trong Sentry error messages không được dịch (acceptable)
- API error messages từ NestJS vẫn tiếng Anh (out of scope)

## Next Steps

→ `/ck:plan` để tạo implementation plan theo 4 phases trên
