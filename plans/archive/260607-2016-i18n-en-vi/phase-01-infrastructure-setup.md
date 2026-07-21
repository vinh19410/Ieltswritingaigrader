---
phase: 1
title: "Infrastructure & Setup"
status: completed
priority: P1
effort: "1d"
dependencies: []
---

# Phase 1: Infrastructure & Setup

## Overview

Cài react-i18next, tạo file structure, khởi tạo i18n instance, wire vào `main.tsx`, thêm language switcher vào `AccountMenu`.

## Requirements

- Functional:
  - App load đúng locale từ localStorage (key `'locale'`), fallback `vi`
  - Toggle EN↔VI từ AccountMenu dropdown, persist ngay lập tức
  - Reload page giữ locale đã chọn
- Non-functional:
  - Không break existing UI (hardcoded strings vẫn hiện bình thường trước khi migrate)
  - i18n init sync để tránh flash of untranslated content

## Architecture

```
apps/web/src/
  i18n/
    index.ts                    # init i18n, export instance
    locales/
      en/
        common.json             # generic: buttons, labels, errors
        nav.json                # sidebar nav items
        onboarding.json         # onboarding wizard
        tracking.json           # /tracking page
        submission.json         # essay submission flow
        auth.json               # login/signup
      vi/
        (same 6 files)
  main.tsx                      # import './i18n' (side-effect)
```

## Related Code Files

- Create: `apps/web/src/i18n/index.ts`
- Create: `apps/web/src/i18n/locales/en/{common,nav,onboarding,tracking,submission,auth}.json`
- Create: `apps/web/src/i18n/locales/vi/{common,nav,onboarding,tracking,submission,auth}.json`
- Modify: `apps/web/src/main.tsx` — add `import './i18n'`
- Modify: `apps/web/src/app/components/account-menu.tsx` — add language switcher
- Modify: `apps/web/package.json` — add deps

## Implementation Steps

1. **Install deps**
   ```bash
   pnpm --filter @writebuddy/web add i18next react-i18next i18next-browser-languagedetector
   ```

2. **Create 12 locale JSON stubs** with `{}` initially (content filled in phases 2-4)

3. **Create `apps/web/src/i18n/index.ts`**:
   ```ts
   import i18n from 'i18next'
   import { initReactI18next } from 'react-i18next'
   import LanguageDetector from 'i18next-browser-languagedetector'
   import enCommon from './locales/en/common.json'
   import enNav from './locales/en/nav.json'
   import enOnboarding from './locales/en/onboarding.json'
   import enTracking from './locales/en/tracking.json'
   import enSubmission from './locales/en/submission.json'
   import enAuth from './locales/en/auth.json'
   import viCommon from './locales/vi/common.json'
   import viNav from './locales/vi/nav.json'
   import viOnboarding from './locales/vi/onboarding.json'
   import viTracking from './locales/vi/tracking.json'
   import viSubmission from './locales/vi/submission.json'
   import viAuth from './locales/vi/auth.json'

   i18n
     .use(LanguageDetector)
     .use(initReactI18next)
     .init({
       resources: {
         en: { common: enCommon, nav: enNav, onboarding: enOnboarding, tracking: enTracking, submission: enSubmission, auth: enAuth },
         vi: { common: viCommon, nav: viNav, onboarding: viOnboarding, tracking: viTracking, submission: viSubmission, auth: viAuth },
       },
       defaultNS: 'common',
       fallbackLng: 'en',
       detection: {
         order: ['localStorage'],
         lookupLocalStorage: 'locale',
         caches: ['localStorage'],
       },
       lng: localStorage.getItem('locale') ?? 'vi',
       interpolation: { escapeValue: false },
     })

   export default i18n
   ```

4. **Wire into `main.tsx`** — add at top before ReactDOM:
   ```ts
   import './i18n'
   ```

5. **Add language switcher to `AccountMenu`**:
   ```tsx
   import { useTranslation } from 'react-i18next'
   import { Globe } from 'lucide-react'

   const { i18n } = useTranslation()
   const toggleLang = () => {
     const next = i18n.language === 'vi' ? 'en' : 'vi'
     i18n.changeLanguage(next)
   }

   // In DropdownMenuContent, before Sign out separator:
   <DropdownMenuSeparator />
   <DropdownMenuItem onClick={toggleLang} className="cursor-pointer">
     <Globe />
     <span>{i18n.language === 'vi' ? 'English' : 'Tiếng Việt'}</span>
   </DropdownMenuItem>
   ```

6. **Typecheck**:
   ```bash
   pnpm --filter @writebuddy/web typecheck
   ```

## Success Criteria

- [ ] `pnpm --filter @writebuddy/web typecheck` passes
- [ ] App loads với locale `vi` by default
- [ ] Clicking language switcher trong AccountMenu toggles locale, persists qua page reload
- [ ] Không có console errors từ i18next

## Risk Assessment

- **Missing key fallback**: i18next tự fallback sang `en` nếu key chưa có trong `vi` — safe
- **Flash of untranslated content**: sync `init` (không `await`) + JSON bundled đủ để tránh flash
