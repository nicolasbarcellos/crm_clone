import { Module } from '@nestjs/common';
import { RateLimitConfigService } from './rate-limit-config.service';
import { DynamicRateLimiterService } from './dynamic-rate-limiter.service';

@Module({
  providers: [RateLimitConfigService, DynamicRateLimiterService],
  exports: [RateLimitConfigService, DynamicRateLimiterService],
})
export class RateLimitConfigModule {}
