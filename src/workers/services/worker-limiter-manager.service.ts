import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EmailWorker } from '../delivery/email.worker';
import { SmsWorker } from '../delivery/sms.worker';
import { PushWorker } from '../delivery/push.worker';
import { CampaignType } from '@prisma/client';

export interface RateLimiterUpdatedEvent {
  type: CampaignType;
  max: number;
  duration: number;
}

@Injectable()
export class WorkerLimiterManagerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerLimiterManagerService.name);
  private workers: Map<CampaignType, EmailWorker | SmsWorker | PushWorker> = new Map();

  constructor(
    private readonly emailWorker: EmailWorker,
    private readonly smsWorker: SmsWorker,
    private readonly pushWorker: PushWorker,
  ) {}

  async onModuleInit() {
    this.workers.set(CampaignType.EMAIL, this.emailWorker);
    this.workers.set(CampaignType.SMS, this.smsWorker);
    this.workers.set(CampaignType.PUSH, this.pushWorker);

    this.logger.log('WorkerLimiterManagerService initialized');
  }

  async onModuleDestroy() {
    this.workers.clear();
  }

  @OnEvent('rateLimiter.updated')
  async handleRateLimiterUpdate(event: RateLimiterUpdatedEvent) {
    const worker = this.workers.get(event.type);

    if (!worker) {
      this.logger.warn(`No worker found for type ${event.type}`);
      return;
    }

    try {
      await worker.updateRateLimiter({
        max: event.max,
        duration: event.duration,
      });

      this.logger.log(
        `Updated rate limiter for ${event.type} worker: max=${event.max}, duration=${event.duration}ms`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to update rate limiter for ${event.type} worker: ${error.message}`,
        error.stack,
      );
    }
  }

  async updateAllWorkers(configs: Record<CampaignType, { max: number; duration: number }>) {
    for (const [type, config] of Object.entries(configs)) {
      const worker = this.workers.get(type as CampaignType);

      if (worker) {
        try {
          await worker.updateRateLimiter(config);
          this.logger.log(`Updated ${type} worker rate limiter: max=${config.max}, duration=${config.duration}ms`);
        } catch (error) {
          this.logger.error(`Failed to update ${type} worker rate limiter: ${error.message}`);
        }
      }
    }
  }
}
