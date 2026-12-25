# UI/UX Design Specification — WriteBuddy Maintenance Page (VPS → Cloudflare Migration)

> **Version:** 1.1 (CSP-Strict)  
> **Brand Default:** `WriteBuddy`  
> **Default Language:** Tiếng Việt (`vi`) với bộ chuyển `VI | EN`  
> **Target Output:** Single-file, 100% self-contained HTML (inline `<style>` + inline `<script>` + inline SVG, zero external fonts/CDN/images)  
> **Status:** Ready for implementation by `Fullstack Dev (WriteBuddy)`

---

## 0. Strict Content Security Policy (CSP) UI Implementation Rules

Because this maintenance page is designed to be served directly by a **Cloudflare Worker** with a strict CSP header (e.g. `style-src 'nonce-...'` / `script-src 'nonce-...'` without `'unsafe-inline'`), every visual and interactive mechanism in this specification MUST follow these rules:

- **NO inline `style="..."` attributes** on any HTML or SVG element (e.g., never write `style="display:none"` or `style="color:..."` in markup or via `element.style.*` where avoidable).
- **NO inline event handlers** (`onclick="..."`, `onchange="..."`, `onload="..."`, etc.) anywhere in HTML or SVG.
- **Class & `data-*` attribute state driving:** All dynamic visibility, theme/status transitions, SVG color changes, ETA modes, and stepper states MUST be controlled strictly via CSS classes (e.g. `.is-hidden`) or semantic `data-*` attributes on container/component elements:
  - Page/action state: `data-state="idle" | "checking" | "still_maintenance" | "restored"` on `<main>` or `.maintenance-card`
  - ETA card mode: `data-eta-mode="countdown" | "no-eta" | "overrun" | "hidden"` on `.eta-card`
  - Stepper item state: `data-step-state="completed" | "active" | "upcoming"` on each `<li class="step-item">`
  - Language button state: `aria-pressed="true" | "false"` (styled via `[aria-pressed="true"]`)
- **Nonce-ready `<style>` & `<script>`:** All CSS lives in a single `<style nonce="__CSP_NONCE__">` (placeholder stripped/replaced by Worker; ignored harmlessly in `file://` preview), and all JS event bindings (`addEventListener`) live in a single `<script nonce="__CSP_NONCE__">` block.

---

## 1. Visual Direction & Design Tokens

### 1.1 Aesthetic Principles
- **Tone:** Calm, modern SaaS infrastructure upgrade — trustworthy, transparent, reassuring.
- **Anti-patterns avoided:** No alarming crimson/red error banners, no raw server stack traces, no broken external assets, no layout shift (`CLS = 0`), no negative countdown timers.
- **Surface Hierarchy:** Soft cool-slate page canvas (`--bg-page`) framing a crisp elevated card (`--bg-surface`) with a subtle pure-CSS radial ambient backdrop glow so the page feels intentionally crafted even when the origin VPS is completely offline.
- **Theming Strategy:** Light mode by default in `:root`; automatic Dark mode via `@media (prefers-color-scheme: dark)` with semantic CSS custom properties so components never hardcode raw hex values.

### 1.2 Color Tokens (Light & Dark — Verified WCAG 2.1 AA)

Every foreground/background pair below is mathematically verified against **WCAG 2.1 AA** (`>= 4.5:1` normal text, `>= 3.0:1` large text & UI borders/controls).

