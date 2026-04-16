import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { RateLimitValidator } from '../common/helpers/rate-limit-validator';
import { BaseMessageQueue } from './base-message.queue';

export interface SmsQueueJob {
  messageQueueId: string;
}

@Injectable()
export class SmsQueue extends BaseMessageQueue<SmsQueueJob> {
  constructor(
    configService: ConfigService,
    prisma: PrismaService,
    rateLimitValidator: RateLimitValidator,
  ) {
    super(configService, prisma, rateLimitValidator, CampaignType.SMS, 'sms', 'send-sms', SmsQueue.name, {
      attempts: 3,
      backoff: {
        type: 'fixed',
        delay: 300000,
      },
    });
  }

  async addSmsJob(job: SmsQueueJob, options?: { delay?: number; priority?: number }) {
    return await this.addJob(job, options);
  }

  async addBulkSmsJobs(jobs: SmsQueueJob[]) {
    return await this.addBulkJobs(jobs);
  }
}
