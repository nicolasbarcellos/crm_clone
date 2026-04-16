import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType, MessageQueue, QueueStatus } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DynamicRateLimiterService } from '../../rate-limit-config/dynamic-rate-limiter.service';
import {
  MessageQueueStatusAdditionalData,
  MessageQueueStatusService,
} from '../services/message-queue-status.service';

export interface BaseDeliveryJob {
  messageQueueId: string;
}

interface WorkerConfig {
  queueName: string;
  campaignType: CampaignType;
  concurrency: number;
  loggerContext: string;
}

interface WorkerError {
  message: string;
  code?: string;
  stack?: string;
}

export abstract class BaseDeliveryWorker<TJob extends BaseDeliveryJob>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger: Logger;
  private readonly queueName: string;
  private readonly campaignType: CampaignType;
  private readonly concurrency: number;
  private worker: Worker<TJob>;
  private currentLimiterConfig = { max: 1, duration: 1000 };
  private limiterUpdateChain: Promise<void> = Promise.resolve();

  protected constructor(
    protected readonly configService: ConfigService,
    protected readonly prisma: PrismaService,
    protected readonly dynamicRateLimiterService: DynamicRateLimiterService,
    protected readonly messageQueueStatusService: MessageQueueStatusService,
    config: WorkerConfig,
  ) {
    this.queueName = config.queueName;
    this.campaignType = config.campaignType;
    this.concurrency = config.concurrency;
    this.logger = new Logger(config.loggerContext);
    this.worker = this.createWorker(this.currentLimiterConfig);
  }

  async onModuleInit() {
    await this.initializeRateLimiter();
  }

  async updateRateLimiter(config: { max: number; duration: number }): Promise<void> {
    const task = this.limiterUpdateChain.then(() => this.applyRateLimiter(config));
    this.limiterUpdateChain = task.catch(() => undefined);
    return task;
  }

  async onModuleDestroy() {
    await this.worker.close();
  }

  protected abstract sendMessage(messageQueue: MessageQueue): Promise<{ providerMessageId: string }>;

  protected abstract getCompletedStatusData(providerMessageId: string): MessageQueueStatusAdditionalData;

  protected async onDeliverySuccess(_messageQueue: MessageQueue): Promise<void> {}

  protected async onDeliveryFailure(_messageQueue: MessageQueue, _error: WorkerError): Promise<void> {}

  private createWorker(config: { max: number; duration: number }): Worker<TJob> {
    const worker = new Worker<TJob>(
      this.queueName,
      async (job: Job<TJob>) => {
        return await this.processDeliveryJob(job);
      },
      {
        connection: {
          host: this.configService.get<string>('REDIS_HOST'),
          port: this.configService.get<number>('REDIS_PORT'),
          password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
        },
        concurrency: this.concurrency,
        limiter: config,
      },
    );

    worker.on('completed', (job) => {
      this.logger.log(`${this.campaignType} job ${job.id} completed`);
    });

    worker.on('failed', (job, error) => {
      this.logger.error(`${this.campaignType} job ${job?.id} failed: ${error.message}`);
    });

    return worker;
  }

  private async initializeRateLimiter() {
    try {
      const config = await this.dynamicRateLimiterService.getRateLimiterConfig(this.campaignType);
      await this.updateRateLimiter(config);
      this.logger.log(
        `${this.campaignType} worker initialized with rate limiter: max=${config.max}, duration=${config.duration}ms`,
      );
    } catch (error) {
      const workerError = this.normalizeError(error);
      this.logger.error(
        `Failed to initialize ${this.campaignType} worker rate limiter: ${workerError.message}`,
        workerError.stack,
      );
    }
  }

  private async applyRateLimiter(config: { max: number; duration: number }): Promise<void> {
    const changed =
      this.currentLimiterConfig.max !== config.max ||
      this.currentLimiterConfig.duration !== config.duration;

    if (!changed) {
      return;
    }

    const previousWorker = this.worker;

    try {
      this.currentLimiterConfig = { ...config };
      this.worker = this.createWorker(this.currentLimiterConfig);
      await previousWorker.close();
      this.logger.log(
        `Updated ${this.campaignType} worker rate limiter: max=${config.max}, duration=${config.duration}ms`,
      );
    } catch (error) {
      this.worker = previousWorker;
      const workerError = this.normalizeError(error);
      this.logger.error(
        `Failed to update ${this.campaignType} worker rate limiter: ${workerError.message}`,
        workerError.stack,
      );
      throw error;
    }
  }

  private async processDeliveryJob(job: Job<TJob>) {
    const { messageQueueId } = job.data;

    if (!messageQueueId) {
      this.logger.error('MessageQueue ID is required');
      throw new Error('MessageQueue ID is required');
    }

    const messageQueue = await this.prisma.messageQueue.findUnique({
      where: { id: messageQueueId },
    });

    if (!messageQueue) {
      this.logger.error(`MessageQueue record not found: ${messageQueueId}`);
      throw new Error(`MessageQueue record not found: ${messageQueueId}`);
    }

    if (messageQueue.status === QueueStatus.SUPPRESSED) {
      this.logger.log({ event: 'JOB_SKIPPED_SUPPRESSED', messageQueueId });
      return { providerMessageId: 'suppressed' };
    }

    await this.messageQueueStatusService.updateStatus(messageQueueId, QueueStatus.PROCESSING);

    try {
      const result = await this.sendMessage(messageQueue);

      await this.messageQueueStatusService.updateStatus(
        messageQueueId,
        QueueStatus.COMPLETED,
        this.getCompletedStatusData(result.providerMessageId),
      );

      await this.onDeliverySuccess(messageQueue);

      this.logger.log({
        event: 'JOB_COMPLETED',
        jobId: job.id,
        messageQueueId,
        channel: this.campaignType,
        recipient: messageQueue.recipient,
        processingTime: job.processedOn ? Date.now() - job.processedOn : undefined,
      });

      return result;
    } catch (error) {
      const workerError = this.normalizeError(error);

      await this.onDeliveryFailure(messageQueue, workerError);

      await this.messageQueueStatusService.updateStatus(messageQueueId, QueueStatus.FAILED, {
        failedAt: new Date(),
        errorMessage: workerError.message,
        errorDetails: {
          code: workerError.code,
          message: workerError.message,
          time: new Date().toISOString(),
        },
      });

      this.logger.error({
        event: 'JOB_FAILED',
        jobId: job.id,
        messageQueueId,
        channel: this.campaignType,
        recipient: messageQueue.recipient,
        errorMessage: workerError.message,
        errorCode: workerError.code,
      });

      throw error;
    }
  }

  private normalizeError(error: unknown): WorkerError {
    if (error instanceof Error) {
      const errorWithCode = error as Error & { code?: string };
      return {
        message: error.message,
        code: errorWithCode.code,
        stack: error.stack,
      };
    }

    return {
      message: 'Unknown error',
      stack: undefined,
    };
  }
}