| Token | Role | Light Hex | Dark Hex | Verified Contrast (Light) | Verified Contrast (Dark) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `--bg-page` | Viewport canvas | `#F8FAFC` | `#0B1120` | — | — |
| `--bg-surface` | Main maintenance card | `#FFFFFF` | `#111827` | — | — |
| `--bg-subtle` | ETA box, stepper track bg, footer pill bg | `#F1F5F9` | `#1E293B` | — | — |
| `--bg-ambient-1` | Pure-CSS top radial glow (decorative) | `rgba(37, 99, 235, 0.08)` | `rgba(96, 165, 250, 0.12)` | Decorative | Decorative |
| `--bg-ambient-2` | Pure-CSS secondary cloud glow (decorative) | `rgba(217, 119, 6, 0.06)` | `rgba(245, 158, 11, 0.08)` | Decorative | Decorative |
| `--text-primary` | Headline, countdown digits, strong labels | `#0F172A` | `#F8FAFC` | `17.85:1` on surface / `17.06:1` on page | `16.96:1` on surface / `18.00:1` on page |
| `--text-secondary` | Body copy, step descriptions, ETA caption | `#475569` | `#CBD5E1` | `7.58:1` on surface / `6.92:1` on subtle | `11.95:1` on surface / `9.85:1` on subtle |
| `--text-muted` | Timestamps, footer metadata, HTTP 503 badge | `#526071` | `#94A3B8` | `6.42:1` on surface / `6.14:1` on page | `6.92:1` on surface / `7.34:1` on page |
| `--border-default` | Card border, dividers, inactive controls | `#E2E8F0` | `#1F2937` | Structural | Structural |
| `--border-strong` | Input/segmented borders, upcoming step ring | `#64748B` | `#64748B` | `4.76:1` on surface (UI >= 3:1) | `3.73:1` on surface (UI >= 3:1) |
| `--brand-primary` | Primary button bg, active step, links, logo | `#1D4ED8` | `#60A5FA` | `6.70:1` on surface | `6.98:1` on surface |
| `--brand-hover` | Primary button hover bg | `#1E40AF` | `#93C5FD` | `8.72:1` with `--brand-on-primary` | `10.44:1` with `--brand-on-primary` |
| `--brand-on-primary` | Text/icon inside primary button | `#FFFFFF` | `#0B1120` | `6.70:1` on `--brand-primary` | `7.41:1` on `--brand-primary` |
| `--brand-soft-bg` | Active language pill, active step halo | `#EFF6FF` | `#172554` | — | — |
| `--brand-soft-text` | Text on `--brand-soft-bg` | `#1E40AF` | `#BFDBFE` | `8.01:1` on `--brand-soft-bg` | `10.34:1` on `--brand-soft-bg` |
| `--status-maint-bg` | Scheduled Maintenance pill background | `#FEF3C7` | `#451A03` | — | — |
| `--status-maint-text` | Scheduled Maintenance pill text | `#92400E` | `#FDE68A` | `6.37:1` on `--status-maint-bg` | `12.03:1` on `--status-maint-bg` |
| `--status-maint-dot` | Pulsing status indicator & cloud accent | `#D97706` | `#F59E0B` | `3.19:1` on surface (UI >= 3:1) | `8.79:1` on surface |
| `--status-ok-bg` | Restored banner & completed badge bg | `#ECFDF5` | `#064E3B` | — | — |
| `--status-ok-text` | Restored banner text | `#065F46` | `#A7F3D0` | `7.29:1` on `--status-ok-bg` | `7.58:1` on `--status-ok-bg` |
| `--status-ok-solid` | "Sign in now" CTA bg & completed step check | `#047857` | `#34D399` | — | — |
| `--status-ok-on-solid` | Text/icon on `--status-ok-solid` | `#FFFFFF` | `#022C22` | `5.48:1` on `--status-ok-solid` | `7.88:1` on `--status-ok-solid` |
| `--focus-ring` | Keyboard `:focus-visible` outline | `#2563EB` | `#60A5FA` | `5.17:1` on surface | `6.98:1` on surface |

### 1.3 System Typography Stack (Zero External Fonts)

```css
:root {
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
               "Helvetica Neue", Arial, "Noto Sans", "Liberation Sans",
               sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,
               "Liberation Mono", "Courier New", monospace;
}
```

| Role | Token | Size | Weight | Line-Height | Tracking / Features |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Page Headline (`<h1>`) | `--text-h1` | `clamp(1.375rem, 1.15rem + 1.1vw, 1.875rem)` (`22px` → `30px`) | `700` | `1.25` | `-0.02em` |
| Countdown Digits | `--text-timer` | `clamp(1.75rem, 1.4rem + 1.6vw, 2.25rem)` (`28px` → `36px`) | `700` | `1.1` | `--font-mono`, `font-variant-numeric: tabular-nums`, `0.04em` |
| Card Subheading (`<h2>`) | `--text-h2` | `0.875rem` (`14px`) | `600` | `1.4` | `0.02em` |
| Body Copy | `--text-body` | `1rem` (`16px`) on `>= 480px`; `0.9375rem` (`15px`) on `< 480px` | `400` | `1.6` | `0` |
| Stepper Label / UI | `--text-sm` | `0.875rem` (`14px`) | `500` / `600` (active) | `1.4` | `0` |
| Badge / Metadata / Footer | `--text-xs` | `0.75rem` (`12px`) | `500` | `1.4` | `0.01em` (never smaller than `12px`) |

### 1.4 Spacing, Radius, Shadow & Motion Tokens

- **Spacing Scale (`4px` base):**
  - `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-10: 40px`.
- **Border Radius:**
  - `--radius-sm: 8px` (buttons, info banners, language toggle items)
  - `--radius-md: 12px` (ETA card, restored banner, segmented toggle container)
  - `--radius-lg: 20px` (main card on desktop; `16px` on `< 480px`)
  - `--radius-pill: 9999px` (status pill, stepper nodes, `HTTP 503` badge)
- **Elevation / Shadow:**
  - Light `--shadow-card`: `0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -8px rgba(15, 23, 42, 0.08)`
  - Dark `--shadow-card`: `0 1px 2px rgba(0, 0, 0, 0.35), 0 16px 40px -12px rgba(0, 0, 0, 0.55)`
