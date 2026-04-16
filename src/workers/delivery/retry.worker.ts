import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker, Job } from 'bullmq';
import { RetryQueueJob } from '../../queues/retry.queue';
import { PrismaService } from '../../database/prisma/prisma.service';
import { EmailQueueJob } from '../../queues/email.queue';
import { SmsQueueJob } from '../../queues/sms.queue';
import { PushQueueJob } from '../../queues/push.queue';

@Injectable()
export class RetryWorker {
  private readonly logger = new Logger(RetryWorker.name);
  private worker: Worker<RetryQueueJob>;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.worker = new Worker<RetryQueueJob>(
      'retry',
      async (job: Job<RetryQueueJob>) => {
        return await this.processRetryJob(job);
      },
      {
        connection: {
          host: this.configService.get<string>('REDIS_HOST'),
          port: this.configService.get<number>('REDIS_PORT'),
          password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
        },
        concurrency: 10,
      },
    );

    this.worker.on('completed', (job) => {
      this.logger.log(`Retry job ${job.id} completed`);
    });

    this.worker.on('failed', (job, error) => {
      this.logger.error(`Retry job ${job?.id} failed: ${error.message}`);
    });
  }

  private async processRetryJob(job: Job<RetryQueueJob>) {
    const { campaignId, messageId, type, payload, attemptNumber, maxRetries } = job.data;

    try {
      const messageLog = await this.prisma.messageLog.findUnique({
        where: { id: messageId },
      });

      if (!messageLog) {
        throw new Error(`Message log not found: ${messageId}`);
      }

      if (attemptNumber >= maxRetries) {
        await this.prisma.messageLog.update({
          where: { id: messageId },
          data: {
            status: 'FAILED',
            errorMessage: 'Max retries exceeded',
          },
        });
        
        return { success: false, reason: 'max_retries_exceeded' };
      }

      await this.prisma.messageLog.update({
        where: { id: messageId },
        data: {
          retryCount: attemptNumber + 1,
        },
      });

      this.logger.log(`Retry ${attemptNumber + 1}/${maxRetries} for message ${messageId}`);
      
      return { success: true, messageId };
    } catch (error) {
      this.logger.error(`Failed to process retry job for message ${messageId}`, error);
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
