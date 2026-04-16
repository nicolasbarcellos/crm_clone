import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CampaignType } from '@prisma/client';
import { RateLimitConfigService, ThroughputConfig } from './rate-limit-config.service';
import { getQueueRateLimiterFallback } from './rate-limiter-defaults';

export interface RateLimiterConfig {
  max: number;
  duration: number;
}

export interface QueueRateLimiterMap {
  [key: string]: RateLimiterConfig;
}

export interface RateLimiterUpdatedEvent {
  type: CampaignType;
  max: number;
  duration: number;
}

const CACHE_TTL_SECONDS = 60;
const REFRESH_INTERVAL_MS = 60 * 1000;

@Injectable()
export class DynamicRateLimiterService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DynamicRateLimiterService.name);
  private configsCache: Map<CampaignType, RateLimiterConfig> = new Map();
  private cacheLastUpdated: Map<CampaignType, Date> = new Map();
  private refreshInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly rateLimitConfigService: RateLimitConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.refreshConfigs();
    this.startPeriodicRefresh();
    this.logger.log('DynamicRateLimiterService initialized');
  }

  async onModuleDestroy() {
    this.stopPeriodicRefresh();
  }

  async getRateLimiterConfig(type: CampaignType): Promise<RateLimiterConfig> {
    const cached = this.configsCache.get(type);
    const lastUpdated = this.cacheLastUpdated.get(type);

    if (cached && lastUpdated) {
      const now = new Date();
      const cacheAge = (now.getTime() - lastUpdated.getTime()) / 1000;

      if (cacheAge < CACHE_TTL_SECONDS) {
        this.logger.debug(`Using cached rate limiter config for ${type} (age: ${cacheAge.toFixed(1)}s)`);
        return cached;
      }

      this.logger.debug(`Cache expired for ${type} (age: ${cacheAge.toFixed(1)}s)`);
    }

    return await this.loadConfig(type);
  }

  private async loadConfig(type: CampaignType): Promise<RateLimiterConfig> {
    try {
      const throughputConfig = await this.rateLimitConfigService.getThroughputConfig(type);
      const config = this.calculateRateLimiterConfig(throughputConfig);

      const previousConfig = this.configsCache.get(type);
      const configChanged = !previousConfig || previousConfig.max !== config.max || previousConfig.duration !== config.duration;

      this.configsCache.set(type, config);
      this.cacheLastUpdated.set(type, new Date());

      this.logger.log(`Updated rate limiter config for ${type}: max=${config.max}, duration=${config.duration}ms`);

      if (configChanged && previousConfig) {
        this.eventEmitter.emit('rateLimiter.updated', {
          type,
          max: config.max,
          duration: config.duration,
        });
      }

      return config;
    } catch (error) {
      this.logger.error(`Failed to load rate limiter config for ${type}: ${error.message}`, error.stack);

      const fallback = this.getFallbackConfig(type);
      this.logger.warn(`Using fallback config for ${type}: max=${fallback.max}, duration=${fallback.duration}ms`);

      return fallback;
    }
  }

  private calculateRateLimiterConfig(throughputConfig: ThroughputConfig): RateLimiterConfig {
    const maxPerSecond = throughputConfig.maxPerSecond;

    if (maxPerSecond <= 0) {
      this.logger.warn(`Invalid maxPerSecond for ${throughputConfig.type}: ${maxPerSecond}, using default`);
      return { max: 1, duration: 1000 };
    }

    const duration = Math.ceil(1000 / maxPerSecond);

    return {
      max: 1,
      duration,
    };
  }

  private getFallbackConfig(type: CampaignType): RateLimiterConfig {
    return getQueueRateLimiterFallback(type);
  }

  async refreshConfigs(): Promise<void> {
    try {
      const types = [CampaignType.EMAIL, CampaignType.SMS, CampaignType.PUSH];

      for (const type of types) {
        await this.loadConfig(type);
      }

      this.logger.log(`Refreshed rate limiter configs for all types`);
    } catch (error) {
      this.logger.error(`Failed to refresh rate limiter configs: ${error.message}`, error.stack);
    }
  }

  async refreshConfig(type: CampaignType): Promise<void> {
    try {
      await this.loadConfig(type);
      this.logger.log(`Refreshed rate limiter config for ${type}`);
    } catch (error) {
      this.logger.error(`Failed to refresh rate limiter config for ${type}: ${error.message}`, error.stack);
    }
  }

  private startPeriodicRefresh(): void {
    this.refreshInterval = setInterval(async () => {
      await this.refreshConfigs();
    }, REFRESH_INTERVAL_MS);

    this.logger.log(`Started periodic refresh interval (${REFRESH_INTERVAL_MS}ms)`);
  }

  private stopPeriodicRefresh(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
      this.logger.log('Stopped periodic refresh interval');
    }
  }

  getAllConfigs(): QueueRateLimiterMap {
    const configs: QueueRateLimiterMap = {};

    for (const [type, config] of this.configsCache.entries()) {
      configs[type] = { ...config };
    }

    return configs;
  }

  getConfigStatus(type: CampaignType): {
    config: RateLimiterConfig;
    lastUpdated: Date | null;
    cacheAge: number | null;
  } {
    const config = this.configsCache.get(type);
    const lastUpdated = this.cacheLastUpdated.get(type) || null;

    let cacheAge = null;
    if (lastUpdated) {
      const now = new Date();
      cacheAge = (now.getTime() - lastUpdated.getTime()) / 1000;
    }

    return {
      config: config || this.getFallbackConfig(type),
      lastUpdated,
      cacheAge,
    };
  }
}