- **Motion:**
  - `--dur-fast: 150ms`, `--dur-base: 220ms`, `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`.
  - Only GPU-composited properties (`transform`, `opacity`, `stroke-dashoffset`) are animated; all animations disable cleanly under `@media (prefers-reduced-motion: reduce)`.

---

## 2. Page Structure & Responsive Wireframes (`320px` – `1920px`)

### 2.1 Layout Container & Breakpoints

| Breakpoint | Viewport Width | Outer Padding | Main Card Width & Padding | Stepper Orientation |
| :--- | :--- | :--- | :--- | :--- |
| **Narrow Mobile** | `320px – 479px` | `12px` horizontal, `16px` vertical | `100%`, internal padding `20px 16px` | Vertical timeline |
| **Large Mobile** | `480px – 639px` | `16px` horizontal, `24px` vertical | `100%`, internal padding `24px 20px` | Vertical timeline |
| **Tablet / Desktop** | `640px – 1920px` | `24px` horizontal, `40px` vertical | `max-width: 640px`, centered, internal padding `36px 40px` | Horizontal 4-column |

- Viewport wrapper: `min-height: 100dvh; display: flex; flex-direction: column; justify-content: center; align-items: center;`.
- Zero horizontal scroll (`overflow-x: clip`) guaranteed from `320px` upward.

### 2.2 Responsive Wireframes

**Desktop / Tablet (`>= 640px`, `max-width: 640px` card):**
```text
+------------------------------------------------------------------+
|  [■ WriteBuddy]                                    [ VI | EN ]   |  <header>
+------------------------------------------------------------------+
|                                                                  |
|            +----------------------------------------+            |
|            |  [VPS Rack]  ===>  • • •  ===> (Cloud) |            |  Hero Inline SVG
|            +----------------------------------------+            |  (360x128 viewBox)
|                                                                  |
|                    ( • Đang bảo trì hệ thống )                   |  Live Status Pill
|                                                                  |
|             Hệ thống đang được nâng cấp lên Cloudflare           |  <h1> Headline
|     Phiên đăng nhập đang tạm dừng để chuyển hạ tầng từ VPS       |  Reassuring Body
|     sang Cloudflare. Toàn bộ tài khoản và dữ liệu của bạn        |
|                     vẫn an toàn tuyệt đối.                       |
|                                                                  |
|  +------------------------------------------------------------+  |
|  |  THỜI GIAN DỰ KIẾN CÒN LẠI                                 |  |  Countdown / ETA
|  |                     00 : 24 : 15                           |  |  Card
|  |  Dự kiến hoàn tất lúc 15:00 (GMT+7, giờ địa phương)        |  |
|  +------------------------------------------------------------+  |
|                                                                  |
|    (✓) ─────────── (●) ─────────── (3) ─────────── (4)           |  4-Step Horizontal
|  Tạm khóa      Chuyển dữ liệu    Kiểm tra        Mở lại          |  Migration Stepper
|  đăng nhập     lên Cloudflare    hệ thống        dịch vụ         |
|                                                                  |
|               [ ↻ Kiểm tra lại trạng thái ]                      |  Interactive CTA
|         Đã kiểm tra lúc 14:35:45 — Hệ thống vẫn đang bảo trì.    |  aria-live region
|                                                                  |
+------------------------------------------------------------------+
|  Cần hỗ trợ? support@writebuddy.app                [ HTTP 503 ]  |  <footer>
+------------------------------------------------------------------+
```

**Narrow Mobile (`320px – 479px`):**
```text
+-----------------------------------+
| [■ WriteBuddy]          [VI | EN] |
+-----------------------------------+
|     [VPS] ==> • • ==> (Cloud)     |  SVG scales fluidly (width:100%)
|     ( • Đang bảo trì hệ thống )   |
|                                   |
|   Hệ thống đang được nâng cấp     |
|          lên Cloudflare           |
|  Phiên đăng nhập đang tạm dừng... |
|  Tài khoản & dữ liệu an toàn.     |
|                                   |
| +-------------------------------+ |
| | THỜI GIAN DỰ KIẾN CÒN LẠI     | |
| |          00:24:15             | |
| | Dự kiến: 15:00 (GMT+7)        | |
| +-------------------------------+ |
|                                   |
|  (✓) Tạm khóa đăng nhập           |  Vertical Stepper
|   │                               |  (no label clipping)
|  (●) Chuyển dữ liệu lên Cloudflare|
|   │                               |
|  (3) Kiểm tra hệ thống            |
|   │                               |
|  (4) Mở lại dịch vụ               |
|                                   |
| +-------------------------------+ |
| |  ↻ Kiểm tra lại trạng thái    | |  Full-width button (min-h: 48px)
| +-------------------------------+ |
|  Đã kiểm tra lúc 14:35:45 — ...   |
+-----------------------------------+
|  support@writebuddy.app           |
|  [ HTTP 503 ]                     |
+-----------------------------------+
```

