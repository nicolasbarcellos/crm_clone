import { CampaignType } from '@prisma/client';

export interface RateLimitKeys {
  dayKey: string;
  minuteKey: string;
}

export function buildRateLimitKeys(type: CampaignType, now: Date = new Date()): RateLimitKeys {
  return {
    dayKey: `usage:${type}:day:${now.toISOString().split('T')[0]}`,
    minuteKey: `usage:${type}:minute:${now.toISOString().substring(0, 16)}`,
  };
}
