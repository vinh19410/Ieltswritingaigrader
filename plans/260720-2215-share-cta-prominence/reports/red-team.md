# Red-team review — Share CTA prominence plan

## Attack angles

1. **A11y ID collision** — two dialogs with `id="share-enabled"` break label association.
   - Mitigation in plan: Phase 01 `useId()`. **Accepted & mitigated.**

2. **Stale dual open dialogs** — user opens top and bottom dialogs; local state diverges.
   - Cache still shared via query key; mutations update both on next render. Acceptable.
   - Optional future: single shared dialog controller. Out of scope. **Accepted residual.**

3. **Shared read-only path leak** — top bar forgets `readOnly`.
   - Helper centralizes gate; both top/bottom use it. **Mitigated.**

4. **Unsaved result without submissionId** — show empty Share.
   - Helper requires submissionId; top bar not rendered. **Mitigated.**

5. **Layout overflow on tablet portrait** — full-width button over cards.
   - Stack heading/button; no sticky overlay. Manual visual residual; no automated RTL harness. **Accepted residual.**

6. **i18n missing VI** — English-only heading.
   - Phase 03 requires both locales. **Mitigated.**

## Verdict

No blocking findings. Residual risks documented. Plan safe to cook.

**Result:** PASS