---

## 3. Component & Inline SVG Specifications

### 3.1 Header: Inline SVG Brand Logo + `VI | EN` Switcher
- **Layout:** `display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; max-width: 640px; margin-bottom: 16px;`.
- **WriteBuddy Inline SVG Logo:**
  - `viewBox="0 0 32 32"`, styled via `.brand-logo-svg { width: 28px; height: 28px; }` (no inline `style=""`), paired with `<span class="brand-name">WriteBuddy</span>` (`16px`, `font-weight: 700`, `--text-primary`, `-0.02em`).
  - **Geometry:** Rounded square tile (`x="2" y="2" width="28" height="28" rx="8"`, class `.logo-bg` using `fill: var(--brand-primary)`) containing a crisp minimalist nib/spark pen stroke (`.logo-mark` using `fill: var(--brand-on-primary)`) so it stays razor-sharp at `24px–32px`.
  - Brand name is configurable via config (`brandName`, default `"WriteBuddy"`).
- **Language Switcher (`VI | EN`):**
  - Container: `<div class="lang-switch" role="group" aria-label="Chọn ngôn ngữ hiển thị">` styled as segmented pill (`background: var(--bg-subtle); padding: 3px; border-radius: var(--radius-md); border: 1px solid var(--border-default);`).
  - Two `<button type="button" class="lang-btn" data-lang="vi">` / `data-lang="en"` elements (event listeners bound in `<script nonce="...">`, NO `onclick`):
    - Touch target: `min-width: 44px; min-height: 36px` (`min-height: 44px` on `< 640px`).
    - Active state: `[aria-pressed="true"]` → `background: var(--bg-surface)`, `color: var(--brand-primary)`, `font-weight: 600`, subtle `box-shadow: 0 1px 2px rgba(0,0,0,0.08)`.
    - Inactive state: `[aria-pressed="false"]` → `background: transparent`, `color: var(--text-secondary)`.
    - Persistence: Saves choice in `localStorage` (wrapped in `try/catch` for private browsing / `file://` safety) and updates `<html lang="vi|en">` and `<title>`.

### 3.2 Hero Inline SVG Illustration (VPS → Cloudflare Migration)
- **Purpose:** Visually communicates *planned infrastructure upgrade from a single server rack to global edge cloud*, reinforcing calm confidence rather than an error state.
- **Dimensions:** `viewBox="0 0 360 128"`, styled via CSS class `.hero-svg { width: 100%; max-width: 340px; height: auto; display: block; margin: 0 auto 20px; }`, `aria-hidden="true" focusable="false"` (decorative alongside `<h1>`).
- **Styling rule (CSP-safe):** All fills/strokes are defined via CSS classes in `<style>` referencing `--bg-surface`, `--bg-subtle`, `--border-default`, `--border-strong`, `--brand-primary`, `--brand-soft-bg`, `--status-maint-dot`, and `--status-ok-solid` — NO inline `style="..."` on SVG child nodes.
- **Geometry Breakdown (3 visual zones):**
  1. **Left Zone — On-Premise VPS Server Rack (`x: 24..108, y: 24..104`):**
     - Outer chassis: `<rect x="28" y="24" width="76" height="80" rx="10" class="svg-rack-chassis" />` (`fill: var(--bg-subtle)`, `stroke: var(--border-strong)`, `stroke-width: 1.5`).
     - Three horizontal server blades (`y: 36, 56, 76`, height `14`, `rx: 4`, `.svg-rack-blade`: `fill: var(--bg-surface)`, `stroke: var(--border-default)`).
     - Status LED dots (`cx="40"`, `r="2.5"`): top two `.svg-led-brand` (`--brand-primary`), bottom `.svg-led-amber` (`--status-maint-dot`).
     - Subtle rack vent lines (`x1="50" x2="90"`, `.svg-vent`: `stroke: var(--border-default)`).
  2. **Center Zone — Data Transfer Conduit (`x: 108..236, y: 64`):**
     - Base track line: `<path d="M112 64 H232" class="svg-track-base" />` (`stroke: var(--border-default)`, `stroke-width: 2`, `stroke-dasharray: 4 4`).
     - Animated flow line: `<path d="M112 64 H232" class="svg-flow-line" />` (`stroke: var(--brand-primary)`, `stroke-width: 2.5`, `stroke-linecap: round`, `stroke-dasharray: 14 26`).
     - Directional chevron arrowhead at `x="228" y="64"` (`.svg-arrow`: `stroke: var(--brand-primary)`, `stroke-width: 2`, `fill: none`).
     - Three small data packet dots (`r="3.5"`, `.svg-packet-1..3`) gliding along `x: 120 → 220` via CSS `transform` + `opacity` keyframes.
  3. **Right Zone — Cloudflare Edge Cloud Node (`x: 236..336, y: 20..108`):**
     - Soft ambient halo circle behind cloud (`cx="286" cy="64" r="42"`, `.svg-cloud-halo`: `fill: var(--brand-soft-bg)`).
     - Cloud silhouette `<path>` centered at `(286, 66)` (`.svg-cloud-body`: `fill: var(--bg-surface)`, `stroke: var(--brand-primary)`, `stroke-width: 2`).
     - Inner security shield / edge spark icon inside the cloud (`.svg-cloud-core`: `fill: var(--status-maint-dot)` during maintenance; transitions to `fill: var(--status-ok-solid)` via `[data-state="restored"] .svg-cloud-core`).
