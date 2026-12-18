export const TEMPLATE_STYLES = `
:root {
  --bg-page: #F8FAFC;
  --bg-surface: #FFFFFF;
  --bg-subtle: #F1F5F9;
  --bg-ambient-1: rgba(99, 102, 241, 0.10);
  --bg-ambient-2: rgba(217, 119, 6, 0.06);
  --text-primary: #0F172A;
  --text-secondary: #475569;
  --text-muted: #526071;
  --border-default: #E2E8F0;
  --border-strong: #64748B;
  --brand-primary: #4F46E5;
  --brand-hover: #4338CA;
  --brand-on-primary: #FFFFFF;
  --brand-soft-bg: #EEF2FF;
  --brand-soft-text: #3730A3;
  --status-maint-bg: #FEF3C7;
  --status-maint-text: #92400E;
  --status-maint-dot: #D97706;
  --status-ok-bg: #ECFDF5;
  --status-ok-text: #065F46;
  --status-ok-solid: #047857;
  --status-ok-hover: #065F46;
  --status-ok-on-solid: #FFFFFF;
  --focus-ring: #4F46E5;
  --shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -8px rgba(15, 23, 42, 0.08);
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "Liberation Sans", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg-page: #0B1120;
    --bg-surface: #111827;
    --bg-subtle: #1E293B;
    --bg-ambient-1: rgba(129, 140, 248, 0.14);
    --bg-ambient-2: rgba(245, 158, 11, 0.08);
    --text-primary: #F8FAFC;
    --text-secondary: #CBD5E1;
    --text-muted: #94A3B8;
    --border-default: #1F2937;
    --border-strong: #64748B;
    --brand-primary: #818CF8;
    --brand-hover: #A5B4FC;
    --brand-on-primary: #0B1120;
    --brand-soft-bg: #1E1B4B;
    --brand-soft-text: #C7D2FE;
    --status-maint-bg: #451A03;
    --status-maint-text: #FDE68A;
    --status-maint-dot: #F59E0B;
    --status-ok-bg: #064E3B;
    --status-ok-text: #A7F3D0;
    --status-ok-solid: #34D399;
    --status-ok-hover: #6EE7B7;
    --status-ok-on-solid: #022C22;
    --focus-ring: #818CF8;
    --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.35), 0 16px 40px -12px rgba(0, 0, 0, 0.55);
  }
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: var(--font-sans); color: var(--text-primary); min-height: 100dvh; overflow-x: clip;
  background: radial-gradient(circle at 18% 10%, var(--bg-ambient-1), transparent 45%),
    radial-gradient(circle at 85% 85%, var(--bg-ambient-2), transparent 45%), var(--bg-page);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 16px 12px; line-height: 1.5;
}
:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
.is-hidden { display: none !important; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
.site-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; max-width: 640px; margin-bottom: 16px; }
.brand-wrap { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
.brand-logo-svg { width: 32px; height: 32px; flex-shrink: 0; }
.brand-text { display: flex; flex-direction: column; line-height: 1.15; min-width: 0; }
.brand-name { font-size: 15px; font-weight: 700; letter-spacing: -0.02em; color: var(--text-primary); }
.brand-tagline { font-size: 11px; color: var(--text-muted); }
.lang-switch { display: inline-flex; background: var(--bg-subtle); padding: 3px; border-radius: 12px; border: 1px solid var(--border-default); }
.lang-btn {
  min-width: 44px; min-height: 36px; border: 0; border-radius: 8px; background: transparent;
  color: var(--text-secondary); font-family: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
}
.lang-btn[aria-pressed="true"] { background: var(--bg-surface); color: var(--brand-primary); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); }
.maintenance-card {
  width: 100%; max-width: 640px; background: var(--bg-surface); border: 1px solid var(--border-default);
  border-radius: 16px; padding: 20px 16px; box-shadow: var(--shadow-card); text-align: center;
}
.hero-svg { width: 100%; max-width: 340px; height: auto; display: block; margin: 0 auto 20px; }
.svg-rack-chassis { fill: var(--bg-subtle); stroke: var(--border-strong); stroke-width: 1.5; }
.svg-rack-blade { fill: var(--bg-surface); stroke: var(--border-default); stroke-width: 1.2; }
.svg-led-brand { fill: var(--brand-primary); }
.svg-led-amber { fill: var(--status-maint-dot); }
.svg-vent { stroke: var(--border-default); stroke-width: 2; stroke-linecap: round; }
.svg-track-base { stroke: var(--border-default); stroke-width: 2; stroke-dasharray: 4 4; }
.svg-flow-line { stroke: var(--brand-primary); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: 14 26; animation: dashFlow 1.6s linear infinite; }
.svg-arrow { stroke: var(--brand-primary); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; fill: none; }
.svg-packet { fill: var(--brand-primary); animation: pulseDot 1.6s ease-in-out infinite; }
.svg-cloud-halo { fill: var(--brand-soft-bg); animation: breathe 2.8s ease-in-out infinite; }
.svg-cloud-body { fill: var(--bg-surface); stroke: var(--brand-primary); stroke-width: 2; stroke-linejoin: round; }
.svg-cloud-core { fill: var(--status-maint-dot); transition: fill 220ms ease; }
.svg-core-mark { fill: var(--bg-surface); }
.svg-core-check { display: none; fill: none; stroke: var(--status-ok-on-solid); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
[data-state="restored"] .svg-cloud-core, [data-state="restored"] .svg-led-amber, [data-state="restored"] .svg-packet { fill: var(--status-ok-solid); animation: none; }
[data-state="restored"] .svg-cloud-halo { fill: var(--status-ok-bg); animation: none; }
[data-state="restored"] .svg-flow-line, [data-state="restored"] .svg-arrow, [data-state="restored"] .svg-cloud-body { stroke: var(--status-ok-solid); animation: none; }
[data-state="restored"] .svg-flow-line { stroke-dasharray: none; }
[data-state="restored"] .svg-core-bolt { display: none; }
[data-state="restored"] .svg-core-check { display: inline; }
.status-pill {
  display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 9999px;
  font-size: 12px; font-weight: 600; background: var(--status-maint-bg); color: var(--status-maint-text);
}
.status-dot { width: 8px; height: 8px; border-radius: 9999px; background: var(--status-maint-dot); animation: pulseDot 1.8s ease-in-out infinite; }
[data-state="restored"] .status-pill { background: var(--status-ok-bg); color: var(--status-ok-text); }
[data-state="restored"] .status-dot { background: var(--status-ok-solid); animation: none; }
h1 { margin: 16px 0 10px; font-size: clamp(1.375rem, 1.15rem + 1.1vw, 1.875rem); font-weight: 700; line-height: 1.25; letter-spacing: -0.02em; }
.hero-body { margin: 0 auto 24px; max-width: 52ch; font-size: 15px; line-height: 1.6; color: var(--text-secondary); }
.eta-card { background: var(--bg-subtle); border: 1px solid var(--border-default); border-radius: 12px; padding: 18px 20px; margin-bottom: 24px; }
[data-state="restored"] .eta-card, .eta-card[data-eta-mode="hidden"] { display: none; }
.eta-pane { display: none; }
.eta-card[data-eta-mode="countdown"] .eta-pane-countdown,
.eta-card[data-eta-mode="no-eta"] .eta-pane-no-eta,
.eta-card[data-eta-mode="overrun"] .eta-pane-overrun { display: block; }
.eta-label { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); }
.eta-digits { margin: 6px 0; font-family: var(--font-mono); font-size: clamp(1.75rem, 1.4rem + 1.6vw, 2.25rem); font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; color: var(--text-primary); }
.eta-title { margin: 0 0 4px; font-size: 15px; font-weight: 600; color: var(--text-primary); }
.eta-sub { margin: 0; font-size: 13px; color: var(--text-secondary); }
.stepper { list-style: none; margin: 0 0 24px; padding: 0; display: flex; flex-direction: column; text-align: left; }
.step-item { position: relative; display: flex; align-items: flex-start; gap: 12px; padding-bottom: 16px; }
.step-item:last-child { padding-bottom: 0; }
.step-item:not(:last-child)::after { content: ""; position: absolute; left: 13px; top: 32px; bottom: 4px; width: 2px; background: var(--border-default); }
.step-item[data-step-state="completed"]:not(:last-child)::after { background: var(--status-ok-solid); }
.step-node { width: 28px; height: 28px; border-radius: 9999px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; background: var(--bg-surface); border: 1.5px solid var(--border-strong); color: var(--text-muted); position: relative; z-index: 1; }
.step-check-svg { width: 14px; height: 14px; display: none; stroke: currentColor; stroke-width: 2.5; fill: none; }
.step-item[data-step-state="completed"] .step-node { background: var(--status-ok-solid); border-color: var(--status-ok-solid); color: var(--status-ok-on-solid); }
.step-item[data-step-state="completed"] .step-num { display: none; }
.step-item[data-step-state="completed"] .step-check-svg { display: block; }
.step-item[data-step-state="active"] .step-node { background: var(--brand-primary); border-color: var(--brand-primary); color: var(--brand-on-primary); box-shadow: 0 0 0 4px var(--brand-soft-bg); }
.step-label { font-size: 14px; color: var(--text-muted); display: block; padding-top: 3px; }
.step-item[data-step-state="completed"] .step-label { color: var(--text-primary); font-weight: 500; }
.step-item[data-step-state="active"] .step-label { color: var(--brand-primary); font-weight: 600; }
.step-active-badge { display: none; margin-top: 4px; padding: 2px 8px; border-radius: 9999px; font-size: 12px; font-weight: 500; background: var(--brand-soft-bg); color: var(--brand-soft-text); }
.step-item[data-step-state="active"] .step-active-badge { display: inline-block; }
.action-area { position: relative; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.btn-check, .btn-signin {
  min-height: 48px; width: 100%; padding: 0 24px; border-radius: 8px; border: 0;
  font-family: inherit; font-size: 15px; font-weight: 600; text-decoration: none;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
  transition: background 150ms ease;
}
.btn-check { background: var(--brand-primary); color: var(--brand-on-primary); }
.btn-check:hover:not(:disabled) { background: var(--brand-hover); }
.btn-check:disabled { opacity: 0.85; cursor: wait; }
.btn-icon { width: 16px; height: 16px; stroke: currentColor; stroke-width: 2; fill: none; }
.icon-spinner { display: none; animation: spin 0.8s linear infinite; }
[data-state="checking"] .icon-refresh { display: none; }
[data-state="checking"] .icon-spinner { display: inline-block; }
[data-state="restored"] .btn-check, [data-state="restored"] .feedback-region { display: none; }
.restored-box { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%); border: 0; }
.restored-box p { margin: 0; }
.restored-title { font-weight: 600; margin-bottom: 4px !important; }
.btn-signin { display: none; background: var(--status-ok-solid); color: var(--status-ok-on-solid); }
.btn-signin:hover { background: var(--status-ok-hover); }
[data-state="restored"] .restored-box { position: static; width: 100%; height: auto; margin: 0; overflow: visible; clip: auto; clip-path: none; text-align: left; background: var(--status-ok-bg); border: 1px solid var(--status-ok-solid); color: var(--status-ok-text); border-radius: 12px; padding: 14px 16px; font-size: 14px; }
[data-state="restored"] .btn-signin { display: inline-flex; }
.feedback-region { min-height: 24px; width: 100%; font-size: 13px; color: var(--text-secondary); }
.feedback-text { margin: 0; padding: 10px 14px; border-radius: 8px; background: var(--bg-subtle); border: 1px solid var(--border-default); }
.noscript-box { margin-top: 16px; padding: 10px 14px; border-radius: 8px; background: var(--bg-subtle); border: 1px solid var(--border-default); font-size: 13px; color: var(--text-secondary); }
.site-footer { width: 100%; max-width: 640px; margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--text-muted); }
.footer--centered { justify-content: center; }
.support-links { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.support-links a { color: var(--brand-primary); font-weight: 500; text-decoration: none; }
.support-links a:hover { text-decoration: underline; }
.http-badge { font-family: var(--font-mono); font-size: 12px; padding: 3px 10px; border-radius: 9999px; background: var(--bg-subtle); border: 1px solid var(--border-default); color: var(--text-muted); }
@keyframes dashFlow { to { stroke-dashoffset: -40; } }
@keyframes pulseDot { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@keyframes breathe { 0%, 100% { opacity: 0.95; } 50% { opacity: 0.65; } }
@keyframes spin { to { transform: rotate(360deg); } }
@media (min-width: 480px) {
  body { padding: 24px 16px; }
  .maintenance-card { padding: 24px 20px; }
  .hero-body { font-size: 16px; }
  .btn-check, .btn-signin { width: auto; min-width: 240px; }
}
@media (min-width: 640px) {
  body { padding: 40px 24px; }
  .maintenance-card { border-radius: 20px; padding: 36px 40px; }
  .stepper { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; text-align: center; }
  .step-item { flex-direction: column; align-items: center; padding-bottom: 0; gap: 8px; }
  .step-item:not(:last-child)::after { left: calc(50% + 18px); right: calc(-50% + 18px); top: 13px; bottom: auto; width: auto; height: 2px; }
}
@media (prefers-reduced-motion: reduce) {
  .svg-flow-line, .svg-packet, .svg-cloud-halo, .status-dot, .icon-spinner { animation: none !important; }
  .svg-flow-line { stroke-dasharray: 6 6; }
}
`
