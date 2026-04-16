import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CampaignType, RateLimit } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { DynamicRateLimiterService } from '../rate-limit-config/dynamic-rate-limiter.service';
import { RateLimitConfigService } from '../rate-limit-config/rate-limit-config.service';
import { CreateRateLimitDto } from './dto/create-rate-limit.dto';
import { UpdateRateLimitDto } from './dto/update-rate-limit.dto';
import { isPrismaUniqueConstraintError } from '../common/utils/prisma-error.utils';
import { getQueueRateLimiterFallback } from '../rate-limit-config/rate-limiter-defaults';

@Injectable()
export class RateLimitsService {
  private readonly logger = new Logger(RateLimitsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimitConfigService: RateLimitConfigService,
    private readonly dynamicRateLimiterService: DynamicRateLimiterService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateRateLimitDto): Promise<RateLimit> {
    try {
      const rateLimit = await this.prisma.rateLimit.create({
        data: {
          type: dto.type,
          channel: dto.channel ?? 'EMAIL',
          maxPerSecond: dto.maxPerSecond,
          maxPerMinute: dto.maxPerMinute,
          maxPerDay: dto.maxPerDay,
          awsRegion: dto.awsRegion ?? 'us-east-1',
          isSandbox: dto.isSandbox ?? false,
          isActive: dto.isActive ?? true,
        },
      });

      await this.syncQueueRateLimit(rateLimit);
      this.logger.log(`RateLimit created: ${rateLimit.id}`);

      return rateLimit;
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe um RateLimit com este tipo, sandbox e regiao');
      }

      throw error;
    }
  }

  async findAll(): Promise<RateLimit[]> {
    return await this.prisma.rateLimit.findMany({
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<RateLimit> {
    const rateLimit = await this.prisma.rateLimit.findUnique({
      where: { id },
    });

    if (!rateLimit) {
      throw new NotFoundException(`RateLimit com ID ${id} nao encontrado`);
    }

    return rateLimit;
  }

  async update(id: string, dto: UpdateRateLimitDto): Promise<RateLimit> {
    await this.findOne(id);

    try {
      const rateLimit = await this.prisma.rateLimit.update({
        where: { id },
        data: {
          ...(dto.type !== undefined && { type: dto.type }),
          ...(dto.channel !== undefined && { channel: dto.channel }),
          ...(dto.maxPerSecond !== undefined && { maxPerSecond: dto.maxPerSecond }),
          ...(dto.maxPerMinute !== undefined && { maxPerMinute: dto.maxPerMinute }),
          ...(dto.maxPerDay !== undefined && { maxPerDay: dto.maxPerDay }),
          ...(dto.awsRegion !== undefined && { awsRegion: dto.awsRegion }),
          ...(dto.isSandbox !== undefined && { isSandbox: dto.isSandbox }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });

      await this.syncQueueRateLimit(rateLimit);
      this.logger.log(`RateLimit updated: ${id}`);

      return rateLimit;
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe um RateLimit com este tipo, sandbox e regiao');
      }

      throw error;
    }
  }

  async remove(id: string): Promise<RateLimit> {
    const existing = await this.findOne(id);

    const rateLimit = await this.prisma.rateLimit.delete({
      where: { id },
    });

    await this.syncQueueRateLimit(existing);
    this.logger.log(`RateLimit removed: ${id}`);

    return rateLimit;
  }

  private async syncQueueRateLimit(rateLimit: RateLimit): Promise<void> {
    try {
      await this.rateLimitConfigService.updateThroughputConfig(rateLimit.type);
    } catch (error) {
      this.logger.warn(
        `Failed to update throughput cache for ${rateLimit.type}. Falling back to dynamic refresh: ${error.message}`,
      );
    }

    await this.dynamicRateLimiterService.refreshConfig(rateLimit.type);

    const config = await this.resolveCurrentQueueLimiter(rateLimit.type);

    this.eventEmitter.emit('rateLimiter.updated', {
      type: rateLimit.type,
      max: config.max,
      duration: config.duration,
    });

    this.logger.log(
      `Synchronized rate limiter for ${rateLimit.type}: max=${config.max}, duration=${config.duration}ms`,
    );
  }

  private async resolveCurrentQueueLimiter(type: CampaignType): Promise<{ max: number; duration: number }> {
    const activeConfig = await this.prisma.rateLimit.findFirst({
      where: {
        type,
        isActive: true,
      },
      orderBy: {
        isSandbox: 'asc',
      },
    });

    if (!activeConfig || activeConfig.maxPerSecond <= 0) {
      return getQueueRateLimiterFallback(type);
    }

    return {
      max: 1,
      duration: Math.ceil(1000 / activeConfig.maxPerSecond),
    };
  }

}
