export function usePaywallDisabled(): boolean {
  return import.meta.env?.VITE_PAYWALL_DISABLED === 'true';
}