- **CSS Animation & Reduced Motion:**
  - `.svg-flow-line`: `@keyframes dashFlow { to { stroke-dashoffset: -40; } }` (`1.6s linear infinite`).
  - `.svg-cloud-halo`: gentle breathing `opacity: 0.65 ↔ 1` (`2.8s ease-in-out infinite`).
  - Under `@media (prefers-reduced-motion: reduce)`: `animation: none !important;` on all SVG animated classes; `.svg-flow-line` renders as a clean static dashed line (`stroke-dasharray: 6 6`).

### 3.3 Live Status Pill
- Centered pill below the Hero SVG (`display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: var(--radius-pill); font-size: var(--text-xs); font-weight: 600;`).
- **Maintenance state (default):** `background: var(--status-maint-bg); color: var(--status-maint-text);`. Leading `8px × 8px` dot in `--status-maint-dot` with subtle CSS halo pulse (`@keyframes pulseDot`, disabled on `prefers-reduced-motion`).
- **Restored state (`[data-state="restored"] .status-pill`):** `background: var(--status-ok-bg); color: var(--status-ok-text);`. Leading dot turns solid `--status-ok-solid` (`animation: none`).

### 3.4 Headline & Reassuring Login-Context Body Copy
- `<h1>` centered, `margin: 16px 0 10px`, color `--text-primary`.
- Body `<p>` centered, `max-width: 52ch`, `margin: 0 auto 24px`, color `--text-secondary`.
- Explicitly reassures users who just tried to log in:
  1. Login and active sessions are temporarily paused while migrating from on-premise VPS to Cloudflare.
  2. All accounts, settings, and data remain **100% safe and intact**.

### 3.5 Countdown / ETA Card
- Container: `<section class="eta-card" data-eta-mode="countdown">` (`background: var(--bg-subtle); border: 1px solid var(--border-default); border-radius: var(--radius-md); padding: 18px 20px; text-align: center; margin-bottom: 24px;`).
- **Four deterministic CSS-driven modes** (switched via `data-eta-mode` attribute, never inline `style`):
  1. **`data-eta-mode="countdown"` (`estimatedEndTime` valid & `remainingMs > 0`):**
     - Uppercase micro-label (`12px`, `600`, `--text-muted`, `letter-spacing: 0.06em`): `THỜI GIAN DỰ KIẾN CÒN LẠI` / `ESTIMATED TIME REMAINING`.
     - Tabular digits (`--text-timer`, `--text-primary`): `HH:MM:SS` (supports `> 99` hours cleanly without clipping; zero-padded `00:24:15`).
     - Local completion line (`13px`, `--text-secondary`): Formatted via `Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', timeZoneName: 'short' })` showing the user's browser local timezone.
  2. **`data-eta-mode="no-eta"` (No ETA configured / `estimatedEndTime` is `null`, `""`, or invalid):**
     - Never displays `00:00:00`, `NaN`, or an empty gap.
     - Displays calm inline status title (`15px`, `600`, `--text-primary`): `Đang tiến hành nâng cấp hạ tầng` / `Infrastructure upgrade in progress` + 1-line helper (`13px`, `--text-secondary`).
  3. **`data-eta-mode="overrun"` (`estimatedEndTime` valid & `remainingMs <= 0`):**
     - **Hard rule:** NEVER show negative numbers (`-00:01:12` is strictly forbidden).
     - Automatically transitions when timer hits `0` to title (`15px`, `600`, `--text-primary`): `Đang hoàn tất những bước cuối cùng` / `Finalizing the last steps` + helper (`13px`, `--text-secondary`).
  4. **`data-eta-mode="hidden"` (Restored Override):** When `[data-state="restored"]`, the ETA card hides cleanly via CSS so users aren't shown a stale countdown alongside the Restored Success Banner.

