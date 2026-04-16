import { CampaignType } from '@prisma/client';

export interface RateLimiterDefaults {
  max: number;
  duration: number;
}

const QUEUE_RATE_LIMITER_FALLBACKS: Record<CampaignType, RateLimiterDefaults> = {
  [CampaignType.EMAIL]: { max: 1, duration: 71 },
  [CampaignType.SMS]: { max: 1, duration: 10 },
  [CampaignType.PUSH]: { max: 1, duration: 5 },
  [CampaignType.FLOW]: { max: 1, duration: 1000 },
};

const BULL_LIMITER_BASE_MAX_PER_SECOND: Record<CampaignType, number> = {
  [CampaignType.EMAIL]: 14,
  [CampaignType.SMS]: 10,
  [CampaignType.PUSH]: 10,
  [CampaignType.FLOW]: 1,
};

const DEFAULT_RATE_LIMITER: RateLimiterDefaults = { max: 1, duration: 1000 };

export function getQueueRateLimiterFallback(type: CampaignType): RateLimiterDefaults {
  return QUEUE_RATE_LIMITER_FALLBACKS[type] ?? DEFAULT_RATE_LIMITER;
}

export function getBullLimiterDefault(type: CampaignType): RateLimiterDefaults {
  const maxPerSecond = BULL_LIMITER_BASE_MAX_PER_SECOND[type] ?? 1;

  return {
    max: 1,
    duration: Math.ceil(1000 / maxPerSecond),
  };
}
