import { Injectable, Logger } from '@nestjs/common';
import { CampaignType } from '@prisma/client';
import { RateLimitConfigService } from '../../rate-limit-config/rate-limit-config.service';
import { QueueLimitExceededException, QueueLimitExceededDetails } from '../exceptions/queue-limit-exceeded.exception';
import { buildRateLimitKeys } from '../utils/rate-limit-keys.utils';

export interface ValidationOptions {
  type: CampaignType;
  quantity?: number;
  throwOnError?: boolean;
}

export interface ValidationResult {
  allowed: boolean;
  reason?: string;
  dayUsage?: number;
  dayLimit?: number;
  minuteUsage?: number;
  minuteLimit?: number;
}

@Injectable()
export class RateLimitValidator {
  private readonly logger = new Logger(RateLimitValidator.name);

  constructor(private readonly rateLimitConfigService: RateLimitConfigService) {}

  async validateBeforeQueue(options: ValidationOptions): Promise<ValidationResult> {
      const { type, quantity = 1, throwOnError = true } = options;

    try {
      const config = await this.rateLimitConfigService.getThroughputConfig(type);
      const { dayKey, minuteKey } = buildRateLimitKeys(type);

      const redis = await this.rateLimitConfigService.getRedisClient();
      const dayCount = parseInt((await redis.get(dayKey)) || '0', 10);
      const minuteCount = parseInt((await redis.get(minuteKey)) || '0', 10);

      const result: ValidationResult = {
        allowed: true,
        dayUsage: dayCount,
        dayLimit: config.maxPerDay,
        minuteUsage: minuteCount,
        minuteLimit: config.maxPerMinute,
      };

      if (dayCount + quantity > config.maxPerDay) {
        result.allowed = false;
        result.reason = `Daily limit reached: ${dayCount}/${config.maxPerDay} (trying to add ${quantity})`;
        this.logger.warn(`Daily limit exceeded for ${type}: ${dayCount}/${config.maxPerDay}`);

        if (throwOnError) {
          throw new QueueLimitExceededException({
            type,
            reason: result.reason,
            dayUsage: dayCount,
            dayLimit: config.maxPerDay,
            minuteUsage: minuteCount,
            minuteLimit: config.maxPerMinute,
          });
        }

        return result;
      }

      if (minuteCount + quantity > config.maxPerMinute) {
        result.allowed = false;
        result.reason = `Minute limit reached: ${minuteCount}/${config.maxPerMinute} (trying to add ${quantity})`;
        this.logger.warn(`Minute limit exceeded for ${type}: ${minuteCount}/${config.maxPerMinute}`);

        if (throwOnError) {
          throw new QueueLimitExceededException({
            type,
            reason: result.reason,
            dayUsage: dayCount,
            dayLimit: config.maxPerDay,
            minuteUsage: minuteCount,
            minuteLimit: config.maxPerMinute,
          });
        }

        return result;
      }

      await this.incrementCounters(type, quantity);
      this.logger.debug(`Rate limit check passed for ${type}: day=${dayCount + quantity}/${config.maxPerDay}, minute=${minuteCount + quantity}/${config.maxPerMinute}`);

      return result;
    } catch (error) {
      if (error instanceof QueueLimitExceededException) {
        throw error;
      }

      this.logger.error(`Error validating rate limit for ${type}: ${error.message}`, error.stack);
      throw error;
    }
  }