### 3.6 Migration Progress Stepper (4 Steps, Configurable `activeStep` `1..4`)
- Semantic markup: `<ol class="stepper" aria-label="Tiến độ chuyển đổi hạ tầng">` with 4 `<li class="step-item" data-step-state="completed|active|upcoming">` items.
- **Steps:**
  1. `Tạm khóa đăng nhập` / `Login paused`
  2. `Chuyển dữ liệu lên Cloudflare` / `Migrating to Cloudflare`
  3. `Kiểm tra hệ thống` / `System verification`
  4. `Mở lại dịch vụ` / `Restoring service`
- **Node States (given `activeStep` ∈ `{1, 2, 3, 4}`; if `restored`, all 4 become `data-step-state="completed"`):**
  - **Completed (`step < activeStep` or `restored`):** `28px × 28px` circle, `background: var(--status-ok-solid)`, crisp inline SVG checkmark in `--status-ok-on-solid`, connector line after it in `--status-ok-solid`, label `--text-primary` (`500`).
  - **Active (`step === activeStep` and not `restored`):** `28px × 28px` circle, `background: var(--brand-primary)`, step number or subtle pulsing inner dot in `--brand-on-primary`, `box-shadow: 0 0 0 4px var(--brand-soft-bg)`, `aria-current="step"`, label `--brand-primary` (`600`).
  - **Upcoming (`step > activeStep`):** `28px × 28px` circle, `background: var(--bg-surface)`, `border: 1.5px solid var(--border-strong)`, step number in `--text-muted`, connector line `--border-default`, label `--text-muted` (`400`).
- **Responsive Layout:**
  - `>= 640px`: 4-column CSS Grid (`grid-template-columns: repeat(4, 1fr)`), centered circle nodes with horizontal connecting track between centers, centered 2-line max labels below.
  - `< 640px` (down to `320px`): Vertical list with left-aligned `28px` circle column + vertical `2px` connector line (`min-height: 20px`) + right-aligned label & optional active badge ("Đang thực hiện" / "In progress"). Zero text truncation or overlap at `320px`.

### 3.7 Interactive Action Area & 4 UI States (CSP-Safe)
- Endpoint: `GET /_maintenance/status` (expects JSON e.g. `{ maintenance: boolean, activeStep?: number, estimatedEndTime?: string }` or HTTP `200` with `maintenance: false` = restored; HTTP `503` or `maintenance: true` = still in maintenance).
- Static preview fallback (`window.location.protocol === 'file:'`): Cannot `fetch('/_maintenance/status')` cleanly over `file://`; show brief `checking` feedback (`300ms`) + `state.filePreviewReload` message then trigger `window.location.reload()` cleanly without uncaught fetch errors.
- **Button Geometry:** `min-height: 48px`, `padding: 0 24px`, `border-radius: var(--radius-sm)`, `font-weight: 600`, `font-size: 0.9375rem`, full-width on `< 480px`, `min-width: 240px` centered on `>= 480px`.
- **Event Binding:** Attached via `document.getElementById('check-status-btn').addEventListener('click', ...)` inside `<script nonce="__CSP_NONCE__">`.

| State (`data-state`) | Visual & Interactive Spec |
| :--- | :--- |
| **`1. idle`** | Primary `<button type="button" id="check-status-btn">` (`--brand-primary` bg, `--brand-on-primary` text) with 16px inline SVG refresh icon + `"Kiểm tra lại trạng thái"` / `"Check Status"`. Status feedback region is empty (reserves `min-height: 24px` to prevent CLS). |
| **`2. checking`** | Button enters `disabled` + `aria-busy="true"`, opacity `0.85`, cursor `wait`. CSS toggles visibility between `.icon-refresh` and `.icon-spinner` (16px inline SVG spinner with `@keyframes spin 0.8s linear infinite`; static under `prefers-reduced-motion`). Label becomes `"Đang kiểm tra..."` / `"Checking status..."`. |
| **`3. still_maintenance`** | Button returns to enabled `idle` appearance. Below the button, the `aria-live="polite"` feedback strip becomes visible via CSS (`--bg-subtle`, `border: 1px solid var(--border-default)`, `border-radius: var(--radius-sm)`, `padding: 10px 14px`, `13px`, `--text-secondary`) displaying the exact local check time `HH:MM:SS` (e.g., `Đã kiểm tra lúc 14:32:05 — Hệ thống vẫn đang bảo trì.`). If network/timeout occurs while VPS is down, treat calmly as still in maintenance with `state.networkFallback` (never show raw JS error or red alert). |
| **`4. restored`** | Container sets `data-state="restored"`: (1) Live Status Pill switches to emerald `"Hệ thống đã hoạt động trở lại"` / `"Service Restored"`; (2) All 4 stepper steps mark `data-step-state="completed"`; (3) Emerald success banner (`--status-ok-bg`, `border: 1px solid var(--status-ok-solid)`, `--status-ok-text`) reveals via CSS with check-circle SVG + confirmation copy; (4) Check button hides via CSS and `<a class="btn-signin">` styled in `--status-ok-solid` (`--status-ok-on-solid` text) with arrow icon reveals: `"Đăng nhập ngay"` / `"Sign in now"` linking to `config.loginUrl` (default `/login` or `/`). |

