import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType, QueueStatus } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma/prisma.service';
import { RateLimitValidator } from '../common/helpers/rate-limit-validator';

export interface BaseMessageQueueJob {
  messageQueueId: string;
}

interface QueueDefaultJobOptions {
  attempts?: number;
  backoff?: {
    type: 'exponential' | 'fixed';
    delay: number;
  };
}

export abstract class BaseMessageQueue<TJob extends BaseMessageQueueJob>
  implements OnModuleDestroy
{
  private readonly queue: Queue<TJob, any, string>;
  private readonly logger: Logger;
  private readonly defaultAttempts: number;
  private readonly defaultBackoff: {
    type: 'exponential' | 'fixed';
    delay: number;
  };

  protected constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly rateLimitValidator: RateLimitValidator,
    private readonly type: CampaignType,
    private readonly queueName: string,
    private readonly jobName: string,
    loggerContext: string,
    queueDefaultJobOptions?: QueueDefaultJobOptions,
  ) {
    this.logger = new Logger(loggerContext);
    this.defaultAttempts = queueDefaultJobOptions?.attempts ?? 3;
    this.defaultBackoff = queueDefaultJobOptions?.backoff ?? {
      type: 'exponential',
      delay: 2000,
    };

    const connection = {
      host: this.configService.get<string>('REDIS_HOST'),
      port: this.configService.get<number>('REDIS_PORT'),
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
    };

    this.queue = new Queue<TJob, any, string>(this.queueName, {
      connection,
      defaultJobOptions: {
        attempts: this.defaultAttempts,
        backoff: this.defaultBackoff,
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

  protected async addJob(job: TJob, options?: { delay?: number; priority?: number }) {
    const { messageQueueId } = job;

    if (!messageQueueId) {
      this.logger.error('MessageQueue ID is required');
      throw new Error('MessageQueue ID is required');
    }

    try {
      await this.rateLimitValidator.validateBeforeQueue({
        type: this.type,
        quantity: 1,
        throwOnError: true,
      });

      await this.prisma.messageQueue.update({
        where: { id: messageQueueId },
        data: {
          status: QueueStatus.QUEUED,
          queuedAt: new Date(),
        },
      });

      const bullJob = await (this.queue as any).add(this.jobName, job, {
        delay: options?.delay,
        priority: options?.priority,
      });

      this.logger.log(`Enqueued BullMQ job ${bullJob.id} for MessageQueue ${messageQueueId}`);

      return bullJob;
    } catch (error) {
      await this.prisma.messageQueue.update({
        where: { id: messageQueueId },
        data: {
          status: QueueStatus.FAILED,
          failedAt: new Date(),
          errorMessage: `Failed to enqueue: ${error.message}`,
        },
      });

      this.logger.error(
        `Failed to add ${this.queueName} job for messageQueue ${messageQueueId}: ${error.message}`,
        error.stack,
      );

      throw error;
    }
  }

  protected async addBulkJobs(jobs: TJob[]) {
    const messageQueueIds = jobs.map((job) => job.messageQueueId).filter(Boolean);

    if (messageQueueIds.length !== jobs.length) {
      this.logger.error('All jobs must have a messageQueueId');
      throw new Error('All jobs must have a messageQueueId');
    }

    try {
      await this.rateLimitValidator.validateBulkBeforeQueue({
        type: this.type,
        quantity: jobs.length,
        throwOnError: true,
      });

      await this.prisma.messageQueue.updateMany({
        where: {
          id: {
            in: messageQueueIds,
          },
        },
        data: {
          status: QueueStatus.QUEUED,
          queuedAt: new Date(),
        },
      });

      const bullJobs = await (this.queue as any).addBulk(
        jobs.map((job) => ({
          name: this.jobName,
          data: job,
          opts: {
            attempts: this.defaultAttempts,
            backoff: this.defaultBackoff,
          },
        })),
      );

      this.logger.log(`Enqueued ${bullJobs.length} BullMQ jobs`);

      return bullJobs;
    } catch (error) {
      await this.prisma.messageQueue.updateMany({
        where: {
          id: {
            in: messageQueueIds,
          },
        },
        data: {
          status: QueueStatus.FAILED,
          failedAt: new Date(),
          errorMessage: `Failed to enqueue bulk jobs: ${error.message}`,
        },
      });

      this.logger.error(`Failed to add bulk ${this.queueName} jobs: ${error.message}`, error.stack);
      throw error;
    }
  }

  getQueue() {
    return this.queue;
  }

  async onModuleDestroy() {
    await this.queue.close();
  }
}
