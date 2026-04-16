import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { CampaignType } from '@prisma/client';

export interface RetryQueueJob {
  campaignId: string;
  messageId: string;
  messageQueueId: string;
  type: CampaignType;
  payload: Record<string, any>;
  attemptNumber: number;
  maxRetries: number;
  lastError?: string;
  lastErrorCode?: string;
  errorType?: string;
  calculatedDelay: number;
  scheduledFor?: Date;
}

@Injectable()
export class RetryQueue implements OnModuleDestroy {
  private queue: Queue<RetryQueueJob>;
  private readonly logger = new Logger(RetryQueue.name);

  constructor(private readonly configService: ConfigService) {
    const connection = {
      host: this.configService.get<string>('REDIS_HOST'),
      port: this.configService.get<number>('REDIS_PORT'),
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
    };

    this.queue = new Queue<RetryQueueJob>('retry', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: {
          age: 86400,
          count: 10000,
        },
        removeOnFail: {
          age: 604800,
          count: 5000,
        },
      },
    });
  }

  async addRetryJob(job: RetryQueueJob, delay?: number) {
    const calculatedDelay = delay || job.calculatedDelay;

    this.logger.log({
      event: 'RETRY_JOB_QUEUED',
      messageId: job.messageId,
      messageQueueId: job.messageQueueId,
      type: job.type,
      attemptNumber: job.attemptNumber,
      maxRetries: job.maxRetries,
      delay: calculatedDelay,
      scheduledFor: new Date(Date.now() + calculatedDelay).toISOString(),
      lastError: job.lastError,
      errorCode: job.lastErrorCode,
      errorType: job.errorType,
    });

    return await this.queue.add('retry-send', job, {
      delay: calculatedDelay,
    });
  }

  getQueue() {
    return this.queue;
  }

  async onModuleDestroy() {
    await this.queue.close();
  }
}