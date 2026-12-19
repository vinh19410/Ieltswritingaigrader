export interface MultimodalSourcePolicyOptions {
  allowedHosts?: string[];
  maxUrlLength?: number;
}

export interface ConfiguredMultimodalSourcePolicyOptions extends MultimodalSourcePolicyOptions {
  configuredHosts?: string;
  defaultHosts?: string[];
  r2PublicUrl?: string;
}

export type MultimodalSourceValidation =
  | { ok: true; url: string }
  | { ok: false; reason: string };

export function validateMultimodalSource(
  value: string,
  options: MultimodalSourcePolicyOptions = {},
): MultimodalSourceValidation {
  if (value.length > (options.maxUrlLength ?? 2048)) return { ok: false, reason: 'image URL is too long' };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'image URL is invalid' };
  }

  if (url.protocol !== 'https:') return { ok: false, reason: 'image URL must use HTTPS' };
  if (url.username || url.password) return { ok: false, reason: 'image URL credentials are forbidden' };
  if (isPrivateHostname(url.hostname)) return { ok: false, reason: 'private image hosts are forbidden' };

  const allowedHosts = options.allowedHosts?.map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (allowedHosts?.length && !allowedHosts.includes(url.hostname.toLowerCase())) {
    return { ok: false, reason: 'image host is not allowed' };
  }

  return { ok: true, url: url.toString() };
}

export function validateConfiguredMultimodalSource(
  value: string,
  options: ConfiguredMultimodalSourcePolicyOptions = {},
): MultimodalSourceValidation {
  const {
    configuredHosts,
    defaultHosts = [],
    r2PublicUrl,
    ...validationOptions
  } = options;

  return validateMultimodalSource(value, {
    ...validationOptions,
    allowedHosts: buildAllowedHosts(defaultHosts, configuredHosts, r2PublicUrl),
  });
}

function isPrivateHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (normalized === 'localhost' || normalized.endsWith('.local')) return true;
  if (normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd')) return true;

  const parts = normalized.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;

  return parts[0] === 10
    || parts[0] === 127
    || (parts[0] === 169 && parts[1] === 254)
    || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
    || (parts[0] === 192 && parts[1] === 168);
}

function buildAllowedHosts(
  defaultHosts: string[],
  configuredHosts: string | undefined,
  r2PublicUrl: string | undefined,
): string[] {
  const allowedHosts = [
    ...defaultHosts,
    ...(configuredHosts
      ?.split(',')
      .map((host) => host.trim())
      .filter(Boolean) ?? []),
  ];

  if (r2PublicUrl) {
    try {
      allowedHosts.push(new URL(r2PublicUrl).hostname);
    } catch {
      // Invalid config is ignored here and still rejected by the URL policy.
    }
  }

  return [...new Set(allowedHosts)];
}