### 3.8 Footer
- Layout: `width: 100%; max-width: 640px; margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; font-size: var(--text-xs); color: var(--text-muted);`.
- **Support Contact (Conditional):** Renders only when `supportEmail` or `supportUrl` is non-empty in config. When both are omitted/empty, add `.is-hidden` class to the support node and `.footer--centered` (`justify-content: center`) on `<footer>` — no inline `style="display:none"` and no dangling separator.
- **HTTP 503 Reference Badge:** Subtle monospace pill (`font-family: var(--font-mono); font-size: 12px; padding: 3px 10px; border-radius: var(--radius-pill); background: var(--bg-subtle); border: 1px solid var(--border-default); color: var(--text-muted);`) reading `HTTP 503`.

---

## 4. Full Bilingual Copy Table (VI & EN)

`Fullstack Dev` can embed this dictionary directly into the inline script (`I18N.vi` / `I18N.en`). Placeholders `{brand}`, `{time}`, `{eta}`, `{email}` are interpolated at runtime.

| Key | Vietnamese (`vi` — Default) | English (`en`) |
| :--- | :--- | :--- |
| `meta.title` | `Đang bảo trì hệ thống — {brand}` | `Scheduled Maintenance — {brand}` |
| `meta.titleRestored` | `Hệ thống đã sẵn sàng — {brand}` | `Service Restored — {brand}` |
| `lang.groupLabel` | `Chọn ngôn ngữ hiển thị` | `Select display language` |
| `status.maintenance` | `Đang bảo trì hệ thống` | `Scheduled Maintenance` |
| `status.restored` | `Hệ thống đã hoạt động trở lại` | `Service Restored` |
| `hero.headline` | `Hệ thống đang được nâng cấp lên Cloudflare` | `We're upgrading to Cloudflare` |
| `hero.body` | `Phiên đăng nhập đang tạm dừng trong lúc chúng tôi chuyển hạ tầng từ máy chủ hiện tại sang Cloudflare để cải thiện tốc độ và độ ổn định. Toàn bộ tài khoản và dữ liệu của bạn vẫn an toàn tuyệt đối.` | `Sign-in is temporarily paused while we migrate our infrastructure from our origin server to Cloudflare for better speed and reliability. Your account and data remain completely safe.` |
| `eta.label` | `Thời gian dự kiến còn lại` | `Estimated time remaining` |
| `eta.finishAt` | `Dự kiến hoàn tất lúc {eta} (giờ địa phương)` | `Estimated completion at {eta} (local time)` |
| `eta.noEtaTitle` | `Đang tiến hành nâng cấp hạ tầng` | `Infrastructure upgrade in progress` |
| `eta.noEtaDesc` | `Đội ngũ kỹ thuật đang hoàn tất quá trình chuyển đổi và sẽ mở lại đăng nhập sớm nhất có thể.` | `Our engineering team is completing the migration and will reopen sign-in as soon as possible.` |
| `eta.overrunTitle` | `Đang hoàn tất những bước cuối cùng` | `Finalizing the last steps` |
| `eta.overrunDesc` | `Quá trình chuyển đổi mất thêm ít phút so với dự kiến để đảm bảo dữ liệu an toàn. Vui lòng kiểm tra lại sau giây lát.` | `The migration is taking a few extra minutes to verify data integrity. Please check back shortly.` |
| `stepper.ariaLabel` | `Tiến độ chuyển đổi hạ tầng` | `Migration progress` |
| `stepper.activeBadge` | `Đang thực hiện` | `In progress` |
| `step.1.title` | `Tạm khóa đăng nhập` | `Login paused` |
| `step.2.title` | `Chuyển dữ liệu lên Cloudflare` | `Migrating to Cloudflare` |
| `step.3.title` | `Kiểm tra hệ thống` | `System verification` |
| `step.4.title` | `Mở lại dịch vụ` | `Restoring service` |
| `action.check` | `Kiểm tra lại trạng thái` | `Check Status` |
| `action.checking` | `Đang kiểm tra...` | `Checking status...` |
| `action.signIn` | `Đăng nhập ngay` | `Sign in now` |
| `state.stillMaintenance` | `Đã kiểm tra lúc {time} — Hệ thống vẫn đang bảo trì.` | `Checked at {time} — Maintenance is still in progress.` |
| `state.networkFallback` | `Đã kiểm tra lúc {time} — Hệ thống vẫn đang chuyển đổi hạ tầng, vui lòng thử lại sau.` | `Checked at {time} — Infrastructure migration is still underway, please try again shortly.` |
| `state.filePreviewReload` | `Đang tải lại trang ở chế độ xem trước tĩnh...` | `Reloading page in static preview mode...` |
| `state.restoredTitle` | `Nâng cấp đã hoàn tất!` | `Upgrade complete!` |
| `state.restoredBody` | `{brand} đã sẵn sàng trên hạ tầng Cloudflare. Bạn có thể đăng nhập lại ngay bây giờ.` | `{brand} is now live on Cloudflare. You can sign in again now.` |
| `footer.supportPrefix` | `Cần hỗ trợ?` | `Need help?` |
| `footer.supportLink` | `Liên hệ hỗ trợ` | `Contact support` |
| `footer.httpBadge` | `HTTP 503` | `HTTP 503` |
| `noscript.notice` | `Trình duyệt đang tắt JavaScript. Vui lòng tải lại trang sau vài phút để kiểm tra trạng thái đăng nhập.` | `JavaScript is disabled. Please refresh this page in a few minutes to check if sign-in is back.` |

