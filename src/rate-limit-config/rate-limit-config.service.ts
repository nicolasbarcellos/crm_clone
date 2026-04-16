import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma/prisma.service';
import { CampaignType } from '@prisma/client';
import Redis from 'ioredis';
import { buildRateLimitKeys } from '../common/utils/rate-limit-keys.utils';
import { getBullLimiterDefault } from './rate-limiter-defaults';

export interface ThroughputConfig {
  type: CampaignType;
  channel: string;
  maxPerSecond: number;
  maxPerMinute: number;
  maxPerDay: number;
  awsRegion: string;
  isSandbox: boolean;
  isActive: boolean;
}

export interface BullLimiterConfig {
  max: number;
  duration: number;
}

const CACHE_TTL_SECONDS = 60;
const CACHE_KEY_PREFIX = 'rate-limit-config:';

@Injectable()
export class RateLimitConfigService implements OnModuleInit {
  private readonly logger = new Logger(RateLimitConfigService.name);
  private redis: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.redis = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
    });

    this.redis.on('error', (error) => {
      this.logger.error(`Redis connection error: ${error.message}`);
    });

    this.redis.on('connect', () => {
      this.logger.log('Redis connected successfully');
    });
  }

  async onModuleInit() {
    await this.updateAllConfigsCache();
  }

  async getThroughputConfig(type: CampaignType): Promise<ThroughputConfig> {
    const cacheKey = `${CACHE_KEY_PREFIX}${type}`;

    const cachedConfig = await this.redis.get(cacheKey);
    if (cachedConfig) {
      return JSON.parse(cachedConfig);
    }

    return await this.loadThroughputConfig(type);
  }

  private async loadThroughputConfig(type: CampaignType): Promise<ThroughputConfig> {
    const config = await this.prisma.rateLimit.findFirst({
      where: {
        type,
        isActive: true,
      },
      orderBy: {
        isSandbox: 'asc',
      },
    });

    if (!config) {
      throw new Error(`No active rate limit configuration found for type: ${type}`);
    }

    const throughputConfig: ThroughputConfig = {
      type: config.type,
      channel: config.channel,
      maxPerSecond: config.maxPerSecond,
      maxPerMinute: config.maxPerMinute,
      maxPerDay: config.maxPerDay,
      awsRegion: config.awsRegion,
      isSandbox: config.isSandbox,
      isActive: config.isActive,
    };

    await this.redis.setex(
      `${CACHE_KEY_PREFIX}${type}`,
      CACHE_TTL_SECONDS,
      JSON.stringify(throughputConfig),
    );

    return throughputConfig;
  }

  async updateAllConfigsCache(): Promise<void> {
    try {
      const configs = await this.prisma.rateLimit.findMany({
        where: {
          isActive: true,
        },
      });

      const pipeline = this.redis.pipeline();

      for (const config of configs) {
        const throughputConfig: ThroughputConfig = {
          type: config.type,
          channel: config.channel,
          maxPerSecond: config.maxPerSecond,
          maxPerMinute: config.maxPerMinute,
          maxPerDay: config.maxPerDay,
          awsRegion: config.awsRegion,
          isSandbox: config.isSandbox,
          isActive: config.isActive,
        };

        pipeline.setex(
          `${CACHE_KEY_PREFIX}${config.type}`,
          CACHE_TTL_SECONDS,
          JSON.stringify(throughputConfig),
        );
      }

      await pipeline.exec();
      this.logger.log(`Updated cache for ${configs.length} rate limit configurations`);
    } catch (error) {
      this.logger.error(`Failed to update rate limit cache: ${error.message}`);
    }
  }

  async updateThroughputConfig(type: CampaignType): Promise<void> {
    await this.loadThroughputConfig(type);
    this.logger.log(`Updated rate limit cache for type: ${type}`);
  }

  getBullLimiterConfig(type: CampaignType): BullLimiterConfig {
    return getBullLimiterDefault(type);
  }

  getDurationFromConfig(config: ThroughputConfig): number {
    return Math.ceil(1000 / config.maxPerSecond);
  }

  async getRedisClient(): Promise<Redis> {
    return this.redis;
  }

  async checkGlobalLimits(type: CampaignType, increment: boolean = false): Promise<boolean> {
    const config = await this.getThroughputConfig(type);
    const now = new Date();
    const { dayKey, minuteKey } = buildRateLimitKeys(type, now);

    const dayCount = parseInt((await this.redis.get(dayKey)) || '0', 10);
    const minuteCount = parseInt((await this.redis.get(minuteKey)) || '0', 10);

    if (dayCount >= config.maxPerDay) {
      this.logger.warn(`Daily limit reached for ${type}: ${dayCount}/${config.maxPerDay}`);
      return false;
    }

    if (minuteCount >= config.maxPerMinute) {
      this.logger.warn(`Minute limit reached for ${type}: ${minuteCount}/${config.maxPerMinute}`);
      return false;
    }

    if (increment) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      await this.redis.incr(dayKey);
      await this.redis.expireat(dayKey, Math.floor(tomorrow.getTime() / 1000));

      await this.redis.incr(minuteKey);
      await this.redis.expire(minuteKey, 60);
    }

    return true;
  }

  async decrementGlobalLimits(type: CampaignType): Promise<void> {
    const { dayKey, minuteKey } = buildRateLimitKeys(type);

    await this.redis.decr(dayKey);
    await this.redis.decr(minuteKey);
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
