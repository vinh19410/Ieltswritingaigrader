export interface SubscriptionRecordLike {
  tier?: string | null;
  status?: string | null;
  endDate?: Date | string | null;
}

export interface EffectiveSubscriptionState {
  effectiveTier: string;
  effectiveStatus: string | null;
  isExpired: boolean;
}

function parseEndDate(value: Date | string | null | undefined): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  return null;
}

export function resolveEffectiveSubscriptionRecord(
  sub: SubscriptionRecordLike,
  now: Date = new Date(),
): EffectiveSubscriptionState {
  const rawTier =
    typeof sub.tier === 'string' && sub.tier.trim().length > 0 ? sub.tier : 'free';
  const rawStatus =
    typeof sub.status === 'string' && sub.status.trim().length > 0 ? sub.status : null;

  if (rawStatus === 'expired') {
    return {
      effectiveTier: 'free',
      effectiveStatus: 'expired',
      isExpired: true,
    };
  }

  const endDate = parseEndDate(sub.endDate);
  const hasEnded = endDate !== null && endDate.getTime() <= now.getTime();

  if ((rawStatus === 'active' || rawStatus === 'cancelled') && hasEnded) {
    return {
      effectiveTier: 'free',
      effectiveStatus: 'expired',
      isExpired: true,
    };
  }

  return {
    effectiveTier: rawTier,
    effectiveStatus: rawStatus,
    isExpired: false,
  };
}