---

## 5. Accessibility, CSP & Edge States Checklist

### 5.1 Accessibility (WCAG 2.1 AA)
- [ ] **Document language sync:** `<html lang="vi">` on initial load; toggling `VI | EN` immediately updates `document.documentElement.lang` (`"vi"` or `"en"`) and `document.title`.
- [ ] **Landmarks & heading hierarchy:** Single `<header>`, `<main>`, `<footer>`; single `<h1>` for headline; logical DOM order matches visual order.
- [ ] **Keyboard navigation:** All interactive controls (`VI` button, `EN` button, `Check Status` / `Sign in now` CTA, support link) are native `<button>` / `<a>` elements reachable via `Tab` / `Shift+Tab` and activatable via `Enter` / `Space`.
- [ ] **Focus ring:** Explicit `:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }` — never `outline: none` without a replacement.
- [ ] **Live status announcements:** Status feedback container uses `role="status"` and `aria-live="polite"` + `aria-atomic="true"` so screen readers announce check results (`still_maintenance` timestamp or `restored`) without interrupting the user.
- [ ] **Button loading semantics:** During `checking`, set `disabled` and `aria-busy="true"` on the Check Status button; clear both on completion.
- [ ] **Stepper semantics:** Use `<ol>` with `aria-current="step"` on the active `<li>` and visually hidden or visible status text (never rely on color alone to distinguish completed vs. active vs. upcoming).
- [ ] **Decorative SVGs:** Hero illustration, button icons, and checkmark SVGs carry `aria-hidden="true" focusable="false"` so screen readers do not announce raw vector paths.
- [ ] **Contrast & text sizing:** All Light & Dark tokens meet WCAG AA (`>= 4.5:1` text, `>= 3:1` UI); body text `>= 15px`, smallest badge `12px`; viewport meta does NOT disable zoom (`content="width=device-width, initial-scale=1.0"`).
- [ ] **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables SVG dash animation, status dot pulse, spinner rotation, and transitions.

### 5.2 Strict CSP & Edge States Resilience
- [ ] **Strict CSP compliance:** Zero `style="..."` attributes and zero inline `on*="..."` handlers across the entire HTML/SVG document; all dynamic UI states driven by CSS classes or `data-*` attributes; all JS listeners bound inside `<script nonce="...">`.
- [ ] **Zero external dependencies:** No `<link>` to Google Fonts, no external CSS/JS CDN, no `<img>` pointing to remote URLs. Renders identically with browser offline or origin VPS completely powered off.
- [ ] **Narrow mobile (`320px`):** Card padding tightens to `16px`, hero SVG scales proportionally (`max-width: 100%`), stepper switches to vertical timeline, CTA button spans `100%` width with `min-height: 48px`, zero horizontal overflow.
- [ ] **Missing / invalid ETA:** When `estimatedEndTime` is omitted or unparseable, sets `data-eta-mode="no-eta"` cleanly without `NaN` or `00:00:00`.
- [ ] **Past / overrun ETA:** When countdown reaches `0`, clears `setInterval` and switches to `data-eta-mode="overrun"` — never renders negative time.
- [ ] **Static preview (`file://`):** Clicking "Check Status" detects `location.protocol === 'file:'` and falls back gracefully to `window.location.reload()` (after brief visual feedback) without uncaught `TypeError: Failed to fetch` console errors; `localStorage` access is wrapped in `try/catch`.
- [ ] **Optional support contact:** If `supportEmail` and `supportUrl` are both empty, support section hides via `.is-hidden` class with no orphan separator or extra whitespace.
- [ ] **No-JS fallback (`<noscript>`):** Renders static Vietnamese default content and displays `noscript.notice` instructing the user to refresh manually.
