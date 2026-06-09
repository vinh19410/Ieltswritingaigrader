# Astro 6 Blog Implementation — Content Layer Pitfalls & Trailing-Slash Gotchas

**Date**: 2026-06-08 22:17
**Severity**: Medium
**Component**: apps/blog (new Astro 6 static blog)
**Status**: Resolved

## What Happened

Scaffolded a new Astro 6 static blog (`@writebuddy/blog`) targeting `blog.writebuddy.io.vn` on Cloudflare Pages. Five phases: project setup, Tailwind v4 styling, Content Layer API migration, full SEO implementation, and Wrangler deployment configuration. Landed commit `fa59ee6`.

## The Brutal Truth

This should've been straightforward—Astro v6 has solid Content Layer docs—but the Content Layer API is a breaking change that caught us off guard. The canonical URL trailing-slash handling felt like a minor detail until code review caught it pointing to the wrong URLs. The real frustration: we had working content routes but the metadata plumbing was leaking broken links into the wild. It's one thing to break your own dev server; it's another to ship broken og:type tags to social media crawlers.

## Technical Details

**Content Layer API migration:**
- Astro's legacy `astro.config.mjs` collections config is gone; v6 requires `src/content.config.ts`
- `glob` loader imported from `astro/loaders` (not a manual watch pattern)
- `post.slug` deprecated → use `post.id` directly for route params
- `render()` is now a top-level import from `astro:content`, not a method on the post object
- Build-time discovery: content must exist before build or config.ts fails silently

**Tailwind v4 integration:**
- `@astrojs/tailwind` integration is v3-only; v4 requires manual `@tailwindcss/vite` plugin in `astro.config.mjs`
- No `tailwind.config.js` needed—design tokens live in CSS variables (sourced from apps/web dark theme)
- Vite plugin handles JIT compilation

**SEO & Canonical URL:**
- Canonical URL built with `new URL(Astro.url.pathname, Astro.site)` — but Astro.site must have trailing slash for Pages routes to match
- og:type was hardcoded to 'website' instead of 'article' — broken for social preview aggregators
- JSON-LD Article schema required author object with @type + name, not just a string
- RSS feed + robots.txt + hreflang vi all working correctly after fix

**Build blocker:**
- `sharp` (used by Astro image optimization) requires build script approval
- pnpm-workspace.yaml needed `allowBuild: ['sharp']` entry to unblock install

## What We Tried

1. Initial scaffold with `@astrojs/tailwind` — failed with version mismatch error; switched to vite plugin
2. Legacy `astro.config.mjs` collections syntax — content loader silently failed; migrated to `src/content.config.ts`
3. Using `post.slug` in routes — runtime 404s; switched to `post.id`
4. Canonical URL without trailing slash — mismatched Cloudflare Pages routing; added trailing slash logic
5. `context.site!` non-null assertion — unsafe; replaced with explicit throw guard in helper

## Root Cause Analysis

Three separate mistakes stacked:

1. **Assumption**: Content Layer docs example used collections in config.mjs; we didn't catch the v6 breaking change until content loader silently failed. Could've read the migration guide more carefully.

2. **Design gap**: Canonical URL construction didn't account for Astro.site format—trailing slash is required, not optional. We fixed it locally but it should live in a shared URL utility, not duplicated in every layout.

3. **Metadata carelessness**: og:type hardcoded to 'website' without questioning whether blog posts should use 'article'. This is the kind of thing code review catches, but it shouldn't get this far. Checklist item: "SEO tags match content type."

## Lessons Learned

- **Astro v6 Content Layer is a hard break.** The old collections API is completely gone. Always check migration guides first when upgrading major versions. Docs are good but scattered—read the whole thing, not just the first section.

- **Trailing slashes matter on static hosts.** Cloudflare Pages expects trailing slashes; Astro.site must reflect that. Document this in `DEPLOYMENT.md`: "Set Astro.site to `https://blog.writebuddy.io.vn/`" (with slash).

- **Canonical + og:type should be co-located.** Don't hardcode 'website' in a layout that might render articles. Pass content type as a prop or derive it from the collection. One source of truth.

- **Code review caught the og:type miss.** Good human catch. Less good: it got into code review at all. A pre-commit check for hardcoded SEO values would help.

## Next Steps

1. Add `DEPLOYMENT.md` doc: Astro.site format, trailing slash requirement, Cloudflare Pages routing
2. Extract canonical URL logic into `src/utils/seo-helpers.ts` (shared across layouts)
3. Add pre-commit lint rule: flag hardcoded SEO meta values in tsx/astro files
4. Monitor RSS feed generation—verify it's picking up all posts after next deploy
5. Test og:type + og:image in social media debuggers (Twitter, LinkedIn) post-deploy

**Confidence**: 95% — Content Layer implementation verified by build success and full SEO audit. Remaining 5% is production traffic validation on Pages.