  async validateBulkBeforeQueue(options: ValidationOptions): Promise<ValidationResult> {
    const { type, quantity = 1, throwOnError = true } = options;

    try {
      const config = await this.rateLimitConfigService.getThroughputConfig(type);
      const { dayKey, minuteKey } = buildRateLimitKeys(type);

      const redis = await this.rateLimitConfigService.getRedisClient();
      const dayCount = parseInt((await redis.get(dayKey)) || '0', 10);
      const minuteCount = parseInt((await redis.get(minuteKey)) || '0', 10);

      const result: ValidationResult = {
        allowed: true,
        dayUsage: dayCount,
        dayLimit: config.maxPerDay,
        minuteUsage: minuteCount,
        minuteLimit: config.maxPerMinute,
      };

      if (dayCount + quantity > config.maxPerDay) {
        result.allowed = false;
        result.reason = `Bulk daily limit would be exceeded: ${dayCount}/${config.maxPerDay} (trying to add ${quantity})`;
        this.logger.warn(`Bulk daily limit exceeded for ${type}: ${dayCount}/${config.maxPerDay} (bulk: ${quantity})`);

        if (throwOnError) {
          throw new QueueLimitExceededException({
            type,
            reason: result.reason,
            dayUsage: dayCount,
            dayLimit: config.maxPerDay,
            minuteUsage: minuteCount,
            minuteLimit: config.maxPerMinute,
          });
        }

        return result;
      }

      if (minuteCount + quantity > config.maxPerMinute) {
        result.allowed = false;
        result.reason = `Bulk minute limit would be exceeded: ${minuteCount}/${config.maxPerMinute} (trying to add ${quantity})`;
        this.logger.warn(`Bulk minute limit exceeded for ${type}: ${minuteCount}/${config.maxPerMinute} (bulk: ${quantity})`);

        if (throwOnError) {
          throw new QueueLimitExceededException({
            type,
            reason: result.reason,
            dayUsage: dayCount,
            dayLimit: config.maxPerDay,
            minuteUsage: minuteCount,
            minuteLimit: config.maxPerMinute,
          });
        }

        return result;
      }

      await this.incrementCounters(type, quantity);
      this.logger.debug(`Bulk rate limit check passed for ${type}: day=${dayCount + quantity}/${config.maxPerDay}, minute=${minuteCount + quantity}/${config.maxPerMinute}`);

      return result;
    } catch (error) {
      if (error instanceof QueueLimitExceededException) {
        throw error;
      }

      this.logger.error(`Error validating bulk rate limit for ${type}: ${error.message}`, error.stack);
      throw error;
    }
  }

  private async incrementCounters(type: CampaignType, quantity: number): Promise<void> {
    const now = new Date();
    const { dayKey, minuteKey } = buildRateLimitKeys(type, now);

    const redis = await this.rateLimitConfigService.getRedisClient();

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    await redis.incrby(dayKey, quantity);
    await redis.expireat(dayKey, Math.floor(tomorrow.getTime() / 1000));

    await redis.incrby(minuteKey, quantity);
    await redis.expire(minuteKey, 60);
  }

  async decrementCounters(type: CampaignType, quantity: number): Promise<void> {
    try {
      const redis = await this.rateLimitConfigService.getRedisClient();
      const { dayKey, minuteKey } = buildRateLimitKeys(type);

      await redis.decrby(dayKey, quantity);
      await redis.decrby(minuteKey, quantity);

      this.logger.debug(`Decremented counters for ${type} by ${quantity}`);
    } catch (error) {
      this.logger.error(`Error decrementing counters for ${type}: ${error.message}`, error.stack);
    }
  }

  async getCurrentUsage(type: CampaignType): Promise<{ day: { used: number; limit: number }; minute: { used: number; limit: number } }> {
    try {
      const config = await this.rateLimitConfigService.getThroughputConfig(type);
      const { dayKey, minuteKey } = buildRateLimitKeys(type);

      const redis = await this.rateLimitConfigService.getRedisClient();
      const dayCount = parseInt((await redis.get(dayKey)) || '0', 10);
      const minuteCount = parseInt((await redis.get(minuteKey)) || '0', 10);

      return {
        day: { used: dayCount, limit: config.maxPerDay },
        minute: { used: minuteCount, limit: config.maxPerMinute },
      };
    } catch (error) {
      this.logger.error(`Error getting current usage for ${type}: ${error.message}`, error.stack);
      throw error;
    }
  }
}
